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

## Ajouter des cartes

Modifie `src/data/cards.fr.json`. Les réponses sont rangées par catégorie (`abstrait`, `concret`)
mais mélangées dans une seule pioche. Un test vérifie qu'aucune réponse n'est identique à un sujet
et qu'il n'y a pas de doublons.

## Règles réglables

Dans `src/shared/game.ts` : nombre de manches, de sujets par manche, taille des mains,
nombre de changements de main gratuits par partie.
