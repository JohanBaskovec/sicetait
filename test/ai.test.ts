import { describe, expect, it } from "vitest";
import { buildPrompt, ClaudePlayer, parseMove } from "../src/worker/ai";
import { addPlayer, applyAction, CLAUDE_ID, createClaudeGame, pendingAI, viewFor } from "../src/shared/game";
import type { GameState } from "../src/shared/types";

function seeded(seed = 5) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** Partie contre Claude où Claude a le rôle demandé dans la manche 1. */
function claudeGame(claudeRole: "giver" | "guesser") {
  for (let seed = 1; seed < 100; seed++) {
    const rng = seeded(seed);
    const g = createClaudeGame("BAKI", 0, rng);
    addPlayer(g, { id: "h", name: "Héloïse" });
    applyAction(g, "h", { type: "set_settings", settings: { subjects: 4 } }, rng);
    applyAction(g, "h", { type: "start" }, rng);
    const role = g.current!.giverId === CLAUDE_ID ? "giver" : "guesser";
    if (role === claudeRole) return { g, rng };
  }
  throw new Error("unreachable");
}

const humanAsk = (g: GameState, rng: () => number) =>
  applyAction(g, "h", { type: "play_question", card: g.hands.h.questions[0] }, rng);

describe("tour de Claude", () => {
  it("Claude est assis d'office et toujours affiché connecté", () => {
    const { g } = claudeGame("giver");
    expect(g.players.map((p) => p.id)).toContain(CLAUDE_ID);
    expect(viewFor(g, "h").players.find((p) => p.id === CLAUDE_ID)!.connected).toBe(true);
  });

  it("pendingAI suit les phases", () => {
    const { g, rng } = claudeGame("giver");
    expect(pendingAI(g)).toBeNull(); // l'humain pose la question
    humanAsk(g, rng);
    expect(pendingAI(g)).toBe("answer");
    g.aiError = "oups";
    expect(pendingAI(g)).toBeNull();
    applyAction(g, "h", { type: "retry_ai" }, rng);
    expect(pendingAI(g)).toBe("answer");

    const other = claudeGame("guesser");
    expect(pendingAI(other.g)).toBe("ask");
  });

  it("les pensées de l'humain sont gardées avec l'échange", () => {
    const { g, rng } = claudeGame("giver");
    humanAsk(g, rng);
    applyAction(g, CLAUDE_ID, { type: "play_answer", card: g.hands[CLAUDE_ID].answers[0] }, rng);
    const wrong = g.current!.subjects.findIndex((_, i) => i !== g.current!.targetIndex);
    applyAction(g, "h", { type: "eliminate", index: wrong, note: "  bleu…   la baleine ?  " }, rng);
    expect(g.current!.exchanges[0].notes).toEqual(["bleu… la baleine ?"]);
  });
});

describe("prompts", () => {
  it("le devineur Claude ne reçoit ni la cible ni la main du donneur", () => {
    const { g } = claudeGame("guesser");
    const prompt = buildPrompt(viewFor(g, CLAUDE_ID), "ask");
    expect(prompt.text).not.toContain("secrète");
    for (const card of g.hands.h.answers) expect(prompt.text).not.toContain(card);
    expect(prompt.schema).toMatchObject({ properties: { question: { enum: g.hands[CLAUDE_ID].questions } } });
  });

  it("le donneur Claude reçoit la cible, la question et sa main", () => {
    const { g, rng } = claudeGame("giver");
    humanAsk(g, rng);
    const target = g.current!.subjects[g.current!.targetIndex].text;
    const prompt = buildPrompt(viewFor(g, CLAUDE_ID), "answer");
    expect(prompt.text).toContain(`La cible (secrète) : « ${target} »`);
    expect(prompt.text).toContain(g.current!.exchanges[0].question);
    expect(prompt.text).toContain("changer_de_main");
  });

  it("parseMove refuse une carte hors de la main et force l'annonce au dernier échange", () => {
    const { g, rng } = claudeGame("guesser");
    const view = () => viewFor(g, CLAUDE_ID);
    expect(() => parseMove(view(), "ask", { question: "Inventée ?", pensee: "" })).toThrow();
    for (let i = 0; i < 3; i++) {
      applyAction(g, CLAUDE_ID, parseMove(view(), "ask", { question: g.hands[CLAUDE_ID].questions[0], pensee: "hmm" }), rng);
      applyAction(g, "h", { type: "play_answer", card: g.hands.h.answers[0] }, rng);
      if (i < 2) {
        const wrong = g.current!.subjects.find((s, j) => !s.eliminated && j !== g.current!.targetIndex)!.text;
        applyAction(g, CLAUDE_ID, parseMove(view(), "guess", { action: "ecarter", sujet: wrong, pensee: "" }), rng);
      }
    }
    const remaining = g.current!.subjects.find((s) => !s.eliminated)!.text;
    const move = parseMove(view(), "guess", { action: "ecarter", sujet: remaining, pensee: "" });
    expect(move.type).toBe("call");
    expect(buildPrompt(view(), "guess").schema).toMatchObject({ properties: { action: { enum: ["annoncer"] } } });
  });
});

describe("appel à l'API", () => {
  it("envoie un schéma JSON et transforme la réponse en coup", async () => {
    const { g, rng } = claudeGame("giver");
    humanAsk(g, rng);
    const card = g.hands[CLAUDE_ID].answers[2];
    let body: Record<string, any> = {};
    let headers: Headers = new Headers();
    const fakeFetch = (async (_url: string, init: RequestInit) => {
      body = JSON.parse(init.body as string);
      headers = new Headers(init.headers);
      return new Response(
        JSON.stringify({
          id: "msg_1",
          type: "message",
          role: "assistant",
          model: "claude-opus-5-5",
          content: [{ type: "text", text: JSON.stringify({ action: "repondre", carte: card }) }],
          stop_reason: "end_turn",
          stop_sequence: null,
          usage: { input_tokens: 10, output_tokens: 10 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const player = new ClaudePlayer("sk-test", "claude-opus-5-5", fakeFetch);
    const move = await player.decide(viewFor(g, CLAUDE_ID), "answer");
    expect(move).toEqual({ type: "play_answer", card });
    expect(body.model).toBe("claude-opus-5-5");
    expect(body.output_config.format.type).toBe("json_schema");
    expect(body.fallbacks).toBe("default");
    expect(headers.get("anthropic-beta")).toContain("server-side-fallback-2026-07-01");
    expect(body.thinking).toBeUndefined();
  });
});
