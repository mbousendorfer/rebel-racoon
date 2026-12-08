# UI patterns — usage concret du Design System

> Ce que le proto **rend réellement** : classes `.ap-*` utilisées, tokens app, primitives patchées, patterns récurrents, loaders, convention couleur en pratique.
>
> Complète [`DESIGN-SYSTEM.md`](DESIGN-SYSTEM.md) (le _workflow obligatoire_ : skill `/design-guidelines`, ordre des vérifications, anti-patterns). Ici on documente le _résultat_ : comment le DS est câblé dans l'app.

Tokens DS = `--ref-*` / `--sys-*` / `--comp-*`. Tokens app = `--app-*`. Les templates passent par le tag `html` et `raw()` ([`utils.js`](../../src/utils.js)) — escape par défaut, `raw()` pour l'opt-out, arrays joints, `null` / `false` → vide.

---

## 1. `styles/ds-patches.css` — l'inventaire des « trous du DS »

Seul endroit légitime pour toucher `.ap-*`. Charte du fichier : _« the only legitimate place to extend `.ap-*` classes… should shrink as the DS evolves »_.

| Sélecteur                                   | Raison                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.app-modal-backdrop`                       | Le DS ne fournit pas de backdrop plein-viewport. `inset:0`, `--app-modal-backdrop`, `--app-z-modal-backdrop`.                                                                                                                                                                                                                                                                           |
| `.ap-table.clickable-rows`                  | Le DS prescrit des lignes de tableau qui **naviguent** mais ne livre aucune affordance pour ça (curseur, hover, focus). La fiche du composant interdit de styler `tbody tr` (« use root modifiers rather than styling individual tr / th / td ») — d'où un **modificateur racine** ici.                                                                                                 |
| `.ap-status.mermaid` (+ `::before`)         | `.ap-status` DS n'a pas de variante mermaid. Pills de travail in-conversation (Drafting / Extracting / Extracted-N / Analyzing), sur `--app-butter` / `--app-butter-accent` ; une pill finie (`:not(.is-working)`) perd son point.                                                                                                                                                      |
| `.ap-icon-archie-official`                  | Le glyphe logotype « A » d'Archie, mask-based (`-webkit-mask-image` data-URI). Hors liste d'icônes DS générée. Peint en `currentColor`. C'est **l'avatar AI**, distinct de `.ap-icon-sparkles`.                                                                                                                                                                                         |
| `.ap-status-card` (+ variantes)             | Le DS a les tokens `--comp-status-card-*` mais pas de classe CSS-UI. Recrée la primitive (miroir `libs/ui-components/status-card`). Modifiers en `.tagOrange` (pas `.tag-orange`).                                                                                                                                                                                                      |
| `button.ap-link`                            | `.ap-link` DS suppose un `<a>` ; reset le chrome UA d'un `<button>` stylé en lien.                                                                                                                                                                                                                                                                                                      |
| `.ap-filter-chip` (+ états, `-count`)       | Primitive en route vers le DS (V2-Atoms › FilterChip), pilotée par `aria-pressed`.                                                                                                                                                                                                                                                                                                      |
| `.ap-dropzone` (famille)                    | Le DS n'a pas de dropzone. Box partagée « drop / browse » ([`dropzone.js`](../../src/components/dropzone.js)), variantes `--compact` / `--lg`, survol de fichier `.is-dragover` (posé par `bindDropzone`) ; les studios surlignent toute la surface via `.session__assistant.is-drop-target`. État désactivé `aria-disabled="true"` (inerte, avale le dépôt) ; modificateur `--filled`. |
| `.ap-button.mermaid` (`--ap-mermaid-inner`) | Le DS peint l'intérieur du bouton en dur `--ref-color-white`, donc il ne rend correctement que sur du blanc. Hook exposé pour qu'un hôte teinté lui passe son fond (défaut = valeur DS). ⚠️ C'est une bordure dégradée : **poids de contour, jamais un primaire**.                                                                                                                      |
| `.ap-radio-card-title` (ink)                | **Bug de cascade du DS** : `.ap-radio-card-title` (0-1-0) perd contre `.ap-radio-card > div > span` (0-1-2) déclaré plus haut dans le même fichier — or un titre EST un de ces spans. Réénoncé ici à l'intention d'origine avec assez de spécificité pour atterrir. Touche toutes les radio-cards de l'app.                                                                             |
| `.ap-tabs.flush`                            | Modificateur de racine manquant : aligne le libellé du 1er onglet sur le bord du contenu (décale la rangée du padding du tab, garde le filet de la racine).                                                                                                                                                                                                                             |
| `.ap-slider`                                | Le DS n'a pas de range input stylé : piste + pouce aux tokens.                                                                                                                                                                                                                                                                                                                          |
| `.ap-textarea-field.narrow`                 | Le textarea DS impose `min-width: 256px` ; `.narrow` le lève pour les colonnes étroites.                                                                                                                                                                                                                                                                                                |
| `.ap-segmented-control`                     | **Port** du composant Angular-only (aucune classe CSS-UI en 22.0.17), pour les Variations de l'Image Generator. Substitutions de tokens commentées dans le fichier. Pas pour changer de page ou de voie : c'est des tabs.                                                                                                                                                               |
| `.ap-stepper`                               | **Restylé** sur le « Stepper » de Figma (V2 Atoms 7873:1568) : CSS-UI a encore l'ancien look. Pas d'état « fait » dans Figma : il garde l'état à venir, le chiffre remplacé par une coche.                                                                                                                                                                                              |
| `.ap-close-button`                          | **Port** du composant Angular-only `<ap-close-button>` (Figma : « Helper - Clear Button », V2 Atoms 7425:7023) (CSS-UI ne l'a que dans `.ap-infobox-close` / `.ap-tag > button`). Mêmes tokens `--comp-close-button-*`.                                                                                                                                                                 |
| `.ap-filter-dropdown` / `.ap-filter-leaf`   | **Port** du filter dropdown Angular-only. Ombre = `--sys-elevation-floating` (DS 22) ; les autres substitutions attendent la famille `--sys-color-*-interactive-*`, non publiée.                                                                                                                                                                                                        |
| `.app-ring` / `.app-bar`                    | Anneau et barre de progression (tiers on-track / at-risk / off-track d'Insights) : le DS n'a aucun composant de progression.                                                                                                                                                                                                                                                            |
| `.ap-status.is-working`                     | Le point de la pill respire tant qu'Archie travaille (`@keyframes ap-status-working`), rien sous `prefers-reduced-motion`.                                                                                                                                                                                                                                                              |
| `.ap-checkbox-container` sans libellé       | Le DS 22 donne à une checkbox sans libellé `padding: 10px` + un disque de survol : une marge négative garde la zone de clic du DS mais rend à la case son encombrement.                                                                                                                                                                                                                 |
| `.ap-icon-sparkles-mermaid` (hors bouton)   | Le DS livre le glyphe en masque peint en `currentColor` : « mermaid » sort gris. Hors d'un `.ap-button`, peint avec `--ref-color-mermaid-gradient-background` ; dans un bouton, l'encre du bouton gagne.                                                                                                                                                                                |
| `.ap-avatar.app-avatar--brand`              | `.ap-avatar` peint ses initiales sur `--comp-avatar-background-color` sans couleur par instance. Le logo d'une entreprise = l'initiale sur la couleur de la marque, donnée en JS (`style="--app-avatar-brand: #…"`), comme les accents tiers.                                                                                                                                           |
| Keycap (`kbd`)                              | Le DS n'a pas de keycap : un seul style pour tous les `<kbd>` de l'app.                                                                                                                                                                                                                                                                                                                 |

Retirés le 2026-09-30 : `.ap-button.danger` (une confirmation destructive est l'orange primaire portant le verbe, pattern Decided du skill), `.ap-divider`, les patches `X[hidden] { display: none }` (remplacés par une seule règle `[hidden]` dans `base.css`), `.ap-infobox.feature-lock` (le DS 22 le livre).

Règle : **jamais** redéclarer une `.ap-*` hors ce fichier (ça flippe la cascade silencieusement).

---

## 2. Tokens app-only (`styles/tokens.css`)

Tous namespacés `--app-*`. Charte : _« prefer DS tokens first; fall back to these only for handoff-specific values »_. Groupes :

- **Surfaces** : `--app-bg`, `--app-surface`, `--app-surface-subtle`, `--app-border` (TOUT filet écrit par l'app ; l'ancien `--app-border-soft` y a été fondu), `--app-color-sidebar-bg`, `--app-modal-backdrop`, `--app-thumb-scrim` (dégradé sous un texte posé sur une vignette).
- **Accent « butter »** (Archie) : `--app-butter`, `--app-butter-accent`.
- **Logo mark** : `--app-archie-mark`.
- **Conversation navy** : `--app-convo-navy(-10)`.
- **Pas de palette sombre** : la rampe `--app-vc-*` a été retirée le 2026-10-26. Exceptions aux tokens : la vidéo se lit sur `#000` littéral, et ses calques (cadre de recadrage, zones sûres, boîte de sous-titres) gardent leurs couleurs littérales. Restent faits main, faute de composant DS : la timeline, la rail d'outils de l'éditeur, les glyphes In / Out / Split / Snap / Join et le sélecteur de couleur (swatch natif + hex).
- **Radius** : `--app-radius-sm/-md/-lg` (alias des `--sys-border-radius-*`), `-button-sm`, `-starter`, `-card` / `-xl`, `-modal`, `-pill`, `-circle`.
- **Elevation** : `--app-shadow-subtle/-low/-popover-md/-lg/-drawer-left/-card/-modal`.
- **Easing** : `--app-ease-out/-bounce/-standard`.
- **Espacement** : `--app-spacing-micro`, le seul pas sous l'échelle DS.
- **Graphes** (Insights) : `--app-chart-on-track/-at-risk/-off-track/-neutral` (+ `-soft`), `-target`, `-grid`, `-axis`, `-axis-line`, `--app-chart-data-1…10` (voir §3bis).
- **Mesure** : `--app-content` — la largeur de contenu de toute page pleine largeur. Tout est `border-box`, donc une page qui se padde elle-même plafonne à `calc(var(--app-content) + 2 * <son gutter>)`. Seule exception, documentée dans son fichier : `/topics`. `--app-chat-card` est la largeur d'une carte d'Archie dans le fil.
- **Chrome** : `--app-topbar-height`, `--app-sidebar-width` / `-collapsed`. La largeur du panneau droit : [`SHELL-LAYOUT.md`](SHELL-LAYOUT.md).
- **Z-index (centralisé)** : content 5, overlay 10, modal-backdrop 50, modal 60, modal-stacked 71, admin 100.

⚠️ **Typo** : aucune taille/poids de police côté app — tout vient des text styles DS (`--sys-text-style-*`). Voir mémoire _ads-figma-text-styles_.

---

## 3. Patterns récurrents (classes/markup exacts)

### En-tête d'écran — LE MOTIF MAISON

Relevé sur le produit réel (Inbox, Drafts, Analytics, Employee Advocacy). C'est la référence pour tout nouvel écran.

```
┌ RANGÉE 1 · en-tête ──────────────────────────────────────────────────────┐
│ [avatar] Titre                          ⟶   [CTA] [secondaires] [⚙]     │
├ RANGÉE 2 · toolbar ──────────────────────────────────────────────────────┤
│ [Label│Valeur ▾] [Label│Valeur ▾] [⚲ Filters n]  ⟶  [🔍 Search] [Sort ▾] │
├ RANGÉE 3 · tabs ─────────────────────────────────────────────────────────┤
│  Vue A 11 │ Vue B                                                        │
└──────────────────────────────────────────────────────────────────────────┘
```

Les invariants :

- **Le cog va à droite, en dernier — à condition que quelque chose ancre ce côté.** C'est un icon-button, pas un bouton libellé. Sur une rangée sans ancrage, le cog rejoint ce qu'il configure, ou monte dans la topbar ([`topbar.js`](../../src/components/topbar.js)), la place canonique d'une action de niveau page.
- **La rangée 1 est la topbar du shell** : `topbar.js` imprime le nom de la route pour toute route de premier niveau. **Un écran ne dessine son propre titre que si la topbar le lui a cédé** — `/playbook/:id` et `/topics/settings`, où elle prend un contrôle de retour à la place — **ou si la rangée porte plus qu'un titre**. Sinon l'action de page (CTA, cog) monte dans la topbar (`setTopbarActions`) — l'invariant est « dernier à droite ».
- **Filters est un bouton libellé**, funnel + le mot + son compteur inline quand il filtre. Jamais un icon-button avec un badge flottant.
- **Ce qui rétrécit la liste va à gauche de la rangée 2 ; search et sort vont à droite.** Si l'écran n'a pas de search, la droite reste vide.
- **Un select de toolbar porte son label dedans**, via `.ap-select-inline-label` : `Status │ Active`. Jamais un `<label>` empilé au-dessus, jamais un select nu.
- **Deux vues nommées d'une même liste, avec compteurs → tabs**, pas un segmented control. Markup : `.ap-tabs > .ap-tabs-nav > .ap-tabs-tab.active` + `.ap-counter normal blue|grey`.

Exemples en place : [`screens/topics.js`](../../src/screens/topics.js), [`screens/home.js`](../../src/screens/home.js) (`/contexts`), [`content-workspace.js`](../../src/components/content-workspace.js) (les tabs et leur compteur).

### Cartes + hover

- **Un `:hover` ne porte jamais de fond bleu — seulement la bordure** : un sol teinté au survol se lit comme un état sélectionné.
- **Une carte qui prend la bordure bleue au survol doit répondre au clic.** Soit la carte entière déclenche son action principale (en déléguant au bouton, pour garder un seul câblage et le chemin clavier), soit elle ne prend pas la bordure bleue.
- ⛔️ **Jamais de liseré d'accent coloré sur un bord de carte** (`border-left: 3px solid …`). Règle catégorique de Matt. **L'état d'une carte va dans son contenu, pas sur son cadre** (un marqueur explicite, point + mot). Les `border-left` / `border-right` restants sont des séparateurs de panneau, pas des accents.
- Radius carte = `--app-radius-card`. Tuiles icône AI/brand = fond `--ref-color-orange-10` + glyphe orange.
- Cartes in-bubble : `.chat-bubble-card` via `bulletsBlock()` (`_analyse-common.js`).
- **Dans une grille de cartes, `grid-auto-rows: 1fr`** (+ `flex: 1 1 auto` sur le corps) : les cartes d'une même rangée finissent à la même hauteur et leurs pieds s'alignent.
- **Sur une vraie ligne, l'état est un remplissage ; sur une carte, une bordure.** Une ligne n'a pas de cadre à teinter, donc l'état va au fond.
- **Le lu / non-lu se lit à la graisse**, seulement : l'élément qui attend encore une réponse garde la graisse pleine, ceux qui ont été traités reculent d'un cran ; l'encre ne change pas.
- **Une carte qui vit sur plusieurs surfaces prend son propre fichier** — [`components/topic-card.css`](../../styles/components/topic-card.css) : la carte Topic rend dans le feed (`--feed`), dans le picker (`--picker`) et dans le widget in-chat « Pick from the Topic Feed » (`--widget`). Mêmes hooks `data-*`, donc un écran les câble une fois.
- **Un composant qui vit dans deux hôtes sort deux variantes, et sa règle de base ne porte aucun cadre.** Toute déclaration de cadre — `background`, `border`, `border-radius`, et les états qui les teintent — vit sur la variante, jamais sur la base : une `border` partagée fait fuir le cadre d'une variante dans l'autre.
- **Une carte qui doit changer de mise en page selon la place qu'elle a reçue** se déclare `container-type: inline-size` et utilise une **`@container` query**, pas une media query : sidebar repliable + panneau de droite, la largeur du viewport ne dit jamais la largeur du contenu. Cas en place : `@container topics-feed` (`/topics`) et `/topics/settings`.

### La carte média — une seule pour les vidéos et les clips (Clips space)

`mediaCard()` dans [`screens/clips/shared.js`](../../src/screens/clips/shared.js), styles dans [`styles/components/media-card.css`](../../styles/components/media-card.css). Toute carte qui montre une vidéo ou un clip avec ses faits passe par elle : les vidéos de la bibliothèque, les clips de la page de clips, les cartes à venir (`waitingCard()`, aussi les vidéos en échec). Helpers : `chip()`, `veil()`, `fact()`.

- **Une carte qui ouvre quelque chose** : `href` pose un lien sur toute la carte (`.media-card__cover`, nommé par le titre) ; les boutons de la carte (⋯, Remove…) restent des boutons — jamais un `<a>` racine qui contiendrait des boutons.

Ne pas recréer une carte de clip ou de vidéo à côté : décliner celle-ci.

### Boutons / CTAs

DS `.ap-button` avec `primary|stroked|ghost` × `orange|blue`. Icon = `.ap-icon-button`, transparent par défaut dans le DS 22 (le modificateur `transparent` n'agit qu'avec `.stroked` ; il n'y a pas de taille `sm` / `lg`). Lien-bouton = `button.ap-link` (patché). Pas de `.ap-button.danger` : une confirmation destructive est l'orange primaire portant le verbe ; une action destructive secondaire du Quickpicker est `stroked red`. **Jamais full-width** (voir mémoire _buttons-never-full-width_).

### Selects (`.ap-select`)

`<details class="ap-select">` + `summary.ap-select-trigger` + `.ap-select-dropdown > .ap-select-options > .ap-select-option`. **Dans une toolbar, le label va dedans** : `<span class="ap-select-inline-label">Playbook</span>` en tête du trigger, avant le `.ap-select-value`. Voir § En-tête d'écran. Options peuvent porter `.ap-select-option-caption` (2ᵉ ligne) et `.ap-select-option-check`. **Jamais un `<select>` natif** (mémoire _use-ds-dropdowns_). Recherche dans la liste : `.ap-select-search` > `.ap-select-search-icon` + `.ap-select-search-input`, avec `.ap-select-not-found`. ⚠️ `.ap-select-not-found` porte `display: flex` → il bat `[hidden]` ; masquer en `style.display` inline.

### Surfaces « settings »

Le DS ship une **recette de page de réglages** et des tokens `--sys-settings-*` dédiés. Sur une telle surface les guidelines sont explicites : utiliser cette famille et **pas** les `--ref-spacing-*` / `--ref-color-grey-bg` génériques **pour la coquille et les cartes** (les gaps intra-composant restent sur `--ref-spacing-*`, comme dans l'exemple de la recette).

| Usage                         | Token                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------- |
| Fond de page                  | `--sys-settings-content-background-color`                                                         |
| Padding externe du contenu    | `--sys-settings-content-internal-margin`                                                          |
| Gap entre cartes              | `--sys-settings-content-vertical-spacing`                                                         |
| Largeur max — formulaire      | `--sys-settings-content-max-width-md`                                                             |
| Largeur max — table/dashboard | `--sys-settings-content-max-width-lg`                                                             |
| Carte                         | `--sys-settings-card-background-color` / `-border-color` / `-border-radius` / `-internal-padding` |

Markup : une colonne de `.ap-card` (+ classe locale portant les tokens ci-dessus — **ne jamais surcharger `.ap-card`**), titres en `.ap-card-title`. Save bar optionnelle et **inutile quand tout commit immédiatement**.

Première utilisation de cette famille : [`topics-settings.css`](../../styles/screens/topics-settings.css) (`/topics/settings`, les réglages du Topic Feed).

### Filtres — chips, selects ou dropdown ?

**Règle du DS** (`choosing-components.md` › Filtering) : bascules **toujours visibles** → _filter chips list_ ; **options groupées / presets / une étape d'apply derrière un déclencheur** → _filter dropdown_.

⚠️ Les deux composants DS (`<ap-filter-chips-list>`, `<ap-filter-dropdown>`) sont **Angular-only** — aucune couche CSS-UI. Équivalents en prototype :

| Intention DS      | En CSS-UI ici                                                                                                                                             |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Filter chips list | `.ap-filter-chip` (patché dans `ds-patches.css`, « en route vers le DS »)                                                                                 |
| Filter dropdown   | `.ap-filter-dropdown` / `.ap-filter-leaf` (port dans `ds-patches.css`) ; `.ap-selection-dropdown` (CSS-UI) pour une liste avec recherche (Save to folder) |

**Troisième cas :** quand chaque facette prend **une seule** valeur et s'applique **immédiatement**, ni l'un ni l'autre — **un `.ap-select` par facette**, avec `.ap-select-inline-label` pour nommer la facette dans le déclencheur et `.ap-select-option-badge` pour le compteur. Un select **montre sa sélection fermé**.

**Le Topic Feed** (`/topics`) : facettes _Topics_, _Marked as_, _Sources_. Les signaux (trending, updated) ne sont jamais des filtres.

### Filter chips

`.ap-filter-chip` piloté par `aria-pressed`, `-count` optionnel. Les slots `-icon` / `-avatar` ont été écrits puis jamais utilisés — ils sont partis avec la passe de CSS mort ; les remettre est un `git revert`, pas une réinvention. Partout : connectors-view, playbook-view, playbook-brand-kit, right-panel/ideas-view, feedback-control, objective-modal, bug-report-modal, schedule-modal (+ legacy), image-studio.

### Qui a posté — l'avatar DS et son badge réseau

L'auteur d'un post (vrai ou d'exemple) = **`.ap-avatar` avec son `.ap-avatar-network`**, puis le nom. **Jamais une icône de réseau posée à côté du nom.** `renderAvatar({ photo, initials, network, size })` dans [`social-profiles.js`](../../src/social-profiles.js) l'écrit (`renderProfileTag` / `renderProfileEchoCard` pour un compte connecté) : la photo, les initiales si elle ne charge pas, le badge du réseau. Une icône de réseau seule marque le réseau d'un draft, pas un auteur.

### Status pills

DS `.ap-status` + `blue|green|grey|orange|mermaid` (mermaid patché ; le DS a aussi `red` et `tagOrange`). Les états de travail in-conversation utilisent `mermaid`.

### Quickpicker (inline-question)

Le « pick one of N » réutilisable. État dans [`inline-question.js`](../../src/inline-question.js), rendu par `renderPicker()` dans [`_analyse-common.js`](../../src/screens/_analyse-common.js) sous le chrome `session__assistant--wizard`. **La carte vit dans le fil** : dernier tour de la conversation (`.session__ask`, à la place du composer) ; répondue, elle laisse une carte repliée à sa place — la question, son étape et la réponse (le tour `pb-ask` résolu, posé par `settle` dans `inline-question.js`) ; la réponse s'efface quand le flow poste son propre écho « You » juste après. Aucune bulle ne répète la question au-dessus de la carte (copy-principles §8.4). Back retire la carte repliée de l'étape d'avant, et ce qui la suit. Le style des lignes est scopé `.session__picker-scope`. Modes : rows numérotées, `variant:"cards"`, `multi`, `single`, `stepper`, free-text, file. **Le CTA submit est bleu** (pas l'orange AI) — mémoire _quickpicker-primary-is-blue_ + _quickpicker-secondary-button-tiers_. Contrôles = vrai radio DS — mémoire _ds-controls-and-fade-bg_.

**Une ligne qui mène ailleurs** (`items[].link = { href, label }`, mentions) : la ligne devient `.analyse__option-row`, dont le `<button>` couvre toute la ligne (une seule surface pour le survol et la sélection) et garde la place d'un `<a class="ap-icon-button">` + `ap-icon-external-link` posé par-dessus, nommé par son tooltip (`data-tooltip`) et son `aria-label` — jamais un lien dans le bouton. Avec : `items[].avatar.square` (`.ap-avatar.square`, le logo d'une entreprise), `items[].avatar.tint` (`.ap-avatar.app-avatar--brand`, ds-patches), `emptyText` (ce que dit une recherche vide), `submitCountLabel(n)` en multi (le bouton compte les coches, `data-count-label`), `searchQuery` (la recherche de départ).

### Références inline dans les messages d'Archie

La seule façon de nommer un objet dans un message d'Archie : un jeton `[[post|idea|source:id]]` dans le texte, transformé par `renderRefs()` (`src/chat-refs.js`) en `<button class="chat-ref" data-chat-ref="kind:id">`. Pas de pill, pas de guillemets, pas de `**gras**`, pas de « #N ». `.chat-ref` (`styles/chat.css`) est inline (pas `.ap-link`, qui est `inline-flex` et casse le retour à la ligne). La preview (`.chat-ref-preview`, [`ref-preview.js`](../../src/components/ref-preview.js), montée sur `<body>` comme `tooltip.js`) réutilise le renderer du panneau — `renderPostEchoRow` pour un draft, `renderCompactIdeaCard`, `renderSourceCard` — en `inert`. **Plusieurs objets = une liste, jamais une phrase** : une ligne `- [[post:id]], ready` par objet (séparées par `\n`) devient un `<ul class="chat-bubble-list">` ; le reste du texte devient des `<p>` (la bulle est donc un `<div>`). Un nouveau type d'objet = une entrée dans `resolveRef` / `refLabel` + un attribut dans `FOCUS_ATTR` (`right-panel.js`).

### Choisir des posts dans le chat — Quickpicker `variant: "posts"`

Quand Archie fait choisir des drafts, la question reprend **la liste des posts du thread** (celle du plan de schedule) plutôt que des lignes Quickpicker numérotées : `.post-pick`, une ligne par draft (`.post-pick__row`) = contrôle DS + glyphe réseau + libellé-référence (`.chat-ref`, preview au survol). Le contrôle est le vrai DS — `.ap-checkbox-container` en multi, `.ap-radio-container` en simple — mais c'est **la ligne** qui le pilote (son input est `pointer-events: none`, tenu à jour par le délégué). Rien de pré-coché, primaire bleu (orange pour _Schedule_, l'acte final) désactivé tant que rien n'est choisi. Items : `{ value, label, icon, sessionId }`.

### Panneau de droite

`.app-right-panel`, `__resize` (la largeur glissée vit dans `--app-right-panel-width-runtime` sur le shell, jamais persistée), `__close`, `__body` (`container-type: inline-size`), `__empty*`.

Flag `contentPanel` : les onglets dans la topbar — `.app-topbar__content` > `.rpanel-tabs` (`.ap-tabs`, Clips seulement s'il y en a, puis le close) ; le panneau `.app-right-panel.is-content` n'a pas d'en-tête ; `__body.is-entering` joue au **changement** d'onglet seulement (pas à chaque re-render), coupé par `prefers-reduced-motion`. L'Overview : `.rpanel-ov__*`. Tout est scopé sous `.app-right-panel.is-content`. Les icônes réseau `-official` sont des images : jamais de `background` dessus (ça les écrase en carré).

### Ce qui a changé dans un draft — un seul vocabulaire

Balises `<ins class="draft-diff__add">` / `<del class="draft-diff__del">` + « Added: » / « Removed: » masqués pour les lecteurs d'écran : [`styles/components/draft-changes.css`](../../styles/components/draft-changes.css).

**Sur le draft, et seulement là** : la status card (`.ap-status-card` de ds-patches + `.posts__card-changes`, [`post-card.js`](../../src/components/post-card.js)) — « Your post has been updated. » + Undo ↔ Redo · View changes ↔ Hide changes (`aria-pressed`) · ×. Au repos, le texte tel qu'il sera publié, ajouts marqués ; View changes passe le corps en lecture `unified` (`diffParagraphs`, `.is-viewing-changes`) et ajoute les hashtags retirés et l'ancien CTA. Le surligneur se trace à l'arrivée (`draft-diff-sweep`), rien sous `prefers-reduced-motion`.

**Dans le chat, rien que ma phrase**, son sujet en lien (`.chat-ref` : le draft via `[[post:id]]`, ou « your N drafts » via `data-content-card`, qui ouvre le panneau et fait défiler jusqu'au draft). Un seul Undo, celui du draft.

### Toasts

[`toast.js`](../../src/components/toast.js) wrap `.ap-snackbar-thread` / `.ap-snackbar` (+ `.success`/`.error`, `.animate-in/-out`). Queue app (`MAX_VISIBLE=3`), dwell 3200 ms (pause au hover), Undo optionnel (`.ap-link`). Région `#toastRegion`.

### Empty states

`renderEmptyState()` ([`empty-state.js`](../../src/components/empty-state.js)) : `.session__empty` (ou `wrapperClass`) > `.session__empty-icon` > `h3.text-subtitle` > `p.muted.session__empty-body` > `.session__empty-action`. Variante panneau : `.app-right-panel__empty`.

### Fente média vide (draft sans image) — une vraie dropzone

`.posts__card-media-empty` ([`post-card.js`](../../src/components/post-card.js) `renderEmptyMedia`, la raison en tête de fichier ; CSS dans [`posts.css`](../../styles/screens/posts.css)) : `-slot[data-post-drop]` > `.posts__card-media-shortcut` (le bouton « Generate an image » + `.posts__card-media-preset`, ce qu'il va faire) + `.posts__card-media-alt` ; puis `-hint`. Pendant la génération, la fente laisse la place à `.posts__card-media-generating`, remplie par `<archie-pixels>` — voir § Le loader de génération d'image.

- **La fente est un vrai dépôt** : toute la fente reçoit le fichier (drag events seulement, câblés dans [`right-panel.js`](../../src/components/right-panel.js) sur `[data-post-drop]`, `.is-dragover` pendant le survol). « Add image » passe par l'input du rail (`data-post-image-upload`) ; pas de clic-pour-choisir sur la fente. Une fois l'image posée : « Edit image » · « Replace image » · « Remove image ».
- ⚠️ **`bindDropzone` est inutilisable ici** : son handler de clic déclenche l'input fichier pour **tout** clic dans la zone — appuyer sur Generate ouvrirait un file picker.
- ⚠️ **`ap-icon-missing-image` est inutilisable** : le SVG porte un `clipPath` avec un `<rect />` sans dimensions, qui découpe tout le glyphe. D'où `ap-icon-image`.
- ⚠️ **`.ap-button.mermaid` sur un fond teinté** : le DS peint son intérieur en blanc en dur ; un hôte teinté lui passe son fond via `--ap-mermaid-inner` (hook `ds-patches.css`).

### Réordonner une liste — `drag-reorder.js`

**Une seule façon de réordonner dans l'app** : `bindReorder(root, done)` ([`src/drag-reorder.js`](../../src/drag-reorder.js)) + [`drag-reorder.css`](../../styles/components/drag-reorder.css). Markup : la liste `.app-reorder`, ses éléments `.app-reorder__item`, une poignée `.app-reorder__grip` (`ap-icon-move` ; un `<button>` si la liste se réordonne aussi au clavier). Au pointeur, pas de DnD natif : l'élément saisi suit le pointeur, les autres glissent pour ouvrir la place, il s'y pose, puis `done(from, to)` — l'hôte réordonne son état et re-rend. Seul consommateur aujourd'hui : la modale de programmation legacy. ⚠️ Ne pas refaire un glisser-déposer à côté.

### Modals / backdrop

DS `.ap-dialog` centré par `modals.css` sur `.open`, posé / retiré par `showOverlay` / `hideOverlay` ([`modal-coordinator.js`](../../src/modal-coordinator.js), avec le backdrop). `.app-modal-backdrop` patché (fade via `@keyframes app-modal-backdrop-fade`). Radius : celui du DS ; `--app-radius-modal` ne sert pas les dialogues (seulement les panneaux de l'Image Studio et une carte de l'onboarding). Modals empilés → couches `--app-z-modal-stacked*`.

**Un nouveau modal doit être ajouté aux DEUX listes de sélecteurs de [`modals.css`](../../styles/screens/modals.css)** (la coquille centrée, et la variante `.open` qui passe `display: none` → `flex`). Sinon il reste invisible avec un backdrop actif. Corollaire : ne pas redéclarer `display` sur la classe du modal dans une feuille chargée **après** `modals.css`.

Largeurs : `modals.css` (`width: min(calc(100% - 32px), Npx)`), une par modal ; celle du schedule dans `schedule-modal.css`.

Les modals hauts plafonnent leur hauteur et font défiler leur `.ap-dialog-content`, avec un footer d'actions collant : la décision doit rester atteignable quelle que soit la longueur du contenu.

---

## 3bis. Insights — ce qui vient de la plateforme, et ce qui n'existe pas là-bas

La page Insights est la seule surface du proto qui a un **équivalent en production** : la tribu `analytics` du monorepo (`~/code/platform`) ship une bibliothèque partagée (`analytics/commons/frontend/libs/analytics/ui`) dont Reports et ROI sont faits.

- **Thème Highcharts** (`insights/charts.js` `applyTheme`) : miroir de `ChartOptions.DEFAULT_OPTIONS` de `@agorapulse/ui-charts` v22.
- **`--app-chart-data-*`** = `ChartColors.DATA_COLORS` — 10 teintes, ordre fixe, lues par position (`getDataColor(n)`).
- **`--app-chart-on-track` / `-off-track`** = `SENTIMENT_COLORS.positive` / `negative`.
- **`trendGlyph`** = la variation d'`analytics-overview-card` (glyphes `data-increase`/`-decrease`/`-stagnate`, `+X%`).
- **Le paquet `@agorapulse/ui-charts` n'est pas ajouté** aux dépendances : ce sont des composants Angular (`ap-chart-spline`…), inutilisables depuis du CSS-UI. Ses valeurs sont **mirroitées** avec la référence en commentaire, pas importées.

### La fiche objectif = un en-tête de page + UN report card PAR MESURE

Source design : le fichier Figma `Analytics - Shared components` (`1ZSobtunR472OmSX7usn8M`), page `🚧 UI`, composant `Card / Report card (to detach)`. Code : `readMeasures()`, une `.ap-card` par mesure. Deux mesures d'unités différentes ne s'additionnent pas, et l'avancement d'un objectif n'est pas la somme de celui de ses mesures : pas de ligne de total.

⚠️ **Deux choses n'ont aucun ancêtre en prod** : l'anneau de progression (`ringSvg`) et le vocabulaire on-track / at-risk / off-track. La plateforme ne ship **aucun** widget d'objectif — ROI fait des tables « key performance », pas des cibles — et sa seule barre de progression est un `mat-progress-bar` (Angular) au langage de **quota**. Ne pas chercher à les aligner sur quelque chose : il n'y a rien.

## 4. Icônes

Glyphes webfont DS `<i class="ap-icon-*">` (quasi toujours `aria-hidden="true"`). Icon-buttons = `.ap-icon-button` (mettre `aria-label` sur le bouton). Les plus utilisés : `ap-icon-archie-official` (avatar), `-close`, `-plus`, `-pen`, `-check`, `-chevron-down`, `-trash`, `-file`, `-sparkles`, `-search`, `-link`, `-upload`, + glyphes réseaux (`-linkedin-official`, `-twitter-official`/`-x-official`, `-instagram-official`, `-tiktok-official`, `-facebook-official`, `-youtube-official`).

- **Sparkles = affordance AI** : `ap-icon-sparkles` marque les actions Archie (Regenerate, Suggest from this post, Compare), recoloré orange.
- **Avatar AI** = `.ap-icon-archie-official` (le mask « A », **pas** le sparkle DS).

**Exceptions inline-SVG** (animation ou path bespoke) :

- `LOADER_SVG` ([`archie-loader.js`](../../src/archie-loader.js)) — mark animé SMIL « pixel-pop » (SMIL gèle si utilisé en background/mask → injection JS).
- `ARCHIE_MARK_SVG` (`playbook-view.js`) — mark statique du recap.
- Le triangle play (`post-card.js`) — chrome vidéo déco.

---

## 5. Convention couleur en pratique

La règle : [`DESIGN-SYSTEM.md`](DESIGN-SYSTEM.md#convention-couleur--usage-app-wide). Ici, son application.

- **Exemple le plus net** — [`connectors-view.js`](../../src/connectors-view.js) : action AI « Try » = `ap-button primary orange`, action routine « Connect » = `ap-button primary blue`.
- **Orange (AI / generate / commit)** : Send composer, Batch/Clip studio Generate, Regenerate, Save recap, Generate-image, add-source Import/Add-URL/Add-text, welcome « Build my Playbook » · « Read my website » · « Save Playbook », Image Studio « Use this image ».
- **Butter (Archie)** : `--app-butter` / `--app-butter-accent` pour ce qu'Archie produit ou fait (pills de travail in-conversation, cartes de résultat en cours).
- **Bleu (routine / navigation / picker submit)** : Connect, « Create a Playbook », Ideas new, playbook Start, bulk-extract, top-post CTAs, **tous les submits Quickpicker** — sauf quand le submit EST l'acte final et unique du flow : _Schedule_ (picker « Which drafts should I schedule? » et confirmation « Schedule N posts ») passe en orange (`submitTone: "orange"` / action `tone: "orange"`).
- **Conversation navy** (`--app-convo-navy*`) : override l'electric-blue pour les accents du **thread**.

---

## 6. Layout / shell CSS

`styles/layout.css` — `.app-shell` est une grille : sidebar (`--app-sidebar-width`, `.is-sidebar-collapsed` → `-collapsed`) + contenu, topbar (`--app-topbar-height`) au-dessus du contenu ; `.is-right-panel-open` et `.is-status-card-visible` ajoutent leur colonne. Modes : `body.onboarding` (une colonne, ni sidebar ni topbar), `.app-shell:has(.empty-chat)` (le chat neuf perd sa topbar). Les formules de largeur, les cas de coexistence et les règles de repli : [`SHELL-LAYOUT.md`](SHELL-LAYOUT.md) — la référence, pas répétée ici.

Scaffolding (`layout.css`) : `.screen` ; helpers `.stack` / `.row` / `.row-between` / `.grow` / `.muted` / `.text-subtitle`.

---

## 7. Animations & loaders

**`base.css` (partagé)** : `@keyframes app-spin`, `app-rise` (opacité + montée ; la distance par `--app-rise-from`), `app-grow-y` (un trait qui se dessine depuis son `transform-origin`), `app-shimmer` (le reflet d'un squelette), `app-focus-pulse` — une entrée, un squelette ou un spinner de plus les réutilise au lieu d'écrire ses keyframes, + umbrella **reduced-motion** (`@media (prefers-reduced-motion: reduce)` cape toutes les durées à ~0).

**Keyframes locales** : le reste est propre à sa feuille (`grep -rn @keyframes styles`) — p. ex. `app-modal-backdrop-fade` / `app-modal-fade-in` / `app-success-pop` (`modals.css`), `ap-status-working` (`ds-patches.css`), `e-sheen` (`chat.css`), `draft-diff-sweep` (`draft-changes.css`), `rpanel-enter` (`right-panel.css`). Avant d'en écrire une, vérifier qu'une des cinq partagées ne suffit pas.

**Squelette (ghost loading) plutôt que spinner, dès que la forme de ce qui arrive est connue.** Le reflet est `app-shimmer` (base.css), avec un stagger par élément. Consommateurs : `.thread-skeleton` (bascule de conversation), `.topic-ghost` (`/topics` pendant le scan). Le squelette se dessine dans **les vrais cadres, aux vraies largeurs** (sinon la mise en page saute au rendu), et il ne **devine pas** un compte inconnu. Un état d'impasse (rien trouvé, filtre qui exclut tout) reste un état plein, pas un squelette.

**Le loader (source unique)** : [`archie-loader.js`](../../src/archie-loader.js) + `styles/components/archie-loader.css`. Toutes les classes spinner (`.archie-loader`, `.ap-loader` + tailles, les `*-spinner` listés dans `archie-loader.js`) rendent **le même mark** : `initArchieLoader()` sweep le DOM + `MutationObserver` injecte `LOADER_SVG` avec un `__MASKID__` unique. CSS possède la box (`--archie-loader-size`, `aspect-ratio 227.15/170.03`, `color: --archie-loader-color`, `currentColor` sur CTAs pleins). Inline SVG obligatoire (SMIL gèle en background/mask).

**Le loader de génération d'image** : [`archie-pixels.js`](../../src/archie-pixels.js) + `styles/components/archie-pixels.css` — un custom element `<archie-pixels>` qui remplit son hôte positionné ; du DOM + un canvas 2D. Les couleurs sont tenues par le CSS (`--archie-pixels-cloud-1…3`, `--archie-pixels-base`, `--archie-pixels-ink`, `--archie-pixels-glow`). Deux modes, le même élément :

- **Attente** (sans attribut) : le champ et sa trame de pixels, sans réaction au pointeur.
  - **Narration** : la pastille de statut de la conversation (`ap-status is-working`) : « Reading the post… », « Picking your colors… », « Composing the image… ». `data-since` (epoch ms) garde la bonne étape quand l'hôte re-rend. Pas de narration sous 220px de large.
  - `data-quiet` : le champ seul, jamais de narration — un décor (la scène de `/welcome-alt/intro`).
  - `data-ripple` (opt-in) : un clic au-dessus de l'élément envoie une vague ; quatre au plus, lue sur `window` ; `data-rippling` pendant qu'elle court.
  - L'opacité inline de l'élément n'est écrite que pendant l'arrivée : pendant l'attente, celle du CSS de l'hôte tient. Sert la fente média d'un draft (première image ET Try another), la scène et les tuiles de l'Image Studio.
- **Arrivée** (`data-reveal-at`, epoch ms) : posé **sur** l'`<img>` déjà rendue, il joue l'arrivée sur sa propre copie, « Refining the details… », puis fondu sur l'image réelle. **`REVEAL_MS` = 1,6 s**, puis l'élément se cache ; l'hôte ne le rend que tant que `Date.now() - at < REVEAL_MS`.

⚠️ Tout est fonction de l'horloge, jamais de la durée de vie de l'élément : les hôtes re-rendent en `innerHTML`, une copie neuve reprend là où l'ancienne était.

⚠️ **Toujours dimensionner par `--archie-loader-size`, jamais par `width` + `height`.** La variable est la **largeur** de la boîte ; la hauteur vient de l'`aspect-ratio` du viewBox. Fixer les deux neutralise l'`aspect-ratio` et écrase le glyphe en carré.

⚠️ **Une barre d'outils flottante n'est pas une pill.** À `--app-radius-pill`, l'arc du coin passe en travers des contrôles posés aux deux bouts et les rogne. La pill reste pour ce qui n'a pas de contrôle sur ses bords.

⚠️ **Un loader qui remplace un champ prend la largeur du champ** (`flex: 1`) — centrer dans une boîte shrink-to-fit revient exactement à aligner à gauche.

---

## Voir aussi

- [`DESIGN-SYSTEM.md`](DESIGN-SYSTEM.md) — workflow DS obligatoire (skill `/design-guidelines`) + `check:ds` + anti-patterns
- [`FEATURES.md`](FEATURES.md) — où ces patterns sont utilisés (par feature)
- [`SHELL-LAYOUT.md`](SHELL-LAYOUT.md) — formules de tailles sidebar / panel / status-card
- [`../../CLAUDE.md`](../../CLAUDE.md) — résumé pour agents
