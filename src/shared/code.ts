// Codes de partie : 4 lettres consonne-voyelle-consonne-voyelle, faciles à dire (ex. LUNO, BAKI).
const CONSONANTS = "BDFGJKLMNPRSTVZ";
const VOWELS = "AEIOU";

export function randomCode(rng: () => number = Math.random): string {
  const pick = (s: string) => s[Math.floor(rng() * s.length)];
  return pick(CONSONANTS) + pick(VOWELS) + pick(CONSONANTS) + pick(VOWELS);
}

export function isValidCode(code: string): boolean {
  return /^[A-Z]{4}$/.test(code);
}
