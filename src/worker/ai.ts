// Claude comme partenaire de jeu. Claude ne reçoit que la vue filtrée de son siège :
// quand il devine, il ne connaît ni la cible ni la main de réponses.
import Anthropic from "@anthropic-ai/sdk";
import { CLAUDE_ID, MAX_EXCHANGES, mustCall, starsAtStake, type AIDecision } from "../shared/game";
import type { ClientAction, PlayerView, RoundView } from "../shared/types";

export const DEFAULT_MODEL = "claude-opus-5-5";

export class AIError extends Error {}

/** Ce que Claude décide pour un coup (une ou deux actions, ex. changer de main puis répondre). */
export type AIMove = ClientAction;

export interface AIPlayer {
  decide(view: PlayerView, decision: AIDecision): Promise<AIMove>;
}

// ---------------------------------------------------------------------------
// Description de la partie pour Claude

const SYSTEM = `Tu joues à « Si c'était… », un jeu coopératif de communication à deux, avec un·e partenaire humain·e. Vous jouez ensemble, pas l'un contre l'autre.

Règles :
- Plusieurs sujets sont sur la table (leur nombre dépend des réglages). Le donneur d'indices sait lequel est la cible ; le devineur doit la trouver.
- À chaque échange (3 au maximum par manche), le devineur joue une carte question très vague (« Couleur ? »), puis le donneur répond uniquement avec une carte réponse de sa main, souvent poétique ou décalée (« la tristesse »). Ensuite le devineur écarte un sujet, ou annonce « C'est lui ! ».
- Une réponse n'a pas besoin de décrire la cible : elle doit surtout aider à écarter un mauvais sujet. Le bon donneur cherche la carte qui sépare la cible des autres, en pensant à la façon dont son partenaire va l'interpréter, compte tenu de la question posée.
- Étoiles : annonce juste après la 1re réponse = 3 étoiles, après la 2e = 2, après la 3e (choix forcé parmi les sujets restants) = 1. Annonce fausse ou cible écartée = 0 et fin de la manche.
- Le devineur réfléchit à voix haute ; le donneur reste muet, seules ses cartes parlent.
- Selon les réglages, le donneur peut un certain nombre de fois par partie (à partager entre vous deux) changer toute sa main de réponses avant de répondre.

Ton style : chaleureux, joueur, un peu poétique, en français. Tes « pensées à voix haute » sont courtes (une ou deux phrases, 160 caractères au plus), adressées à ton/ta partenaire, comme si tu réfléchissais devant lui ou elle. N'y révèle jamais d'information que le devineur ne devrait pas avoir.`;

function nameOf(view: PlayerView, id: string) {
  return id === CLAUDE_ID ? "toi (Claude)" : (view.players.find((p) => p.id === id)?.name ?? "ton partenaire");
}

function describeExchanges(view: PlayerView, round: RoundView): string {
  if (!round.exchanges.length) return "(aucun échange pour l'instant)";
  return round.exchanges
    .map((ex, i) => {
      const parts = [`${i + 1}. « ${ex.question} » → ${ex.answer ? `« ${ex.answer} »` : "(pas encore de réponse)"}`];
      if (ex.swapped) parts.push("   (le donneur a changé de main avant de répondre)");
      for (const note of ex.notes ?? []) parts.push(`   ${nameOf(view, round.guesserId)} pense : « ${note} »`);
      if (ex.action) {
        const s = round.subjects[ex.action.index].text;
        parts.push(`   → ${ex.action.type === "eliminate" ? "écarté" : "annoncé"} : ${s}`);
      }
      return parts.join("\n");
    })
    .join("\n");
}

function describePastRounds(view: PlayerView): string {
  const past = view.history.slice(-4);
  if (!past.length) return "";
  const lines = past.map((r) => {
    const target = r.targetIndex !== null ? r.subjects[r.targetIndex].text : "?";
    const ex = r.exchanges.map((e) => `« ${e.question} » → « ${e.answer ?? "—"} »`).join(", ");
    return `- Manche ${r.number} (donneur : ${nameOf(view, r.giverId)}) : cible ${target} ; ${ex || "aucun échange"} ; ${r.outcome?.stars ?? 0} étoile(s).`;
  });
  return `\nManches précédentes (pour mieux comprendre ton/ta partenaire) :\n${lines.join("\n")}\n`;
}

function visibleSubjects(round: RoundView) {
  return round.subjects.filter((s) => !s.eliminated).map((s) => s.text);
}

interface Prompt {
  text: string;
  schema: Record<string, unknown>;
  effort: "low" | "medium" | "high";
}

const quoted = (xs: string[]) => xs.map((x) => `« ${x} »`).join(", ");

export function buildPrompt(view: PlayerView, decision: AIDecision): Prompt {
  const round = view.current;
  if (!round) throw new AIError("Pas de manche en cours.");
  const partner = view.players.find((p) => p.id !== CLAUDE_ID)?.name ?? "ton partenaire";
  const s = view.settings;
  const header = `Partie avec ${partner} (réglages : ${s.subjects} sujets par manche, ${s.giverHand} cartes en main pour le donneur, ${s.guesserHand} pour le devineur). Manche ${round.number}/${view.totalRounds}, échange ${Math.min(round.exchanges.length + (decision === "ask" ? 1 : 0), MAX_EXCHANGES)}/${MAX_EXCHANGES}. Étoiles de l'équipe : ${view.totalStars}.${describePastRounds(view)}`;
  const subjects = visibleSubjects(round);

  if (decision === "ask") {
    return {
      effort: "low",
      text: `${header}
Tu es le DEVINEUR. ${partner} connaît la cible et te répondra avec une carte.

Sujets encore sur la table : ${quoted(subjects)}
Échanges de cette manche :
${describeExchanges(view, round)}

Ta main de questions : ${quoted(view.myHand)}

Choisis la question qui a le plus de chances de faire apparaître une différence entre les sujets restants. Ajoute une courte pensée à voix haute pour ${partner}.`,
      schema: {
        type: "object",
        properties: {
          pensee: { type: "string", description: "Pensée à voix haute, courte, en français." },
          question: { type: "string", enum: view.myHand },
        },
        required: ["pensee", "question"],
        additionalProperties: false,
      },
    };
  }

  if (decision === "answer") {
    const ex = round.exchanges.at(-1)!;
    const target = round.targetIndex !== null ? round.subjects[round.targetIndex].text : "?";
    const canSwap = view.swapsLeft > 0 && !ex.swapped;
    return {
      effort: "medium",
      text: `${header}
Tu es le DONNEUR D'INDICES. Tu restes muet : seule ta carte parle.

La cible (secrète) : « ${target} »
Sujets encore sur la table : ${quoted(subjects)}
Échanges de cette manche :
${describeExchanges(view, round)}

${partner} vient de poser la question : « ${ex.question} »
Ta main de réponses : ${quoted(view.myHand)}
${canSwap ? `\nTu peux aussi « changer_de_main » : défausser tes ${view.myHand.length} cartes et en piocher autant, puis répondre. Il reste ${view.swapsLeft} changement(s) de main pour toute la partie, à partager avec ${partner} : garde-les pour une main vraiment sans issue.` : ""}

Choisis la carte qui, lue comme réponse à « ${ex.question} », aidera le plus ${partner} à écarter un sujet qui n'est PAS la cible (ou à reconnaître la cible), sans risquer de l'orienter vers un mauvais sujet. Pense à la façon dont ${partner} va l'interpréter.`,
      schema: {
        type: "object",
        properties: {
          action: { type: "string", enum: canSwap ? ["repondre", "changer_de_main"] : ["repondre"] },
          carte: { type: "string", enum: view.myHand, description: "La carte jouée (ignorée si tu changes de main)." },
        },
        required: ["action", "carte"],
        additionalProperties: false,
      },
    };
  }

  // decision === "guess"
  const ex = round.exchanges.at(-1)!;
  const forced = mustCall(round);
  const stake = starsAtStake(round);
  return {
    effort: "medium",
    text: `${header}
Tu es le DEVINEUR. ${partner} connaît la cible et reste muet.

Sujets encore sur la table : ${quoted(subjects)}
Échanges de cette manche :
${describeExchanges(view, round)}

Dernière réponse : à « ${ex.question} », ${partner} a joué « ${ex.answer} ».
${
  forced
    ? `C'était le dernier échange : tu dois annoncer la cible parmi ${quoted(subjects)} (${stake} étoile si c'est juste).`
    : `Tu peux « ecarter » le sujet qui correspond le moins à cette réponse (si c'était la cible : 0 étoile, fin de la manche), ou « annoncer » la cible maintenant si tu en es assez sûr : ${stake} étoile(s) si c'est juste, 0 sinon. Si tu écartes, la manche continue (${stake - 1} étoile(s) au mieux ensuite).`
}

Explique brièvement ton raisonnement à voix haute pour ${partner}, puis décide.`,
    schema: {
      type: "object",
      properties: {
        pensee: { type: "string", description: "Pensée à voix haute, courte, en français." },
        action: { type: "string", enum: forced ? ["annoncer"] : ["ecarter", "annoncer"] },
        sujet: { type: "string", enum: subjects },
      },
      required: ["pensee", "action", "sujet"],
      additionalProperties: false,
    },
  };
}

/** Transforme la réponse JSON de Claude en action du jeu, en vérifiant qu'elle est jouable. */
export function parseMove(view: PlayerView, decision: AIDecision, raw: unknown): AIMove {
  const round = view.current!;
  const o = (raw ?? {}) as Record<string, unknown>;
  const str = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : "");

  if (decision === "ask") {
    const card = str("question");
    if (!view.myHand.includes(card)) throw new AIError(`Question inconnue : ${card}`);
    return { type: "play_question", card, note: str("pensee") };
  }
  if (decision === "answer") {
    if (str("action") === "changer_de_main" && view.swapsLeft > 0 && !round.exchanges.at(-1)?.swapped) {
      return { type: "swap_hand" };
    }
    const card = str("carte");
    if (!view.myHand.includes(card)) throw new AIError(`Carte inconnue : ${card}`);
    return { type: "play_answer", card };
  }
  const index = round.subjects.findIndex((s) => !s.eliminated && s.text === str("sujet"));
  if (index < 0) throw new AIError(`Sujet inconnu : ${str("sujet")}`);
  const call = str("action") === "annoncer" || mustCall(round);
  return { type: call ? "call" : "eliminate", index, note: str("pensee") };
}

// ---------------------------------------------------------------------------
// Joueurs

function supportsServerFallback(model: string) {
  return /^claude-(opus-5|fable-5|sonnet-5-5)/.test(model);
}

export class ClaudePlayer implements AIPlayer {
  private client: Anthropic;

  constructor(
    apiKey: string,
    private model: string = DEFAULT_MODEL,
    fetchImpl?: typeof fetch,
  ) {
    this.client = new Anthropic({ apiKey, timeout: 90_000, maxRetries: 2, ...(fetchImpl ? { fetch: fetchImpl } : {}) });
  }

  async decide(view: PlayerView, decision: AIDecision): Promise<AIMove> {
    const prompt = buildPrompt(view, decision);
    const response = await this.client.beta.messages.create({
      model: this.model,
      max_tokens: 16000,
      system: SYSTEM,
      messages: [{ role: "user", content: prompt.text }],
      output_config: { effort: prompt.effort, format: { type: "json_schema", schema: prompt.schema } },
      // En cas de refus par les filtres de sécurité, l'API rejoue la requête sur un autre modèle.
      ...(supportsServerFallback(this.model)
        ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
        : {}),
    });

    if (response.stop_reason === "refusal") throw new AIError("Claude a refusé de jouer ce coup.");
    if (response.stop_reason === "max_tokens") throw new AIError("Réponse de Claude incomplète.");
    const text = response.content.find((b) => b.type === "text");
    if (!text || text.type !== "text") throw new AIError("Réponse de Claude vide.");
    let parsed: unknown;
    try {
      parsed = JSON.parse(text.text);
    } catch {
      throw new AIError("Réponse de Claude illisible.");
    }
    return parseMove(view, decision, parsed);
  }
}

/** Partenaire de test pour le développement local, sans clé API : joue au hasard. */
export class FakePlayer implements AIPlayer {
  constructor(private delayMs = 900) {}

  async decide(view: PlayerView, decision: AIDecision): Promise<AIMove> {
    await new Promise((r) => setTimeout(r, this.delayMs));
    const round = view.current!;
    const pick = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
    const subjects = visibleSubjects(round);
    if (decision === "ask") {
      return parseMove(view, decision, { question: pick(view.myHand), pensee: "Voyons voir… (faux Claude de test)" });
    }
    if (decision === "answer") return parseMove(view, decision, { action: "repondre", carte: pick(view.myHand) });
    return parseMove(view, decision, {
      action: mustCall(round) ? "annoncer" : "ecarter",
      sujet: pick(subjects),
      pensee: "Hmm, je tente ma chance. (faux Claude de test)",
    });
  }
}
