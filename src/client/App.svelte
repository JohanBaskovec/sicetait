<script lang="ts">
  import { router } from "./lib/router.svelte";
  import { getName } from "./lib/session";
  import Game from "./screens/Game.svelte";
  import Home from "./screens/Home.svelte";
  import JoinName from "./screens/JoinName.svelte";
  import Rules from "./screens/Rules.svelte";

  let showRules = $state(false);
  let name = $state(getName());

  // Toute URL inconnue renvoie à l'accueil.
  $effect(() => {
    if (router.path !== "/" && !router.code) router.go("/", true);
  });
</script>

{#if router.code}
  {#if name}
    {#key router.code}
      <Game code={router.code} {name} onhome={() => router.go("/")} />
    {/key}
  {:else}
    <JoinName code={router.code} onready={(n) => (name = n)} />
  {/if}
  <button class="rules-fab" onclick={() => (showRules = true)} aria-label="Règles du jeu">?</button>
{:else}
  <Home
    onrules={() => (showRules = true)}
    oncreated={(n) => (name = n)}
  />
{/if}

{#if showRules}
  <Rules onclose={() => (showRules = false)} />
{/if}

<style>
  .rules-fab {
    position: fixed;
    right: 10px;
    top: max(8px, env(safe-area-inset-top));
    width: 44px;
    height: 44px;
    border-radius: 50%;
    border: 1.5px solid var(--line);
    background: var(--surface);
    color: var(--muted);
    font-family: var(--serif);
    font-size: 22px;
    font-weight: 600;
    box-shadow: var(--shadow);
    z-index: 30;
  }
</style>
