# Refonte de l'éditeur de clip (FS `clipFreeExplo`) — prompts d'agents

Trois prompts à lancer **dans l'ordre**, chacun dans sa propre session : 1. Directions → Matt choisit → 2. Build → 3. Polish. Colle le **Contexte commun** en tête de chaque prompt.

Rédigé le 2026-12-01. Les numéros de ligne cités datent de ce jour : vérifie-les avant de t'y fier.

---

## Contexte commun (à coller en tête de chaque prompt)

Repo `rebel-racoon` (prototype vanilla JS, pas de build). Lis `CLAUDE.md`, puis `docs/reference/FEATURES.md` §20 et `docs/reference/DECISIONS.md` § « The Clips space » pour savoir **ce qui existe et pourquoi**. Pour cette refonte, les décisions Clips passées (workspace desktop, timeline 4 pistes, inspecteur, Output/Original, pas de dark mode…) sont **rouvertes**, mais uniquement sous le flag `clipFreeExplo` : flag OFF, l'éditeur actuel ne bouge pas. Ce qui ne bouge pas non plus : le DS Agorapulse via `/design-guidelines` (mode `html-prototype`), les règles UI de `~/.claude/CLAUDE.md`, Archie parle à la première personne, l'éditeur reste centré sur le clip (Archie discret, fermé par défaut).

**Objectif produit.** Un éditeur de clip court qu'on comprend en 5 secondes, delightful, smart, sans fioritures. Pas un Premiere / DaVinci / Final Cut. Le clip arrive déjà coupé, cadré, sous-titré : éditer = corriger, pas construire. Moins de 8 contrôles visibles à la fois.

**Plancher : les features de la prod.** Toutes les features de l'éditeur de clip de prod sont conservées, au minimum. Inventorie-les d'abord (lecture seule) dans `~/code/platform/content/studio/frontend/libs/studio/clip-editor` et `~/code/platform/content/studio/docs/clip-subtitle-flows`. Le transcript complet en fait partie. S'y ajoutent les apports du FS : couper au texte (mots, fillers, pauses), choisir / éditer le hook, étendre début / fin dans la vidéo source. « Simple » veut dire divulgation progressive (visible par défaut ou à un clic), **jamais** retirer une feature de la prod.

Ce qui peut sauter, c'est ce que le proto a ajouté **au-delà** de la prod : transport image par image, vitesse, 30+ raccourcis, menu clic droit, timeline multipiste, panneaux redimensionnables, Output/Original, safe-areas… Vérifie d'abord que la prod ne l'a pas, et justifie chaque survivant.

**L'éditeur actuel, en bref.** `#/clips/:id/edit/:clipId`, `src/screens/clips/editor.js` (2 300 l.), `editor-panels.js`, `editor-timeline.js`, CSS `styles/screens/clip-editor.css` (`.nle-*`). Bibliothèque à 3 onglets (Transcript, Text, Brand), viewer avec barre Output/Original + safe-area + Format, transport complet, inspecteur selon la sélection (clip, texte, part de cadrage, sous-titres, brand), timeline Brand · Text · Subtitles · Video. Top bar : retour, titre, ‹ Clip i of n ›, Undo / Redo, Write a draft, Save changes. Le flag n'y ajoute aujourd'hui que la coupe au texte et les hooks seedés.

**Benchmark déjà fait (ne pas refaire) :**

- **Instagram Edits** : preview 9:16 au centre, une piste en bas, toolbar qui change selon la sélection (« ajouter » sans sélection, « modifier » avec), Apply all, undo juste au-dessus de la timeline.
- **CapCut** : même grammaire, plafond du simple avant le « pro » (menus imbriqués).
- **Opus Clip** : transcript édité comme un doc + timeline ; « ajouter une phrase d'accroche » depuis la vidéo source ; journal des changements IA, chacun annulable.
- **Descript** : supprimer un mot coupe la vidéo ; la timeline est optionnelle.
- **Riverside Magic Clips** : clips livrés prêts, 5 styles de sous-titres, trim tête / queue.
- **Submagic** : un slider « combien » remplace un workflow.
- **Clipchamp** : silences proposés comme suggestions à valider, pas appliqués en silence.
- **Captions / Kapwing** : le prompt est une échappatoire, pas l'UI principale.
- **YouTube Shorts** : timeline repliée, dépliée à la demande.

Anti-patterns : multipiste par défaut, sidebars de 7+ panneaux, menus à 3 niveaux, IA qui agit sans diff ni undo, sous-titres qu'on ne corrige qu'en régénérant, ratio / export exposés alors que le réseau les décide.

**Code à réutiliser, pas à réécrire :**

- `src/videos-store.js` : `getVideo`, `getClip`, `updateClip`, `renderClip`, `clipLookOf`. Modèle clip / vidéo en tête de fichier. Données du FS : `exploreSeed` (l. 79), lu au premier seed → recharger après bascule du flag.
- `src/clip-framing.js` : segments, layouts (Auto, One, Two, Fit), `initialSegments`, `retrim`, `drawOutput`. Self-check : `npm run check:framing`.
- `src/caption-editor.js` : moteur sous-titres monté avec l'horloge de l'éditeur ; option `cuts`, `setCuts`, `cutSelection`, `getHiddenSpans`, `setWords`.
- `src/clip-captions.js` : `deriveCues`, `detectFillers`, `detectPauses`, `PROD_PRESET_IDS`.
- `src/clip-formats.js`, `src/clips-chat.js` (`writePostsInChat`), `src/mocks/clip-hooks.js`.
- Forme du patch de sauvegarde : `save()` dans `src/screens/clips/editor.js` (l. 1065). La page vidéo, la carte lisible (`project.js`, `renderReadableCard`) et la sync chat en dépendent.

---

## Prompt 1 — Directions (design, aucun code produit)

> _[Contexte commun]_
>
> **Ta mission :** proposer **3 directions** radicalement différentes pour le nouvel éditeur, chacune bâtie sur un modèle d'interaction distinct :
>
> - **A. Preview + une bande** (Edits / CapCut) : 9:16 au centre, une seule bande en bas pour trimmer, toolbar contextuelle courte.
> - **B. Transcript d'abord** (Descript / Opus) : on édite le clip en éditant ses mots ; la preview suit ; la timeline est absente ou réduite à une barre début / fin.
> - **C. Libre** : ta meilleure idée. Par exemple des corrections proposées par Archie à accepter une par une, ou un flux en 3 temps Couper · Cadrer · Sous-titrer.
>
> Commence par lancer l'app (`preview_start {name: "archie"}`, flag `clipFreeExplo` ON via ⇧D, puis recharge) et parcours l'éditeur actuel sur les deux vidéos seedées pour savoir ce qu'on simplifie. Charge `/design-guidelines`, `impeccable` (critique) et `interaction-design`. Si le MCP Mobbin est disponible, va y chercher des écrans d'éditeurs vidéo mobiles pour nourrir les maquettes.
>
> Pour chaque direction, donne :
>
> - le parcours type « j'ouvre un clip auto → je raccourcis le début → je retire deux fillers → je change le hook → je passe en 1:1 → je corrige un sous-titre → Write a draft », compté en clics ;
> - les contrôles visibles par état (rien de sélectionné, mot sélectionné, cadrage, sous-titres) ;
> - ce qui disparaît par rapport à l'éditeur actuel ;
> - un moment delightful ;
> - les risques.
>
> **Livrable :** un artifact HTML publié, une maquette statique haute fidélité par direction (desktop, vrais composants ADS chargés depuis le CDN, une vraie frame d'une vidéo seedée), puis une recommandation argumentée. Ne touche pas à `src/`, ne commite rien. Termine en demandant à Matt quelle direction (ou quel mix) construire.

---

## Prompt 2 — Build (après le choix de Matt)

> _[Contexte commun]_
>
> **Direction retenue :** _[coller la direction choisie, les retours de Matt et le lien de l'artifact du prompt 1]_.
>
> **Ta mission :** construire cette direction comme **nouvel éditeur derrière `clipFreeExplo`**. Flag OFF = éditeur actuel inchangé, au pixel près.
>
> - **Couture :** en tête de `renderClipEditor(params, el)` (`src/screens/clips/editor.js`, l. 146), `if (isFlagOn("clipFreeExplo")) return renderSimpleEditor(params, el);`, sur le modèle de `renderCard` dans `project.js` (l. 484). Nouveau module `src/screens/clips/simple-editor.js` (un sous-module seulement si un fichier dépasse ~800 lignes). CSS dans `styles/screens/clip-simple-editor.css` avec **sa propre classe racine** : n'hérite ni de `.nle-*` ni de la grille de `clip-editor.css`. Vérifie ce que `body.clips-editing` (`clips.css`) masque et garde-le si utile.
> - **Moteurs :** réutilise ceux du contexte commun. Même forme de patch que `save()`, pour que la page vidéo, la carte lisible et la sync chat continuent de marcher. L'undo / redo couvre tout ce que l'éditeur modifie, style de sous-titres compris (le trou de l'éditeur actuel).
> - **Entrées / sorties identiques :** même route, ‹ › entre clips, retour vers `/clips/:id` avec la garde « Save your changes? », **Write a draft** → `writePostsInChat`, `?tool=` mappé sur les nouvelles zones ou ignoré proprement.
> - **IA :** toute suggestion (fillers, pauses, hooks) est proposée, visible et annulable, jamais appliquée en silence.
> - **Docs dans le même commit :** `index.html` (la stylesheet), `docs/reference/FEATURES.md` §20 (section du FS), `docs/reference/DECISIONS.md` § « The Clips space » (ce qui est rouvert sous le FS et pourquoi), `docs/reference/STORES.md` si un état persistant apparaît. Pas `CLAUDE.md`.
>
> **Vérif :** `npm run bump`, puis `check:ds`, `check:framing`, `check:versions`, `check:dead`, `check:templates`. Dans le preview : flag ON puis OFF, déroule le parcours type du prompt 1 sur les deux vidéos seedées, console propre, et la page vidéo reflète les changements après save. Screenshots avant / après. Un commit, poussé selon `CLAUDE.md`.

---

## Prompt 3 — Polish et revue

> _[Contexte commun]_
>
> **Ta mission :** passe de finition sur le nouvel éditeur (flag `clipFreeExplo` ON), sans élargir le périmètre ni ajouter d'étape.
>
> 1. **Revue :** `better-interface` et `impeccable` (critique, polish) ; `emil-design-eng` pour les micro-interactions (trim, scrub, suppression d'un mot, changement de format) ; `ux-copy` puis `stop-slop` pour toute la copy (pas de tiret cadratin, Archie à la première personne) ; `/design-guidelines` en audit DS.
> 2. **Mesure dans le navigateur :** contrôles visibles par état (moins de 8), parcours type en clics, états limites (clip sans transcript, vidéo 16:9 sans visage, clip au minimum de 3 s), clavier et focus.
> 3. **Corrige** ce qui est vérifié ; liste le reste.
> 4. **Publie un artifact avant / après** : ancien éditeur vs nouveau, même clip, même parcours.
>
> **Vérif :** mêmes checks que le prompt 2. Un commit, poussé selon `CLAUDE.md`.
