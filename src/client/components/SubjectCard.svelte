<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    text: string;
    eliminated?: boolean;
    target?: boolean;
    highlight?: "correct" | "wrong" | null;
    children?: Snippet;
  }
  let { text, eliminated = false, target = false, highlight = null, children }: Props = $props();
</script>

<div class="subject" class:eliminated class:target class:correct={highlight === "correct"} class:wrong={highlight === "wrong"}>
  <div class="inner">
    <div class="face front">
      {#if target}<span class="badge">Cible</span>{/if}
      <span class="text">{text}</span>
      {#if children}<div class="actions">{@render children()}</div>{/if}
    </div>
    <div class="face back" aria-hidden={!eliminated}>
      <span class="text">{text}</span>
      <span class="gone">écarté</span>
    </div>
  </div>
</div>

<style>
  .subject {
    perspective: 900px;
    min-height: 112px;
  }
  .inner {
    position: relative;
    height: 100%;
    min-height: inherit;
    transform-style: preserve-3d;
    transition: transform 0.6s cubic-bezier(0.3, 0.7, 0.3, 1);
  }
  .eliminated .inner {
    transform: rotateY(180deg);
  }
  .face {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.5em;
    padding: 0.7em 0.5em;
    border-radius: var(--radius);
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
    text-align: center;
  }
  .front {
    position: relative;
    min-height: inherit;
    height: 100%;
    background: var(--subject-bg);
    color: var(--subject-text);
    border: 2px solid var(--subject-border);
    box-shadow: var(--shadow);
  }
  .front::before {
    content: "";
    position: absolute;
    inset: 4px;
    border: 1px dashed var(--subject-border);
    border-radius: 10px;
    opacity: 0.5;
    pointer-events: none;
  }
  .text {
    font-family: var(--serif);
    font-weight: 600;
    font-size: 20px;
    line-height: 1.15;
  }
  .back {
    transform: rotateY(180deg);
    background: transparent;
    border: 2px dashed var(--line);
    color: var(--muted);
  }
  .back .text {
    font-size: 17px;
    font-weight: 400;
    text-decoration: line-through;
    opacity: 0.7;
  }
  .gone {
    font-size: 14px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }
  .target .front {
    border-color: var(--accent);
    box-shadow:
      0 0 0 3px var(--accent-soft),
      var(--shadow);
  }
  .badge {
    position: absolute;
    top: -11px;
    left: 50%;
    transform: translateX(-50%);
    padding: 0.05em 0.7em;
    border-radius: 999px;
    background: var(--accent);
    color: var(--accent-text);
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .correct .front {
    border-color: var(--success);
    box-shadow:
      0 0 0 3px color-mix(in srgb, var(--success) 35%, transparent),
      var(--shadow);
  }
  .wrong .front {
    border-color: var(--danger);
  }
  .actions {
    display: flex;
    gap: 6px;
    width: 100%;
    position: relative;
    z-index: 1;
  }
  .actions :global(button) {
    flex: 1;
  }
</style>
