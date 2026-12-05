<script lang="ts">
  import { onDestroy } from "svelte";
  import { fade } from "svelte/transition";
  import { GameConnection } from "../lib/connection.svelte";
  import { getPlayerId } from "../lib/session";
  import GameEnd from "./GameEnd.svelte";
  import Lobby from "./Lobby.svelte";
  import Round from "./Round.svelte";
  import RoundEnd from "./RoundEnd.svelte";

  let { code, name, onhome }: { code: string; name: string; onhome: () => void } = $props();

  // Le composant est recréé (bloc #key) si le code change : capturer la valeur initiale est voulu.
  // svelte-ignore state_referenced_locally
  const conn = new GameConnection(code, getPlayerId(), name);
  onDestroy(() => conn.close());

  const view = $derived(conn.view);
  const partner = $derived(view?.players.find((p) => p.id !== view.meId));
</script>

{#if conn.fatal}
  <main class="center">
    <h1>Hmm…</h1>
    <p>{conn.fatal}</p>
    <button class="btn btn-primary" onclick={onhome}>Retour à l'accueil</button>
  </main>
{:else if !view}
  <main class="center"><p class="muted breathe">Connexion…</p></main>
{:else if view.phase === "lobby"}
  <Lobby
    {view}
    onstart={() => conn.send({ type: "start" })}
    onsettings={(patch) => conn.send({ type: "set_settings", settings: patch })}
  />
{:else if view.phase === "round_end"}
  {#key view.roundNumber}
    <RoundEnd {view} onnext={() => conn.send({ type: "next_round" })} />
  {/key}
{:else if view.phase === "game_end"}
  <GameEnd {view} onreplay={() => conn.send({ type: "restart" })} {onhome} />
{:else}
  {#key view.roundNumber}
    <Round {view} send={(a) => conn.send(a)} />
  {/key}
{/if}

{#if view && !conn.fatal && (conn.status !== "open" || (partner && !partner.connected && view.phase !== "lobby"))}
  <div class="banner" transition:fade={{ duration: 200 }} role="status">
    {conn.status !== "open" ? "Reconnexion…" : `${partner?.name} s'est déconnecté·e, la partie l'attend.`}
  </div>
{/if}

{#if conn.error}
  <div class="toast" transition:fade={{ duration: 200 }} role="alert">{conn.error}</div>
{/if}

<style>
  .center {
    min-height: 80dvh;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 20px;
    text-align: center;
  }
  h1 {
    font-style: italic;
    font-weight: 500;
  }
  .breathe {
    animation: breathe 1.6s ease-in-out infinite;
  }
  @keyframes breathe {
    50% {
      opacity: 0.4;
    }
  }
  .banner,
  .toast {
    position: fixed;
    left: 50%;
    translate: -50% 0;
    max-width: calc(100vw - 32px);
    padding: 0.5em 1.1em;
    border-radius: 999px;
    font-size: 15px;
    box-shadow: var(--shadow-lift);
    z-index: 60;
    text-align: center;
  }
  .banner {
    top: max(56px, calc(env(safe-area-inset-top) + 48px));
    background: var(--surface);
    border: 1.5px solid var(--line);
  }
  .toast {
    bottom: 40%;
    background: var(--text);
    color: var(--bg);
  }
</style>
