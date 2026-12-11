# APub — Publishing agentique (FS `aPub`) — prompts d'agents

Sept prompts, chacun dans **sa propre session**, dans cet ordre. Colle le **Contexte commun** en tête de chaque prompt.

```
P1 Directions ─▶ Matt choisit ─▶ P2 Fondation (seule) ─┬▶ P3a Calendar ──────────────┐
                                                       ├▶ P3b Drafts, Library, Queues├▶ P4 Pont chat ─▶ P5 Polish
                                                       └▶ P3c Agents ────────────────┘
```

P3a, P3b et P3c tournent **en parallèle, chacune dans son propre worktree** (un checkout partagé tombe dans le piège du bump partiel de `?v=`), sur des fichiers disjoints : P2 pose tous les points de couture partagés. Chacune pousse vers `main` par merge.

Rédigé le 2026-12-11. Les chemins et numéros de ligne datent de ce jour : vérifie-les.

## Contexte commun (à coller en tête de chaque prompt)

Repo `rebel-racoon` (prototype vanilla JS, pas de build). Lis `CLAUDE.md`, puis `docs/reference/CONCEPTS.md` (§3, §4, §6), `FEATURES.md` §5 (Scheduling), §12 (flag `newNav`), §17 (Topic Feed), §21 (Agentic Inbox), `DECISIONS.md` (settings must not aggregate, flag forcing, Topic Feed : quatre champs, deux verbes), `STORES.md`, `ROUTES.md`. Le FS s'appelle **`aPub`** (« APub — Agentic Publishing », groupe New surfaces, OFF par défaut) et **force `newNav`**. Flag OFF : rien ne change, Calendar et Drafts restent des placeholders.

**Ce qu'on construit.** Publishing dans Archie : les écrans de la prod d'Agorapulse (Calendar, Drafts, Library + Queues, Grid Instagram, Notes) **repensés agent-first**, et cinq agents de publication qui proposent, préparent ou agissent. La prod est un **inventaire** (ci-dessous), pas une mise en page : chaque feature de l'inventaire est présente, ou retirée nommément avec sa raison dans ton rapport.

**Les arbitrages de Matt (fermés) :**

- **Cinq agents globaux** (comme l'Inbox, pas un par Playbook ; le cinquième ajouté en P1) : **Planner** (bâtit le plan de la semaine pour les jours vides, depuis les Topics To review qu'aucune carte n'utilise, les notes, Library et la cadence du Playbook ; un plan à approuver en bloc), **Trends** (un Topic Trending → un post écrit, posé en fantôme sur un créneau), **Curator** (nom provisoire : un Topic To review → un post à écrire, avec son angle, sans créneau tant que l'humain ne le prend pas), **Recycler** (posts Published → republier ou décliner, queues evergreen ; republier reste toujours à ses cartes, jamais au plan), **Guardian** (posts en échec : fix / retry, meilleur créneau, fenêtre d'envoi, Pause all). Une carte et le plan ne partagent jamais un post, un Topic ni un post publié. Chaque proposition **porte son Playbook** : le `feedId` de son Topic, sinon le `playbookId` du post d'origine (le post publié que le Recycler reprend, le post en échec que le Guardian répare). Jamais « le Playbook du profil » : deux Playbooks peuvent publier sur un même compte (CONCEPTS §1). Les top posts de `top-posts-store` ne portent pas de Playbook : le Recycler lit les posts **Published** du store de publication, qui en portent un (P2 les seede avec leurs métriques).
- **Le Topic Feed est le moteur de recommandation.** Les agents le **lisent** (`topics-store`, `topic-feeds-store`). Ils n'écrivent jamais la Map de triage, n'ajoutent aucun verbe au feed (il n'en a que deux : Use in chat, Ignore). **Seule une approbation humaine** d'une proposition tirée d'un Topic appelle `markUsed` (c'est l'utilisateur qui répond « déjà utilisé ») ; un agent en **Act** ne touche jamais le Topic : il garde ses Topics consommés dans son propre état (pour ne pas les reproposer) et l'Activity dit « From the topic … ». Une proposition cite son Topic et l'ouvre avec le renderer d'article existant (`topic-article.js`, un article, plusieurs hôtes).
- **Autonomie par action : Suggest · Draft · Act** (le modèle Atlas de protopulse) : un niveau par action d'agent, presets Cautious / Balanced / Autonomous, actions verrouillées « Always you » (ex. nommer un concurrent). Ce n'est **pas** le Off/Suggest/Auto de l'Inbox : ne réutilise pas `S.mode` d'agentic-inbox. Tout ce qu'un agent fait en **Act** passe par la **fenêtre d'envoi** (10 min avant, « It goes out at 18:30 unless you stop it. ») et respecte **Pause all publishing** (« Atlas keeps planning and drafting; nothing is published. », à réécrire à la 1re personne de l'agent).
- **La revue vit dans Publishing** : un lieu « Needs you » propre à Publishing + les propositions en fantômes dans le calendrier. La config des agents vit sur **une page Publishing scopée aux agents de publication**, jamais dans Inbox › Permissions ni dans une page de settings globale.
- **Un seul stock** : ce qui quitte un chat (Schedule, Save as draft, Assign for review) atterrit dans APub, et un post d'APub né dans un chat peut s'y rouvrir. `posts-store` reste **par session** (CONCEPTS §3) : le stock partagé est `schedule-store.js`, qui grandit en store de publication.
- **Rien n'écrit le Playbook en silence.** « Tu as choisi X deux fois, en faire une règle ? » se propose (Add to Voice profile / au Playbook), comme les voix (DECISIONS « One voice per network »).

**Inventaire prod (plancher de features, à cocher).** ⚠️ Relevé le 2026-12-11 sur un checkout platform **périmé** (branche feature du 2026-11-19, variantes Flagsmith non vérifiées) : c'est une checklist **à re-vérifier**, pas une vérité. Re-vérifié en P1 sur `origin/master` @ 78555c67 (il n'y a pas d'`origin/main`), corrections dans l'artifact P1. Source : `~/code/platform`, **lis `origin/master` en lecture seule** (`git -C ~/code/platform show origin/master:<path>`, `git -C ~/code/platform grep <x> origin/master -- <dir>`), ne checkout rien ; le checkout local est une vieille branche. Variantes de référence : nav v2 (`content-publishing-calendar-filters-rework`), list redesign, weekly view redesign, saved views. Raccourcis : `PUB = content/publishing/frontend`, `CAL = PUB/libs/publishing/calendar`, `LIB = content/library/frontend`, i18n `frontend/apps/web/src/assets/i18n/en.json`.

- **Calendar** (`PUB/apps/publishing-mfe/src/app/publishing-route/+calendar/`) : vues **List · Week · Month · Grid** (Grid = Instagram, `?calendarViewMode=`) ; pas de vue Day, le **panneau jour** (`+timeline`) s'ouvre à droite. Sélecteur de profils multi. Toolbar : saved views, Today, ‹ ›, sélecteur de période, timezone, **Create post** (menu : Create note), More actions (notes, weekends, highlight des groupes, Export Calendar / CSV), Filters (Post status, Labels, Media, Organic / Paid, Post / Story / Reel, Assigned to, Created by), recherche « Search post content », « Assigned to me (n) ». Statuts filtrables : Scheduled, Queued, Pending, Published, To approve, Assigned to me, Failed, Rejected, Draft. Cartes : avatar, réseau, heure, aperçu du média par type, labels, Boosted / Paid, en-tête d'approbation. Drag & drop. Survol d'un jour : Add note, Create post à cette date. List : groupée par jour, ligne « now », colonnes quand / quoi / labels / état, menu (Publish now, Duplicate, Delete, groupe), bulk ≤ 200 (Approve, Delete, Label, Send for approval, Edit), panneau détail, états vides « No posts match these filters » / « Nothing scheduled for this period » / « No profile selected ».
- **Notes** : titre, corps, une couleur sur 10, début / fin, profils.
- **Post** (`PUB/libs/publishing/commons/model/src/lib/`) : un groupe (parent) = un post par profil ; statut, date, type (text, link, photo, video, carousel, document, poll ; format Feed / Story / Reel), labels, assignés, workflow d'approbation (single / all, Rejected = unapproved + `approvalRejected`), commentaires internes / client, `failureMessage`, historique.
- **Drafts** (`PUB/libs/publishing/drafts/ui-smart/src/lib/drafts.component.html`) : catégories en accordéon (compteur, New draft, ⋯), tableau Content / Category / Post type / Creation date / Networks / Labels, filtres (recherche, Profile, Creator, Labels), bulk Edit / Move / Delete, Create draft (menu : Create category, Bulk import from CSV), « No drafts yet ».
- **Library** (`LIB/libs/library/`) : Asset library (images, vidéos, dossiers sur 4 niveaux, labels, Used / Unused, Creator, Grid / List, Upload, Design with Canva, Move, Add labels, **Publish** → composer avec le média, Deleted files) ; **Queues** (nom, couleur, profils, créneaux jour × heure, pause, intervalle de republication ; vues Content / Timeslots ; Add queued post).
- **Composer** : hors scope du proto. Toute entrée « Create post » / ouvrir un post ouvre **un panneau ou un dialog de post simple** (texte, profil, date, média, labels) ou **le chat** — tranché en P1.

**Le précédent à imiter** : `src/modules/agentic-inbox/` (port d'un proto externe : `state.js` l'état, `ui.js` les pièces, `pages.js` les pages, `screen.js` les événements, `mocks/agentic-inbox.js`, `styles/screens/agentic-inbox.css`), et `docs/prompts/clip-editor-redesign.md` pour la méthode.

**Code à réutiliser, pas à réécrire :** `schedule-engine.js` (`planSlots`, `PER_NETWORK_OPTIMAL`, le best time), `schedule-presets-store.js` (le rythme par Playbook), `topics-store.js` (`getTopicsForFeed`, `countToReview`, `topicStates`, `markUsed`), `topic-feeds-store.js` (`getFeedForPlaybook`), `topic-article.js`, `social-profiles.js` (`NETWORKS`, `renderAvatar`, `renderProfileTag`, `getConnectedProfiles`), `post-validation.js` (`validatePost`), `components/post-card.js`, `components/schedule-modal.js`, `components/assign-modal.js`, `org.js` (membres, `canApprove`), `modal-coordinator.js`, `handoff.js`, `url-state.js`, `store-utils.js` (`createNotifier`), et dans `modules/agentic-inbox/ui.js` les pièces à imiter (`fig`, `byWho`, `stackNav`, `empty`, le panneau latéral + scrim).

**L'exploration agentique à porter** : `~/code/protopulse` (React, lecture seule). Lis `PROMPT.md`, `design-plans/publishing-ideas.md`, `design-plans/agent-depth/atlas.md` + `atlas-log.md` (décisions prises et **rejetées**, à ne pas reproposer), `design-plans/calendar-rework.md`, `design-plans/simplify-publishing-video.md` (ce qui a été retiré), puis `src/features/publishing/` (`Plan.tsx`, `Ideas.tsx`, `ideasModel.ts`, `window.ts`, `guards.ts`, `slots.ts`, `failures.ts`, `queues.ts`), `src/data/agents.ts` (actions et phrases par niveau), `src/features/agents/autonomy.tsx`, `src/app/reducer.ts` (`fire`, `setLevel`, `actDecision`). Live : `mbousendorfer.github.io/protopulse`.

**Toujours** : DS Agorapulse via `/design-guidelines` (mode `html-prototype`), jamais le MCP `ds-css` ; règles UI de `~/.claude/CLAUDE.md` ; les agents parlent à la 1re personne dans leurs propres phrases (« I moved it to 18:30 »), Archie reste « I » ; une métrique est toujours nommée en texte ; aucun format vidéo par défaut ; `npm run bump` pour tout changement JS/CSS, vérifier un effet **JS visible** ; un ask = un commit sur `main`, fetch avant push, merge jamais rebase, conflit `?v=` → `node scripts/cache-version.mjs set <max+1>`. Les docs (`docs/reference/`) se mettent à jour dans le même commit ; aucune décision visuelle dans les docs ; ne touche pas `CLAUDE.md` sans demander à Matt.

---

## Prompt 1 — Directions (design, aucun code produit)

> _[Contexte commun]_
>
> **Ta mission :** proposer **3 directions** agent-first pour Publishing, chacune bâtie sur un modèle distinct de « qui fait quoi » entre les agents et l'humain :
>
> - **A. Le calendrier d'abord** : le calendrier reste le centre ; les agents y posent leurs propositions en fantômes, leurs moves annotés, la fenêtre d'envoi sur la carte ; « Needs you » est une colonne ou un tiroir.
> - **B. La revue d'abord** : la page d'arrivée est « Needs you » (plans, idées, fixes, tri par geste, une décision visible par ligne), le calendrier est la vue de vérification.
> - **C. Libre** : ta meilleure idée (ex. un plan de semaine vivant qu'on édite comme un document, le calendrier en dérivant).
>
> Commence par lancer le proto (`preview_start {name: "archie"}`, ⇧D → New Nav + Agentic Inbox ON, recharger) et parcours l'Inbox agentique, le Topic Feed, la modale Schedule, le panneau Drafts d'un chat. Ouvre protopulse en live et parcours Publishing (Ideas, Plan review, Calendar, Queues, Agents › Autonomy). Charge `/design-guidelines`, `agorapulse-product`, `impeccable`. Si le MCP Mobbin répond, cherches-y des calendriers de publication et des files de revue (Buffer, Later, Hootsuite, Sprout, Linear Triage, Superhuman).
>
> Pour chaque direction, donne :
>
> - la carte des écrans et des routes (où vivent Calendar et ses 4 vues, Drafts, Library, Queues, Notes, Needs you, la page des agents, l'Activity) ;
> - comment un agent apparaît : fantôme, annotation, carte de revue, panneau de proposition (« Why I suggest this » avec ses preuves, le Topic cité, « Ask for changes », angles en un clic) ; comment se lit chaque niveau Suggest / Draft / Act sur une carte ;
> - les 4 parcours suivants comptés en clics :
>   1. lundi 9 h : voir ce que les agents ont fait ce week-end, approuver le plan de la semaine sauf 2 posts, déplacer un post, relancer un post en échec ;
>   2. un Topic devient Trending → idée posée mardi 18:30 → la faire réécrire plus courte → la programmer ;
>   3. passer « Recycler › republish » en Act → la fenêtre d'envoi apparaît → stopper un post (raison) → Pause all ;
>   4. un draft écrit dans un chat → Schedule → le retrouver dans le Calendar → le rouvrir dans son chat ;
> - ce que devient le composer (panneau de post simple ou chat) et pourquoi ;
> - la checklist de l'inventaire prod : où vit chaque feature, ou pourquoi elle part ;
> - ce qu'elle reprend ou refuse d'Atlas (cite `atlas-log.md` quand tu refuses ou reprends un rejet).
>
> Livre-les en **un artifact publié** (maquettes HTML avec le vrai DS via CDN, les 3 côte à côte, les parcours annotés), et termine par ta recommandation. Ne touche à aucun fichier du repo ; aucun commit.

## Direction retenue (P1, choisie par Matt le 2026-12-11)

Maquettes, parcours comptés, inventaire et Atlas : l'artifact P1, https://claude.ai/artifact/Tt9C1KTjU3tUVZeHhVaQkx (D, « Up next »).

**Décidé par Matt**

- **Direction D, « Up next »** : Publishing s'ouvre sur les posts à proposer, le calendrier est un onglet (A, C, E écartés).
- **Le Topic Feed est une source visible** des posts : chaque post qui en vient nomme son Topic et l'ouvre (`topic-article.js`). Le feed garde ses deux verbes ; Not now / Dismiss répondent à la proposition, jamais au Topic ; `markUsed` seulement quand l'humain programme ; jamais un Topic ignoré.
- **Un cinquième agent, Curator** (nom provisoire) : il lit les Topics To review ; Trends garde les Topics Trending. Les agents passent de quatre à cinq.

**Proposé, validé par Matt le 11 décembre**

- Nav : Publishing › Up next (compteur Needs you) · Calendar · Drafts · Library · Agents · Clips.
- **Up next** (`/publishing`) : une phrase de synthèse (« See them » ouvre sur place ce que les agents ont fait seuls) ; trois compteurs nommés (Published, Scheduled, Topic Feed) ; **Needs you** une carte à la fois, du plus urgent au moins urgent (sort dans les 10 min, en échec, daté comme le plan, le reste), J / K / A, `?needs=1` en plein écran ; **Ready to schedule** (niveau Draft : post écrit, créneau, fantôme dans le calendrier) ; **From your Topic Feed** (niveau Suggest : post à écrire, son angle, pas de créneau ni de fantôme). 8 propositions ouvertes au plus.
- Le mot : « proposed post », jamais « idea » (une Idea est un insight tiré d'une source).
- **Le panneau d'une proposition** (`?proposal=`) est le composer : le post comme sur le réseau, « Why I suggest this » chiffré, le Topic cité, angles en un clic, « Ask for changes », « Good until », Not now (demain 8 h) · Dismiss: why? (Off-brand · Not timely · Already covered). « Create post » ouvre le même panneau vide.
- **Le plan de la semaine** (`/publishing/plan/:week`) : celui du Planner, pour les jours vides, à partir des Topics To review qu'aucune carte n'utilise, des notes, de Library et de la cadence du Playbook ; une seule décision, un tick par post, « What changes if you approve now », Approve plan (n of m), Request changes → v2, Reject. Une carte et le plan ne partagent jamais un post ni un Topic ; republier reste aux cartes du Recycler.
- Trends : Topics Trending seulement (les jours vides vont au Planner).
- **Calendar** : celui de la prod, avec les marques des agents (fantôme d'une proposition Draft, To approve pour le plan, « Moved by Guardian from 12:00 · Undo »).
- Pas de rythme par réseau (une cadence par Playbook existe, pas plus) ; pas de piliers.

## Prompt 2 — Fondation (seul, avant tout le reste)

> _[Contexte commun]_ + **Direction retenue : _[coller ici la section « Direction retenue » ci-dessus]_**
>
> **Ta mission :** poser tout ce que les trois sessions suivantes partagent, pour qu'elles travaillent sur des fichiers disjoints. Pas d'UI finie : des écrans squelettes branchés sur les vraies données.
>
> 1. **Le flag** : `aPub` dans `src/ff-catalog.js` (groupe New surfaces, `tip`, `hides`). `forcedBy` de `newNav` accepte une **liste** (`["agenticInbox", "aPub"]`), lue dans `isFlagOn` (`src/feature-flags.js` l. 75) ; la ligne New Nav de l'Admin s'affiche ON et désactivée sous l'un ou l'autre. Mets à jour DECISIONS « A flag that needs another one forces it ».
> 2. **Le store de publication** : fais grandir `src/schedule-store.js`. Des posts complets : `id`, `groupId` (un groupe = un post par profil), `profileId`, `network`, `playbookId`, `status` (`draft · scheduled · queued · unapproved · pending · published · failed`, Rejected = `unapproved` + `approvalRejected`), `when` (null pour un draft), `text`, `media`, `format`, `labels`, `categoryId`, `assigneeIds`, `createdBy`, `origin` (`{ kind: "chat", sessionId, postId }` · `{ kind: "agent", agent, proposalId }` · `{ kind: "manual" }`), `failure`, `history`. Garde la signature de `getQueue`, `getQueueOn`, `busyCountsByDay`, `addToQueue` pour `schedule-modal.js`, `schedule-modal-legacy.js`, `session/drafts-asks.js` (vérifie qu'il n'y en a pas d'autres). Ajoute les lectures par période / statut / profil / Playbook et les écritures (move, status, duplicate, delete, labels), notifier de `store-utils.js`. Les notes, catégories, assets, queues : dans le même module ou à côté, décide et documente dans `STORES.md`.
> 3. **Les seeds** `src/mocks/apub.js` (re-exporté par `src/mocks.js`), relatifs à aujourd'hui comme `mocks/schedule.js` : ~6 semaines de posts sur les Playbooks seedés et les six réseaux, tous les statuts (dont 2 Failed avec une vraie raison, 3 To approve dont 1 Rejected), des notes, 3 catégories de drafts, ~30 assets en dossiers, 2 queues ; les agents, leurs actions (phrase par niveau, niveau par défaut, verrouillées) et un historique d'activité de 14 jours ; des propositions **qui citent de vrais Topics seedés** (`getTopicsForFeed`). Pas de seed en `new-alt` hors config (catalogue d'agents et d'actions = config, comme `topics-catalog.js`).
> 4. **Les routes** de la direction retenue dans `src/app.js`, déclarées **avant** les placeholders ; flag OFF → le placeholder pour `/calendar` et `/drafts`, `/` pour les autres. Mets `NON_ARCHIE` et la nav à jour dans `src/components/sidebar/new-nav.js` (Publishing › Up next avec le compteur « Needs you », Calendar, Drafts, Library, Agents, Clips).
> 5. **Le module** `src/modules/apub/` : `screen.js` (routing interne + délégation `data-apub-*`) qui **dispatche à un handler exporté par surface** (`calendar/index.js`, `drafts/index.js`, `assets/index.js`, `agents/index.js` : `render(target, params)` + `onClick` / `onChange` ; Up next, Needs you et le plan vivent dans `agents/`), pour qu'aucune session suivante n'ait à toucher `screen.js`. Un sous-dossier par surface (`assets/`, jamais `library` : `src/library.js` = les ideas), chacun avec un rendu squelette qui liste ses vraies données. Styles `styles/screens/apub-*.css`, un fichier par surface, déjà liés dans `index.html`.
> 6. **Les contrats partagés**, pour que P3a et P3c ne s'attendent pas :
>    - **Les propositions** dans `src/modules/apub/state/` : leur forme (`id`, `agent`, `action`, `playbookId`, `topicId?`, `sourcePostId?`, `slot` (`when`, `profileId`), `post` proposé, `why[]` (preuves chiffrées et nommées), `confidence`, `level` (suggest · draft · act), `status` (pending · approved · dismissed · snoozed · done · undone), `history`) et leur API (lire par période / agent / statut, `approve`, `dismiss(reason)`, `snooze(until)`, `undo`), seedées. P3a les **lit** pour rendre les fantômes ; P3c les **produit** et câble les gestes.
>    - **Les hooks** dans `src/modules/apub/hooks.js` : la liste des `data-apub-*` des emplacements agentiques du calendrier (fantôme, annotation de move, badge de fenêtre d'envoi, ligne Now) et ce que chacun porte (`data-apub-proposal="<id>"`…). P3a les rend, P3c s'y branche ; aucun des deux ne l'édite sans le dire dans son rapport.
>    - `package.json` : le script `check:apub` → `scripts/check-apub.mjs`, un stub qui passe, que P3c remplira.
> 7. **Docs** : FEATURES §22 avec **une sous-section vide par surface** (Calendar, Drafts, Library & Queues, Agents) que chaque session remplit seule, plus le tronc commun (objets, routes, flag, store — rien de visuel) ; ROUTES, STORES, CONCEPTS §4/§6 et GLOSSARY (les statuts de Publishing ; « draft » = non publié reste vrai dans le code), FEATURES §14 (le flag). Demande à Matt avant d'ajouter la ligne `aPub` à la table de `CLAUDE.md`.
>
> Pour les seeds : les posts **Published** portent leurs métriques (impressions, engagement, clics, nommées) et leur `playbookId`, c'est ce que le Recycler reprend.
>
> Vérifie : flag OFF, la modale Schedule d'un chat et son calendrier marchent comme avant ; flag ON, chaque route rend ses données. Tous les `check:*` passent. Un commit.

## Prompt 3a — Calendar (parallèle à 3b et 3c)

> _[Contexte commun]_ + **Direction retenue : _[idem]_** + _« La fondation est sur `main` (commit _[sha]_) : lis FEATURES §22 et STORES avant tout. »_
>
> **Ta mission :** le Calendar complet dans `src/modules/apub/calendar/` et `styles/screens/apub-calendar.css` **seulement** (les autres sessions tiennent `drafts/`, `assets/`, `agents/`). Vues **List · Week · Month · Grid** (Grid = Instagram), le panneau jour, la toolbar et les filtres de l'inventaire, saved views, timezone, notes (créer, éditer, afficher / masquer), drag & drop (un post déplacé garde son groupe ; un post Published ne bouge pas), le bulk de la List, ses états vides, Create post et l'ouverture d'un post selon la direction retenue. Les **emplacements agentiques** (fantôme sur un créneau, annotation « Moved by … from 12:00 », badge de fenêtre d'envoi, ligne « Now ») se rendent depuis les propositions de `modules/apub/state/` (lecture seule), avec exactement les hooks de `modules/apub/hooks.js` : P3c y branche les gestes. Ne touche ni `screen.js`, ni `state/`, ni `hooks.js` ; s'il te manque quelque chose, dis-le dans ton rapport. Remplis seulement la sous-section Calendar de FEATURES §22.
>
> Réutilise `post-card.js` pour l'aperçu d'un post, `renderAvatar` / `renderProfileTag`, `post-validation.js` (un post invalide le dit), `.ap-tabs` / `.ap-action-dropdown` pour les contrôles segmentés (le segmented control du DS est Angular-only), `modal-coordinator.js` pour tout dialog, le panneau latéral + scrim de l'Inbox (`PANEL-SIDEBAR-RULES.md` règle 15). Vue d'état dans l'URL (`?view=`, `?date=`, filtres), écrite comme le fait le Topic Feed. Testé à 1280 et 1440 px, clavier compris. `check:ds` vert. Un commit, docs à jour (FEATURES §22, rien de visuel).

## Prompt 3b — Drafts, Library, Queues (parallèle)

> _[Contexte commun]_ + **Direction retenue : _[idem]_** + _[sha de la fondation]_
>
> **Ta mission :** dans `src/modules/apub/drafts/`, `src/modules/apub/assets/`, `styles/screens/apub-drafts.css`, `apub-assets.css` **seulement** :
>
> - **Drafts** : catégories (créer, renommer, supprimer, compteur, New draft), le tableau et ses colonnes, filtres, bulk Edit / Move / Delete, Duplicate / Move to…, l'état vide. Un draft venu d'un chat le dit et rouvre son chat (`origin.sessionId`, `navigate`). Bulk import CSV : un dialog simulé honnête (aperçu de lignes, puis les drafts créés), ou retiré avec sa raison.
> - **Library** : Asset library (dossiers sur 4 niveaux, Grid / List, filtres Type / Used / Labels / Creator, recherche dans le dossier ou partout, Upload réel via file picker en mémoire, Create folder, Move, Add labels, Delete → Deleted files → Restore), **Publish** sur une sélection → le post simple ou le chat avec ces médias ; « Used in N posts » lisible. Design with Canva : un bouton honnête (« not in the prototype ») ou retiré.
> - **Queues** : liste, créer / éditer (nom, couleur, profils, créneaux jour × heure, pause, intervalle de republication), vues Content / Timeslots, Add queued post ; les posts `queued` apparaissent dans le Calendar aux créneaux de leur queue (lecture via le store, pas d'import de `calendar/`).
>
> Même boîte à outils que 3a. Ne touche ni `screen.js`, ni `state/` hors des catégories / assets / queues, ni `hooks.js`. Un commit, seulement les sous-sections Drafts et Library & Queues de FEATURES §22.

## Prompt 3c — Les agents (parallèle)

> _[Contexte commun]_ + **Direction retenue : _[idem]_** + _[sha de la fondation]_
>
> **Ta mission :** la couche agentique dans `src/modules/apub/agents/`, `scripts/check-apub.mjs` et `styles/screens/apub-agents.css` **seulement**. Tu produis les propositions par l'API de `modules/apub/state/` et tu branches tes gestes sur les hooks de `modules/apub/hooks.js` (le Calendar les rend, en parallèle de toi) ; ne touche ni `calendar/`, ni `screen.js`, ni `hooks.js`. S'il te manque un hook ou un champ, dis-le dans ton rapport. Pas de déclencheur dans l'Admin (fichier partagé) : l'horloge de démo et les déclencheurs vivent dans ton module.
>
> 1. **Le moteur** (pur, testable, sans DOM) : chaque agent lit le Topic Feed de chaque Playbook (`getFeedForPlaybook`, `getTopicsForFeed`, `topicStates` : Trending, To review ; jamais un Topic ignoré), le calendrier (trous : un jour futur sous 2 posts sur un réseau du Playbook), le rythme (`schedule-presets-store`, `schedule-engine` : `planSlots`, best time), les posts Published du store et leurs métriques (le Recycler ; `top-posts-store` n'a pas de Playbook), les posts Failed. Il produit des **propositions** typées (plan de semaine, post proposé sur créneau, post à écrire, republication, fix / retry, meilleur créneau) qui portent `agent`, `action`, `playbookId`, `topicId?`, `why` (preuves chiffrées et nommées), `confidence`, le post proposé. Déterministe ; une horloge de démo et des déclencheurs scriptés pour qu'il se passe quelque chose pendant une démo (le patron `fire()` de protopulse). Remplis le self-check `scripts/check-apub.mjs` (`npm run check:apub`, sur le modèle des autres `scripts/check-*.mjs`).
> 2. **L'autonomie par action** : Suggest (la proposition attend), Draft (le post est écrit et posé en To approve / fantôme, rien ne part sans toi), Act (l'agent agit seul, journalisé, Undo 30 min, fenêtre d'envoi 10 min avant publication). Presets Cautious / Balanced / Autonomous, « Always you » verrouillé, la ligne d'impact (« About N more a week handled alone »). Passer une action en Act résout ses propositions en attente, avec la raison dans l'Activity. Garde-fous appliqués en code : 3 posts par profil et par jour, Pause all, une alerte critique suspend (si l'Inbox en a une, lis-la ; sinon scripté).
> 3. **Les surfaces** de la direction retenue : **Up next**, la page d'arrivée (synthèse, trois compteurs nommés, Ready to schedule, From your Topic Feed, 8 propositions ouvertes au plus), « Needs you » (une carte à la fois, du plus urgent au moins urgent, J / K / A, une décision visible, les autres sous « Other ways », « Why? », `?needs=1` en plein écran), le **Plan review** du Planner (inclure / exclure post par post, « What changes if you approve now », Approve plan (n of m), Request changes → v2 avec diff, Reject), le panneau d'une proposition (preuves, le Topic cité ouvert par `topic-article.js`, « Ask for changes » qui réécrit en place, angles en un clic, refus honnête quand la matière manque), la page des agents (chaque agent, ses actions et niveaux, son activité sur 14 jours, chiffres nommés), l'**Activity** (Done, Approved by you, Edited by you, Rejected, Undone ; filtres ; Undo là où c'est réversible), la fenêtre d'envoi et Pause all publishing / Resume.
> 4. **Approuver** (toi, humain) une proposition écrit le post dans le store (statut selon le niveau), appelle `markUsed` si elle vient d'un Topic, et la journalise. En Act, l'agent écrit le post mais ne touche jamais le Topic (il le retient dans son propre état). « Not now » (revenir demain 8 h) et « Dismiss: why? » (Off-brand · Not timely · Already covered) sont des réponses à la proposition, **pas** un triage du Topic. Deux choix identiques → la proposition de règle, envoyée au Playbook comme une proposition visible, jamais écrite.
>
> Un commit, seulement la sous-section Agents de FEATURES §22 (et DECISIONS si tu tranches quelque chose de neuf : écris-le).

## Prompt 4 — Le pont chat ↔ APub (après 3a, 3b, 3c)

> _[Contexte commun]_ + _« Calendar, Drafts, Library et les agents sont sur `main` : lis FEATURES §22. »_
>
> **Ta mission :** un seul stock, sous le flag seulement.
>
> - **Schedule** (modale d'un chat, `schedule-modal.js` ; et le plan du chat, `session/drafts-asks.js`) écrit des posts complets avec `origin: chat` ; le toast mène au Calendar sur la date. **Save as draft** (`right-panel/drafts-view.js` → aujourd'hui `folders-store`) crée le draft dans APub, la modale de dossier devient le choix de **catégorie** de Drafts. **Assign for review** (`assign-modal.js`) le pose en To approve, assigné. Undo des trois défait aussi l'écriture dans APub.
> - Le calendrier de la modale Schedule lit les posts d'APub (statuts et réseaux), et ses fantômes d'agents s'il y en a sur le jour.
> - Depuis APub, un post né dans un chat s'ouvre dans son chat (`navigate` + focus du draft), et « Write it in a chat » sur une proposition d'agent ou un créneau vide ouvre un chat sur le bon Playbook (`?contextId=`), avec un handoff **posé et consommé** dans le même commit (ROUTES § Handoffs).
> - Flag OFF : diff nul de comportement ; vérifie les trois gestes du panneau Drafts et la modale.
>
> Un commit, docs à jour (FEATURES §4, §5, §22, ROUTES).

## Prompt 5 — Polish, audit, docs

> _[Contexte commun]_
>
> **Ta mission :** passe qualité sur tout APub. Coche l'inventaire prod ligne à ligne contre l'app (tableau présent / retiré + raison). Parcours les 4 journeys du Prompt 1 et compte les clics contre la direction. `/design-guidelines` (audit) puis `impeccable` (critique et polish) : un seul système dans les quatre surfaces, aucun composant inventé, bleu = navigation / CTA routinier, orange = action d'agent ou d'IA, métriques nommées, états vides et d'erreur partout, clavier, 1280 px. Mesure dans le navigateur chaque élément frère quand tu en restyles un. Copie via `/stop-slop`, pas de tirets cadratins, les agents en « I ». Vérifie que flag OFF ne laisse aucune trace. `npm run check:dead` : supprime ce qui est mort. Publie un **artifact avant / après** (placeholders → APub, et chaque surface) et donne le lien. Un commit.
