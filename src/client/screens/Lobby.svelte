<script lang="ts">
  import type { PlayerView, Settings } from "../../shared/types";
  import SettingsPanel from "../components/SettingsPanel.svelte";

  let {
    view,
    onstart,
    onsettings,
  }: { view: PlayerView; onstart: () => void; onsettings: (patch: Partial<Settings>) => void } = $props();

  let copied = $state(false);
  const link = $derived(`${location.origin}/${view.code}`);
  const partner = $derived(view.players.find((p) => p.id !== view.meId));

  async function share() {
    const data = { title: "Si c'était…", text: `Rejoins-moi sur Si c'était… (code ${view.code})`, url: link };
    if (navigator.share) {
      try {
        await navigator.share(data);
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      prompt("Copie ce lien :", link);
    }
  }
</script>

<main class="lobby">
  {#if view.vsClaude}
    <h1>Partie avec Claude</h1>
    <p class="muted">6 manches, les rôles s'inversent à chaque fois.</p>
  {:else}
    <p class="label">Code de la partie</p>
    <p class="code" aria-label={view.code.split("").join(" ")}>
      {#each view.code.split("") as letter}<span>{letter}</span>{/each}
    </p>
    <button class="btn" onclick={share}>{copied ? "Lien copié ✓" : "Partager le lien"}</button>
  {/if}

  <ul class="players">
    {#each view.players as p (p.id)}
      <li>
        <span class="dot" class:on={p.connected}></span>
        {p.name}{p.id === view.meId ? " (toi)" : ""}
      </li>
    {/each}
  </ul>

  {#if !partner}
    <p class="waiting">En attente de ton/ta partenaire…</p>
  {:else if !view.vsClaude}
    <p class="muted">Tout le monde est là. 6 manches, les rôles s'inversent à chaque fois.</p>
  {/if}

  <SettingsPanel settings={view.settings} onchange={onsettings} />

  <button class="btn btn-primary btn-block start" disabled={!partner} onclick={onstart}>Commencer</button>
</main>

<style>
  .lobby {
    max-width: 440px;
    margin: 0 auto;
    padding: max(32px, 6vh) 20px 40px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 18px;
    text-align: center;
  }
  h1 {
    font-size: 30px;
    font-style: italic;
    font-weight: 500;
  }
  .label {
    margin: 0;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.15em;
    font-size: 14px;
    font-weight: 700;
  }
  .code {
    display: flex;
    gap: 10px;
    margin: 0;
  }
  .code span {
    display: grid;
    place-items: center;
    width: 64px;
    height: 80px;
    border-radius: 14px;
    background: var(--surface);
    border: 2px solid var(--subject-border);
    box-shadow: var(--shadow);
    font-family: var(--serif);
    font-size: 42px;
    font-weight: 600;
  }
  .players {
    list-style: none;
    padding: 0;
    margin: 12px 0 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-size: 19px;
    font-family: var(--serif);
  }
  .dot {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    margin-right: 6px;
    background: var(--line);
  }
  .dot.on {
    background: var(--success);
  }
  .waiting {
    font-style: italic;
    color: var(--muted);
    animation: breathe 2s ease-in-out infinite;
  }
  .start {
    margin-top: 8px;
  }
  @keyframes breathe {
    50% {
      opacity: 0.45;
    }
  }
</style>
