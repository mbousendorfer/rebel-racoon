# Routes & navigation

Source de vérité : [`src/app.js`](../../src/app.js) (route table) + [`src/router.js`](../../src/router.js) (matcher).

## Route table

| Route | Handler | Notes |
| `/` | `dashboard.js` | **Redirect**, et rien d'autre (`location.replace`) : `new-alt` sans Playbook → `/welcome-alt` (flag `newStart4` : `/session/new`, la page New Start, FEATURES §14) ; sinon le chat le plus récent, ou `/session/new`. ⚠️ Une front page magazine (flag `frontPage`) y a vécu et a été supprimée avec le magazine Topics : ne pas la ramener. |
| `/session/:id` | `session.js` | La surface chat : thread, composer, flows per-session (intake, draft, clips), le Batch studio (`batch-*`, lancé par handoff). `new` / `new-<id>` = un chat pas encore créé. |
| `/contexts` | `home.js` (`renderContextsRoute`) | Le catalogue des **Playbooks** ; en choisir un ouvre la fiche. |
| `/playbook/:id` | `playbook.js` | La fiche d'un Playbook. `?tab=` goals (défaut, absent de l'URL) · voice · brand · images · competitors · influencers (`images` seulement sur un Playbook enregistré ; l'ancien `?section=` est encore lu) ; `?voice=<réseau>` choisit la voix affichée dans l'onglet Voice. Tab et voix s'écrivent par `history.replaceState`, sans re-render. Retour : voir § chrome. |
| `/playbook/:id/styles/new`, `/playbook/:id/styles/:styleId` | `modules/image-studio/index.js` (`ROUTES`) | Le **créateur de style** de la marque, ouvert depuis l'onglet **Image generation** de la fiche (« Create a style ») ; enregistre sur le Playbook (`imageStyles`). `new` est enregistré **avant** `:styleId`. Topbar : « Back to <Playbook> » vers la fiche. Pas de query. Voir [`FEATURES.md`](FEATURES.md) §18. |
| `/insights` | `screens/insights/shell.js` | **Insights** (flag `insightsHub`, défaut OFF ; flag OFF → `/`) : les objectifs du Playbook **actif**, lus selon plusieurs mises en page (un contrôle dans l'écran, pas une URL). `?objective=<key>` sélectionne un objectif. Voir [`FEATURES.md`](FEATURES.md) § Insights. |
| `/insights/:tab` | (redirect, `app.js`) | Compat : les liens de l'ancien hub à onglets atterrissent sur `/insights`, query conservée. |
| `/connectors` | `connectors.js` | Gallery des connectors (flag `connectors`, défaut OFF ; flag OFF → `/`). Détail dans un modal. |
| `/topics` | `topics.js` | Le **Topic Feed** : une liste des deux voies (To review + For later), des filtres Topics · Marked as · Sources, des groupes par âge, pagination par 10, l'article en **master–detail**. Scopé à **un** Playbook : `?pb=`. Toujours là (pas de flag). |
| `/topics/settings` | `topics-settings.js` | **Feed settings** — les huit sources d'écoute + la cadence + les sites de la source Brand website, pour un Playbook éditable (`?pb=`). Une page, pas un onglet. Commit direct, aucune barre Save. Topbar « Back to Topic Feed » → `/topics`, `?pb=` remporté. |
| `/calendar`, `/drafts`, `/inbox/agents`, `/inbox/escalations`, `/notifications`, `/add-user`, `/account` | `placeholder.js` | Sous `aPub`, `/calendar` et `/drafts` vont à APub (ligne suivante). Flag `newNav` : les pages que la nouvelle nav nomme et que le proto n'a pas — un état vide (« This page isn't in the prototype yet. »). Flag OFF → `/`. `/account` est un placeholder, pas une page de settings (DECISIONS). |
| `/publishing`, `/publishing/plan/:week`, `/publishing/agents`, `/publishing/agents/:agent`, `/publishing/activity`, `/calendar`, `/drafts`, `/library`, `/library/queues`, `/library/queues/:id` | `modules/apub/screen.js` | Flag `aPub` (force `newNav`), FEATURES §22 : Up next, le plan de la semaine (`:week` = le lundi, `YYYY-MM-DD`), les agents (`:agent` = planner · trends · curator · recycler · guardian), Activity, Calendar (`?date=` ; le toast d'un Schedule depuis un chat y mène, « View in Calendar »), Drafts, Library, les queues. `?post=<id>` (ou `?post=new&date=&profile=&media=`) ouvre un post sur toute surface APub (le Calendar le tient) ; `?proposal=<id>` une proposition (les agents). Les clés de chaque surface sont listées sous le tableau (Clés en service). Flag OFF : `/calendar` et `/drafts` → placeholders, le reste → `/`. Déclarées avant les placeholders : la première route qui correspond gagne. |
| `/calendar` (flag `chatFirstPosts`, `aPub` OFF) | `modules/apub/screen.js` (`ctx.agents` = false) | Le Publishing du FS (FEATURES §23) : le Calendar d'APub sans les agents, mêmes clés d'URL qu'avec `aPub` (`view`, `date`, filtres, `post`, `day`). Un post cliqué ouvre son panneau (`?post=`) ; « Open the chat » y mène à sa card (`?card=`). `/publishing` y mène (`app.js`). Les autres routes APub restent placeholders ou → `/`. |
| `/inbox/agents`, `/inbox/review`, `/inbox/review/:key`, `/inbox/activity`, `/inbox/escalations`, `/inbox/permissions`, `/inbox/permissions/:key` | `modules/agentic-inbox/screen.js` | Flag `agenticInbox` (force `newNav`) : l'Overview des agents, To review (le feed d'un agent sous un onglet par agent ; sans clé → le premier qui a quelque chose à revoir ; l'ancienne `/inbox/agents/:key` y redirige), l'Activity, les Escalations, Permissions (toute la config ; `:key` = l'onglet : un agent ou `red-lines`). Plus de `?tab=config`. Flag OFF : les deux pages de la nav restent des placeholders, `/inbox/review*`, `/inbox/agents/:key`, `/inbox/activity` et `/inbox/permissions*` → `/inbox/agents`. Déclarées avant les placeholders (la première route qui matche gagne). Agent inconnu → `/inbox/review` (`/inbox/permissions` depuis Permissions, `/inbox/agents` sinon). |
| `/clips` | `clips/library.js` | La **bibliothèque vidéo** du Playbook : ajouter une vidéo (fichier, lien), les vidéos et leur état. |
| `/clips/:id` | `clips/project.js` | Le **projet d'une vidéo** : l'analyse, puis les onglets Clips (sélection, Format / Subtitles de la vidéo, aperçus recadrés) et Drafts (`?tab=drafts` : comptes, CTA, drafts, Schedule). Vidéo inconnue → `/clips`. |
| `/clips/:id/edit/:clipId` | `clips/editor.js` | **L'éditeur unique** d'un clip (`?tool=` reframe (défaut), transcript, subtitles, text ou brand ; les anciens `trim` et `cleanup` ouvrent Reframe et Transcript). Pas de trim : la plage d'un clip est fixe, ses bords se lisent seulement ; le cleanup est la tête du Transcript, le format et la safe area le moniteur Output. Plein écran (`body.clips-editing` retire la rail). |
| `/welcome-alt` | `welcome-alt.js` | Redirige (`replace`) vers `/welcome-alt/intro`. L'onboarding en chat est supprimé : ne pas le ramener (seule exception, le hero du chat neuf : la carte « No Playbook yet » pose les étapes du run dans le chat, voir DECISIONS). |
| `/welcome-alt/intro` | `welcome-alt-intro.js` | Tout premier écran first-time — ce que l'onboarding va demander, dans l'ordre (dérivé de `altSteps()`), puis _Build my Playbook_ → `/welcome-alt/brand`. |
| `/welcome-alt/brand`, `/interview`, `/language`, `/documents`, `/voice-from`, `/ready` | `welcome-alt-steps.js`, `welcome-alt-ready.js` (shell : `welcome-alt-shell.js`) | Le run first-time en écrans, un par étape — marque (ou interview), langue (flag `multilingualPlaybook`), documents (flag `connectors`), source de la voix, puis analyse + révélation. `?new=<retour>` (posé par `openNewPlaybookFlow`) démarre un run neuf pour un utilisateur existant. Body en `.onboarding` (sauf run intégré). |
| `/welcome-alt/recap` | `welcome-alt-recap.js` | La review du **Brief** sur une page (`renderPageReview`, « Check what I learned »). `?tab=<part>` garde la partie affichée au rechargement. |
| `/welcome-alt/voice` | `welcome-alt-recap.js` (`renderWelcomeAltVoice`, sur `welcome-alt-review.js`) | La review de la **Voice**, après le Brief — Default voice puis chaque réseau ; finit le run (« Draft my first post » → nouveau chat `?contextId=…&welcome=1`). |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |

## Matching & lifecycle

Le router (`src/router.js`) :

1. Écoute `hashchange` sur `window`.
2. Sépare le path de la query : `#/session/abc?panel=drafts` → path = `/session/abc`, query = `panel=drafts`.
3. Cherche la 1ère route qui match le path (regex ancrée, avec `:param` extraction).
4. Si match : appelle `cleanup()` du précédent handler (s'il en a retourné une), puis le nouveau handler avec `({ ...params }, target)`. **Le router ne vide pas `#app`** — c'est le handler qui écrit dans `target`. Puis `afterRender(path, params)` et `target.scrollTop = 0`.
5. Si pas de match : `navigate("/")`. `/` étant toujours enregistrée, le `Not found.` du router est une garde défensive qu'on n'atteint pas.

`getPath()` lit aussi un `?route=/foo` en query : le script de capture Figma impose un hash en `#figmacapture=`, incompatible avec le router — ce param est la porte de sortie (cf. [`src/figma-capture.js`](../../src/figma-capture.js)).

**Important** : le router re-run le handler sur **chaque hashchange**, y compris pour des changements de query (à path identique). C'est intentionnel — l'écran réagit à ses query params. Un état qui ne doit **pas** re-render (l'onglet de la fiche, le mode du panneau droit) s'écrit par `history.replaceState` / `pushState`, pas par `navigate`.

## URL state (hash query params)

Toutes les query params sont encodées dans le hash. Helpers dans [`src/url-state.js`](../../src/url-state.js) :

```js
import { parseHashParams, setHashQuery } from "./url-state.js";

const pb = parseHashParams().get("pb");
setHashQuery("/topics", { pb: "ctx-acme" });
```

`setHashQuery` appelle `navigate()` du router. Idiomatique pour pousser un changement d'état d'écran sans reload.

Les clés en service, hors celles du tableau ci-dessus :

- `/session/:id?contextId=…&title=…` — le Playbook et le nom d'un chat pas encore créé (`new`, `new-<id>`) ; c'est par là qu'une carte, le batch, un Topic ouvrent un chat sur une marque.
- `/session/:id?panel=overview|drafts|ideas|sources` — le mode du panneau droit, écrit par `right-panel.js` en `pushState` (pas de re-render), relu au chargement et sur back/forward. Sous `contentPanel`, `&focus=<kind>:<id>` nomme l'objet ouvert : `batch:<id du premier draft>`, `post:<id>[,<id>…]`, `all:`, `ideas:`, `idea:<id>`, `source:<id>` ; sans `focus`, la racine. Le même `?panel=` sur un autre chat repeint le panneau avec le contenu de ce chat.
- `/session/:id?card=<postId>` — flag `chatFirstPosts` : le chat défile jusqu'à la card de ce draft et la signale, une fois par visite (`cardLink`, `chat-first/model.js` ; posé par le lien « Open the chat » du panneau d'un post du Calendar). Les vues du panneau de ce FS (`info`, `editor`) ne sont pas dans l'URL.
- `/session/:id?welcome=1` — le premier chat après le run : le bloc « Playbook ready » (`session/empty-hero.js`).
- `/topics?pb=ctx-…` — le feed **scopé** à un Playbook. Un `?pb=` pointant vers un Playbook disparu retombe sur le défaut plutôt que de vider l'écran.
- `/topics?topic=topic-…` — ouvre le feed avec **l'article de ce Topic déjà affiché**, et élargit le filtre de statut à **tous** les états pour cette visite : un Topic ignoré n'est pas dans la vue par défaut, donc l'article s'ouvrirait sinon sur une carte que la liste ne montre pas.
- `/topics/settings?pb=ctx-…` — le même `?pb=` que le feed, donc le scope survit à l'aller comme au retour. Obligatoire sur les réglages : sans lui, configurer B puis Retour montrerait A.

- **APub** (flag `aPub`, FEATURES §22), toutes écrites par `setHashQuery` :
  - toute surface : `?post=<id>` (un post), `?post=new&date=&profile=&media=<ids>` (Create post, Publish depuis la Library), `?proposal=<id>` (le panneau d'une proposition).
  - `/calendar` : `view` (list · week · month · grid), `date` (l'ancre de la période, `YYYY-MM-DD`), `day` (le panneau jour), les filtres en listes séparées par des virgules `status`, `assignee`, `label`, `format`, `media`, `creator`, `content`, et `profiles` (absent = tous, `none` = aucun).
  - `/publishing` : `needs=1` (Needs you en plein écran). `/publishing/activity` : `filter` (done · approved · edited · dismissed · undone) et `agent` ; la recherche et le Playbook restent en mémoire. Agents et Activity portent le même titre, « Agents », et leurs onglets.
  - `/library` : `folder=<id>` (le dossier ouvert), `bin=1` (la corbeille). `/library/queues/:id` : `view=timeslots`.
- **Publishing du FS `chatFirstPosts`** : les clés du Calendar (ligne précédente) ; plus de `week`, `month`, `network`, `playbook` (le Publishing de P3d est supprimé). « View in Publishing » d'un tour de scheduling : `/calendar?view=week&date=<lundi>`, ou `?view=list` pour des posts sans date.

`session.js` `readQuery()` lit encore `tab`, `view`, `focusIdea`, `focusPost`, `focusSource`, `postsFilter`, `postsNetwork`, `populated` : restes du workspace Content à onglets. Plus aucun écran ne rend ces onglets ni ne pose `focus*` ; `?tab=posts` (encore écrit par le picker de l'Ask d'une source) se lit comme `content`. Ne pas s'appuyer dessus pour un nouveau lien : le panneau, c'est `?panel=`.

## Handoffs entre routes

`src/handoff.js` est un bridge à usage unique sur `sessionStorage`.

```js
import { setHandoff, consumeHandoff } from "./handoff.js";

// avant de navigate
setHandoff("pendingAskSource", { sourceId: "src-1", filename: "notes.pdf" });
navigate("/session/abc");

// dans le handler de la destination
const payload = consumeHandoff("pendingAskSource"); // atomic read+remove
if (payload) {
  /* … */
}
```

### Handoffs actifs

| Clé                                                | Posé par                                                                                                                                                                                                                                                                         | Consommé par →                                                                                                                                                               |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pendingAskSource`                                 | « Ask » sur une source card, via le chat picker (`session.js` `startAskFlowFromSession`)                                                                                                                                                                                         | `session.js` → `askWhatToKnow`                                                                                                                                               |
| `pendingAskConnector`                              | « Ask in a chat » / « Ask {name} in chat » : `screens/connectors.js`, `components/connectors-modal.js`                                                                                                                                                                           | `session.js` → `askConnector` (`connector-ask`)                                                                                                                              |
| `pendingTopicChat` (`TOPIC_CHAT_HANDOFF`)          | `topic-flow.js` `useTopicInChat` — depuis le feed, le picker dialog et les « Topics to review » du chat neuf (le picker du composer est inline et attache directement) ; APub : « Write it in a chat » sur une proposition qui cite un Topic (`agents/actions.js` `writeInChat`) | `session.js` → `attachTopicToChat` (`topic-flow`)                                                                                                                            |
| `editNetworkVoice`                                 | « Edit it myself » et « Edit in the Playbook » sur une voix proposée (`network-voice-flow.js` `editNetworkVoiceInPlaybook` — chat, Clips, intro, fiche) ; `voice` : la proposition                                                                                               | `playbook-view.js` `mount` (fiche enregistrée seulement) : l'onglet du réseau en édition — sur la proposition, non enregistrée, sinon sa voix, sinon depuis la default voice |
| `pendingObjectiveChat` (`OBJECTIVE_CHAT_HANDOFF`)  | `objective-flow.js` — `openObjectiveInChat` (« Fix this in a chat ») / `repurposePostInChat`                                                                                                                                                                                     | `session.js` → `startObjectiveChat`                                                                                                                                          |
| `pendingImageLookChat` (`IMAGE_LOOK_CHAT_HANDOFF`) | Playbook › Image generation, sans look — « Help me pick in a chat » (`draft-image-flow.js` `openImageLookChat`)                                                                                                                                                                  | `session.js` → `startImageLookChat` (`draft-image-flow`)                                                                                                                     |
| `pendingStartBatch`                                | ⚠️ **plus personne** depuis la suppression de `/home` (2026-11-27) — la clé est morte et le Batch Studio sans entrée, à trancher                                                                                                                                                 | `session.js` → `batchStudio.start` (chat `batch-*`)                                                                                                                          |
| `clipsToChat`                                      | **Write drafts** (page de clips) et **Write a draft** (l'éditeur) — `clips-chat.js` `writePostsInChat`                                                                                                                                                                           | `session.js` au montage, avant l'intake : `attachClipsToChat` (la vidéo en source avec ses clips gardés, puis la question des comptes)                                       |

Une clé **consommée mais jamais posée** se lit comme un point d'entrée vivant alors qu'elle est morte : n'ajouter une ligne qu'avec les deux bouts (`pendingStartFlow`, `pendingDraftIdeaId` et `focusObjective` ont été retirés pour cette raison).

### Hors `handoff.js` : le pont de l'onboarding

Quatre clés vont directement dans `sessionStorage`, sans `consumeHandoff`, parce qu'elles sont **lues plusieurs fois** pendant le run (ce n'est pas un pont à usage unique) : `welcomeAltSessionId`, `welcomeAltIntegrated` et `welcomeAltReturnTo` (posées par `welcome-alt-shell.js` au démarrage d'un run ; `welcomeAltIntegrated` est aussi lue par `app.js` pour `body.onboarding`), `welcomeAltDraft` (`persistDraft` / `readPersistedDraft`). Leurs helpers vivent dans `welcome-alt-recap.js`. Toutes les clés de persistance : [`STORES.md` § Persistence](STORES.md#persistence).

## Navigation interne — patterns

### Côté code

```js
import { navigate } from "./router.js";

// changer de route
navigate("/contexts");

// avec query
setHashQuery("/topics", { pb: "ctx-acme" });
```

### Côté HTML

Les liens utilisent `href="#/route"` :

```html
<a href="#/contexts" class="ap-button stroked">All playbooks</a>
```

Et le router gère le hashchange naturellement (pas besoin de preventDefault sauf cas particulier).

## Voir aussi

- [`ARCHITECTURE.md`](ARCHITECTURE.md) — lifecycle global de l'app
- [`STORES.md`](STORES.md) — comment les screens consomment les stores
- [`../../CLAUDE.md`](../../CLAUDE.md) — résumé pour agents
