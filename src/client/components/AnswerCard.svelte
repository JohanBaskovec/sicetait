<script lang="ts">
  interface Props {
    text: string;
    size?: "sm" | "md" | "lg";
    selected?: boolean;
    onclick?: () => void;
    disabled?: boolean;
  }
  let { text, size = "md", selected = false, onclick, disabled = false }: Props = $props();
</script>

{#if onclick}
  <button class="a {size}" class:selected {disabled} onclick={onclick} aria-pressed={selected}>
    <span class="orn" aria-hidden="true">❦</span>
    <span class="text">{text}</span>
  </button>
{:else}
  <div class="a {size}">
    <span class="orn" aria-hidden="true">❦</span>
    <span class="text">{text}</span>
  </div>
{/if}

<style>
  .a {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.25em;
    flex: none;
    border: none;
    border-radius: 12px;
    color: var(--answer-text);
    background:
      radial-gradient(120% 90% at 30% 10%, rgba(255, 255, 255, 0.55), transparent 60%),
      linear-gradient(170deg, var(--answer-bg), var(--answer-bg-2));
    box-shadow: var(--shadow);
    font-family: var(--serif);
    font-style: italic;
    text-align: center;
    line-height: 1.2;
    transition:
      transform 0.2s ease,
      box-shadow 0.2s ease;
  }
  .a::after {
    content: "";
    position: absolute;
    inset: 5px;
    border: 1px solid var(--answer-edge);
    border-radius: 8px;
    opacity: 0.6;
    pointer-events: none;
  }
  .orn {
    font-style: normal;
    color: var(--answer-edge);
    font-size: 0.9em;
    line-height: 1;
  }
  .md {
    width: 116px;
    min-height: 150px;
    padding: 0.9em 0.6em;
    font-size: 18px;
  }
  .lg {
    width: 150px;
    min-height: 180px;
    padding: 1em 0.8em;
    font-size: 21px;
  }
  .sm {
    white-space: nowrap;
    flex: none;
    flex-direction: row;
    min-height: 44px;
    padding: 0.45em 0.9em;
    font-size: 17px;
  }
  .sm .orn {
    font-size: 0.8em;
  }
  button.a:active:not(:disabled) {
    transform: scale(0.97);
  }
  .selected {
    transform: translateY(-10px) rotate(-1deg);
    box-shadow:
      0 0 0 3px var(--accent),
      var(--shadow-lift);
  }
  button.a:disabled {
    opacity: 0.6;
  }
</style>
