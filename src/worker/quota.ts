import { DurableObject } from "cloudflare:workers";

/**
 * Compteur global d'appels à Claude par jour (une seule instance).
 * Protège la clé API : le lien du jeu est public.
 */
export class ClaudeQuota extends DurableObject<Env> {
  async take(limit: number): Promise<boolean> {
    const day = new Date().toISOString().slice(0, 10);
    const key = `calls:${day}`;
    const used = (await this.ctx.storage.get<number>(key)) ?? 0;
    if (used >= limit) return false;
    await this.ctx.storage.put(key, used + 1);
    if (used === 0) {
      // Nettoie les jours précédents.
      const old = await this.ctx.storage.list({ prefix: "calls:" });
      await this.ctx.storage.delete([...old.keys()].filter((k) => k !== key));
    }
    return true;
  }
}
