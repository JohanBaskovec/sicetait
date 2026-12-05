<script lang="ts">
  import { PRESETS, SETTINGS_LIMITS } from "../../shared/game";
  import type { Settings } from "../../shared/types";

  let { settings, onchange }: { settings: Settings; onchange: (patch: Partial<Settings>) => void } = $props();

  const presetLabels: Record<keyof typeof PRESETS, string> = { doux: "Doux", normal: "Normal", difficile: "Difficile" };
  const rows: { key: keyof Settings; label: string; hint: string }[] = [
    { key: "subjects", label: "Sujets sur la table", hint: "Plus il y en a, plus il y a de leurres." },
    { key: "giverHand", label: "Cartes réponse en main", hint: "Moins il y en a, plus il est dur de bien répondre." },
    { key: "guesserHand", label: "Cartes question en main", hint: "Le choix de l'angle d'attaque." },
    { key: "swaps", label: "Changements de main", hint: "Pour toute la partie, à partager." },
  ];

  const same = (a: Settings, b: Settings) =>
    a.subjects === b.subjects && a.giverHand === b.giverHand && a.guesserHand === b.guesserHand && a.swaps === b.swaps;
  const activePreset = $derived(
    (Object.keys(PRESETS) as (keyof typeof PRESETS)[]).find((k) => same(PRESETS[k], settings)) ?? null,
  );
</script>

<section class="settings" aria-labelledby="settings-title">
  <h2 id="settings-title">Réglages</h2>

  <div class="presets" role="radiogroup" aria-label="Niveau">
    {#each Object.keys(PRESETS) as key (key)}
      {@const k = key as keyof typeof PRESETS}
      <button role="radio" aria-checked={activePreset === k} class:on={activePreset === k} onclick={() => onchange(PRESETS[k])}>
        {presetLabels[k]}
      </button>
    {/each}
  </div>
  {#if !activePreset}<p class="custom muted">Réglages personnalisés</p>{/if}

  <ul>
    {#each rows as row (row.key)}
      {@const { min, max } = SETTINGS_LIMITS[row.key]}
      <li>
        <div class="text">
          <span class="label" id="lbl-{row.key}">{row.label}</span>
          <span class="hint">{row.hint}</span>
        </div>
        <div class="stepper" role="group" aria-labelledby="lbl-{row.key}">
          <button
            aria-label="Moins"
            disabled={settings[row.key] <= min}
            onclick={() => onchange({ [row.key]: settings[row.key] - 1 })}>−</button
          >
          <output aria-live="polite">{settings[row.key]}</output>
          <button
            aria-label="Plus"
            disabled={settings[row.key] >= max}
            onclick={() => onchange({ [row.key]: settings[row.key] + 1 })}>+</button
          >
        </div>
      </li>
    {/each}
  </ul>
</section>

<style>
  .settings {
    width: 100%;
    padding: 18px 16px;
    border-radius: 20px;
    background: var(--surface);
    box-shadow: var(--shadow);
    text-align: left;
  }
  h2 {
    font-size: 20px;
    margin-bottom: 12px;
  }
  .presets {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
    padding: 4px;
    border-radius: 999px;
    background: var(--bg);
  }
  .presets button {
    min-height: 44px;
    border: none;
    border-radius: 999px;
    background: transparent;
    font-weight: 600;
    font-size: 16px;
    color: var(--muted);
  }
  .presets button.on {
    background: var(--accent);
    color: var(--accent-text);
  }
  .custom {
    margin: 8px 0 0;
    font-size: 14px;
    text-align: center;
  }
  ul {
    list-style: none;
    margin: 12px 0 0;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 0;
    border-bottom: 1px solid var(--line);
  }
  li:last-child {
    border-bottom: none;
  }
  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .label {
    font-weight: 600;
    font-size: 16px;
  }
  .hint {
    font-size: 14px;
    color: var(--muted);
    line-height: 1.3;
  }
  .stepper {
    display: flex;
    align-items: center;
    gap: 4px;
    flex: none;
  }
  .stepper button {
    width: 44px;
    height: 44px;
    border-radius: 50%;
    border: 1.5px solid var(--line);
    background: var(--bg);
    font-size: 22px;
    line-height: 1;
  }
  .stepper button:disabled {
    opacity: 0.35;
  }
  output {
    min-width: 2ch;
    text-align: center;
    font-family: var(--serif);
    font-size: 22px;
    font-weight: 600;
  }
</style>
