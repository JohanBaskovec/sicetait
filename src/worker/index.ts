import { isValidCode, randomCode } from "../shared/code";

import { claudeAvailable } from "./room";

export { ClaudeQuota } from "./quota";
export { GameRoom } from "./room";

function room(env: Env, code: string) {
  return env.ROOMS.get(env.ROOMS.idFromName(code));
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);

    // GET /api/config → fonctionnalités disponibles.
    if (url.pathname === "/api/config") {
      return Response.json({ claude: claudeAvailable(env) });
    }

    // POST /api/rooms[?claude=1] → crée une partie (éventuellement avec Claude) et renvoie son code.
    if (url.pathname === "/api/rooms" && request.method === "POST") {
      const vsClaude = url.searchParams.get("claude") === "1";
      if (vsClaude && !claudeAvailable(env)) return new Response("Claude n'est pas disponible", { status: 503 });
      for (let attempt = 0; attempt < 20; attempt++) {
        const code = randomCode();
        const res = await room(env, code).fetch(`https://room/init?code=${code}${vsClaude ? "&claude=1" : ""}`, {
          method: "POST",
        });
        if (res.ok) return Response.json({ code });
      }
      return new Response("Impossible de créer une partie", { status: 503 });
    }

    // /api/rooms/:code/(info|ws)
    const m = url.pathname.match(/^\/api\/rooms\/([A-Za-z]+)\/(info|ws)$/);
    if (m) {
      const code = m[1].toUpperCase();
      if (!isValidCode(code)) {
        return m[2] === "info"
          ? Response.json({ exists: false })
          : new Response("Code invalide", { status: 400 });
      }
      const target = new URL(request.url);
      target.searchParams.set("code", code);
      return room(env, code).fetch(new Request(target, request));
    }

    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
