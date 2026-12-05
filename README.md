# Si c'était…

Jeu coopératif de communication pour 2 joueurs, chacun sur son téléphone.
Le donneur d'indices connaît la cible parmi 4 sujets ; le devineur pose des questions vagues
(« Couleur ? ») et le donneur répond uniquement avec une carte (« la tristesse »).

## Stack

- **Front** : Vite + TypeScript + Svelte 5 (`src/client`)
- **Temps réel** : Cloudflare Worker + Durable Object `GameRoom` (une instance par code de partie),
  WebSocket avec l'API « hibernation » (`src/worker`)
- **Règles** : module pur partagé, testé avec Vitest (`src/shared/game.ts`, `test/`)
- **Cartes** : `src/data/cards.fr.json` (sujets, questions, réponses abstraites / concrètes)

Le serveur est la seule source de vérité : il tire le hasard, valide chaque coup et n'envoie à chaque
joueur que ce qu'il a le droit de voir (le devineur ne reçoit jamais la cible ni la main de réponses).

## Développement

```bash
npm install
npm run dev        # front + Worker + Durable Object en local sur http://localhost:5173
npm test           # tests des règles
npm run check      # vérification des types
```

Pour tester à deux sur le réseau local, ouvre l'adresse « Network » affichée par Vite sur les téléphones.

## Déploiement (Cloudflare Workers Builds)

Le fichier `wrangler.jsonc` définit deux Workers :

| Environnement | Worker | Commande |
|---|---|---|
| Production | `sicetait` | `npm run deploy` |
| Preview | `sicetait-preview` (données séparées) | `npm run deploy:preview` |

Réglages à mettre dans le dashboard Cloudflare (Worker → Settings → Build) :

- **Build command** : vide (ou `npm run build`)
- **Deploy command** : `npm run deploy`
- **Non-production branch deploy command** : `npm run deploy:preview`

Avec le plugin Vite de Cloudflare, l'environnement se choisit au moment du build
(`CLOUDFLARE_ENV=preview`), pas avec `wrangler deploy --env`.

## Jouer avec Claude

Un joueur peut lancer une partie avec Claude comme partenaire (bouton « Jouer avec Claude »).
Le Durable Object fait jouer Claude via l'API Anthropic (`src/worker/ai.ts`) : Claude ne reçoit
que la vue de son siège (quand il devine, il ne connaît ni la cible ni la main de réponses).

- **Clé API** : secret `ANTHROPIC_API_KEY` du Worker (dashboard → Settings → Variables and Secrets,
  ou `npx wrangler secret put ANTHROPIC_API_KEY`, et `--env preview` pour la preview).
  Sans clé, le bouton n'apparaît pas.
- **Modèle** : variable `CLAUDE_MODEL` dans `wrangler.jsonc` (par défaut `claude-opus-5-5`).
- **Garde-fou de coût** : `CLAUDE_DAILY_CALL_LIMIT` appels par jour pour tout le site
  (une partie complète fait environ 25 appels).
- **En local** : copie `.dev.vars.example` en `.dev.vars`. Avec `FAKE_CLAUDE=1`, un faux Claude
  joue au hasard sans clé ; avec `ANTHROPIC_API_KEY=...`, c'est le vrai.

## Ajouter des cartes

Modifie `src/data/cards.fr.json`. Les réponses sont rangées par catégorie (`abstrait`, `concret`)
mais mélangées dans une seule pioche. Un test vérifie qu'aucune réponse n'est identique à un sujet
et qu'il n'y a pas de doublons.

## Réglages

Au salon, les joueurs choisissent : nombre de sujets sur la table (4 à 8), cartes réponse du donneur
(2 à 10), cartes question du devineur (1 à 5) et changements de main pour la partie (0 à 5).
Doux, Normal (par défaut) et Difficile sont des préréglages. Bornes et préréglages :
`SETTINGS_LIMITS` et `PRESETS` dans `src/shared/game.ts`.

Le barème ne change pas : 3 échanges par manche, 3 / 2 / 1 étoiles selon l'échange de l'annonce.
