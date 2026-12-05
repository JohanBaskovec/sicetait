<script lang="ts">
  import { getName, setName } from "../lib/session";
  import { router } from "../lib/router.svelte";

  let { onrules, oncreated }: { onrules: () => void; oncreated: (name: string) => void } = $props();

  let name = $state(getName());
  let code = $state("");
  let busy = $state(false);
  let error = $state<string | null>(null);

  let claudeAvailable = $state(false);
  fetch("/api/config")
    .then((r) => r.json() as Promise<{ claude: boolean }>)
    .then((c) => (claudeAvailable = c.claude))
    .catch(() => {});

  const nameOk = $derived(name.trim().length > 0);
  const codeOk = $derived(/^[A-Za-z]{4}$/.test(code.trim()));

  async function create(withClaude = false) {
    if (!nameOk || busy) return;
    busy = true;
    error = null;
    setName(name);
    try {
      const res = await fetch(withClaude ? "/api/rooms?claude=1" : "/api/rooms", { method: "POST" });
      if (!res.ok) throw new Error();
      const { code } = (await res.json()) as { code: string };
      oncreated(name.trim());
      router.go(`/${code}`);
    } catch {
      error = "Impossible de créer la partie. Vérifie ta connexion.";
    } finally {
      busy = false;
    }
  }

  async function join(e: SubmitEvent) {
    e.preventDefault();
    if (!nameOk || !codeOk || busy) return;
    busy = true;
    error = null;
    setName(name);
    const c = code.trim().toUpperCase();
    try {
      const res = await fetch(`/api/rooms/${c}/info`);
      const info = (await res.json()) as { exists: boolean };
      if (!info.exists) {
        error = `Aucune partie avec le code ${c}.`;
        return;
      }
      oncreated(name.trim());
      router.go(`/${c}`);
    } catch {
      error = "Impossible de rejoindre. Vérifie ta connexion.";
    } finally {
      busy = false;
    }
  }
</script>

<main class="home">
  <header>
    <p class="kicker">un jeu à deux</p>
    <h1>Si c'était…</h1>
    <p class="tagline">Quelques sujets, quelques cartes,<br />et l'envie de se comprendre.</p>
  </header>

  <section class="panel">
    <label for="name">Ton prénom</label>
    <input
      id="name"
      class="field"
      bind:value={name}
      maxlength="24"
      autocomplete="given-name"
      placeholder="ex. Camille"
    />

    <button class="btn btn-primary btn-block" onclick={() => create()} disabled={!nameOk || busy}>Créer une partie</button>
    {#if claudeAvailable}
      <button class="btn btn-block claude" onclick={() => create(true)} disabled={!nameOk || busy}>
        <span aria-hidden="true">✦</span> Jouer avec Claude
      </button>
    {/if}

    <div class="or"><span>ou</span></div>

    <form onsubmit={join}>
      <label for="code">Code de la partie</label>
      <div class="join">
        <input
          id="code"
          class="field code"
          bind:value={code}
          maxlength="4"
          autocapitalize="characters"
          autocomplete="off"
          spellcheck="false"
          placeholder="LUNO"
        />
        <button class="btn" type="submit" disabled={!nameOk || !codeOk || busy}>Rejoindre</button>
      </div>
    </form>

    {#if error}<p class="error" role="alert">{error}</p>{/if}
    {#if !nameOk}<p class="hint muted">Indique ton prénom pour jouer.</p>{/if}
  </section>

  <button class="btn btn-ghost" onclick={onrules}>Lire les règles</button>
</main>

<style>
  .home {
    max-width: 440px;
    margin: 0 auto;
    padding: max(9vh, 40px) 20px 32px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 28px;
  }
  header {
    text-align: center;
  }
  .kicker {
    margin: 0;
    color: var(--accent);
    letter-spacing: 0.18em;
    text-transform: uppercase;
    font-size: 14px;
    font-weight: 700;
  }
  h1 {
    font-size: clamp(44px, 13vw, 60px);
    font-style: italic;
    font-weight: 500;
    margin: 0.1em 0 0.2em;
  }
  .tagline {
    margin: 0;
    font-family: var(--serif);
    font-size: 19px;
    color: var(--muted);
  }
  .panel {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 22px 18px;
    border-radius: 22px;
    background: var(--surface);
    box-shadow: var(--shadow);
  }
  label {
    font-weight: 600;
    font-size: 16px;
  }
  .or {
    display: flex;
    align-items: center;
    gap: 12px;
    color: var(--muted);
    font-size: 15px;
    margin: 4px 0;
  }
  .or::before,
  .or::after {
    content: "";
    flex: 1;
    height: 1px;
    background: var(--line);
  }
  form {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .join {
    display: flex;
    gap: 10px;
  }
  .code {
    flex: 1;
    min-width: 0;
    text-transform: uppercase;
    letter-spacing: 0.3em;
    font-weight: 700;
    text-align: center;
  }
  .claude {
    border-color: var(--answer-edge);
  }
  .claude span {
    color: var(--answer-edge);
  }
  .error {
    margin: 0;
    color: var(--danger);
    font-size: 16px;
  }
  .hint {
    margin: 0;
    font-size: 15px;
    text-align: center;
  }
</style>
