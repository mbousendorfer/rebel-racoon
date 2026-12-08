# Last actions au style de l'historique Agorapulse : prompt d'agent (une passe)

Rédigé le 2026-12-08. Le code cité est nommé par fonction et par classe, jamais par ligne : vérifie chaque nom
avant de t'y fier.

## Mission

La section « Last actions » du panneau d'agent de l'Overview (`agentPanel()` dans
`src/modules/agentic-inbox/pages.js`) n'utilise pas le langage de l'historique d'Agorapulse. Porte-la sur
l'historique de post de prod, tel que le prototype skyline-rage le transcrit déjà.

## La source

Le repo `mbousendorfer/skyline-rage` (checkout local `~/sources/compose-claude`), dossier
`src/app/create-post/activity/` :

- `history-row.ts` : une ligne (badge, phrase, heure, citation) et ses tons ;
- `history-list.ts` : la carte qui groupe les lignes et le séparateur qui commence après le badge ;
- `history-events.ts` : `BADGE` (symbole et ton par type d'événement, repris de `BADGE_BY_TYPE` en prod).

## La tâche

Une ligne d'historique, comme en prod : un badge rond teinté par l'action (son symbole, son ton), la phrase
(qui, le verbe en gras dans le ton, l'objet en gras), l'heure à droite, puis les mots de l'auteur dans une
citation. Les lignes vivent dans une carte, séparées par un filet qui commence après le badge.

- Une seule table action → (icône DS, ton). Vérifie chaque icône dans `ap-icons.css`.
- La copy ne change pas : `VERB`, `DONE`, `KIND` restent la source des mots.
- Le nom `.ai-feed` sert aussi aux listes « To review » : la liste d'historique prend sa propre classe.
- Pas de `--comp-*` en CSS d'app ; l'icône prend sa couleur par `color` sur le badge.

## Hors périmètre

La page Activity (`activityPage()`) reste un tableau. Pas d'en-têtes de jour ni d'heure d'horloge pour cinq
lignes : le temps relatif (`rel()`) suffit.

## Fini quand

`npm run bump`, `check:ds`, `check:versions`, `check:templates` passent ; le panneau rendu dans le navigateur
(flag `agenticInbox`) montre les badges et l'heure à droite ; un commit poussé sur `main`.
