<script lang="ts">
  import { endMessage } from "../../shared/game";
  import type { PlayerView } from "../../shared/types";
  import Stars from "../components/Stars.svelte";
  import { slideCard } from "../lib/motion";

  let { view, onreplay, onhome }: { view: PlayerView; onreplay: () => void; onhome: () => void } = $props();
  const name = (id: string) => view.players.find((p) => p.id === id)?.name ?? "";
</script>

<main class="final">
  <p class="kicker">Fin de la partie</p>
  <p class="score" in:slideCard>
    <span class="stars">★ {view.totalStars}</span><span class="muted"> / {view.maxStars}</span>
  </p>
  <h1 in:slideCard={{ delay: 150 }}>{endMessage(view.totalStars)}</h1>

  <ol class="rounds">
    {#each view.history as r, i (r.number)}
      <li in:slideCard={{ delay: 250 + i * 60 }}>
        <span class="n">{r.number}</span>
        <span class="who">
          <span class="t">{r.subjects[r.targetIndex!].text}</span>
          <span class="muted small">{name(r.giverId)} → {name(r.guesserId)}</span>
        </span>
        <Stars count={r.outcome?.stars ?? 0} />
      </li>
    {/each}
  </ol>

  <button class="btn btn-primary btn-block" onclick={onreplay}>Rejouer</button>
  <button class="btn btn-ghost" onclick={onhome}>Retour à l'accueil</button>
</main>

<style>
  .final {
    max-width: 480px;
    margin: 0 auto;
    padding: max(40px, 8vh) 20px 40px;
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
  .score {
    margin: 0;
    font-family: var(--serif);
    font-size: 56px;
  }
  h1 {
    font-size: 30px;
    font-style: italic;
    font-weight: 500;
  }
  .rounds {
    list-style: none;
    margin: 12px 0;
    padding: 8px 16px;
    border-radius: 18px;
    background: var(--surface);
    box-shadow: var(--shadow);
    text-align: left;
  }
  .rounds li {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 0;
    border-bottom: 1px solid var(--line);
  }
  .rounds li:last-child {
    border-bottom: none;
  }
  .n {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: var(--line);
    display: grid;
    place-items: center;
    font-size: 14px;
    font-weight: 700;
    color: var(--muted);
    flex: none;
  }
  .who {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .t {
    font-family: var(--serif);
    font-weight: 600;
  }
  .small {
    font-size: 14px;
  }
</style>
