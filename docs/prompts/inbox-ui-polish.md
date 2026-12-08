# Polish UI de l'Agentic Inbox : prompt d'agent

Rédigé le 2026-12-08. Le code cité est nommé par fonction et par classe, jamais par ligne : d'autres sessions
fusionnent dans ce module tous les jours. Vérifie chaque nom avant de t'y fier.

## Mission

L'Agentic Inbox (flag `agenticInbox`) fonctionne, mais son UI est pauvre, mal structurée et mal hiérarchisée.
Chaque page a été construite à part : les mêmes pièces existent en trois à six versions, et les échelles
(titres, rayons, paddings, fonds) changent d'une page à l'autre. Ta mission est de la rendre **prod-ready** :

- travailler **par composants** : une pièce, une implémentation, partout ;
- pousser la hiérarchie visuelle : sur chaque page, on voit en premier l'objet principal et l'action
  principale ;
- **regrouper les éléments selon leurs relations** : ce qui décrit le même objet est ensemble, ce qui
  agit sur lui est à côté de lui ;
- tout polir : états, alignements, espacements, transitions, états vides.

Tu peux redessiner tout ce que tu veux. **Tu n'inventes aucune fonctionnalité.**

## Lis avant de toucher quoi que ce soit

- `CLAUDE.md` : règles du repo, `?v=`, DS, checks.
- `~/.claude/CLAUDE.md` § UI : règles maison du DS.
- `docs/reference/FEATURES.md` §21 : ce que fait chaque page et pourquoi, avec l'historique des retraits.
- `docs/reference/DECISIONS.md` : « A settings surface must not aggregate » (le paragraphe Permissions)
  et « A flag that needs another one ».
- `docs/reference/UI-PATTERNS.md`, `DESIGN-SYSTEM.md`.
- `docs/copy/copy-principles.md` pour tout texte que tu touches.

Charge `/design-guidelines` (mode `html-prototype`) avant la première ligne de CSS ; `impeccable` sert à
choisir quoi corriger, le DS décide comment.

## Périmètre

Les cinq pages de l'Agentic Inbox, et tout ce qu'elles ouvrent : panneaux, drawer, popover, modales,
états vides, barres sticky.

| Route                       | Page                                        | Fonction (`pages.js`)                   |
| --------------------------- | ------------------------------------------- | --------------------------------------- |
| `/inbox/agents`             | Overview, grille d'agents + panneau docké   | `overview`, `agentPanel`                |
| `/inbox/review/:key`        | To review, file d'un agent                  | `agentPage`                             |
| `/inbox/activity`           | Activity, table + détail docké              | `activityPage`, `actDetail`             |
| `/inbox/escalations`        | Escalations                                 | `escPage`                               |
| `/inbox/permissions[/:key]` | Permissions (Autonomy, réglages, Red lines) | `permsPage`, `agentConfig`, `escConfig` |

Fichiers :

- `src/modules/agentic-inbox/` : `screen.js` (routage, actions, délégation), `pages.js`, `ui.js` (pièces
  partagées), `state.js` ;
- `styles/screens/agentic-inbox.css` (`.ai-*`, ~2 400 lignes, seul fichier CSS de la feature) ;
- `src/mocks/agentic-inbox.js` ;
- nav : `src/components/sidebar/new-nav.js`.

Hors périmètre : l'Inbox flag OFF (placeholders), le reste de l'app.

## Invariants (non négociables)

- **Pas de nouvelle fonctionnalité** : aucune route, aucun état dans `S`, aucune donnée de mock, aucune
  étape de flow, aucun bouton qui fait une chose nouvelle. Restent exclus aussi : New agent, une vue
  liste de l'Overview, l'assignation, les presets globaux, les permissions par action, des stats sur
  Permissions.
- Toutes les actions existantes marchent encore, avec le même résultat. Avant de commencer, fais-en la
  liste depuis les branches du handler délégué de `screen.js` : chaque valeur de `data-ai-do`, chaque cible
  de `data-ai-go`, et les autres attributs `data-ai-*`
  (`grep -oh "data-ai-[a-z-]*" src/modules/agentic-inbox/*.js | sort -u`). Coche la liste à la fin.
- DS d'abord. Une classe `.ap-*` ne se touche que dans `styles/ds-patches.css`. Tokens `--sys-*`, greys
  05·10·20·40·60·80·100·150 seulement. Jamais d'icône ni de token inventé : `npm run check:ds`.
- Règles maison :
  - orange pour l'IA / l'action spotlight (Switch to Auto), bleu pour le routinier ;
  - CTA en largeur auto ;
  - pas de liseré d'accent, pas de majuscules, pas d'ombre dans la page ;
  - un chiffre est toujours nommé en texte ;
  - jamais une carte dans une carte ;
  - pas de pills pour un choix 1-parmi-N (`.ap-tabs`).
- Copy : anglais, sans tiret cadratin. La première personne vaut pour Archie seulement : les agents de
  l'Inbox sont nommés (« Moderation hid… »).
- Event wiring en délégation sur la racine, `html` / `raw()` comme ailleurs.

### Les structures retirées sont rouvertes (décision du 2026-12-08)

§21 dit « ne pas les reproposer ». Pour cette refonte, Matt les **rouvre**. Si tu en reprends une, fais
trois choses :

1. écris pourquoi elle sert mieux la hiérarchie que ce qui l'a remplacée ;
2. montre-la dans l'artifact avant/après ;
3. mets à jour §21 dans le même commit.

| Structure retirée                                             | Raison du retrait                       |
| ------------------------------------------------------------- | --------------------------------------- |
| Permissions en master-detail gauche │ droite                  | retiré le jour même                     |
| Permissions en accordéons sur une colonne                     | retiré le jour même                     |
| Permissions en carte unique à filets                          | « visuellement super pauvre »           |
| Bande Autonomy en 4 étapes (New item → agent → vous → envoyé) | « trop fourni, schémas trop complexes » |
| Rangées d'Activity en cartes                                  | remplacées par la table DS              |
| Rang `.ai-stats` et tableau d'activité en bas de To review    | activité déplacée dans Activity filtrée |
| Colonne 2 de la nav (une rangée par agent)                    | « pas nécessaire du tout »              |

Ce qui est rouvert, ce sont des **structures**, pas des fonctionnalités.

## La barre visuelle

Unifier le code ne suffit pas. Une phase est réussie si les captures montrent un saut visible : la
hiérarchie se lit en un coup d'œil, les groupes se voient sans lire, la page a l'air finie. Une page qui
sort identique à l'œil, avec du code plus propre, est un échec de la phase.

Références déjà retenues dans §21 :

- l'anatomie du panneau d'objet et la table de l'Inbox de protopulse ;
- l'écran « Agents » fourni par Matt pour la grille de l'Overview.

Si le MCP Mobbin est disponible, cherches-y des écrans d'inbox, de file de revue et de réglages d'agent
pour nourrir les têtes de page et les cartes. Pour chaque choix fort, garde une seule référence.

## Phase 0 : audit visuel (aucun code)

Dans ce qui suit, `<date>` est la date du jour où tu lances l'audit.

1. Lance l'app : `preview_start {name: "archie"}`, `?ff=agenticInbox`, puis recharge. Parcours chaque page
   à la main avant de capturer.
2. Les captures doivent être reproductibles, sinon l'avant/après ne prouve rien. Reprends l'outillage du
   polish d'octobre (`docs/audits/2026-10-30-ui-polish/README.md`, § méthode) :
   - `scripts/ui-capture.mjs` (Playwright) avec le storage vidé, l'horloge figée et les animations coupées ;
   - `scripts/ui-diff.mjs` pour le diff.

   Ajoute les plans de l'Inbox dans `scripts/ui-capture.config.json`, avec le flag dans l'URL. Il n'y en a
   aucun aujourd'hui. Capture à 1440 et à 1024 :
   - chaque page ;
   - le panneau d'agent ouvert et fermé ;
   - le détail d'Activity ;
   - le drawer du post et le popover Why de To review ;
   - Stack et List ;
   - la sélection multiple et le refus groupé ;
   - les états vides (agent Off, file vide, filtres sans résultat) ;
   - Red lines ;
   - un agent prêt pour Auto.

   Range-les dans `docs/audits/<date>-inbox-polish/before/` : ce sont les « avant » de l'artifact.

3. Écris un court audit dans `docs/audits/<date>-inbox-polish/README.md`. Pour chaque page :
   - son objet principal ;
   - son action principale ;
   - ce que l'œil voit en premier aujourd'hui ;
   - ce qu'il devrait voir en premier ;
   - les groupes de relation qui sont cassés.

   Ensuite, la liste des composants à unifier (backlog ci-dessous, vérifié).

## Backlog connu (inventaire du 2026-12-08, à vérifier)

**Pièces en plusieurs versions → une seule chacune, dans `ui.js` :**

- **Avatar.** `agAvatar` (`.ai-agav` s24/32/40), `meAvatar`, « you » écrit en ligne en `ap-avatar size-24`,
  le propriétaire en ligne, `teamAvatar`, `who()` à 56px. « Vous » est dessiné de deux façons. Il y a
  aussi `agBadge` (`.ai-agb`) et, dans les onglets, l'icône colorée nue. → Une seule fonction
  agent / personne avec une échelle de tailles DS.
- **Chiffre / métrique.** `stat()`, `row()` (deux copies identiques), `fig()`, `fact()`,
  `.ai-eshead__n` (48px), `.ai-meter__legend b`, les comptes de `.ai-eshead__why`. → Un composant
  « chiffre nommé » en deux ou trois tailles.
- **Statut.**
  - `modePill` ;
  - `actStatus`, le statut en ligne de `logTable` et `statusPill` dans `panel()` : le même balisage ;
  - les `ap-status` ad hoc (Recommended, N to review, tags de source).

  → Un helper de statut, une table d'états → variante DS.

- **Bulle / fil de conversation.** `.ai-msg`, `.ai-bubble`, `.ai-thread__bubble`, `.ai-dm`,
  `.ai-feed__said`. Il y a deux `thread()` (dans `pages.js` et dans `ui.js`) sur la même classe
  `.ai-thread`, définie deux fois en CSS avec des gaps différents. → Une bulle, un fil.
- **Carte d'objet.** `.ai-card`, `escCard`, `.ai-pc`, `.ai-post`, `.ai-postcard`, `.ai-act__post`,
  `.ai-agent`. La tête « auteur + méta » est répétée (`.ai-card__head`, `.ai-pc__head`). → Une
  anatomie de carte (tête · corps · pied d'actions) et une tête d'auteur.
- **Panneau latéral.**
  - Le docké `.ai-ovpanel` sert à l'Overview et à Activity, avec deux têtes quasi identiques.
  - Le fixe `.ai-panel` + `.ai-scrim` a des têtes dupliquées en CSS.

  → Une anatomie de panneau (tête fixe, sections à filet), deux hôtes au plus.

- **Table d'activité.** `logTable` (`.ai-log`, table brute) sur Escalations, `ap-table` sur Activity,
  avec des colonnes qui se recoupent. → `ap-table` partout.
- **Onglets d'agent.** `agentTabs`, `permTab`, et le `tab` d'Activity. Le `.ai-tabs` d'Activity n'a pas
  de CSS et ne défile pas ; To review emprunte `.ai-perms__tabs`. → Un helper, un style.
- **Autres pièces en double.**
  - Pagination de file : `queuePos` + `stackFoot` contre `stackNav`.
  - Panneau de refus : `refusePanel` contre `bulkPanel`.
  - Tuile d'icône : `.ai-case`, `.ai-pcard__icon`, `.ai-case--lg`.
  - Rangée de liste : `.ai-row`, `.ai-feed > li`, `.ai-samples > div`, `.ai-eshead__why li`.
  - Carte de section : `pcard` / `.ai-panelcard`, `.ai-ask`, `.ai-eshead`, `.ai-refuse--bulk`.

**Échelles divergentes → une échelle chacune :**

- **Coquille de page.** Activity n'utilise pas `.ai-page`, avec son propre padding ; l'Overview emboîte
  `.ai-page` dans son scroller.
- **Tête de page.** Chaque page a la sienne :

  | Page        | Tête actuelle                      |
  | ----------- | ---------------------------------- |
  | Overview    | une infobox seulement              |
  | To review   | onglets + `.ai-head` sans titre    |
  | Escalations | grosse carte                       |
  | Activity    | onglets + filtres                  |
  | Permissions | `.ai-lede` sans CSS + onglets + h2 |

- **Titres.** Un `h2` rend en body-bold, en h3 ou en h2 selon l'endroit.
- **Cartes.** Trois rayons (`--app-radius-card` / `-lg` / `-md`), deux fonds (`.ai-eshead` en
  `--app-surface`), deux paddings (`md` contre `sm`).
- **Gaps.**
  - `.ai-feed` (sm) contient `.ai-list` (md).
  - Corps de panneau : `xs/sm` contre `md/md`.
- **Fond des barres sticky.** `--app-surface` contre `--app-bg`.

**Une action, un bouton :**

- **Switch to Auto** est orange partout. Aujourd'hui il est stroked grey dans la nudge de To review.
- **Review** apparaît sous quatre formes. Choisis une forme par contexte (carte, panneau, en-tête) et
  tiens-la.
- **Undo** apparaît sous trois formes.
- **Lien vers les escalations** : deux formes.
- **Qui a agi** : écrit « Agent in Auto » sur Escalations et « On its own » sur Activity.

**États vides.** `empty()` affiche toujours `rounded-check`, même pour « is off » et « No activity ».
Ailleurs, l'état vide est une ligne de texte. → Un état vide DS (icône nue qui dit l'état, titre H3 =
bénéfice, CTA bleu en largeur auto).

**Ménage.**

- Classes sans CSS : `.ai-lede`, `.ai-tabs`, `.ai-radio`, `.ai-auto__opts`, `.ai-act__msgcell`,
  `.ai-act__outcell`.
- Règle morte : `.ai-config`.
- Collisions de noms : `.ai-feed` et `.ai-thread`.
- Double calcul de `owner` / `who` dans `escPage`.

## Phase 1 : les fondations (un commit)

Construis les pièces partagées et les échelles, sans changer la structure des pages.

- **Coquille et têtes :** une coquille de page, une tête de page (titre de section dans la topbar ;
  la page porte son contexte, son action principale et ses onglets dans un ordre fixe).
- **Pièces :** carte de section, panneau, avatar, chiffre nommé, statut, bulle et fil, tête d'auteur,
  état vide, pagination, onglets d'agent.
- **Échelles :** une pour les titres (h1 topbar · h2 section · h3 carte · body-bold étiquette), une pour
  les rayons, une pour les espacements.

Tout dans `ui.js` et `agentic-inbox.css`. Ajoute les tokens d'app qui manquent dans `styles/tokens.css`,
seulement s'ils manquent. Remplace les anciennes versions et supprime-les.

## Phases 2 à 6 : une page par commit

Ordre : **To review** → **Overview** → **Escalations** → **Activity** → **Permissions**. To review d'abord,
parce que c'est la page de travail et qu'elle porte la carte d'item.

Pour chaque page, écris dans le message de commit :

- l'objet principal ;
- l'action principale ;
- les groupes : ce qui décrit l'objet, ce qui agit dessus, ce qui le situe (filtres, file) ;
- ce que l'œil voit en premier, en deuxième, en troisième.

Puis :

- pars du constat de la phase 0 : si ce que l'œil voit en premier aujourd'hui n'est pas ce qu'il devrait
  voir, change la composition (ordre, regroupement, poids, taille, place). Le seul réassemblage ne suffit
  pas ;
- recompose la page avec les pièces de la phase 1 ;
- revois chaque état : vide, sélection, panneau ouvert, étroit ou large ;
- applique l'`@container` déjà en place, jamais un media query, pour le resserrement.

## Phase finale

- Lance `/design-guidelines` en audit et `impeccable` en critique sur les cinq pages. Corrige.
- Supprime le CSS mort. `.ai-*` doit sortir plus court.
- Mets à jour `docs/reference/FEATURES.md` §21 (anatomie de chaque page, composants partagés,
  structures rouvertes s'il y en a) et `UI-PATTERNS.md` si un pattern devient réutilisable.
  Ne touche pas à `CLAUDE.md`.
- Prends les captures « après », aux mêmes cadrages que les « avant ». Publie un **artifact avant/après**
  (une section par page, les deux captures côte à côte, ce qui a changé en trois lignes). Donne le lien.

## À chaque commit

- `npm run bump`, puis `npm run check:ds`, `check:versions` et `check:dead`.
- Vérifie dans le navigateur un effet **visible** du JS : une entrée en cache fige l'ancien graphe
  d'imports.
- Un commit par phase : c'est le choix de Matt pour cette tâche, il remplace « un ask = un commit ».
  Commite sur la branche du worktree. Fetch et merge (jamais rebase) avant de pousser, et ne pousse que
  si on te le demande.
