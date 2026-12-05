// Règles du jeu : fonctions pures, sans réseau. Le serveur est la seule source de vérité.
import cards from "../data/cards.fr.json";
import type {
  ClientAction,
  Decks,
  GameState,
  Hands,
  Player,
  PlayerView,
  Round,
  RoundView,
  Settings,
} from "./types";

export const TOTAL_ROUNDS = 6;
/** Échanges par manche. Étoiles : 3 si l'annonce juste suit la 1re réponse, 2 la 2e, 1 la 3e. */
export const MAX_EXCHANGES = 3;
export const MAX_STARS = TOTAL_ROUNDS * MAX_EXCHANGES;

/** Bornes des réglages. Au moins 4 sujets : il en reste 2 ou plus au choix forcé. */
export const SETTINGS_LIMITS: Record<keyof Settings, { min: number; max: number }> = {
  subjects: { min: MAX_EXCHANGES + 1, max: 8 },
  giverHand: { min: 2, max: 10 },
  guesserHand: { min: 1, max: 5 },
  swaps: { min: 0, max: 5 },
};

export const PRESETS: Record<"doux" | "normal" | "difficile", Settings> = {
  doux: { subjects: 4, giverHand: 7, guesserHand: 3, swaps: 1 },
  normal: { subjects: 5, giverHand: 6, guesserHand: 3, swaps: 1 },
  difficile: { subjects: 6, giverHand: 5, guesserHand: 2, swaps: 0 },
};

export const DEFAULT_SETTINGS: Settings = PRESETS.normal;
/** Réglages des parties créées avant l'arrivée des réglages. */
const LEGACY_SETTINGS: Settings = PRESETS.doux;
export const MAX_NAME_LENGTH = 24;
export const MAX_NOTE_LENGTH = 280;
export const CLAUDE_ID = "claude";
export const CLAUDE_NAME = "Claude";

export type Rng = () => number;

export interface CardData {
  subjects: string[];
  questions: string[];
  answers: Record<string, string[]>;
}

export const defaultCards: CardData = cards;

export class GameError extends Error {}

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function freshDecks(data: CardData, rng: Rng): Decks {
  return {
    subjects: shuffle(data.subjects, rng),
    questions: shuffle(data.questions, rng),
    questionDiscard: [],
    answers: shuffle(Object.values(data.answers).flat(), rng),
    answerDiscard: [],
  };
}

export function createGame(code: string, now: number, rng: Rng, data: CardData = defaultCards): GameState {
  return {
    code,
    createdAt: now,
    players: [],
    phase: "lobby",
    roundNumber: 0,
    swapsLeft: DEFAULT_SETTINGS.swaps,
    settings: { ...DEFAULT_SETTINGS },
    firstGiverId: null,
    current: null,
    history: [],
    hands: {},
    decks: freshDecks(data, rng),
  };
}

export function settingsOf(state: GameState): Settings {
  return state.settings ?? LEGACY_SETTINGS;
}

/** Fusionne des réglages partiels en les gardant dans les bornes. */
export function clampSettings(base: Settings, patch: Partial<Settings>): Settings {
  const out = { ...base };
  for (const key of Object.keys(SETTINGS_LIMITS) as (keyof Settings)[]) {
    const v = patch[key];
    if (typeof v !== "number" || !Number.isFinite(v)) continue;
    const { min, max } = SETTINGS_LIMITS[key];
    out[key] = Math.min(max, Math.max(min, Math.round(v)));
  }
  return out;
}

export function cleanName(name: string): string {
  const n = name.replace(/\s+/g, " ").trim().slice(0, MAX_NAME_LENGTH);
  return n || "Joueur";
}

/** Ajoute un joueur (ou le retrouve). Renvoie false si la partie est complète. */
export function addPlayer(state: GameState, player: Player): boolean {
  const existing = state.players.find((p) => p.id === player.id);
  if (existing) return true;
  if (state.players.length >= 2) return false;
  state.players.push({ id: player.id, name: player.ai ? player.name : cleanName(player.name), ...(player.ai ? { ai: true } : {}) });
  return true;
}

/** Crée une partie où Claude est déjà assis à la table. */
export function createClaudeGame(code: string, now: number, rng: Rng, data: CardData = defaultCards): GameState {
  const g = createGame(code, now, rng, data);
  g.vsClaude = true;
  addPlayer(g, { id: CLAUDE_ID, name: CLAUDE_NAME, ai: true });
  return g;
}

function addNote(ex: { notes?: string[] }, note: string | undefined) {
  const n = note?.replace(/\s+/g, " ").trim().slice(0, MAX_NOTE_LENGTH);
  if (n) (ex.notes ??= []).push(n);
}

export type AIDecision = "ask" | "answer" | "guess";

/** La décision que Claude doit prendre maintenant, s'il y en a une. */
export function pendingAI(state: GameState): AIDecision | null {
  const r = state.current;
  if (!state.vsClaude || !r || state.aiError) return null;
  if (state.phase === "awaiting_question" && r.guesserId === CLAUDE_ID) return "ask";
  if (state.phase === "awaiting_answer" && r.giverId === CLAUDE_ID) return "answer";
  if (state.phase === "awaiting_guess" && r.guesserId === CLAUDE_ID) return "guess";
  return null;
}

// ---------------------------------------------------------------------------
// Pioches

function drawFrom(pile: string[], discard: string[], rng: Rng): string | undefined {
  if (pile.length === 0 && discard.length > 0) {
    pile.push(...shuffle(discard, rng));
    discard.length = 0;
  }
  return pile.pop();
}

function fillHand(hand: string[], size: number, pile: string[], discard: string[], rng: Rng) {
  while (hand.length < size) {
    const card = drawFrom(pile, discard, rng);
    if (card === undefined) break;
    hand.push(card);
  }
}

function handsOf(state: GameState, playerId: string): Hands {
  return (state.hands[playerId] ??= { questions: [], answers: [] });
}

function refillHands(state: GameState, round: Round, rng: Rng) {
  const d = state.decks;
  const s = settingsOf(state);
  fillHand(handsOf(state, round.guesserId).questions, s.guesserHand, d.questions, d.questionDiscard, rng);
  fillHand(handsOf(state, round.giverId).answers, s.giverHand, d.answers, d.answerDiscard, rng);
}

function drawSubjects(state: GameState, data: CardData, rng: Rng): string[] {
  const out: string[] = [];
  const count = Math.min(settingsOf(state).subjects, data.subjects.length);
  while (out.length < count) {
    if (state.decks.subjects.length === 0) {
      // Plus assez de sujets neufs : on remélange (des sujets déjà vus peuvent revenir).
      state.decks.subjects = shuffle(
        data.subjects.filter((s) => !out.includes(s)),
        rng,
      );
    }
    out.push(state.decks.subjects.pop()!);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Manches

function startRound(state: GameState, number: number, rng: Rng, data: CardData) {
  const [a, b] = state.players;
  const first = state.firstGiverId!;
  const second = first === a.id ? b.id : a.id;
  const giverId = number % 2 === 1 ? first : second;
  const guesserId = giverId === first ? second : first;
  const subjects = drawSubjects(state, data, rng);
  const round: Round = {
    number,
    giverId,
    guesserId,
    subjects: subjects.map((text) => ({ text, eliminated: false })),
    targetIndex: Math.floor(rng() * subjects.length),
    exchanges: [],
  };
  state.roundNumber = number;
  state.current = round;
  refillHands(state, round, rng);
  state.phase = "awaiting_question";
}

export function visibleCount(round: Round | RoundView): number {
  return round.subjects.filter((s) => !s.eliminated).length;
}

/** Numéro (1..MAX_EXCHANGES) de l'échange en cours ou du prochain échange. */
export function currentExchange(round: Round | RoundView): number {
  const last = round.exchanges.at(-1);
  const n = last && !last.action ? round.exchanges.length : round.exchanges.length + 1;
  return Math.min(n, MAX_EXCHANGES);
}

/** Étoiles gagnées si l'annonce de l'échange en cours est juste : 3, 2 puis 1. */
export function starsAtStake(round: Round | RoundView): number {
  return MAX_EXCHANGES + 1 - currentExchange(round);
}

/** Après la dernière réponse, le devineur ne peut plus qu'annoncer. */
export function mustCall(round: Round | RoundView): boolean {
  return round.exchanges.length >= MAX_EXCHANGES;
}

export function roleOf(state: GameState, playerId: string) {
  const r = state.current;
  if (!r) return null;
  if (r.giverId === playerId) return "giver" as const;
  if (r.guesserId === playerId) return "guesser" as const;
  return null;
}

export function totalStars(state: GameState): number {
  return state.history.reduce((sum, r) => sum + (r.outcome?.stars ?? 0), 0);
}

function endRound(state: GameState, round: Round) {
  round.giverHandAtEnd = handsOf(state, round.giverId).answers.slice();
  // Toutes les mains partent à la défausse : chacun reçoit une main neuve à la manche suivante.
  for (const hands of Object.values(state.hands)) {
    state.decks.questionDiscard.push(...hands.questions.splice(0));
    state.decks.answerDiscard.push(...hands.answers.splice(0));
  }
  state.history.push(round);
  state.phase = "round_end";
}

function removeCard(hand: string[], card: string): boolean {
  const i = hand.indexOf(card);
  if (i < 0) return false;
  hand.splice(i, 1);
  return true;
}

/**
 * Applique une action d'un joueur. Lève GameError si l'action n'est pas permise.
 */
export function applyAction(
  state: GameState,
  playerId: string,
  action: ClientAction,
  rng: Rng,
  data: CardData = defaultCards,
): void {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) throw new GameError("Tu ne fais pas partie de cette partie.");

  if (action.type === "rename") {
    if (!player.ai) player.name = cleanName(action.name);
    return;
  }

  if (action.type === "retry_ai") {
    state.aiError = null;
    return;
  }

  const round = state.current;
  const role = roleOf(state, playerId);
  const d = state.decks;

  switch (action.type) {
    case "start": {
      if (state.phase !== "lobby") throw new GameError("La partie a déjà commencé.");
      if (state.players.length < 2) throw new GameError("Il faut être deux pour commencer.");
      state.swapsLeft = settingsOf(state).swaps;
      state.firstGiverId = state.players[Math.floor(rng() * 2)].id;
      startRound(state, 1, rng, data);
      return;
    }

    case "set_settings": {
      if (state.phase !== "lobby") throw new GameError("Les réglages se changent avant de commencer.");
      state.settings = clampSettings(settingsOf(state), action.settings ?? {});
      return;
    }

    case "play_question": {
      if (state.phase !== "awaiting_question" || !round) throw new GameError("Ce n'est pas le moment de poser une question.");
      if (role !== "guesser") throw new GameError("C'est au devineur de poser une question.");
      if (!removeCard(handsOf(state, playerId).questions, action.card)) throw new GameError("Cette carte n'est pas dans ta main.");
      d.questionDiscard.push(action.card);
      const exchange: Round["exchanges"][number] = { question: action.card, answer: null, swapped: false };
      addNote(exchange, action.note);
      round.exchanges.push(exchange);
      state.phase = "awaiting_answer";
      return;
    }

    case "swap_hand": {
      if (state.phase !== "awaiting_answer" || !round) throw new GameError("Ce n'est pas le moment de changer de main.");
      if (role !== "giver") throw new GameError("Seul le donneur peut changer de main.");
      if (state.swapsLeft <= 0) throw new GameError("Le changement de main a déjà été utilisé.");
      const ex = round.exchanges[round.exchanges.length - 1];
      if (ex.swapped) throw new GameError("Tu as déjà changé de main pour cette question.");
      const hand = handsOf(state, playerId).answers;
      const old = hand.splice(0, hand.length);
      // On pioche d'abord, puis on défausse : la nouvelle main ne contient pas les anciennes cartes.
      fillHand(hand, settingsOf(state).giverHand, d.answers, d.answerDiscard, rng);
      d.answerDiscard.push(...old);
      state.swapsLeft -= 1;
      ex.swapped = true;
      return;
    }

    case "play_answer": {
      if (state.phase !== "awaiting_answer" || !round) throw new GameError("Ce n'est pas le moment de répondre.");
      if (role !== "giver") throw new GameError("C'est au donneur de répondre.");
      if (!removeCard(handsOf(state, playerId).answers, action.card)) throw new GameError("Cette carte n'est pas dans ta main.");
      d.answerDiscard.push(action.card);
      round.exchanges[round.exchanges.length - 1].answer = action.card;
      state.phase = "awaiting_guess";
      return;
    }

    case "eliminate":
    case "call": {
      if (state.phase !== "awaiting_guess" || !round) throw new GameError("Ce n'est pas le moment de deviner.");
      if (role !== "guesser") throw new GameError("C'est au devineur de choisir.");
      const subject = round.subjects[action.index];
      if (!subject || subject.eliminated) throw new GameError("Ce sujet n'est plus sur la table.");
      const ex = round.exchanges[round.exchanges.length - 1];
      if (action.type === "eliminate" && mustCall(round)) {
        throw new GameError("Dernier échange : choisis la cible parmi les deux sujets restants.");
      }
      addNote(ex, action.note);

      if (action.type === "eliminate") {
        ex.action = { type: "eliminate", index: action.index };
        subject.eliminated = true;
        if (action.index === round.targetIndex) {
          round.outcome = { type: "eliminated_target", stars: 0, index: action.index };
          endRound(state, round);
        } else {
          refillHands(state, round, rng);
          state.phase = "awaiting_question";
        }
        return;
      }

      const stake = starsAtStake(round); // avant d'enregistrer l'annonce, qui clôt l'échange
      ex.action = { type: "call", index: action.index };
      const correct = action.index === round.targetIndex;
      round.outcome = {
        type: correct ? "correct" : "wrong",
        stars: correct ? stake : 0,
        index: action.index,
      };
      endRound(state, round);
      return;
    }

    case "next_round": {
      if (state.phase !== "round_end") throw new GameError("La manche n'est pas terminée.");
      if (state.roundNumber >= TOTAL_ROUNDS) {
        state.phase = "game_end";
        state.current = null;
      } else {
        startRound(state, state.roundNumber + 1, rng, data);
      }
      return;
    }

    case "restart": {
      if (state.phase !== "game_end") throw new GameError("La partie n'est pas terminée.");
      // Retour au salon, mêmes joueurs et mêmes réglages (modifiables avant de relancer).
      const { players, vsClaude } = state;
      const settings = settingsOf(state);
      Object.assign(state, createGame(state.code, Date.now(), rng, data));
      state.players = players;
      state.vsClaude = vsClaude;
      state.settings = { ...settings };
      return;
    }

    default:
      throw new GameError("Action inconnue.");
  }
}

// ---------------------------------------------------------------------------
// Vue filtrée : chaque joueur ne reçoit que ce qu'il a le droit de voir.

function roundView(round: Round, viewerId: string, finished: boolean): RoundView {
  const revealTarget = finished || round.giverId === viewerId;
  return {
    number: round.number,
    giverId: round.giverId,
    guesserId: round.guesserId,
    subjects: round.subjects.map((s) => ({ ...s })),
    targetIndex: revealTarget ? round.targetIndex : null,
    exchanges: round.exchanges.map((e) => ({ ...e, action: e.action && { ...e.action }, notes: e.notes?.slice() })),
    outcome: round.outcome ? { ...round.outcome } : null,
    giverHandAtEnd: finished && round.giverHandAtEnd ? round.giverHandAtEnd.slice() : null,
  };
}

export function viewFor(state: GameState, viewerId: string, connected: Set<string> = new Set()): PlayerView {
  const round = state.current;
  const role = roleOf(state, viewerId);
  const finished = state.phase === "round_end";
  const hands = state.hands[viewerId];
  let myHand: string[] = [];
  if (round && hands && !finished) {
    myHand = role === "giver" ? hands.answers.slice() : role === "guesser" ? hands.questions.slice() : [];
  }
  return {
    code: state.code,
    meId: viewerId,
    players: state.players.map((p) => ({ ...p, connected: p.ai || connected.has(p.id) })),
    phase: state.phase,
    roundNumber: state.roundNumber,
    totalRounds: TOTAL_ROUNDS,
    swapsLeft: state.swapsLeft,
    totalStars: totalStars(state),
    maxStars: MAX_STARS,
    myRole: state.phase === "game_end" ? null : role,
    myHand,
    current: round ? roundView(round, viewerId, finished) : null,
    history: state.history.map((r) => roundView(r, viewerId, true)),
    settings: { ...settingsOf(state) },
    vsClaude: !!state.vsClaude,
    aiTurn: pendingAI(state) !== null,
    aiError: state.aiError ?? null,
  };
}

export function endMessage(stars: number): string {
  if (stars <= 4) return "Vous vous cherchez encore";
  if (stars <= 8) return "Belle complicité";
  if (stars <= 12) return "Vous vous comprenez à demi-mot";
  if (stars <= 15) return "Télépathie naissante";
  return "Vous partagez un cerveau";
}
