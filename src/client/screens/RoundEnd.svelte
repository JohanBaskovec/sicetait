<script lang="ts">
  import type { PlayerView } from "../../shared/types";
  import AnswerCard from "../components/AnswerCard.svelte";
  import Exchanges from "../components/Exchanges.svelte";
  import Stars from "../components/Stars.svelte";
  import SubjectCard from "../components/SubjectCard.svelte";
  import { slideCard } from "../lib/motion";

  let { view, onnext }: { view: PlayerView; onnext: () => void } = $props();

  const round = $derived(view.current!);
  const outcome = $derived(round.outcome!);
  const target = $derived(round.subjects[round.targetIndex!]);
  const name = (id: string) => view.players.find((p) => p.id === id)?.name ?? "";
  const giverName = $derived(name(round.giverId));
  const guesserName = $derived(name(round.guesserId));
  const last = $derived(round.number >= view.totalRounds);

  const title = $derived.by(() => {
    if (outcome.type === "correct") return outcome.stars === 3 ? "Quelle intuition !" : "Trouvé !";
    if (outcome.type === "wrong") return "Pas cette fois…";
    return "Oups, la cible est partie";
  });

  const detail = $derived.by(() => {
    const picked = round.subjects[outcome.index].text;
    if (outcome.type === "correct") return `${guesserName} a reconnu ${target.text}.`;
    if (outcome.type === "wrong") return `${guesserName} a annoncé ${picked}, mais c'était ${target.text}.`;
    return `${guesserName} a écarté ${target.text}… qui était la cible.`;
  });
</script>

<main class="end">
  <p class="kicker">Manche {round.number} sur {view.totalRounds}</p>
  <h1 in:slideCard>{title}</h1>
  <p class="big-stars" in:slideCard={{ delay: 120 }}><Stars count={outcome.stars} /></p>
  <p class="detail">{detail}</p>

  <div class="target" in:slideCard={{ delay: 200 }}>
    <p class="label">La cible</p>
    <SubjectCard text={target.text} highlight={outcome.type === "correct" ? "correct" : null} />
  </div>

  <section>
    <h2>Les échanges</h2>
    <Exchanges {round} {giverName} {guesserName} />
  </section>

  {#if round.giverHandAtEnd?.length}
    <section>
      <h2>Ce que {giverName} avait encore en main</h2>
      <div class="hand">
        {#each round.giverHandAtEnd as card, i (card)}
          <div in:slideCard={{ delay: 250 + i * 50 }}>
            <AnswerCard text={card} size="sm" />
          </div>
        {/each}
      </div>
    </section>
  {/if}

  <p class="total">Total : <span class="stars">★ {view.totalStars}</span> <span class="muted">/ {view.maxStars}</span></p>

  <button class="btn btn-primary btn-block" onclick={onnext}>
    {last ? "Voir le résultat" : "Manche suivante"}
  </button>
  {#if !last}
    <p class="muted small">Les rôles s'inversent : {guesserName} donnera les indices.</p>
  {/if}
</main>

<style>
  .end {
    max-width: 520px;
    margin: 0 auto;
    padding: max(32px, 6vh) 20px 40px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    text-align: center;
  }
  .kicker {
    margin: 0;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.15em;
    font-size: 14px;
    font-weight: 700;
  }
  h1 {
    font-size: 34px;
    font-style: italic;
    font-weight: 500;
  }
  .big-stars {
    margin: 0;
    font-size: 40px;
  }
  .detail {
    margin: 0;
    font-family: var(--serif);
    font-size: 19px;
  }
  .target {
    width: min(240px, 70%);
    margin: 4px auto 0;
  }
  .label {
    margin: 0 0 6px;
    font-size: 14px;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.1em;
  }
  section {
    text-align: left;
    padding: 16px;
    border-radius: 18px;
    background: var(--surface);
    box-shadow: var(--shadow);
  }
  h2 {
    font-size: 19px;
    margin-bottom: 12px;
  }
  .hand {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .total {
    margin: 4px 0 0;
    font-size: 18px;
  }
  .small {
    margin: 0;
    font-size: 15px;
  }
</style>
