<script lang="ts">
  interface Props {
    text: string;
    size?: "sm" | "md";
    selected?: boolean;
    onclick?: () => void;
    disabled?: boolean;
  }
  let { text, size = "md", selected = false, onclick, disabled = false }: Props = $props();
</script>

{#if onclick}
  <button class="q {size}" class:selected {disabled} onclick={onclick} aria-pressed={selected}>
    <span class="mark" aria-hidden="true">?</span>
    <span class="text">{text}</span>
  </button>
{:else}
  <div class="q {size}">
    <span class="mark" aria-hidden="true">?</span>
    <span class="text">{text}</span>
  </div>
{/if}

<style>
  .q {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.15em;
    border: none;
    border-radius: 12px;
    color: var(--question-text);
    background:
      repeating-linear-gradient(135deg, rgba(255, 255, 255, 0.04) 0 6px, transparent 6px 12px),
      linear-gradient(160deg, var(--question-bg), var(--question-bg-2));
    box-shadow: var(--shadow);
    font-family: var(--sans);
    font-weight: 700;
    text-align: center;
    transition:
      transform 0.2s ease,
      box-shadow 0.2s ease;
  }
  .q::after {
    content: "";
    position: absolute;
    inset: 5px;
    border: 1px solid rgba(255, 255, 255, 0.22);
    border-radius: 8px;
    pointer-events: none;
  }
  .md {
    width: 100%;
    min-height: 96px;
    padding: 0.8em 0.4em;
    font-size: 18px;
  }
  .sm {
    white-space: nowrap;
    flex: none;
    padding: 0.45em 0.8em;
    font-size: 16px;
    flex-direction: row;
    min-height: 44px;
  }
  .mark {
    font-family: var(--serif);
    font-size: 1.4em;
    line-height: 1;
    opacity: 0.45;
  }
  .sm .mark {
    display: none;
  }
  button.q:active:not(:disabled) {
    transform: scale(0.97);
  }
  .selected {
    transform: translateY(-8px);
    box-shadow:
      0 0 0 3px var(--accent),
      var(--shadow-lift);
  }
  button.q:disabled {
    opacity: 0.6;
  }
</style>
