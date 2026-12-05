import { isValidCode, randomCode } from "../shared/code";

export { GameRoom } from "./room";

function room(env: Env, code: string) {
  return env.ROOMS.get(env.ROOMS.idFromName(code));
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);

    // POST /api/rooms → crée une partie et renvoie son code.
    if (url.pathname === "/api/rooms" && request.method === "POST") {
      for (let attempt = 0; attempt < 20; attempt++) {
        const code = randomCode();
        const res = await room(env, code).fetch(`https://room/init?code=${code}`, { method: "POST" });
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
