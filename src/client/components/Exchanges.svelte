<script lang="ts">
  import type { RoundView } from "../../shared/types";
  import { slideCard } from "../lib/motion";
  import AnswerCard from "./AnswerCard.svelte";
  import QuestionCard from "./QuestionCard.svelte";

  let {
    round,
    giverName,
    guesserName = "",
    meIsGiver = false,
  }: { round: RoundView; giverName: string; guesserName?: string; meIsGiver?: boolean } = $props();
  const who = $derived(meIsGiver ? "Tu" : giverName);
</script>

{#if round.exchanges.length}
  <ol class="thread">
    {#each round.exchanges as ex, i (i)}
      <li class="ex" in:slideCard>
        <span class="num" aria-hidden="true">{i + 1}</span>
        <div class="pair">
          <QuestionCard text={ex.question} size="sm" />
          <span class="arrow" aria-hidden="true">→</span>
          {#if ex.answer}
            <div in:slideCard={{ y: 0, x: 24, delay: 80 }}>
              <AnswerCard text={ex.answer} size="sm" />
            </div>
          {:else}
            <span class="waiting">
              {ex.swapped
                ? `${who} ${meIsGiver ? "as" : "a"} changé de main…`
                : `${who} ${meIsGiver ? "choisis" : "choisit"}…`}
            </span>
          {/if}
        </div>
        {#each ex.notes ?? [] as note, j (j)}
          <blockquote class="bubble" in:slideCard={{ y: 8 }}>
            <p>{note}</p>
            {#if guesserName}<cite>— {guesserName}</cite>{/if}
          </blockquote>
        {/each}
        {#if ex.swapped && ex.answer}
          <p class="note">↻ main changée avant de répondre</p>
        {/if}
        {#if ex.action}
          <p class="note">
            {ex.action.type === "eliminate" ? "✕ écarté :" : "☞ annoncé :"}
            <strong>{round.subjects[ex.action.index].text}</strong>
          </p>
        {/if}
      </li>
    {/each}
  </ol>
{/if}

<style>
  .thread {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .ex {
    position: relative;
    padding-left: 30px;
  }
  .num {
    position: absolute;
    left: 0;
    top: 10px;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: var(--line);
    color: var(--muted);
    font-size: 13px;
    font-weight: 700;
    display: grid;
    place-items: center;
  }
  .pair {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }
  .arrow {
    color: var(--muted);
  }
  .waiting {
    color: var(--muted);
    font-style: italic;
    animation: breathe 1.8s ease-in-out infinite;
  }
  .bubble {
    position: relative;
    margin: 10px 0 0;
    padding: 8px 12px;
    max-width: 92%;
    border-radius: 4px 14px 14px 14px;
    background: var(--surface);
    border: 1.5px solid var(--line);
    font-family: var(--serif);
    font-style: italic;
    font-size: 16px;
  }
  .bubble p {
    margin: 0;
  }
  .bubble cite {
    display: block;
    margin-top: 2px;
    font-family: var(--sans);
    font-style: normal;
    font-size: 13px;
    color: var(--muted);
  }
  .note {
    margin: 6px 0 0;
    font-size: 15px;
    color: var(--muted);
  }
  .note strong {
    color: var(--text);
    font-family: var(--serif);
  }
  @keyframes breathe {
    50% {
      opacity: 0.45;
    }
  }
</style>
