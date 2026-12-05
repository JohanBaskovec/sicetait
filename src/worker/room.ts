import { DurableObject } from "cloudflare:workers";
import { addPlayer, applyAction, cleanName, createGame, GameError, viewFor } from "../shared/game";
import type { ClientAction, GameState, ServerMessage } from "../shared/types";

/** Une partie inactive est effacée au bout de 7 jours. */
const TTL_MS = 7 * 24 * 60 * 60 * 1000;
const STATE_KEY = "game";

interface Attachment {
  playerId: string;
}

const rng = () => {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] / 2 ** 32;
};

function send(ws: WebSocket, msg: ServerMessage) {
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    // socket déjà fermée
  }
}

/**
 * Une instance par code de partie. Elle détient l'état, tire le hasard
 * et envoie à chaque joueur uniquement sa vue.
 */
export class GameRoom extends DurableObject<Env> {
  private state: GameState | null | undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Battement de cœur des clients, sans réveiller l'objet.
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  private async load(): Promise<GameState | null> {
    if (this.state === undefined) {
      this.state = (await this.ctx.storage.get<GameState>(STATE_KEY)) ?? null;
    }
    return this.state;
  }

  private async save(state: GameState) {
    this.state = state;
    await this.ctx.storage.put(STATE_KEY, state);
    await this.ctx.storage.setAlarm(Date.now() + TTL_MS);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const code = url.searchParams.get("code") ?? "";

    if (url.pathname.endsWith("/init") && request.method === "POST") {
      if (await this.load()) return new Response("exists", { status: 409 });
      await this.save(createGame(code, Date.now(), rng));
      return new Response("ok");
    }

    if (url.pathname.endsWith("/info")) {
      const state = await this.load();
      if (!state) return Response.json({ exists: false });
      const pid = url.searchParams.get("pid") ?? "";
      return Response.json({
        exists: true,
        full: state.players.length >= 2 && !state.players.some((p) => p.id === pid),
      });
    }

    if (url.pathname.endsWith("/ws")) {
      if (request.headers.get("Upgrade") !== "websocket") {
        return new Response("WebSocket attendu", { status: 426 });
      }
      const pair = new WebSocketPair();
      const [client, server] = [pair[0], pair[1]];
      this.ctx.acceptWebSocket(server);

      const state = await this.load();
      const playerId = url.searchParams.get("pid") ?? "";
      const name = url.searchParams.get("name") ?? "";

      if (!state) {
        send(server, { type: "error", message: "Cette partie n'existe pas (ou plus).", fatal: true });
        server.close(4004, "not found");
      } else if (!playerId || !addPlayer(state, { id: playerId, name })) {
        send(server, { type: "error", message: "Cette partie est déjà complète.", fatal: true });
        server.close(4003, "full");
      } else {
        const player = state.players.find((p) => p.id === playerId)!;
        if (name && cleanName(name) !== player.name) player.name = cleanName(name);
        server.serializeAttachment({ playerId } satisfies Attachment);
        await this.save(state);
        this.broadcast(state);
      }
      return new Response(null, { status: 101, webSocket: client });
    }

    return new Response("Not found", { status: 404 });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    const att = ws.deserializeAttachment() as Attachment | null;
    const state = await this.load();
    if (!att || !state) return;
    let action: ClientAction;
    try {
      action = JSON.parse(typeof message === "string" ? message : new TextDecoder().decode(message));
    } catch {
      return;
    }
    try {
      applyAction(state, att.playerId, action, rng);
    } catch (err) {
      if (err instanceof GameError) {
        send(ws, { type: "error", message: err.message });
        // Renvoie l'état pour resynchroniser le client.
        send(ws, { type: "state", view: viewFor(state, att.playerId, this.connectedIds()) });
        return;
      }
      throw err;
    }
    await this.save(state);
    this.broadcast(state);
  }

  async webSocketClose(ws: WebSocket) {
    try {
      ws.close();
    } catch {
      // déjà fermée
    }
    const state = await this.load();
    if (state) this.broadcast(state, ws);
  }

  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws);
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
    this.state = null;
    for (const ws of this.ctx.getWebSockets()) ws.close(4004, "expired");
  }

  private sockets(exclude?: WebSocket) {
    return this.ctx
      .getWebSockets()
      .filter((ws) => ws !== exclude && ws.readyState === WebSocket.OPEN)
      .map((ws) => ({ ws, att: ws.deserializeAttachment() as Attachment | null }))
      .filter((s): s is { ws: WebSocket; att: Attachment } => !!s.att);
  }

  private connectedIds(exclude?: WebSocket) {
    return new Set(this.sockets(exclude).map((s) => s.att.playerId));
  }

  private broadcast(state: GameState, exclude?: WebSocket) {
    const sockets = this.sockets(exclude);
    const connected = new Set(sockets.map((s) => s.att.playerId));
    for (const { ws, att } of sockets) {
      send(ws, { type: "state", view: viewFor(state, att.playerId, connected) });
    }
  }
}
