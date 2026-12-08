# UI next level de l'Agentic Inbox : prompt d'agent (une passe)

Rédigé le 2026-12-08, repris le même jour de la loop « UI next level » de protopulse
(`.claude/loops/ui-next-level.md`) en **une seule passe** : pas de STATE, pas de réveil, pas de PR. Le code cité
est nommé par fonction et par classe, jamais par ligne : d'autres sessions fusionnent dans ce module tous les
jours. Vérifie chaque nom avant de t'y fier.

## Mission

L'Agentic Inbox (flag `agenticInbox`) fonctionne, mais son UI est pauvre, mal structurée et mal hiérarchisée.
Cette passe la fait ressortir **ultra qualitative, delightful, compréhensible au premier regard, simple en
surface et profonde quand on creuse**, et cohérente avec le reste d'Archie.

- **Redesign, pas seulement des retouches.** Regarde chaque page en vrai et demande-toi si un utilisateur la
  trouverait bonne au premier regard. Un bloc faible (hiérarchie confuse, densité qui noie l'info, contrôle
  illisible ou mal choisi, parcours qui fait réfléchir) se redessine franchement : autre composition, autre
  pièce du DS, copy réécrite.
- Travaille **par composants** : une pièce, une implémentation, partout.
- Sur chaque page, on voit en premier l'objet principal et l'action principale ; ce qui décrit le même objet
  est ensemble, ce qui agit sur lui est à côté de lui.

Tu peux redessiner tout ce que tu veux. **Tu n'inventes aucune fonctionnalité.**

## Lis avant de toucher quoi que ce soit

- `CLAUDE.md` : règles du repo, `?v=`, DS, checks.
- `~/.claude/CLAUDE.md` § UI : règles maison du DS.
- `docs/reference/FEATURES.md` §21 : ce que fait chaque page et pourquoi.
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
| `/inbox/agents`             | Overview + panneau d'agent                  | `overview`, `agentPanel`                |
| `/inbox/review/:key`        | To review, file d'un agent                  | `agentPage`                             |
| `/inbox/activity`           | Activity + détail                           | `activityPage`, `actDetail`             |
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
  étape de flow, aucun bouton qui fait une chose nouvelle. Restent exclus aussi : New agent, l'assignation, les presets globaux, les permissions par action.
- Toutes les actions existantes marchent encore, avec le même résultat. Avant de commencer, fais-en la
  liste depuis les branches du handler délégué de `screen.js` : chaque valeur de `data-ai-do`, chaque cible
  de `data-ai-go`, et les autres attributs `data-ai-*`
  (`grep -oh "data-ai-[a-z-]*" src/modules/agentic-inbox/*.js | sort -u`). Coche la liste à la fin.
- DS d'abord. Une classe `.ap-*` ne se touche que dans `styles/ds-patches.css`. Tokens `--sys-*`, greys
  05·10·20·40·60·80·100·150 seulement. Jamais d'icône ni de token inventé : `npm run check:ds`.
- Règles maison :
  - orange pour l'IA / l'action spotlight (Switch to Auto), bleu pour le routinier ;
  - CTA en largeur auto ;
  - pas de liseré d'accent, pas de majuscules ;
  - un chiffre est toujours nommé en texte ;
  - pas de pills pour un choix 1-parmi-N (`.ap-tabs`).
- Copy : anglais, sans tiret cadratin. La première personne vaut pour Archie seulement : les agents de
  l'Inbox sont nommés (« Moderation hid… »).
- Event wiring en délégation sur la racine, `html` / `raw()` comme ailleurs.

### Les structures retirées sont rouvertes (décision du 2026-12-08)

Ce qui est rouvert, ce sont des **structures**, pas des fonctionnalités.

## La barre visuelle

Unifier le code ne suffit pas. La passe est réussie si les captures montrent un saut visible : la
hiérarchie se lit en un coup d'œil, les groupes se voient sans lire, la page a l'air finie. Une page qui
sort identique à l'œil, avec du code plus propre, est un échec de la passe.

Si le MCP Mobbin est disponible, cherches-y des écrans d'inbox, de file de revue et de réglages d'agent
pour nourrir les têtes de page et les cartes. Pour chaque choix fort, garde une seule référence.

## 1. Capturer l'avant (aucun code)

1. Lance l'app : `preview_start {name: "archie"}`, `?ff=agenticInbox`, puis recharge. Parcours chaque page
   à la main avant de capturer.
2. Les captures doivent être reproductibles, sinon l'avant/après ne prouve rien. Reprends l'outillage du
   polish d'octobre (`docs/audits/2026-10-30-ui-polish/README.md`, § méthode) :
   - `scripts/ui-capture.mjs` (Playwright) avec le storage vidé, l'horloge figée et les animations coupées ;
   - `scripts/ui-diff.mjs` pour le diff.

   Ajoute les plans de l'Inbox dans `scripts/ui-capture.config.json`, avec le flag dans l'URL, s'ils n'y sont
   pas encore. Capture à 1440 et à 1024 :
   - chaque page ;
   - le panneau d'agent ouvert et fermé ;
   - le détail d'Activity ;
   - le drawer du post et le popover Why de To review ;
   - Stack et List ;
   - la sélection multiple et le refus groupé ;
   - les états vides (agent Off, file vide, filtres sans résultat) ;
   - Red lines ;
   - un agent prêt pour Auto.

   Garde-les dans le scratchpad de la session, pas dans `docs/` : ce sont les « avant » de l'artifact.

3. Fais la liste des actions (§ Invariants) avant la première ligne de code.

## Backlog connu (inventaire du 2026-12-08, à vérifier)

**Pièces en plusieurs versions → une seule chacune, dans `ui.js` :**

- **Avatar.** `agAvatar` (`.ai-agav`), `meAvatar`, « you » écrit en ligne en `ap-avatar size-24`,
  le propriétaire en ligne, `teamAvatar`, `who()`. « Vous » est dessiné de deux façons. Il y a
  aussi `agBadge` (`.ai-agb`) et, dans les onglets, l'icône colorée nue. → Une seule fonction agent / personne.
- **Chiffre / métrique.** `stat()`, `row()` (deux copies identiques), `fig()`, `fact()`,
  `.ai-eshead__n`, `.ai-meter__legend b`, les comptes de `.ai-eshead__why`. → Un composant « chiffre nommé ».
- **Statut.**
  - `modePill` ;
  - `actStatus`, le statut en ligne de `logTable` et `statusPill` dans `panel()` : le même balisage ;
  - les `ap-status` ad hoc (Recommended, N to review, tags de source).

  → Un helper de statut, une table d'états → variante DS.

- **Bulle / fil de conversation.** `.ai-msg`, `.ai-bubble`, `.ai-thread__bubble`, `.ai-dm`,
  `.ai-feed__said`. Il y a deux `thread()` (dans `pages.js` et dans `ui.js`) sur la même classe
  `.ai-thread`, définie deux fois en CSS avec des gaps différents. → Une bulle, un fil.
- **Carte d'objet.** `.ai-card`, `escCard`, `.ai-pc`, `.ai-post`, `.ai-postcard`, `.ai-act__post`,
  `.ai-agent`. La tête « auteur + méta » est répétée (`.ai-card__head`, `.ai-pc__head`). → Une carte et une tête d'auteur.
- **Panneau latéral.**
  - Le docké `.ai-ovpanel` sert à l'Overview et à Activity, avec deux têtes quasi identiques.
  - Le fixe `.ai-panel` + `.ai-scrim` a des têtes dupliquées en CSS.

  → Un panneau, deux hôtes au plus.

- **Table d'activité.** `logTable` (`.ai-log`, table brute) sur Escalations, `ap-table` sur Activity,
  avec des colonnes qui se recoupent. → Une seule.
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
- **Tête de page.** Chaque page a la sienne.

**Une action, un bouton :**

- **Switch to Auto** est orange partout. Aujourd'hui il est stroked grey dans la nudge de To review.
- **Review** apparaît sous quatre formes. Choisis une forme par contexte (carte, panneau, en-tête) et
  tiens-la.
- **Undo** apparaît sous trois formes.
- **Lien vers les escalations** : deux formes.
- **Qui a agi** : écrit « Agent in Auto » sur Escalations et « On its own » sur Activity.

**États vides.** `empty()` affiche toujours `rounded-check`, même pour « is off » et « No activity ».
Ailleurs, l'état vide est une ligne de texte. → Un état vide DS, une icône qui dit l'état.

**Ménage.**

- Classes sans CSS : `.ai-lede`, `.ai-tabs`, `.ai-radio`, `.ai-auto__opts`, `.ai-act__msgcell`,
  `.ai-act__outcell`.
- Règle morte : `.ai-config`.
- Collisions de noms : `.ai-feed` et `.ai-thread`.
- Double calcul de `owner` / `who` dans `escPage`.

## 2. Review : deux lentilles, six findings au plus

- **Lentille design** : `impeccable` en critique, à l'intérieur de `/design-guidelines` (le DS décide comment).
- **Lentille usage** : `ux-heuristics` (Nielsen + Krug) sur les parcours de la feature : revoir et envoyer une
  suggestion, refuser avec une raison, passer un agent en Auto, reprendre une escalation, annuler une action
  dans Activity. Garde ce qui touche la compréhension, la confiance, l'annulation, les états vides, de
  chargement et d'erreur.
- Le backlog ci-dessus est une source de findings parmi d'autres, pas une liste à épuiser.
- **Pré-sélection sans demander** : toutes les findings de sévérité ≥ 2, **six au plus**, les plus graves
  d'abord.
- **Une finding = une règle + une preuve à l'écran + un fix.** La règle vient, dans cet ordre, des Invariants,
  des docs de référence, des règles UI de `~/.claude/CLAUDE.md`, des tokens et composants du DS, ou d'une
  heuristique nommée. Pas de goût personnel non sourcé.
- **Cohérence** : chaque fix cherche le même motif ailleurs dans l'Inbox et le corrige partout, à la racine
  (la pièce partagée de `ui.js`), pas page par page.
- **Delight** : au plus un « moment » (micro-interaction, copy plus humaine, état vide plus utile), seulement
  s'il sert la compréhension.
- Au moins une amélioration **visible** ; les détails invisibles (1 px, un token équivalent) ne suffisent pas
  seuls.

## 3. Implémenter

- Le diff le plus court qui règle la cause.
- Pas de bouton mort, tout s'explique, tout s'annule.
- Ajoute un token d'app dans `styles/tokens.css` seulement s'il manque. Remplace les anciennes versions d'une
  pièce et supprime-les : `.ai-*` doit sortir plus court.

## 4. Vérifier

- `npm run bump`, puis `npm run check:ds`, `check:versions`, `check:dead`, `check:templates`.
- Effet **visible** du JS dans le navigateur : une entrée en cache fige l'ancien graphe d'imports.
- La liste des actions du début : chacune marche encore, avec le même résultat. Coche-la.
- **Balayage systématique**, à 1440 et à 1024, de toutes les pages, onglets, panneaux et états (un onglet ou
  un état vide n'est pas une preuve) :
  - un élément qui dépasse de sa carte sans conteneur de défilement ;
  - un scroll horizontal de page ;
  - un texte coupé par son conteneur sans points de suspension (`scrollWidth > clientWidth`, `overflow` ≠
    visible/auto/scroll, `text-overflow` ≠ ellipsis), hors `.sr-only` ;
  - une erreur console ;
  - un focus invisible.
- Captures « après » aux mêmes cadrages que les « avant ».
- Un échec que tu ne sais pas corriger en deux essais : arrête-toi et préviens Matt avec la cause.

## 5. Livrer

- **Un commit**, message en anglais, sujet `UI next level: <résumé>`. Corps : les findings (règle / preuve /
  fix), ce qui a été écarté et pourquoi.
- `git fetch`, puis `git merge origin/main` (jamais de rebase). Un conflit de `?v=` se règle avec
  `node scripts/cache-version.mjs set <max+1>`, jamais `npm run bump`. Relance les checks sur le résultat,
  puis `git push origin HEAD:main`.
- **Exception** : une refonte qui change une page entière ou un parcours reste sur la branche du worktree ;
  préviens Matt au lieu de pousser.
- Publie un **artifact avant/après** : une section par finding, les deux captures côte à côte, la règle et ce
  qui a changé en trois lignes. Donne le lien.

## Docs

- Rien de visuel dans `docs/` : ni mise en page, ni taille, ni « ne pas reproposer » (l'UI est en
  exploration). Les captures et le raisonnement vont dans l'artifact.
- `docs/reference/FEATURES.md` §21 seulement si un objet, un comportement ou le nom d'une pièce partagée de
  `ui.js` change. Ne touche pas à `CLAUDE.md`.
