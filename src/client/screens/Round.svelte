<script lang="ts">
  import { mustCall, starsAtStake } from "../../shared/game";
  import type { ClientAction, PlayerView } from "../../shared/types";
  import AnswerCard from "../components/AnswerCard.svelte";
  import ConfirmDialog from "../components/ConfirmDialog.svelte";
  import Exchanges from "../components/Exchanges.svelte";
  import QuestionCard from "../components/QuestionCard.svelte";
  import Stars from "../components/Stars.svelte";
  import SubjectCard from "../components/SubjectCard.svelte";
  import { reducedMotion, slideCard } from "../lib/motion";
  import { tick } from "svelte";

  let { view, send }: { view: PlayerView; send: (a: ClientAction) => void } = $props();

  const round = $derived(view.current!);
  const isGiver = $derived(view.myRole === "giver");
  const giverName = $derived(view.players.find((p) => p.id === round.giverId)?.name ?? "");
  const guesserName = $derived(view.players.find((p) => p.id === round.guesserId)?.name ?? "");
  const stake = $derived(starsAtStake(round));
  const forced = $derived(mustCall(round));
  const lastExchange = $derived(round.exchanges.at(-1));

  const partnerName = $derived(isGiver ? guesserName : giverName);
  const claudeThinking = $derived(view.aiTurn && !view.aiError);

  let selected = $state<string | null>(null);
  let confirm = $state<{ type: "eliminate" | "call"; index: number } | null>(null);
  let confirmSwap = $state(false);
  /** Au-delà de 4 sujets, grille compacte : on touche un sujet pour choisir l'action. */
  const compactSubjects = $derived(round.subjects.length > 4);
  let choose = $state<number | null>(null);
  const canGuess = $derived(!isGiver && view.phase === "awaiting_guess");

  // Désélectionne une carte qui n'est plus en main (après un coup ou un changement de main).
  $effect(() => {
    if (selected && !view.myHand.includes(selected)) selected = null;
  });

  const prompt = $derived.by(() => {
    if (isGiver) {
      switch (view.phase) {
        case "awaiting_question":
          return `${guesserName} choisit une question…`;
        case "awaiting_answer":
          return `« ${lastExchange?.question} » : choisis la carte qui aide à écarter un mauvais sujet.`;
        case "awaiting_guess":
          return `${guesserName} réfléchit…`;
      }
    } else {
      switch (view.phase) {
        case "awaiting_question":
          return "Joue une question.";
        case "awaiting_answer":
          return `En attente de la réponse de ${giverName}…`;
        case "awaiting_guess":
          if (forced) return "Dernier choix : lequel est la cible ?";
          return compactSubjects ? "Touche un sujet pour l'écarter, ou annonce la cible." : "Élimine un sujet, ou annonce la cible.";
      }
    }
    return "";
  });

  const myTurn = $derived(
    (isGiver && view.phase === "awaiting_answer") ||
      (!isGiver && (view.phase === "awaiting_question" || view.phase === "awaiting_guess")),
  );

  // La main se fait discrète quand ce n'est pas au joueur de jouer une carte.
  const handActive = $derived(isGiver ? view.phase === "awaiting_answer" : view.phase === "awaiting_question");

  let threadEl = $state<HTMLElement>();
  let footerHeight = $state(0);

  // Garde le dernier échange visible au-dessus de la main.
  $effect(() => {
    void round.exchanges.length;
    void lastExchange?.answer;
    void view.phase;
    tick().then(() => {
      const last = threadEl?.querySelector<HTMLElement>(".ex:last-child");
      if (!last) return;
      last.style.scrollMarginBottom = `${footerHeight + 12}px`;
      last.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
    });
  });

  function playSelected() {
    if (!selected) return;
    send(
      isGiver
        ? { type: "play_answer", card: selected }
        : { type: "play_question", card: selected },
    );
    selected = null;
  }

  /** Action choisie dans la boîte de choix (grille compacte). */
  function decide(type: "eliminate" | "call") {
    const index = choose;
    choose = null;
    if (index === null) return;
    confirm = { type, index };
    doConfirm();
  }

  function doConfirm() {
    if (confirm) send({ type: confirm.type, index: confirm.index });
    confirm = null;
  }
</script>

<main class="round">
  <header class="top">
    <span>Manche <strong>{round.number}</strong>/{view.totalRounds}</span>
    <span class="role" class:giver={isGiver}>{isGiver ? "Tu fais deviner" : "Tu devines"}</span>
    <span class="stars">★ {view.totalStars}</span>
  </header>

  <section class="subjects" class:compact={compactSubjects} aria-label="Sujets">
    {#each round.subjects as s, i (s.text)}
      {#if compactSubjects && canGuess && !s.eliminated}
        <button class="pick" onclick={() => (choose = i)} aria-label="Choisir {s.text}">
          <SubjectCard text={s.text} />
        </button>
      {:else}
        <SubjectCard text={s.text} eliminated={s.eliminated} target={round.targetIndex === i}>
          {#if !compactSubjects && canGuess && !s.eliminated}
            {#if !forced}
              <button class="act" onclick={() => (confirm = { type: "eliminate", index: i })}>Éliminer</button>
            {/if}
            <button class="act call" onclick={() => (confirm = { type: "call", index: i })}>C'est lui !</button>
          {/if}
        </SubjectCard>
      {/if}
    {/each}
  </section>

  <div class="status" class:mine={myTurn} aria-live="polite">
    <p class:thinking={claudeThinking}>{claudeThinking ? "✦ " : ""}{prompt}</p>
    {#if view.phase !== "awaiting_question" || round.exchanges.length > 0}
      <p class="stake">En jeu : <Stars count={stake} /></p>
    {:else}
      <p class="stake">Échange {round.exchanges.length + 1} sur 3</p>
    {/if}
  </div>

  {#if view.aiError}
    <div class="ai-error" role="alert">
      <p>{view.aiError}</p>
      <button class="btn" onclick={() => send({ type: "retry_ai" })}>Réessayer</button>
    </div>
  {/if}

  <section class="thread" bind:this={threadEl}>
    <Exchanges {round} {giverName} meIsGiver={isGiver} />
  </section>

  <footer class="hand-area" class:giver={isGiver} class:compact={!handActive} bind:clientHeight={footerHeight}>
    {#if view.partnerHand.length}
      <section class="partner-hand" aria-label="Main de {partnerName}, face visible">
        <h2>Main de {partnerName}</h2>
        <div class="cards">
          {#each view.partnerHand as card (card)}
            <div in:slideCard={{ y: -16 }}>
              {#if isGiver}
                <QuestionCard text={card} size="sm" />
              {:else}
                <AnswerCard text={card} size="sm" />
              {/if}
            </div>
          {/each}
        </div>
      </section>
    {/if}
    {#if isGiver}
      <div class="hand answers" aria-label="Ta main de réponses">
        {#each view.myHand as card (card)}
          <div in:slideCard={{ y: 30 }}>
            {#if handActive}
              <AnswerCard text={card} selected={selected === card} onclick={() => (selected = selected === card ? null : card)} />
            {:else}
              <AnswerCard text={card} size="sm" />
            {/if}
          </div>
        {/each}
      </div>
      {#if view.phase === "awaiting_answer"}
        <div class="row">
          {#if view.settings.swaps > 0}
            <button
              class="btn"
              disabled={view.swapsLeft <= 0 || lastExchange?.swapped}
              onclick={() => (confirmSwap = true)}
              title="Changements de main restants pour la partie"
            >
              ↻ Changer de main ({view.swapsLeft})
            </button>
          {/if}
          <button class="btn btn-primary grow" disabled={!selected} onclick={playSelected}>Jouer</button>
        </div>
      {/if}
      <p class="reminder">🤫 Pas un mot, pas un geste.</p>
    {:else}
      <div class="hand questions" aria-label="Ta main de questions">
        {#each view.myHand as card (card)}
          <div in:slideCard={{ y: 30 }}>
            {#if handActive}
              <QuestionCard text={card} selected={selected === card} onclick={() => (selected = selected === card ? null : card)} />
            {:else}
              <QuestionCard text={card} size="sm" />
            {/if}
          </div>
        {/each}
      </div>
      {#if view.phase === "awaiting_question"}
        <button class="btn btn-primary btn-block" disabled={!selected} onclick={playSelected}>Poser cette question</button>
      {/if}
      <p class="reminder">🤫 Pas un mot, pas un geste.</p>
    {/if}
  </footer>
</main>

{#if confirm}
  {@const subject = round.subjects[confirm.index].text}
  <ConfirmDialog
    title={confirm.type === "call" ? `C'est ${subject} ?` : `Écarter ${subject} ?`}
    message={confirm.type === "call"
      ? `Si c'est juste : ${stake} étoile${stake > 1 ? "s" : ""}. Sinon, la manche s'arrête.`
      : "Si c'était la cible, la manche s'arrête."}
    confirmLabel={confirm.type === "call" ? "C'est lui !" : "Écarter"}
    onconfirm={doConfirm}
    oncancel={() => (confirm = null)}
  />
{/if}

{#if choose !== null}
  {@const subject = round.subjects[choose]?.text ?? ""}
  <ConfirmDialog
    title={subject}
    message={forced
      ? `Dernier choix : ${stake} étoile si c'est la cible.`
      : `C'est la cible ? ${stake} étoile${stake > 1 ? "s" : ""} si c'est juste. Ou écarte-le (si c'était la cible, la manche s'arrête).`}
    confirmLabel="C'est lui !"
    secondary={forced ? undefined : { label: "Écarter", onclick: () => decide("eliminate") }}
    onconfirm={() => decide("call")}
    oncancel={() => (choose = null)}
  />
{/if}

{#if confirmSwap}
  <ConfirmDialog
    title="Changer de main ?"
    message={`Tu défausses tes ${view.myHand.length} cartes et en pioches autant de nouvelles, puis tu réponds normalement. Il en restera ${view.swapsLeft - 1} pour toute la partie (à vous deux).`}
    confirmLabel="Changer"
    onconfirm={() => {
      send({ type: "swap_hand" });
      confirmSwap = false;
    }}
    oncancel={() => (confirmSwap = false)}
  />
{/if}

<style>
  .round {
    max-width: 640px;
    margin: 0 auto;
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
  }
  .top {
    white-space: nowrap;
    position: sticky;
    top: 0;
    z-index: 5;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: max(10px, env(safe-area-inset-top)) 62px 10px 16px;
    min-height: 60px;
    background: color-mix(in srgb, var(--bg) 88%, transparent);
    backdrop-filter: blur(8px);
    font-size: 16px;
  }
  .role {
    padding: 0.15em 0.8em;
    border-radius: 999px;
    background: var(--question-bg);
    color: var(--question-text);
    font-size: 14px;
    font-weight: 600;
    white-space: nowrap;
  }
  .role.giver {
    background: var(--answer-edge);
    color: #fffaf0;
  }
  .subjects {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    padding: 12px 16px 4px;
  }
  .subjects.compact {
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }
  .subjects.compact :global(.subject) {
    min-height: 74px;
  }
  .subjects.compact :global(.subject .face) {
    padding: 0.5em 0.3em;
  }
  .subjects.compact :global(.subject .text) {
    font-size: 16px;
  }
  .subjects.compact :global(.subject .gone) {
    font-size: 12px;
  }
  .pick {
    display: block;
    padding: 0;
    border: none;
    background: none;
    text-align: inherit;
    border-radius: var(--radius);
    transition: transform 0.15s ease;
  }
  .pick:active {
    transform: scale(0.97);
  }
  .pick :global(.front) {
    border-color: var(--accent);
    box-shadow:
      0 0 0 3px var(--accent-soft),
      var(--shadow);
  }
  .act {
    min-height: 44px;
    padding: 0 6px;
    border-radius: 10px;
    border: 1.5px solid var(--line);
    background: var(--bg);
    font-size: 15px;
    font-weight: 600;
  }
  .act.call {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-text);
  }
  .status {
    margin: 12px 16px 0;
    padding: 10px 14px;
    border-radius: 14px;
    background: var(--surface);
    border: 1.5px solid var(--line);
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .status.mine {
    border-color: var(--accent);
  }
  .status p {
    margin: 0;
  }
  .status p:first-child {
    font-weight: 600;
  }
  .thinking {
    animation: breathe 1.8s ease-in-out infinite;
  }
  @keyframes breathe {
    50% {
      opacity: 0.5;
    }
  }
  .ai-error {
    margin: 12px 16px 0;
    padding: 10px 14px;
    border-radius: 14px;
    border: 1.5px solid var(--danger);
    background: var(--surface);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .ai-error p {
    margin: 0;
    font-size: 15px;
  }
  .partner-hand h2 {
    margin: 0 0 2px;
    font-family: var(--sans);
    font-size: 13px;
    font-weight: 600;
    color: var(--muted);
  }
  .partner-hand .cards {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    margin: 0 -16px;
    padding: 2px 16px;
    scrollbar-width: none;
  }
  .partner-hand .cards::-webkit-scrollbar {
    display: none;
  }
  .partner-hand .cards > div {
    flex: none;
  }
  .stake {
    font-size: 15px;
    color: var(--muted);
  }
  .thread {
    flex: 1;
    padding: 16px 16px 20px;
  }
  .hand-area {
    position: sticky;
    bottom: 0;
    padding: 12px 16px max(12px, env(safe-area-inset-bottom));
    background: linear-gradient(to top, var(--bg) calc(100% - 12px), transparent);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .hand {
    display: flex;
    gap: 10px;
    padding-top: 12px;
  }
  .questions > div {
    flex: 1;
    min-width: 0;
    display: flex;
  }
  .answers {
    overflow-x: auto;
    scroll-snap-type: x proximity;
    margin: 0 -16px;
    padding: 12px 16px 6px;
    scrollbar-width: none;
  }
  .answers::-webkit-scrollbar {
    display: none;
  }
  .answers > div {
    scroll-snap-align: start;
  }
  /* Cartes un peu moins hautes : la main du partenaire partage la zone du bas. */
  .answers :global(.a.md) {
    min-height: 112px;
  }
  .row {
    display: flex;
    gap: 10px;
  }
  .row .btn {
    font-size: 16px;
    padding-inline: 1em;
  }
  .grow {
    flex: 1;
  }
  .compact .hand {
    padding-top: 4px;
    opacity: 0.85;
  }
  .compact .questions,
  .compact .answers {
    overflow-x: auto;
    margin: 0 -16px;
    padding: 4px 16px;
    gap: 8px;
  }
  .compact .questions > div {
    flex: none;
  }
  .compact .reminder {
    font-size: 14px;
  }
  .reminder {
    margin: 0;
    font-size: 15px;
    color: var(--muted);
    text-align: center;
  }
</style>
