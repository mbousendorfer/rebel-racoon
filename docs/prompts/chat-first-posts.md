# Chat-first posts — écrire, éditer et programmer dans le fil (FS `chatFirstPosts`) — prompts d'agents

Sept prompts, chacun dans **sa propre session**, dans cet ordre. Colle le **Contexte commun** en tête de chaque prompt.

```
P1 Directions ─▶ Matt choisit ─▶ P2 Fondation (seule) ─┬▶ P3a Le fil et le petit panneau ─┐
                                                       ├▶ P3b Le panneau d'édition ──────┤
                                                       ├▶ P3c Programmer dans le fil ────┼▶ P4 Polish, audit, docs
                                                       └▶ P3d Publishing ────────────────┘
```

P3a à P3d tournent **en parallèle, chacune dans son propre worktree** (un checkout partagé tombe dans le piège du bump partiel de `?v=`), sur des fichiers disjoints : P2 pose tous les points de couture. Chacune merge vers `main` (jamais de rebase ; un conflit de `?v=` se règle par `node scripts/cache-version.mjs set <max+1>`, jamais `npm run bump`, qui repart à 1).

Rédigé le 2026-12-15. Les chemins datent de ce jour : vérifie-les.

## Contexte commun (à coller en tête de chaque prompt)

Repo `rebel-racoon` (prototype vanilla JS, pas de build). Lis `CLAUDE.md`, puis `docs/reference/CONCEPTS.md` (§2, §3, §4, §6), `FEATURES.md` §1 (Chat), §4 (Drafts), §5 (Scheduling), §12 (nav), §13 (panneau de droite, flag `contentPanel`), §14 (flags), §22 (APub, pour `schedule-store` et le pont), `DECISIONS.md` (« Connecting an account », « One voice per network », flag forcing), `ROUTES.md`, `STORES.md`.

**Ce qu'on explore.** Une refonte complète de la génération de posts dans Archie, derrière un nouveau FS **`chatFirstPosts`** (label « Chat-first posts », groupe « Chat & drafts », OFF par défaut). Le travail se fait **dans la conversation** :

- On nourrit le chat comme aujourd'hui : **le composer actuel est réutilisé tel quel** (sources, images, PDF, top posts, Topics, connecteurs). Rien ne change en amont du fil.
- Les posts naissent **dans le fil**, sous forme de **cards enrichies** : pas des previews fidèles au réseau, des cards de travail (le texte, les réseaux, le média, ce qu'il faut savoir pour décider).
- À tout moment on édite une card ; l'édition peut ouvrir un **panneau d'édition à droite** : la preview fidèle au réseau vit là, avec les actions et options en plus (ajouter une image, etc.).
- Un **petit panneau d'info** à droite, à la Claude / Codex (voir la capture de Matt : « Sorties » + « Sources », des lignes simples, « Tout afficher »), dit ce qui est rattaché au chat. Il **remplace** le panneau « In this chat » de `contentPanel` sous le flag.
- Quand la conversation établit que les posts sont finis, **Archie propose de les programmer**, avec une **interface de scheduling dans le fil**.
- Les posts programmés atterrissent dans une nouvelle section de nav, **Publishing** : un calendrier / une liste des posts à venir.

**Les arbitrages de Matt (fermés le 2026-12-15) :**

- **Publishing minimal, à ce FS.** Pas le Publishing d'`aPub` : une section neuve et légère (calendrier + liste des posts prévus, à partir d'aujourd'hui). Le stock reste **un seul** : `schedule-store.js`, celui qu'`aPub` partage déjà avec les chats (statuts, `groupId`, `origin`). **Avec `aPub` ON aussi**, c'est le Publishing d'`aPub` qui s'affiche (il lit le même stock) et l'entrée de ce FS s'efface.
- **Le panneau `contentPanel` est remplacé** sous le flag par le petit panneau d'info, et par le panneau d'édition à la demande. Flag OFF : `contentPanel` inchangé.
- **Plus d'objet Idea dans ce flow.** Les angles deviennent **un tour de conversation** : Archie en propose dans le fil, on choisit, il écrit. Aucune Idea n'est créée sous le flag.
- **La card de post est libre à l'exploration** : un post avec ses variantes par réseau (le `groupId` du stock) ou une card par réseau, les directions de P1 tranchent.
- **« Fini » : Archie propose, l'utilisateur confirme.** Quand plus rien ne bouge (posts valides, plus de demande d'édition), Archie propose de programmer ; l'utilisateur peut aussi le dire (« on programme »).
- **Le scheduling dans le fil couvre tout** : programmer avec une **heatmap du best time** et toutes les options de la modale Schedule actuelle (rythme, départ, moment de la journée, jours exclus, date par post, rythme du Playbook), **Save as draft**, **Assign for review**, **Publish now**. Sous forme de contrôles dans le fil ou d'actions suggérées par la conversation.
- **Pas de Figma** pour cette exploration : proto + artifacts.
- **Hors premier passage : les Clips.** Un chat de clips ne doit pas casser sous le flag (ses drafts restent visibles), mais on ne le repense pas.

**« Ne te base pas sur l'existant »** vaut pour les flows et le visuel : n'imite ni les cards du panneau Drafts, ni la modale Schedule, ni le panneau « In this chat ». Ce qui tient toujours, non négociable :

- Les frontières d'objets de `CONCEPTS.md` (le contenu appartient au chat ; un post programmé reste un draft ; « content » pour parler de tout) et les trois arbitrages de `CLAUDE.md` (pas de settings global, le Playbook n'est pas un contenant, jamais inventer un composant / token / icône que le DS a).
- **Flag OFF = identique au pixel.**
- `requireConnectedProfiles()` reste sur tout chemin qui produit un draft ; un picker ne s'affiche jamais vide.
- Un changement de voix ne réécrit jamais un draft ; ce qu'Archie apprend se propose (« Add to Voice profile »), rien ne s'écrit en silence dans le Playbook.
- **Réutiliser, pas réécrire** : `schedule-engine.js` (`planSlots`, le best time), `schedule-presets-store.js` (le rythme par Playbook), `schedule-store.js` et `apub-bridge.js` (la forme d'un post qui quitte un chat), `post-card.js` (`renderNetworkLayout`, la preview fidèle des six réseaux), `post-validation.js` (`validatePost`), `assign-modal.js` (`openAssignForPosts`, la logique de relecteurs de `org.js`).
- **Heatmap** : `PER_NETWORK_OPTIMAL` n'a qu'un ensemble de jours et d'heures par réseau, pas une grille jour × heure. Regarde la forme des données de best time dans `~/code/platform` (lecture seule) avant d'inventer ; la grille se dérive dans `schedule-engine.js` en fonction pure.
- Les règles de conversation de Matt (`~/.claude/CLAUDE.md`) : une question à choix = Quickpicker inline ou carte de question dans le fil, **jamais des chips en bulle** ; vrais contrôles DS (radio DS) ; sélectionner un objet produit un écho visuel ; CTA auto-width ; fades vers le fond de la conversation, jamais vers du blanc. **Aucune étape ni question ajoutée au flow sans demande.**
- Archie parle à la 1re personne (« I », « Let's »). Copy via `/stop-slop`, pas de tirets cadratins. Une métrique est toujours nommée en texte.
- DS Agorapulse via `/design-guidelines` (mode `html-prototype`), jamais le MCP `ds-css` ; `npm run check:ds` avant de committer.
- `?v=` : `npm run bump` pour tout changement js/css ; `check:versions` doit passer. Vérifie un **effet JS visible** dans le navigateur (`preview_start {name: "archie"}`, ⇧D pour le flag), pas seulement le CSS.
- Docs : le flag dans `FEATURES.md` §14 et une section dédiée, l'état dans `STORES.md`, les routes dans `ROUTES.md`. **Aucune décision visuelle dans `docs/`.** Ne touche pas `CLAUDE.md` sans demander à Matt.

---

## Prompt 1 — Directions (design, aucun code dans le repo)

> _[Contexte commun]_
>
> **Ta mission :** proposer **3 directions** pour le flow complet, chacune bâtie sur un modèle distinct de la place du travail dans le fil :
>
> - **A. Le fil est le document** : les cards vivent dans le fil et y sont éditées sur place ; le panneau d'édition est l'exception (preview fidèle, média).
> - **B. Le fil pilote, le panneau édite** : le fil garde des cards compactes, toute édition ouvre le panneau, la conversation commente ce qui s'y passe.
> - **C. Libre** : ta meilleure idée (ex. un « lot » de posts qui évolue de version en version dans le fil, comme un artifact de Claude).
>
> Commence par lancer le proto (`preview_start {name: "archie"}`), parcours un chat avec sources, la génération de drafts, la modale Schedule, le panneau « In this chat ». Regarde comment Claude (artifacts, panneau de droite de Claude Desktop / Code), ChatGPT Canvas et Codex font vivre un objet dans une conversation (Mobbin si utile). Puis oublie l'existant.
>
> Pour chaque direction, donne :
>
> - **la card de post** : un post à variantes par réseau ou une card par réseau, et pourquoi ; ce qu'elle montre (texte, réseaux, média, validation) ; comment on l'édite (sur place, par la conversation, par le panneau) ; comment une nouvelle version d'une card se lit dans le fil sans le noyer ;
> - **le tour des angles** (remplace les Ideas) : comment Archie les propose et comment on en choisit, avec les règles de conversation de Matt ;
> - **le petit panneau d'info** : ses sections (que contient « Sorties » ?), ce qui y apparaît, où mène un clic ;
> - **le panneau d'édition** : preview fidèle, actions (image, média, réseaux, mentions…), son lien avec la card du fil ;
> - **le moment « fini »** et **le scheduling dans le fil** : la heatmap du best time, chaque option de la modale actuelle (rythme, départ, moment, jours exclus, date par post, rythme du Playbook), Save as draft, Assign for review, Publish now ; ce qui est un contrôle et ce qui est une action suggérée par Archie ;
> - **Publishing** : calendrier / liste, ce qu'on y fait, comment un post y rouvre son chat ;
> - les **4 parcours** suivants comptés en clics et en messages :
>   1. chat avec 2 sources → choisir 2 angles → 3 posts (LinkedIn, X, Instagram) → raccourcir le post X → ajouter une image au post Instagram → programmer les 3 au best time ;
>   2. un top post repris → une variante → « Publish now » ;
>   3. 4 posts finis → Archie propose de programmer → exclure le week-end, épingler un post jeudi 18:00 → programmer → les retrouver dans Publishing → en rouvrir un dans son chat ;
>   4. un post envoyé en relecture à un membre, un autre gardé en draft ;
> - ce que chaque direction prend ou refuse de Claude / Canvas / Codex.
>
> Livre-les en **un artifact publié** (maquettes HTML avec le vrai DS via CDN, les 3 côte à côte, les parcours annotés, la capture de Matt en référence pour le petit panneau), et termine par ta recommandation. Ne touche à aucun fichier du repo ; aucun commit.

## Direction retenue

Maquettes, parcours comptés et matrice de couverture du scheduling : l'artifact P1, https://claude.ai/artifact/52zPaQc77jLsa2gogfzo7r.

**Décidé par Matt le 2026-12-15 : direction A, « Le fil est le document », avec la heatmap de C comme contrôle de placement.** B et C seul sont écartés.

**Révisé par Matt le 2026-12-15, après P3 : l'édition quitte la card.** Sur une capture des cards construites : « les cards là, ça ne va pas du tout. Et je ne veux pas que l'édit se fasse dans la card, mais dans le panel à droite. » Ce qui ne va pas, selon lui : pas de hiérarchie visuelle, trop grosses, pas d'identité (le compte), image trop présente, état et erreur lourds ; « tu pourrais reprendre des cards simples qu'on a dans agorapulse ou protopulse ». Les points ci-dessous remplacent ceux de A sur la card, les versions et le panneau d'édition ; le reste de A tient.

- **La card** (révisée) : une card = un draft = un réseau (`posts-store`), **compacte** : le compte qui publie (avatar, nom, logo du réseau), un extrait du texte, une vignette du média, l'état. Les cards d'un même tour se suivent sous une ligne commune (« 3 posts · From 2 angles », `groupId`). **Rien ne s'y édite** : un clic sur la card (ou sur son rang d'Outputs) ouvre le panneau d'édition. Un seul raccourci reste : « Generate an image » quand le réseau exige un média et qu'il n'y en a pas. La validation (`validatePost`) se dit sur la card en une ligne et bloque le scheduling. Point de départ : les cards simples de la prod (Calendar / List / Drafts de Publishing dans `~/code/platform`) et de `~/code/protopulse`, plus la card de Calendar d'`aPub` dans ce repo ; pas une invention.
- **Les versions** : par draft, jamais par lot (aucun objet « lot »). La card montre la dernière ; l'historique (« v2 · See v1 ») se lit dans le panneau d'édition. Archie dit un changement demandé par message en une ligne dans le fil, avec un rappel « Show in chat » quand la card est loin au-dessus. L'édition par message à Archie reste.
- **Les angles** : une carte de question dans le fil, cases à cocher DS, Skip et « Write N posts », repliée sur l'écho (« 2 angles ») une fois répondue. Les réseaux viennent de la demande : pas de question en plus. Aucune Idea n'est créée.
- **Le petit panneau** : « Outputs » (« Create content » quand le chat est vide) et « Sources », des rangs d'une ligne avec une icône, « Show all » au-delà de trois. Outputs : un rang par draft (logo du réseau, début du texte, « Needs a fix » s'il le faut) ; un clic scrolle le fil jusqu'à la card et la signale. Le « + » d'Outputs met le focus dans le composer, celui de Sources ouvre le menu Add du composer.
- **Le panneau d'édition** (`openPostEditor`) (révisé) : **le lieu de l'édition**, ouvert seulement au clic sur une card ou un rang d'Outputs (jamais tout seul) : le texte, la preview fidèle (`renderNetworkLayout`), l'image (Generate, Replace, Image Studio, Remove), les mentions (sous `draftMentions`), « Also post to », les versions. La card ouverte est marquée dans le fil. Rien n'y est ajouté que Matt n'a pas demandé (pas de Shorter / Warmer).
- **Fini** : quand tous les drafts passent la validation et que le dernier message ne demandait pas d'édition, Archie pose directement le tour de scheduling, prérempli au best time (la proposition est le scheduling lui-même, pas une question de plus). L'utilisateur peut aussi le dire.
- **Le tour de scheduling** (A + la heatmap de C) : une phrase qui dit le plan, un rang par draft, et **la heatmap jour × heure comme contrôle** : les drafts y sont posés en pins par `planSlots`, un clic sur un jour l'exclut, glisser un pin le déplace (« Set by you · Reset »), avec un équivalent clavier (sélectionner un draft puis une heure). « Adjust » déplie le reste : rythme, départ, moment de la journée (radios DS), jours exclus (cases DS), le rythme du Playbook et ses trois états. Un message (« skip weekends ») coche les mêmes contrôles et Archie le dit en une ligne. Save as draft et Assign for review au menu de la card ou en bouton du tour ; Publish now au menu du bouton Schedule, puis une confirmation. Assign for review ouvre la modale actuelle préremplie (`openAssignForPosts`), non redessinée. Le résultat se dit dans le fil (« Scheduled 3 posts · View in Publishing · Undo »).
- **La heatmap** : la forme de données de la prod (`composer-best-time-to-publish.service.ts` dans `~/code/platform` : par compte, par date, jusqu'à 3 créneaux avec leur nombre d'interactions), la grille dérivée en fonction pure dans `schedule-engine.js` ; les heures hors créneaux sont interpolées pour la démo. Chaque cellule est nommée en texte (le chiffre d'interactions dit ce qu'il est).
- **Publishing** : calendrier et liste des posts à venir à partir d'aujourd'hui, et ce qui n'a pas de date (en relecture, drafts) ; filtres réseau et Playbook. « Open in chat » rouvre le chat scrollé sur la card, signalée, qui porte son état (« Scheduled · Thu, Dec 17 · 6:00 PM ») ; rien ne s'ouvre à droite.

**Révisé par Matt le 2026-12-15, après P4 : un composant de post, un éditeur simple, le Calendar d'aPub.** Sur la capture de Publishing : « Les cards des posts sont trop custom. J'aimerais que tu en fasses un composant réutilisé, et peut-être tu peux déjà réutiliser la card des top post en agrandie », « la partie publishing est extrêmement pauvre. Et je ne veux pas que les posts cliqués redirigent vers la discussion, mais ouvrent un panneau également du post », et sur l'éditeur : « je m'attendais juste à un toggle quelque part dans le panneau de droite qui permet de passer en mode preview […] un genre d'éditeur d'artéfact/post simple ». Ses choix : la ligne d'écho des top posts agrandie (`renderPostEchoRow`) comme composant de post ; Publishing reprend le Calendar d'aPub ; un post cliqué dans Publishing ouvre un panneau de post propre à Publishing (pas l'éditeur du chat) ; l'éditeur ouvert depuis Outputs revient au petit panneau quand on le ferme. Ces points remplacent « Publishing minimal » (arbitrages) et la puce Publishing ci-dessus.

## Prompt 2 — Fondation (seule, avant tout le reste)

> _[Contexte commun]_ + **Direction retenue : _[coller la section ci-dessus]_**
>
> **Ta mission :** poser tout ce que les quatre sessions suivantes partagent, pour qu'elles travaillent sur des fichiers disjoints. Pas d'UI finie : des squelettes branchés sur les vraies données.
>
> 1. **Le flag** `chatFirstPosts` dans `src/ff-catalog.js` (`tip`, `hides`). Sous le flag : `contentPanel` ne s'affiche pas (lis `hasOverview()` et le bouton « In this chat » de `topbar.js`) ; l'extraction d'Ideas ne tourne pas ; l'entrée Publishing de ce FS apparaît dans les deux navs (l'ancienne `sidebar.js` et `newNav`), sauf si `aPub` est ON.
> 2. **Le modèle** : la card de post de la direction retenue, posée sur `posts-store` (par session) sans casser ses lecteurs ; sa version (si la direction versionne) ; l'état « fini » ; le lien vers `schedule-store` quand il part (la forme d'`apub-bridge.js`, `origin.sessionId`).
> 3. **Les coutures**, un module par session suivante, chacun avec une API stub qui marche :
>    - le renderer de card dans le fil et ses `data-*` (P3a) ;
>    - `openPostEditor(sessionId, postId)` / `closePostEditor()` et l'hôte du panneau dans la grille du shell (P3b) ;
>    - le tour de scheduling dans le fil : comment Archie le pose, `scheduleFromThread(sessionId, postIds, plan)` qui écrit le stock (P3c) ;
>    - la grille de best time, fonction pure dans `schedule-engine.js` (P3c la rend) ;
>    - la route `/publishing` de ce FS et son écran squelette qui lit `schedule-store` (P3d) ; avec `aPub` ON, la route reste celle d'`aPub`.
> 4. **Les seeds** sous `src/mocks/` si la direction en demande (relatifs à aujourd'hui), ré-exportés par `src/mocks.js`.
> 5. **Docs** : `FEATURES.md` une section « Chat-first posts » avec une sous-section vide par session (Le fil, L'édition, Programmer, Publishing) ; §14 pour le flag ; `ROUTES`, `STORES`.
>
> Vérifie : flag OFF, un chat, ses drafts, la modale Schedule et `contentPanel` marchent comme avant ; flag ON, un chat produit une card squelette, l'éditeur s'ouvre, le tour de scheduling écrit un post que `/publishing` liste. Tous les `check:*` passent. Un commit, mergé sur `main`.

## Prompt 3a — Le fil et le petit panneau (parallèle)

> _[Contexte commun]_ + **Direction retenue : _[idem]_** + _« La fondation est sur `main` (commit _[sha]_) : lis la section Chat-first posts de FEATURES avant tout. »_
>
> **Ta mission :** dans les fichiers que la fondation t'a donnés seulement (le renderer de card, le petit panneau, leur CSS) : les cards de post dans le fil (création, versions, validation, actions de la card, édition par la conversation), le tour des angles, le moment où Archie propose de programmer, et le petit panneau d'info. Un clic qui édite appelle `openPostEditor` ; un clic qui programme pose le tour de P3c par son API. Ne touche ni l'hôte du panneau d'édition, ni le tour de scheduling, ni Publishing. Un commit, seulement la sous-section Le fil.

## Prompt 3b — Le panneau d'édition (parallèle)

> _[Contexte commun]_ + **Direction retenue : _[idem]_** + _[sha de la fondation]_
>
> **Ta mission :** le panneau d'édition derrière `openPostEditor`, dans ses fichiers seulement : édition du texte par réseau, **preview fidèle** (`post-card.js` `renderNetworkLayout`), média (ajouter, générer en place, Image Studio, retirer), réseaux, validation (`validatePost`), et le retour vers la card du fil (une édition dans le panneau se voit dans le fil). Ne touche ni le renderer de card, ni le scheduling, ni Publishing. Un commit, seulement la sous-section L'édition.

## Prompt 3c — Programmer dans le fil (parallèle)

> _[Contexte commun]_ + **Direction retenue : _[idem]_** + _[sha de la fondation]_
>
> **Ta mission :** le tour de scheduling dans le fil, dans ses fichiers seulement : la **heatmap** du best time (la grille de la fondation, nommée en texte, accessible au clavier), le plan proposé par `planSlots`, chaque option de la modale actuelle (rythme, départ, moment de la journée, jours exclus, date épinglée par post, rythme du Playbook et ses trois états), **Save as draft**, **Assign for review** (la logique de relecteurs d'`org.js`), **Publish now**, chacun avec son Undo. Ce qui part écrit `schedule-store` par `scheduleFromThread`. Les actions suggérées par Archie et les contrôles disent la même chose. Ne touche ni les cards, ni le panneau d'édition, ni Publishing. Un commit, seulement la sous-section Programmer.

## Prompt 3d — Publishing (parallèle)

> _[Contexte commun]_ + **Direction retenue : _[idem]_** + _[sha de la fondation]_
>
> **Ta mission :** l'écran `/publishing` de ce FS, dans ses fichiers seulement : calendrier et liste des posts à venir à partir d'aujourd'hui (et ceux sans date : drafts, en relecture), lus dans `schedule-store`, filtrables par réseau et par Playbook ; un post s'ouvre et **rouvre son chat** (`origin.sessionId`, focus sur sa card). Pas d'agents, pas de queues, pas de Library : c'est la version minimale. Avec `aPub` ON, rien de ce FS ne s'affiche. Un commit, seulement la sous-section Publishing.

## Prompt 5 — Un composant de post, un éditeur simple, le Calendar d'aPub (après P4)

> _[Contexte commun]_ + **Direction retenue : _[idem, avec les deux paragraphes « Révisé par Matt »]_**
>
> **Ta mission**, en une session, un commit, puis tu t'arrêtes pour la validation de Matt :
>
> 1. **Le composant de post.** Une variante agrandie de `renderPostEchoRow` (`src/components/top-post-card.js`) : vignette, compte (avatar + badge réseau), extrait, une ligne d'état / date (`statsHtml`), une action (`actionHtml` : « Generate an image » quand le réseau exige un média). `ref-preview.js` rend déjà un draft avec : c'est le précédent. **Son rendu par défaut ne bouge pas** (flow top posts, Sources, Insights, ref-preview). La card du fil (`thread-cards.js`) et les rangs d'Outputs (`info-panel.js`) l'utilisent ; plus de card maison. Les cellules du calendrier gardent la card d'aPub (la transcription de la prod) : ce composant sert au fil.
> 2. **L'éditeur** (`post-editor.js`) : un éditeur de post simple, comme un artifact. Le mode **Edit** par défaut (le texte, l'image, les mentions sous `draftMentions`, les versions ; « Also post to » est retiré, Matt : « ceci est inutile »), un **toggle Preview** dans sa tête (`.ap-tabs` ; le segmented control du DS est Angular-only) qui bascule sur la preview fidèle seule. Pas de preview empilée sous le texte. Ouvert depuis Outputs, le fermer revient au petit panneau ; ouvert depuis une card, il ferme le panneau.
> 3. **Publishing = le Calendar d'aPub, sans les agents.** Sous `chatFirstPosts` avec `aPub` OFF, l'entrée Publishing ouvre le Calendar d'`src/modules/apub/` (vues, toolbar, filtres, panneau d'un post `?post=` de `calendar/panel.js`, notes si elles viennent sans agents) par **une seule route** et un seul schéma d'URL. Les agents se coupent par un **paramètre du handler** (fantômes, « Moved by », fenêtre d'envoi, propositions de l'agenda du jour, fix du Guardian dans le panneau, Needs you) : ni copie du dossier, ni changement quand `aPub` est ON. Lis d'abord `screen.js`, `calendar/index.js`, `calendar/model.js`, `calendar/panel.js`, et ce que `schedule-store` / `mocks/apub.js` / `mocks/chat-first.js` seedent selon les flags.
> 4. **Un post cliqué dans Publishing ouvre son panneau de post** (`?post=`), jamais le chat. Pour un post né dans un chat, « Open in chat » y reste en action secondaire.
> 5. **Supprime le code mort** : `src/screens/publishing.js`, `styles/screens/publishing.css`, `cardLink` s'il n'a plus d'appelant, la card maison. Garde les seeds liés à de vrais drafts de chat.
>
> Vérifie dans le navigateur : flag OFF identique ; `aPub` ON seul identique (`check:apub`) ; `chatFirstPosts` seul ; les deux ON ; `new-alt` vide ; un clic sur un post de Publishing ne navigue plus vers le chat ; les 4 parcours du Prompt 1. Tous les `check:*`. Docs : FEATURES §23, §14, ROUTES, STORES (rien de visuel). Publie un artifact avant / après (la capture de Publishing de Matt et les cards comme « avant »). Ne touche pas `CLAUDE.md` : sa ligne dit « a minimal Publishing », Matt décide.

## Design lead — relecture continue (ajouté le 2026-12-15, demandé par Matt)

> _[Contexte commun]_ + **Direction retenue : _[idem]_**
>
> **Ta mission :** tu es le designer UI/UX senior du FS. Tu relis chaque P3 dès qu'elle arrive sur `main` et tu tiens la cohérence d'un seul flow : la card du fil, le panneau d'édition, le tour de scheduling et Publishing doivent se lire comme une seule expérience (hiérarchie, densité, états, ton, vocabulaire, gestes).
>
> - **Relis dans le navigateur**, flag ON, les 4 parcours du Prompt 1 sur ce qui a atterri. Passe `/impeccable` (critique), `better-interface` et `ux-heuristics` comme checklists ; les règles Agorapulse (`/design-guidelines`, `~/.claude/CLAUDE.md`) priment. Mesure les éléments frères (bordure, rayon, retrait) avant de conclure.
> - **Couvre** : états vides, d'erreur, de chargement et verrouillés ; clavier et focus ; la copy (`/stop-slop`, Archie à la 1re personne, pas de tirets cadratins) ; les écarts à la direction retenue.
> - **Corrige toi-même** ce qui est dans les fichiers d'une session terminée (§23 « Qui possède quoi »). Ne touche jamais les fichiers d'une session encore en cours : écris-lui tes remarques (dans le dossier de notes partagées, `design-lead.md`), elle les reprend.
> - **Ce qui est une décision de Matt** (un comportement, un choix produit) se pose en question, jamais en correction.
> - Publie un **artifact de critique** par passe (constats classés, captures avant / après de ce que tu as corrigé), un commit par passe, merge sur `main` comme les autres.
>
> Tu conduis ensuite le Prompt 4.

## Prompt 4 — Polish, audit, docs (après 3a à 3d)

> _[Contexte commun]_
>
> **Ta mission :** passe qualité sur tout le FS. Parcours les 4 journeys du Prompt 1 dans le proto et compte clics et messages contre la direction retenue. `/design-guidelines` (audit) puis `/impeccable` pour choisir quoi corriger ; `npm run check:ds` et tous les `check:*`. Vérifie flag OFF au pixel (chat, drafts, modale Schedule, « In this chat ») et `aPub` + `chatFirstPosts` ON ensemble. Publie l'**artifact avant / après** (flag OFF vs ON, les 4 parcours). Mets les docs à jour (rien de visuel). Un commit.
