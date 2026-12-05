<script lang="ts">
  import { getName, setName } from "../lib/session";

  let { code, onready }: { code: string; onready: (name: string) => void } = $props();
  let name = $state(getName());

  function submit(e: SubmitEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setName(name);
    onready(name.trim());
  }
</script>

<main class="wrap">
  <h1>Si c'était…</h1>
  <p class="muted">On t'invite à rejoindre la partie <strong>{code}</strong>.</p>
  <form onsubmit={submit}>
    <label for="jn">Ton prénom</label>
    <!-- svelte-ignore a11y_autofocus -->
    <input id="jn" class="field" bind:value={name} maxlength="24" autocomplete="given-name" autofocus />
    <button class="btn btn-primary btn-block" disabled={!name.trim()}>Rejoindre</button>
  </form>
</main>

<style>
  .wrap {
    max-width: 420px;
    margin: 0 auto;
    padding: 14vh 20px 32px;
    text-align: center;
  }
  h1 {
    font-style: italic;
    font-weight: 500;
    font-size: 44px;
  }
  form {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-top: 24px;
    text-align: left;
  }
  label {
    font-weight: 600;
  }
</style>
