import { describe, expect, it } from "vitest";
import {
  addPlayer,
  applyAction,
  createGame,
  DEFAULT_SETTINGS,
  defaultCards,
  endMessage,
  GameError,
  PRESETS,
  SETTINGS_LIMITS,
  starsAtStake,
  TOTAL_ROUNDS,
  viewFor,
} from "../src/shared/game";
import type { GameState, Settings } from "../src/shared/types";

// Les tests historiques portent sur le jeu d'origine : 4 sujets, 7 réponses, 3 questions, 1 changement.
const CLASSIC: Settings = PRESETS.doux;
const QUESTION_HAND_SIZE = CLASSIC.guesserHand;
const ANSWER_HAND_SIZE = CLASSIC.giverHand;

function seeded(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function newStartedGame(seed = 1, settings: Settings = CLASSIC) {
  const rng = seeded(seed);
  const g = createGame("BAKI", 0, rng);
  addPlayer(g, { id: "a", name: "Alice" });
  addPlayer(g, { id: "b", name: "Bob" });
  applyAction(g, "b", { type: "set_settings", settings }, rng);
  applyAction(g, "a", { type: "start" }, rng);
  return { g, rng };
}

const giver = (g: GameState) => g.current!.giverId;
const guesser = (g: GameState) => g.current!.guesserId;
const wrongIndex = (g: GameState) =>
  g.current!.subjects.findIndex((s, i) => !s.eliminated && i !== g.current!.targetIndex);

function ask(g: GameState, rng: () => number) {
  applyAction(g, guesser(g), { type: "play_question", card: g.hands[guesser(g)].questions[0] }, rng);
}
function answer(g: GameState, rng: () => number) {
  applyAction(g, giver(g), { type: "play_answer", card: g.hands[giver(g)].answers[0] }, rng);
}

describe("salon", () => {
  it("refuse un troisième joueur", () => {
    const g = createGame("BAKI", 0, seeded());
    expect(addPlayer(g, { id: "a", name: "A" })).toBe(true);
    expect(addPlayer(g, { id: "b", name: "B" })).toBe(true);
    expect(addPlayer(g, { id: "c", name: "C" })).toBe(false);
    expect(addPlayer(g, { id: "a", name: "A" })).toBe(true);
  });

  it("ne démarre pas seul", () => {
    const rng = seeded();
    const g = createGame("BAKI", 0, rng);
    addPlayer(g, { id: "a", name: "A" });
    expect(() => applyAction(g, "a", { type: "start" }, rng)).toThrow(GameError);
  });
});

describe("manche", () => {
  it("distribue 3 questions au devineur et 7 réponses au donneur", () => {
    const { g } = newStartedGame();
    expect(g.phase).toBe("awaiting_question");
    expect(g.hands[guesser(g)].questions).toHaveLength(QUESTION_HAND_SIZE);
    expect(g.hands[giver(g)].answers).toHaveLength(ANSWER_HAND_SIZE);
    expect(g.current!.subjects).toHaveLength(4);
  });

  it("annonce juste après la 1re réponse = 3 étoiles", () => {
    const { g, rng } = newStartedGame();
    ask(g, rng);
    answer(g, rng);
    applyAction(g, guesser(g), { type: "call", index: g.current!.targetIndex }, rng);
    expect(g.phase).toBe("round_end");
    expect(g.history[0].outcome).toMatchObject({ type: "correct", stars: 3 });
  });

  it("annonce juste après la 2e réponse = 2 étoiles, après la 3e = 1", () => {
    for (const [exchanges, stars] of [[2, 2], [3, 1]] as const) {
      const { g, rng } = newStartedGame(exchanges);
      for (let i = 0; i < exchanges - 1; i++) {
        ask(g, rng);
        answer(g, rng);
        applyAction(g, guesser(g), { type: "eliminate", index: wrongIndex(g) }, rng);
      }
      ask(g, rng);
      answer(g, rng);
      applyAction(g, guesser(g), { type: "call", index: g.current!.targetIndex }, rng);
      expect(g.history[0].outcome!.stars).toBe(stars);
    }
  });

  it("annonce fausse = 0 étoile", () => {
    const { g, rng } = newStartedGame();
    ask(g, rng);
    answer(g, rng);
    applyAction(g, guesser(g), { type: "call", index: wrongIndex(g) }, rng);
    expect(g.history[0].outcome).toMatchObject({ type: "wrong", stars: 0 });
  });

  it("éliminer la cible termine la manche avec 0 étoile", () => {
    const { g, rng } = newStartedGame();
    ask(g, rng);
    answer(g, rng);
    applyAction(g, guesser(g), { type: "eliminate", index: g.current!.targetIndex }, rng);
    expect(g.phase).toBe("round_end");
    expect(g.history[0].outcome).toMatchObject({ type: "eliminated_target", stars: 0 });
  });

  it("après la 3e réponse, il faut choisir entre les deux restants", () => {
    const { g, rng } = newStartedGame();
    for (let i = 0; i < 2; i++) {
      ask(g, rng);
      answer(g, rng);
      applyAction(g, guesser(g), { type: "eliminate", index: wrongIndex(g) }, rng);
    }
    ask(g, rng);
    answer(g, rng);
    expect(g.current!.subjects.filter((s) => !s.eliminated)).toHaveLength(2);
    expect(() => applyAction(g, guesser(g), { type: "eliminate", index: wrongIndex(g) }, rng)).toThrow(GameError);
  });

  it("refuse les actions hors tour", () => {
    const { g, rng } = newStartedGame();
    expect(() => applyAction(g, giver(g), { type: "play_question", card: "Couleur ?" }, rng)).toThrow(GameError);
    ask(g, rng);
    expect(() => applyAction(g, guesser(g), { type: "play_answer", card: "x" }, rng)).toThrow(GameError);
    expect(() => applyAction(g, giver(g), { type: "play_answer", card: "pas dans la main" }, rng)).toThrow(GameError);
  });

  it("les cartes jouées sont remplacées à la fin de l'échange", () => {
    const { g, rng } = newStartedGame();
    const q = g.hands[guesser(g)].questions[0];
    ask(g, rng);
    answer(g, rng);
    applyAction(g, guesser(g), { type: "eliminate", index: wrongIndex(g) }, rng);
    expect(g.hands[guesser(g)].questions).toHaveLength(QUESTION_HAND_SIZE);
    expect(g.hands[guesser(g)].questions).not.toContain(q);
    expect(g.hands[giver(g)].answers).toHaveLength(ANSWER_HAND_SIZE);
  });
});

describe("changement de main", () => {
  it("est gratuit (on répond quand même) et unique sur la partie", () => {
    const { g, rng } = newStartedGame();
    ask(g, rng);
    const before = g.hands[giver(g)].answers.slice();
    applyAction(g, giver(g), { type: "swap_hand" }, rng);
    const after = g.hands[giver(g)].answers;
    expect(after).toHaveLength(ANSWER_HAND_SIZE);
    expect(after.some((c) => before.includes(c))).toBe(false);
    expect(g.phase).toBe("awaiting_answer");
    expect(g.swapsLeft).toBe(0);
    answer(g, rng);
    expect(g.current!.exchanges[0]).toMatchObject({ swapped: true });
    expect(g.current!.exchanges[0].answer).not.toBeNull();
    applyAction(g, guesser(g), { type: "call", index: g.current!.targetIndex }, rng);
    applyAction(g, "a", { type: "next_round" }, rng);
    ask(g, rng);
    expect(() => applyAction(g, giver(g), { type: "swap_hand" }, rng)).toThrow(GameError);
  });
});

describe("partie", () => {
  function playGame(seed: number) {
    const { g, rng } = newStartedGame(seed);
    const givers: string[] = [];
    for (let r = 1; r <= TOTAL_ROUNDS; r++) {
      givers.push(giver(g));
      ask(g, rng);
      answer(g, rng);
      applyAction(g, guesser(g), { type: "call", index: g.current!.targetIndex }, rng);
      applyAction(g, "b", { type: "next_round" }, rng);
    }
    return { g, rng, givers };
  }

  it("6 manches, rôles inversés, sujets jamais répétés, 18 étoiles max", () => {
    const { g, givers } = playGame(7);
    expect(g.phase).toBe("game_end");
    expect(g.history).toHaveLength(TOTAL_ROUNDS);
    givers.forEach((id, i) => i > 0 && expect(id).not.toBe(givers[i - 1]));
    const subjects = g.history.flatMap((r) => r.subjects.map((s) => s.text));
    expect(new Set(subjects).size).toBe(subjects.length);
    expect(viewFor(g, "a").totalStars).toBe(18);
    expect(endMessage(18)).toBe("Vous partagez un cerveau");
  });

  it("défausse toutes les mains à la fin de la manche et en distribue de nouvelles", () => {
    const { g, rng } = newStartedGame(3);
    const g1 = giver(g);
    const g2 = guesser(g);
    ask(g, rng);
    answer(g, rng);
    const oldAnswers = g.hands[g1].answers.slice();
    const oldQuestions = g.hands[g2].questions.slice();
    applyAction(g, guesser(g), { type: "call", index: g.current!.targetIndex }, rng);
    expect(g.history[0].giverHandAtEnd).toEqual(oldAnswers);
    expect(g.hands[g1]).toEqual({ questions: [], answers: [] });
    expect(g.hands[g2]).toEqual({ questions: [], answers: [] });
    expect(g.decks.answerDiscard).toEqual(expect.arrayContaining(oldAnswers));
    expect(g.decks.questionDiscard).toEqual(expect.arrayContaining(oldQuestions));
    applyAction(g, "a", { type: "next_round" }, rng);
    expect(g.hands[g2].answers).toHaveLength(ANSWER_HAND_SIZE);
    expect(g.hands[g1].questions).toHaveLength(QUESTION_HAND_SIZE);
    expect(g.hands[g2].answers.some((c) => oldAnswers.includes(c))).toBe(false);
  });

  it("rejouer ramène au salon avec les mêmes joueurs et les mêmes réglages", () => {
    const { g, rng } = playGame(9);
    applyAction(g, "a", { type: "restart" }, rng);
    expect(g.phase).toBe("lobby");
    expect(g.history).toHaveLength(0);
    expect(g.players.map((p) => p.id)).toEqual(["a", "b"]);
    expect(g.settings).toEqual(CLASSIC);
    applyAction(g, "b", { type: "start" }, rng);
    expect(g.roundNumber).toBe(1);
  });
});

describe("informations privées", () => {
  it("le devineur ne voit ni la cible ni les réponses ; le donneur ne voit pas les questions", () => {
    const { g, rng } = newStartedGame();
    const vg = viewFor(g, guesser(g));
    const vd = viewFor(g, giver(g));
    expect(vg.current!.targetIndex).toBeNull();
    expect(vg.myHand).toEqual(g.hands[guesser(g)].questions);
    const serializedGuesser = JSON.stringify(vg);
    for (const a of g.hands[giver(g)].answers) expect(serializedGuesser).not.toContain(a);
    expect(vd.current!.targetIndex).toBe(g.current!.targetIndex);
    expect(vd.myHand).toEqual(g.hands[giver(g)].answers);
    const serializedGiver = JSON.stringify(vd);
    for (const q of g.hands[guesser(g)].questions) expect(serializedGiver).not.toContain(q);

    ask(g, rng);
    answer(g, rng);
    applyAction(g, guesser(g), { type: "call", index: 0 }, rng);
    const end = viewFor(g, g.history[0].guesserId);
    expect(end.current!.targetIndex).toBe(g.history[0].targetIndex);
    expect(end.current!.giverHandAtEnd).toHaveLength(ANSWER_HAND_SIZE - 1);
  });
});

describe("données", () => {
  it("aucune réponse n'est identique à un sujet, pas de doublons", () => {
    const answers = Object.values(defaultCards.answers).flat();
    expect(answers.filter((a) => defaultCards.subjects.includes(a))).toEqual([]);
    expect(new Set(answers).size).toBe(answers.length);
    expect(new Set(defaultCards.subjects).size).toBe(defaultCards.subjects.length);
    expect(new Set(defaultCards.questions).size).toBe(defaultCards.questions.length);
  });
});

describe("réglages", () => {
  it("par défaut : niveau Normal", () => {
    const g = createGame("BAKI", 0, seeded());
    expect(g.settings).toEqual(DEFAULT_SETTINGS);
    expect(viewFor(g, "x").settings).toEqual(DEFAULT_SETTINGS);
  });

  it("sont bornés, arrondis, et seulement modifiables au salon", () => {
    const rng = seeded();
    const g = createGame("BAKI", 0, rng);
    addPlayer(g, { id: "a", name: "A" });
    addPlayer(g, { id: "b", name: "B" });
    applyAction(g, "a", { type: "set_settings", settings: { subjects: 99, giverHand: 0, guesserHand: 2.6 } }, rng);
    expect(g.settings).toMatchObject({
      subjects: SETTINGS_LIMITS.subjects.max,
      giverHand: SETTINGS_LIMITS.giverHand.min,
      guesserHand: 3,
    });
    applyAction(g, "a", { type: "start" }, rng);
    expect(() => applyAction(g, "a", { type: "set_settings", settings: { subjects: 4 } }, rng)).toThrow(GameError);
  });

  it("6 sujets, 5 réponses, 2 questions : tailles respectées et choix forcé parmi 4", () => {
    const settings: Settings = { subjects: 6, giverHand: 5, guesserHand: 2, swaps: 0 };
    const { g, rng } = newStartedGame(4, settings);
    expect(g.current!.subjects).toHaveLength(6);
    expect(g.hands[giver(g)].answers).toHaveLength(5);
    expect(g.hands[guesser(g)].questions).toHaveLength(2);
    expect(g.swapsLeft).toBe(0);
    ask(g, rng);
    expect(() => applyAction(g, giver(g), { type: "swap_hand" }, rng)).toThrow(GameError);
    expect(starsAtStake(g.current!)).toBe(3);
    answer(g, rng);
    for (let i = 0; i < 2; i++) {
      applyAction(g, guesser(g), { type: "eliminate", index: wrongIndex(g) }, rng);
      ask(g, rng);
      answer(g, rng);
    }
    expect(starsAtStake(g.current!)).toBe(1);
    expect(g.current!.subjects.filter((s) => !s.eliminated)).toHaveLength(4);
    expect(() => applyAction(g, guesser(g), { type: "eliminate", index: wrongIndex(g) }, rng)).toThrow(GameError);
    applyAction(g, guesser(g), { type: "call", index: g.current!.targetIndex }, rng);
    expect(g.history[0].outcome!.stars).toBe(1);
  });

  it("annonce juste dès la 1re réponse avec 8 sujets = 3 étoiles", () => {
    const { g, rng } = newStartedGame(2, { ...DEFAULT_SETTINGS, subjects: 8 });
    ask(g, rng);
    answer(g, rng);
    applyAction(g, guesser(g), { type: "call", index: g.current!.targetIndex }, rng);
    expect(g.history[0].outcome!.stars).toBe(3);
  });

  it("plusieurs changements de main, partagés sur la partie", () => {
    const { g, rng } = newStartedGame(6, { ...CLASSIC, swaps: 2 });
    ask(g, rng);
    applyAction(g, giver(g), { type: "swap_hand" }, rng);
    expect(() => applyAction(g, giver(g), { type: "swap_hand" }, rng)).toThrow(GameError); // un seul par question
    answer(g, rng);
    applyAction(g, guesser(g), { type: "call", index: g.current!.targetIndex }, rng);
    applyAction(g, "a", { type: "next_round" }, rng);
    ask(g, rng);
    applyAction(g, giver(g), { type: "swap_hand" }, rng);
    expect(g.swapsLeft).toBe(0);
  });

  it("8 sujets × 6 manches : aucun sujet répété", () => {
    const { g, rng } = newStartedGame(11, { ...DEFAULT_SETTINGS, subjects: 8 });
    for (let r = 1; r <= TOTAL_ROUNDS; r++) {
      ask(g, rng);
      answer(g, rng);
      applyAction(g, guesser(g), { type: "call", index: g.current!.targetIndex }, rng);
      applyAction(g, "a", { type: "next_round" }, rng);
    }
    const subjects = g.history.flatMap((r) => r.subjects.map((s) => s.text));
    expect(subjects).toHaveLength(48);
    expect(new Set(subjects).size).toBe(48);
  });
});
