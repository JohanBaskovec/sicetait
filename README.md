# Si c'était…

Jeu coopératif de communication pour 2 joueurs, chacun sur son téléphone (ou un joueur avec Claude).
Le donneur d'indices connaît la cible parmi plusieurs sujets ; le devineur pose des questions vagues
(« Couleur ? ») et le donneur répond uniquement avec une carte (« la tristesse »).

## Règles en bref

- **6 manches**, les rôles s'inversent à chaque manche.
- Des **sujets** sont posés sur la table (5 par défaut) ; seul le donneur sait lequel est la cible.
- **3 échanges** au maximum par manche : le devineur joue une carte question, le donneur répond avec
  une carte réponse, puis le devineur écarte un sujet ou annonce « C'est lui ! ».
- **Étoiles** selon l'échange de l'annonce juste : 3 après la 1ʳᵉ réponse, 2 après la 2ᵉ, 1 après la 3ᵉ
  (choix forcé parmi les sujets restants). Annonce fausse ou cible écartée : 0. Maximum : 18.
- **Mains** : le devineur a des cartes question, le donneur des cartes réponse. Chaque carte jouée est
  défaussée et remplacée ; à la fin de la manche, toutes les mains sont défaussées et chacun en reçoit
  une neuve.
- **Changement de main** : avant de répondre, le donneur peut défausser toute sa main et en piocher une
  nouvelle, puis répondre normalement. Le nombre de changements est fixé pour la partie, à partager.
- **Silence total** : personne ne parle ni ne fait de signe, seules les cartes parlent.
- **Mains publiques** : les mains sont posées face visible, chacun voit celle de l'autre. Les cartes jouées
  s'alignent sur la table : question, réponse, question, réponse…

Les règles complètes sont aussi dans l'application (bouton « ? »).

## Réglages

Au salon, les joueurs choisissent :

| Réglage | Bornes | Doux | Normal (défaut) | Difficile |
|---|---|---|---|---|
| Sujets sur la table | 4 à 8 | 4 | 5 | 6 |
| Cartes réponse du donneur | 2 à 10 | 7 | 6 | 5 |
| Cartes question du devineur | 1 à 5 | 3 | 3 | 2 |
| Changements de main (partie) | 0 à 5 | 1 | 1 | 0 |

Bornes et préréglages : `SETTINGS_LIMITS` et `PRESETS` dans `src/shared/game.ts`.
Au-delà de 4 sujets, l'écran passe en grille compacte (on touche un sujet pour l'écarter ou l'annoncer).
« Rejouer » ramène au salon avec les mêmes joueurs et les mêmes réglages.

## Jouer avec Claude

Un joueur peut lancer une partie avec Claude comme partenaire (bouton « Jouer avec Claude » à l'accueil).
Claude joue les deux rôles en alternance, avec les mêmes règles : il ne communique que par ses cartes et voit
la main de son partenaire, comme son partenaire voit la sienne.

Le Durable Object `GameRoom` fait jouer Claude via l'API Anthropic (`src/worker/ai.ts`), en sorties JSON
structurées. Claude ne reçoit que la vue de son siège : quand il devine, il ne connaît pas la cible. Son tour est déclenché par une alarme du Durable Object, avec 3 tentatives automatiques
puis un bouton « Réessayer ».

- **Clé API** : secret `ANTHROPIC_API_KEY` du Worker (dashboard → Settings → Variables and Secrets,
  ou `npx wrangler secret put ANTHROPIC_API_KEY`, et `--env preview` pour la preview).
  Sans clé, le bouton n'apparaît pas.
- **Modèle** : variable `CLAUDE_MODEL` dans `wrangler.jsonc` (par défaut `claude-opus-5-5`).
- **Garde-fou de coût** : `CLAUDE_DAILY_CALL_LIMIT` appels par jour pour tout le site (300 en production,
  100 en preview), compté par le Durable Object `ClaudeQuota`. Une partie complète fait environ 25 appels.
- **En local** : copie `.dev.vars.example` en `.dev.vars`. Avec `FAKE_CLAUDE=1`, un faux Claude
  joue au hasard sans clé ; avec `ANTHROPIC_API_KEY=...`, c'est le vrai (appels facturés).

## Stack

- **Front** : Vite + TypeScript + Svelte 5 (`src/client`), mobile d'abord, mode sombre, PWA minimale
- **Temps réel** : Cloudflare Worker + Durable Object `GameRoom` (une instance par code de partie),
  WebSocket avec l'API « hibernation » (`src/worker`) ; les parties inactives sont effacées après 7 jours
- **Règles** : module pur partagé, testé avec Vitest (`src/shared/game.ts`, `test/`)
- **Cartes** : `src/data/cards.fr.json`

Le serveur est la seule source de vérité : il tire le hasard, valide chaque coup et n'envoie à chaque
joueur que ce qu'il a le droit de voir (le devineur ne reçoit jamais la cible ; les mains, elles, sont publiques).

## Développement

```bash
npm install
npm run dev        # front + Worker + Durable Objects en local sur http://localhost:5173
npm test           # tests (règles, réglages, prompts de Claude)
npm run check      # vérification des types
```

Pour tester à deux sur le réseau local, ouvre l'adresse « Network » affichée par Vite sur les téléphones.
Après une modification de `wrangler.jsonc`, régénère les types avec `npm run cf-typegen`.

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
(`CLOUDFLARE_ENV=preview`), pas avec `wrangler deploy --env`. Toutes les branches hors `main`
partagent le même Worker de preview. Le SDK Anthropic demande l'option `nodejs_compat`, déjà activée.

## Ajouter des cartes

Modifie `src/data/cards.fr.json` (actuellement 169 sujets, 64 questions et 269 réponses (117 abstraites, 152 concrètes)).
Les réponses sont rangées par catégorie (`abstrait`, `concret`) mais mélangées dans une seule pioche.
Les tests vérifient qu'il n'y a pas de doublons et qu'aucune réponse n'est identique à un sujet ;
évite aussi les réponses trop proches d'un sujet ou d'une question (ex. « la peur » pour « Peur ? »).
