import { fly, type FlyParams } from "svelte/transition";

export const reducedMotion = (): boolean =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Transition « carte qui glisse », désactivée si l'utilisateur préfère moins d'animations. */
export function slideCard(node: Element, params: FlyParams = {}) {
  return fly(node, { y: 36, duration: 420, opacity: 0, ...params, ...(reducedMotion() ? { duration: 0 } : {}) });
}
