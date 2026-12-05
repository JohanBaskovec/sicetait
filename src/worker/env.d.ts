// Secrets et variables non déclarés dans wrangler.jsonc.
interface Env {
  /** Clé API Anthropic (secret : `wrangler secret put ANTHROPIC_API_KEY`). */
  ANTHROPIC_API_KEY?: string;
  /** "1" en développement local pour jouer contre un faux Claude sans clé API. */
  FAKE_CLAUDE?: string;
}
