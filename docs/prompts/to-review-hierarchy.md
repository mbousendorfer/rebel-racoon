# To review : une page qui sert à décider, prompt d'agent (une passe)

Rédigé le 2026-12-08. Le code cité est nommé par fonction et par classe, jamais par ligne : vérifie chaque nom
avant de t'y fier.

## Mission

La page To review (`agentPage()` dans `src/modules/agentic-inbox/pages.js`) sert à une chose : passer en revue
ce qu'un agent propose et décider quoi en faire. Aujourd'hui elle ne le dit pas. Retour utilisateur :

- trop d'éléments affichés, on ne sait pas quoi faire ;
- « pourquoi je peux choisir des agents en haut ? » (la rangée d'onglets passe avant le travail) ;
- la barre de filtres a son propre fond, on dirait une zone à part ;
- les chiffres de l'agent comptent mais sont tout petits ;
- les cartes sont très larges.

## La source

La mise en page d'agent de protopulse (`mbousendorfer/protopulse`, `src/ui/AgentPage.tsx` et
`src/ui/agent-page.css`, sur les branches `claude/*` : `main` ne l'a plus). Le nom cité par l'utilisateur,
skyline-rage (`~/sources/compose-claude`), ne la contient pas. On en reprend la **structure**, pas les tokens
(`--lift-2`, `--ink`, `--s*` n'existent pas ici) :

- `AgentBrief` : une carte, la phrase de l'agent sur sa journée, puis au plus trois chiffres nommés en texte, en
  grand, chacun avec une ligne sous la valeur ;
- `NeedsStack` : un titre, « 1 of N », une seule carte centrée et les suivantes qui dépassent derrière, puis
  Previous (K) et Skip (J) sous la pile, et « A takes the first decision » ;
- `NeedCard` : qui, le message, la réponse proposée, pourquoi, puis la décision : la principale d'abord, les
  autres réponses après, « voir en entier » à droite.

## La tâche

1. **La carte de l'agent** remplace la rangée d'onglets et la ligne de faits (`agentTabs`, `agentHead`). À
   gauche : l'avatar de l'agent, son nom en sélecteur (un `.ap-action-dropdown` qui liste les cinq agents avec
   leur compte à revoir : on change d'agent, on ne le choisit pas avant de travailler), une phrase sur ce qui
   attend selon le mode, son rôle, puis mode + toggle, l'activité et la config. À droite, trois chiffres :
   Waiting on you, Accepted as is, Handled since Sunday.
2. **Les notes de l'agent** (escalations, prêt pour Auto, en Auto) restent des `.ap-infobox`, sous la carte de
   l'agent, jamais entre l'en-tête de la file et la carte.
3. **La file** dans une colonne centrée (environ 760 px) : un en-tête sans fond (titre, « 1 of N », les filtres
   Profile / Type / Post, le choix de vue), puis la pile, puis Previous / Skip et l'aide clavier. En vue liste,
   la sélection et les actions groupées prennent la place des filtres, comme avant.
4. **La carte d'item** : la décision principale en premier dans le plateau, les autres ensuite, « View
   comment » à droite du plateau. Les libellés ne changent pas, aucune action nouvelle.
5. **Clavier** : J passe, K revient, A prend la décision principale. Jamais dans un champ, avec une
   modification, panneau, popover ou refus ouvert.

## Règles

- `/inbox/review/:key` garde la file par agent : stats, toggle, prêt pour Auto et actions groupées sont par
  agent. Pas de file fusionnée.
- `.ai-card`, `stack()` et `.ai-bar` servent aussi Escalations : le nouveau CSS est scopé `.ai-review`.
- La file vit dans une bande plus sombre, comme la référence : exception assumée à P11 (demandée le 2026-12-08), notée dans le CSS.
- Le contrat `data-ai-*` ne bouge pas, sauf l'ouverture du sélecteur d'agent (`data-ai-agpick`).
- DS seulement, `check:ds` vert. Pas de majuscules, pas de barre d'accent, un seul orange par vue.

## Fini quand

`npm run bump`, `check:ds`, `check:dead`, `check:versions`, `check:templates` passent ; le navigateur montre, à
1440 et à 1024 : les cinq agents, un brouillon vide, un refus, une file vide, un agent Off, la vue liste avec
refus groupé, J/K/A ; FEATURES §21 dit le nouveau comportement ; un commit poussé sur `main`.
