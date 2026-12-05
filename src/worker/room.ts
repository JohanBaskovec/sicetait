import { DurableObject } from "cloudflare:workers";
import {
  addPlayer,
  applyAction,
  CLAUDE_ID,
  cleanName,
  createClaudeGame,
  createGame,
  GameError,
  pendingAI,
  viewFor,
} from "../shared/game";
import type { ClientAction, GameState, ServerMessage } from "../shared/types";
import { AIError, ClaudePlayer, DEFAULT_MODEL, FakePlayer, type AIPlayer } from "./ai";

/** Une partie inactive est effacée au bout de 7 jours. */
const TTL_MS = 7 * 24 * 60 * 60 * 1000;
const STATE_KEY = "game";
const EXPIRES_KEY = "expiresAt";
/** Tentatives automatiques avant d'afficher l'erreur avec un bouton « Réessayer ». */
const AI_MAX_ATTEMPTS = 3;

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

export function claudeAvailable(env: Env): boolean {
  return !!env.ANTHROPIC_API_KEY || env.FAKE_CLAUDE === "1";
}

/**
 * Une instance par code de partie. Elle détient l'état, tire le hasard,
 * fait jouer Claude si besoin, et envoie à chaque joueur uniquement sa vue.
 */
export class GameRoom extends DurableObject<Env> {
  private state: GameState | null | undefined;
  private aiAttempts = 0;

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

  /** Enregistre l'état, prévient les joueurs, et programme le tour de Claude ou l'expiration. */
  private async commit(state: GameState) {
    this.state = state;
    const expiresAt = Date.now() + TTL_MS;
    await this.ctx.storage.put({ [STATE_KEY]: state, [EXPIRES_KEY]: expiresAt });
    await this.ctx.storage.setAlarm(pendingAI(state) ? Date.now() : expiresAt);
    this.broadcast(state);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const code = url.searchParams.get("code") ?? "";

    if (url.pathname.endsWith("/init") && request.method === "POST") {
      if (await this.load()) return new Response("exists", { status: 409 });
      const vsClaude = url.searchParams.get("claude") === "1";
      await this.commit(vsClaude ? createClaudeGame(code, Date.now(), rng) : createGame(code, Date.now(), rng));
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
      } else if (!playerId || playerId === CLAUDE_ID || !addPlayer(state, { id: playerId, name })) {
        send(server, { type: "error", message: "Cette partie est déjà complète.", fatal: true });
        server.close(4003, "full");
      } else {
        const player = state.players.find((p) => p.id === playerId)!;
        if (name && cleanName(name) !== player.name) player.name = cleanName(name);
        server.serializeAttachment({ playerId } satisfies Attachment);
        // Contre Claude, pas de salon d'attente : la partie démarre dès l'arrivée du joueur.
        if (state.vsClaude && state.phase === "lobby") applyAction(state, playerId, { type: "start" }, rng);
        await this.commit(state);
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
    if (action.type === "retry_ai") this.aiAttempts = 0;
    await this.commit(state);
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
    const state = await this.load();
    if (state && pendingAI(state)) {
      await this.playClaude(state);
      return;
    }
    const expiresAt = (await this.ctx.storage.get<number>(EXPIRES_KEY)) ?? 0;
    if (Date.now() < expiresAt) {
      await this.ctx.storage.setAlarm(expiresAt);
      return;
    }
    await this.ctx.storage.deleteAll();
    this.state = null;
    for (const ws of this.ctx.getWebSockets()) ws.close(4004, "expired");
  }

  // ---------------------------------------------------------------------------
  // Claude

  private aiPlayer(): AIPlayer {
    if (this.env.ANTHROPIC_API_KEY) {
      return new ClaudePlayer(this.env.ANTHROPIC_API_KEY, this.env.CLAUDE_MODEL || DEFAULT_MODEL);
    }
    if (this.env.FAKE_CLAUDE === "1") return new FakePlayer();
    throw new AIError("Claude n'est pas configuré sur ce serveur.");
  }

  private async takeQuota(): Promise<boolean> {
    const limit = Number(this.env.CLAUDE_DAILY_CALL_LIMIT) || 300;
    const quota = this.env.QUOTA.get(this.env.QUOTA.idFromName("global"));
    return quota.take(limit);
  }

  private async playClaude(state: GameState) {
    const decision = pendingAI(state)!;
    const roundNumber = state.roundNumber;
    const exchanges = state.current?.exchanges.length;

    let move: ClientAction;
    try {
      if (!(await this.takeQuota())) {
        throw new AIError("Claude a beaucoup joué aujourd'hui et se repose. Revenez demain !");
      }
      move = await this.aiPlayer().decide(viewFor(state, CLAUDE_ID), decision);
    } catch (err) {
      console.error("Claude:", err);
      this.aiAttempts++;
      const message = err instanceof AIError ? err.message : "Claude n'arrive pas à jouer pour le moment.";
      if (this.aiAttempts < AI_MAX_ATTEMPTS && !(err instanceof AIError && message.includes("repose"))) {
        await this.ctx.storage.setAlarm(Date.now() + 2000 * this.aiAttempts);
      } else {
        this.aiAttempts = 0;
        state.aiError = message;
        await this.commit(state);
      }
      return;
    }

    // L'état a pu changer pendant que Claude réfléchissait.
    const fresh = await this.load();
    if (
      !fresh ||
      pendingAI(fresh) !== decision ||
      fresh.roundNumber !== roundNumber ||
      fresh.current?.exchanges.length !== exchanges
    ) {
      return;
    }
    try {
      applyAction(fresh, CLAUDE_ID, move, rng);
      this.aiAttempts = 0;
    } catch (err) {
      console.error("Coup de Claude refusé:", err);
      this.aiAttempts++;
      if (this.aiAttempts >= AI_MAX_ATTEMPTS) {
        this.aiAttempts = 0;
        fresh.aiError = "Claude s'est emmêlé les cartes.";
      }
    }
    // Programme aussi le coup suivant (ex. répondre après avoir changé de main).
    await this.commit(fresh);
  }

  // ---------------------------------------------------------------------------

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
