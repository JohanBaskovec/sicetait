// Types partagés entre le serveur (Durable Object) et le client.

export type Phase =
  | "lobby"
  | "awaiting_question"
  | "awaiting_answer"
  | "awaiting_guess"
  | "round_end"
  | "game_end";

export type Role = "giver" | "guesser";

export interface Player {
  id: string;
  name: string;
  /** Joueur tenu par Claude. */
  ai?: boolean;
}

export interface Subject {
  text: string;
  eliminated: boolean;
}

export interface GuessAction {
  type: "eliminate" | "call";
  index: number;
}

export interface Exchange {
  question: string;
  answer: string | null;
  /** Le donneur a utilisé le changement de main gratuit avant de répondre. */
  swapped: boolean;
  action?: GuessAction;
  /** Ce que le devineur pense à voix haute (écrit), dans les parties avec Claude. */
  notes?: string[];
}

export type OutcomeType = "correct" | "wrong" | "eliminated_target";

export interface Outcome {
  type: OutcomeType;
  stars: number;
  /** Sujet annoncé ou éliminé qui a mis fin à la manche. */
  index: number;
}

export interface Round {
  number: number;
  giverId: string;
  guesserId: string;
  subjects: Subject[];
  targetIndex: number;
  exchanges: Exchange[];
  outcome?: Outcome;
  /** Cartes que le donneur avait encore en main à la fin de la manche. */
  giverHandAtEnd?: string[];
}

export interface Hands {
  questions: string[];
  answers: string[];
}

export interface Decks {
  subjects: string[];
  questions: string[];
  questionDiscard: string[];
  answers: string[];
  answerDiscard: string[];
}

/** Réglages de la partie, choisis au salon. */
export interface Settings {
  /** Sujets sur la table à chaque manche. */
  subjects: number;
  /** Cartes réponse dans la main du donneur. */
  giverHand: number;
  /** Cartes question dans la main du devineur. */
  guesserHand: number;
  /** Changements de main pour toute la partie (à partager entre les deux joueurs). */
  swaps: number;
}

export interface GameState {
  code: string;
  createdAt: number;
  players: Player[];
  phase: Phase;
  /** 0 au salon, puis 1..TOTAL_ROUNDS. */
  roundNumber: number;
  swapsLeft: number;
  firstGiverId: string | null;
  current: Round | null;
  /** Manches terminées (la manche courante y est ajoutée à sa fin). */
  history: Round[];
  hands: Record<string, Hands>;
  decks: Decks;
  /** Absent dans les parties créées avant les réglages : valeurs par défaut. */
  settings?: Settings;
  /** Partie contre Claude. */
  vsClaude?: boolean;
  /** Dernière erreur de Claude (affichée avec un bouton « Réessayer »). */
  aiError?: string | null;
}

// ---------------------------------------------------------------------------
// Messages

export type ClientAction =
  | { type: "start" }
  | { type: "set_settings"; settings: Partial<Settings> }
  | { type: "play_question"; card: string; note?: string }
  | { type: "play_answer"; card: string }
  | { type: "swap_hand" }
  | { type: "eliminate"; index: number; note?: string }
  | { type: "call"; index: number; note?: string }
  | { type: "retry_ai" }
  | { type: "next_round" }
  | { type: "restart" }
  | { type: "rename"; name: string };

export interface RoundView {
  number: number;
  giverId: string;
  guesserId: string;
  subjects: Subject[];
  /** null tant que la cible est secrète pour ce joueur. */
  targetIndex: number | null;
  exchanges: Exchange[];
  outcome: Outcome | null;
  giverHandAtEnd: string[] | null;
}

export interface PlayerView {
  code: string;
  meId: string;
  players: (Player & { connected: boolean })[];
  phase: Phase;
  roundNumber: number;
  totalRounds: number;
  swapsLeft: number;
  totalStars: number;
  maxStars: number;
  myRole: Role | null;
  /** Main du joueur dans son rôle actuel (réponses pour le donneur, questions pour le devineur). */
  myHand: string[];
  current: RoundView | null;
  history: RoundView[];
  settings: Settings;
  vsClaude: boolean;
  /** Claude doit jouer maintenant. */
  aiTurn: boolean;
  aiError: string | null;
}

export type ServerMessage =
  | { type: "state"; view: PlayerView }
  | { type: "error"; message: string; fatal?: boolean };
