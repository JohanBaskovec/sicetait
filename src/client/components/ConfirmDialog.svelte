<script lang="ts">
  import { fade, scale } from "svelte/transition";
  import { reducedMotion } from "../lib/motion";

  interface Props {
    title: string;
    message?: string;
    confirmLabel: string;
    danger?: boolean;
    /** Deuxième action possible (ex. « Écarter » à côté de « C'est lui ! »). */
    secondary?: { label: string; onclick: () => void };
    onconfirm: () => void;
    oncancel: () => void;
  }
  let { title, message, confirmLabel, danger = false, secondary, onconfirm, oncancel }: Props = $props();
  const d = reducedMotion() ? 0 : 180;
</script>

<svelte:window onkeydown={(e) => e.key === "Escape" && oncancel()} />

<div class="backdrop" transition:fade={{ duration: d }} onclick={oncancel} role="presentation"></div>
<div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" transition:scale={{ start: 0.94, duration: d }}>
  <h2 id="confirm-title">{title}</h2>
  {#if message}<p class="muted">{message}</p>{/if}
  <div class="row" class:stack={!!secondary}>
    <button class="btn" onclick={oncancel}>Annuler</button>
    {#if secondary}<button class="btn" onclick={secondary.onclick}>{secondary.label}</button>{/if}
    <!-- svelte-ignore a11y_autofocus -->
    <button class="btn btn-primary" class:danger onclick={onconfirm} autofocus>{confirmLabel}</button>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(20, 12, 8, 0.45);
    z-index: 50;
  }
  .dialog {
    position: fixed;
    left: 50%;
    top: 50%;
    translate: -50% -50%;
    width: min(92vw, 380px);
    padding: 1.4em 1.2em 1.1em;
    border-radius: 20px;
    background: var(--surface);
    box-shadow: var(--shadow-lift);
    z-index: 51;
    text-align: center;
  }
  h2 {
    font-size: 22px;
  }
  p {
    margin: 0.5em 0 0;
  }
  .row {
    display: flex;
    gap: 10px;
    margin-top: 1.2em;
  }
  .row .btn {
    flex: 1;
  }
  .row.stack {
    flex-direction: column-reverse;
  }
  .danger {
    background: var(--danger);
    border-color: var(--danger);
    color: #fff;
  }
</style>
