<script lang="ts">
  import { fade, fly } from "svelte/transition";
  import AnswerCard from "../components/AnswerCard.svelte";
  import QuestionCard from "../components/QuestionCard.svelte";
  import { reducedMotion } from "../lib/motion";

  let { onclose }: { onclose: () => void } = $props();
  const d = reducedMotion() ? 0 : 250;
</script>

<svelte:window onkeydown={(e) => e.key === "Escape" && onclose()} />

<div class="backdrop" transition:fade={{ duration: d }} onclick={onclose} role="presentation"></div>
<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="rules-title" transition:fly={{ y: 60, duration: d }}>
  <header>
    <h2 id="rules-title">Les règles</h2>
    <button class="close" onclick={onclose} aria-label="Fermer">✕</button>
  </header>

  <div class="body">
    <p class="lead">
      Des sujets sont posés sur la table (4 dans le jeu d'origine). Le <strong>donneur d'indices</strong> sait lequel est la cible. Le
      <strong>devineur</strong> doit la trouver.
    </p>

    <h3>Un échange</h3>
    <ol>
      <li>Le devineur pose une question très vague.</li>
      <li>Le donneur répond <strong>uniquement avec une carte</strong> de sa main, souvent décalée.</li>
      <li>Le devineur <strong>écarte</strong> un sujet… ou ose annoncer « C'est lui ! ».</li>
    </ol>

    <div class="example">
      <p class="muted small">Sur la table : une baleine, une tasse de thé, un phare, un orage. Cible : la baleine.</p>
      <div class="ex"><QuestionCard text="Taille ?" size="sm" /> → <AnswerCard text="l'univers" size="sm" /></div>
      <p class="small">On écarte la tasse de thé.</p>
      <div class="ex"><QuestionCard text="Son ?" size="sm" /> → <AnswerCard text="une berceuse" size="sm" /></div>
      <p class="small">« Les baleines chantent ! » On écarte l'orage.</p>
      <div class="ex"><QuestionCard text="Couleur ?" size="sm" /> → <AnswerCard text="la tristesse" size="sm" /></div>
      <p class="small">Bleue… c'est la baleine !</p>
    </div>

    <p>
      L'astuce : une réponse n'a pas besoin de <em>décrire</em> la cible, seulement d'aider à
      <strong>écarter un mauvais sujet</strong>.
    </p>

    <h3>Les étoiles</h3>
    <table>
      <tbody>
        <tr><td>Annonce juste après la 1ʳᵉ réponse</td><td class="stars">★★★</td></tr>
        <tr><td>… après la 2ᵉ réponse</td><td class="stars">★★</td></tr>
        <tr><td>… après la 3ᵉ (choix forcé parmi les restants)</td><td class="stars">★</td></tr>
        <tr><td>Mauvaise annonce ou cible écartée</td><td class="muted">0</td></tr>
      </tbody>
    </table>

    <h3>Silence et cartes visibles</h3>
    <ul>
      <li><strong>Silence total</strong> : on ne parle pas, on ne fait pas de signe. Seules les cartes parlent.</li>
      <li>
        Les <strong>mains sont publiques</strong>, posées face visible : chacun voit les cartes de l'autre. Les cartes
        jouées s'alignent sur la table, question, réponse, question, réponse…
      </li>
    </ul>

    <h3>En bref</h3>
    <ul>
      <li>3 échanges au maximum par manche, 6 manches, les rôles s'inversent à chaque manche.</li>
      <li>Le devineur a des cartes question en main, le donneur des cartes réponse. Les mains sont défaussées à la fin de chaque manche : chacun en reçoit une neuve.</li>
      <li>
        <strong>Changement de main</strong> : avant de répondre, le donneur peut défausser toute sa main et en piocher une
        nouvelle. Le nombre de changements est fixé pour toute la partie, à partager.
      </li>
      <li>
        <strong>Réglages</strong> (au salon) : nombre de sujets, taille de chaque main, nombre de changements de main.
        Doux, Normal et Difficile sont des raccourcis.
      </li>
      <li>Score maximum : 18 étoiles.</li>
    </ul>

    <h3>Jouer avec Claude</h3>
    <ul>
      <li>Pas de partenaire sous la main ? Claude peut jouer avec toi, en alternant les rôles comme un humain.</li>
      <li>Claude suit les mêmes règles : il ne dit rien, il voit ta main comme tu vois la sienne, et ne connaît la cible que quand c'est lui qui fait deviner.</li>
    </ul>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(20, 12, 8, 0.45);
    z-index: 40;
  }
  .sheet {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    max-height: 92dvh;
    max-width: 600px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    border-radius: 22px 22px 0 0;
    background: var(--surface);
    box-shadow: var(--shadow-lift);
    z-index: 41;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 16px 16px 8px 20px;
  }
  h2 {
    font-size: 26px;
    font-style: italic;
    font-weight: 500;
  }
  .close {
    width: 44px;
    height: 44px;
    border: none;
    border-radius: 50%;
    background: var(--bg);
    font-size: 18px;
  }
  .body {
    overflow-y: auto;
    padding: 0 20px max(24px, env(safe-area-inset-bottom));
  }
  .lead {
    font-family: var(--serif);
    font-size: 19px;
  }
  h3 {
    font-size: 19px;
    margin: 1.2em 0 0.4em;
  }
  ol,
  ul {
    padding-left: 1.2em;
    margin: 0;
  }
  li {
    margin: 0.3em 0;
  }
  .example {
    margin: 14px 0;
    padding: 14px;
    border-radius: 14px;
    background: var(--bg);
  }
  .ex {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 8px;
    color: var(--muted);
  }
  .small {
    font-size: 15px;
    margin: 6px 0 0;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 16px;
  }
  td {
    padding: 6px 0;
    border-bottom: 1px solid var(--line);
  }
  td:last-child {
    text-align: right;
    padding-left: 8px;
  }
</style>
