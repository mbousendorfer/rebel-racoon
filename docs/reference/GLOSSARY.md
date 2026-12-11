# Glossaire produit

> Vocabulaire à jour. Source de vérité pour résoudre les ambiguïtés (en particulier l'incohérence Context ↔ Playbook).

## Le pipeline canonique

```
Source  →  Idea  →  Draft  →  Schedule
(input)    (insight) (post)    (calendar slot)
   ▲
   └── Topic  (optionnel, en amont — le Topic Feed)
```

1. **Source** — un input brut (fichier, URL, texte collé, vidéo, audio, un document de connecteur, un top post ou un Topic). Stocké **par session** dans `sources-stream.js`.
2. **Idea** — un insight extrait d'une source par Archie.
3. **Draft** — un post généré depuis une (ou plusieurs) idea(s), pour un réseau spécifique (LinkedIn, X, …).
4. **Schedule** — un draft posté dans le queue du calendrier.

En amont, **optionnellement** : un **Topic**. Une Idea peut toujours venir directement d'une Source.

### Topic

Un **Topic** est ce qu'Archie assemble à partir du listening Agorapulse : une **accroche** (le constat), une **analyse écrite** en deux sections, et les **posts sources** qui la fondent. Il appartient au **feed** d'un Playbook (`feedId`) et à la source de listening qui l'a produit (`sourceId`, voir `topics-catalog.js`).

| Champ                      | Rôle                                                                                          |
| -------------------------- | --------------------------------------------------------------------------------------------- |
| `headline`                 | Le constat — le titre de repli quand le Topic n'a pas encore d'article (`topicTitle`)         |
| `summary`                  | Le résumé court du Topic                                                                      |
| `article`                  | `{ title, subheads, paragraphs }` — l'analyse écrite ; son `title` prime sur `headline`       |
| `posts[]`                  | Les **source posts** — les publications d'autrui qui servent de preuve                        |
| `ageLabel`                 | L'âge relatif (« 2d ago ») : seule source de l'âge, groupe le feed (`groupTopicsByAge`)       |
| `kind`                     | `ready` (To review) ou `later` (For later) — la classification du scan                        |
| `isTrending` / `isUpdated` | Les deux signaux du scan                                                                      |
| `history`                  | Ce que le scan a enregistré ; le triage du lecteur vit à part (`status`, `reason`, une `Map`) |

Terme **UI et code identiques** : `topic`, `topics-store`, `topicId`, `topic-feeds-store` — et c'est pour ça que le magazine a été supprimé plutôt que gardé derrière un flag, ce qui a libéré ces noms au lieu de forcer un troisième vocabulaire (`research` / `lane` / `brief`) sur du code neuf. ⚠️ `topic` reste **banni comme synonyme d'Idea** (voir [`../copy/copy-principles.md`](../copy/copy-principles.md)) — un Topic est un objet distinct, en amont. Ne pas dire **dossier** dans l'UI (tournure française, et ça collisionne avec `folders-store`).

Deux actions, pas plus : **Use in chat** (le Topic entre dans un chat **neuf** comme Source, donc tout le pipeline existant s'allume, et il est marqué **Already used** avant que le chat s'ouvre) et **Ignore** (qui demande un motif, le conserve, et est réversible). Voir [`FEATURES.md`](FEATURES.md) §17.

Trois mots qui vont avec, et qui ne sont pas interchangeables :

- Un **feed** est la requête permanente d'un Playbook — ses sources et sa cadence. Il y en a exactement un par Playbook, il est implicite, il ne se crée ni ne se supprime.
- Les **six états** d'un Topic — `To review` · `Trending` · `Updated` · `Already used` · `For later` · `Ignored` — sont **un seul vocabulaire** à un seul niveau, dérivé de quatre champs séparés : le triage du lecteur (`To review` / `Already used` / `Ignored`), la classification du scan (`For later`) et ses deux signaux (`Trending` / `Updated`). Un Topic peut en porter plusieurs à la fois.
- Les **signaux d'attention** (`Trending` / `Updated`) sont ce que le **scan** en dit. Ce ne sont **pas** des statuts, ils ne remplacent jamais un statut et ne priment jamais sur le filtre de statut.

## Concepts clés

### Session = Chat = Conversation

Une **session** est un fil de conversation avec Archie. Un seul objet, trois noms selon l'endroit :

- "Session" dans le code (store `sessions-store.js`)
- **"chat"** dans l'UI anglaise du proto, partout ("New chat", "Chats") ; jamais "session" ni "conversation" à l'écran
- "Conversation" en prod et pour la future locale FR

Chaque session a son propre thread (`assistant.js`), ses ideas (`library.js`), ses drafts (`posts-store.js`), ses mentions composer (`composer-mentions.js`).

C'est un **fil continu** — pas une tâche qui se clôture — et son **Playbook est fixé à l'ouverture**. Voir [`CONCEPTS.md` §2](CONCEPTS.md#2-la-session--le-lieu-où-le-travail-se-fait).

### Playbook = Context (vocabulary leak)

> Ce qu'**est** un Playbook — sa définition, ses frontières, ce qui n'a jamais le droit d'y entrer : [`CONCEPTS.md` §1](CONCEPTS.md#1-le-playbook). Ci-dessous, uniquement le problème de nom.

⚠️ **Le proto a un héritage** : le code, les stores, les IDs, les noms de fichier utilisent **`Context`** :

- Store : `contexts-store.js` (`getContextById`, `addContext`, …)
- IDs : `ctx-acme`, `ctx-founder-voice`, …
- Variables : `contextId`, `contextBuilder`, `defaultContext`, …
- Route : `/contexts`

L'UI dit **`Playbook`** partout : plus aucun label « Context » n'est rendu dans le proto (topbar, rail, fiche, boutons). La fuite reste dans le code, et côté prod : cf. [`../audits/PROD-CHANGES.md`](../audits/PROD-CHANGES.md) §P0-1.

**Règle de comm** : dans les nouveaux écrans / nouveau copy, **toujours dire "Playbook"** dans l'UI — **toujours avec la capitale**, boutons compris (`Create a Playbook`, `Delete Playbook?`). Ne pas renommer le code (refactor plus large).

**Les onglets d'un Playbook** (arbitré le 2026-10-16) : **Brief** · **Voice profile** · **Branding** · Image generation · Competitors · Influencers. Les trois premiers s'appelaient _Audience & goals_ · _Voice & style_ · _Brand_ — les ids de code (`goals`, `voice`, `brand`) ne changent pas. **Visual identity** reste une sous-partie de Branding.

### Source

Un **Source** est tout input brut qu'Archie peut ingérer :

| Kind                                      | Origine                                         | États                                                                        |
| ----------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------- |
| PDF · Word · Text · Image · Video · Audio | Upload (`classifyFile`)                         | l'upload `uploading → processing → done`, la source `Processing → Processed` |
| URL                                       | Import d'URL (`startUrlImport`)                 | `Processing → Processed`                                                     |
| Text                                      | Texte collé (`startTextImport`)                 | `Processing → Processed`                                                     |
| le `kind` du document                     | Document de connecteur (`startConnectorImport`) | `Processing → Processed`                                                     |
| Post                                      | Top post ou Topic (`addReadySource`)            | `Processed` d'emblée                                                         |

Une source vidéo porte en plus ses **clips** (`clips[]`, `clipExtractionStatus` `extracting → ready`).

Géré par [`src/sources-stream.js`](../../src/sources-stream.js) — **par session** (`Map(sessionId → Source[])`). Seuls les **uploads**, état transitoire d'avant-source, y sont globaux. Voir [`CONCEPTS.md` §3](CONCEPTS.md#3-à-qui-appartient-quoi).

### Idea (kind taxonomy)

Une idée est typée selon une de ces 5 kinds (filtres du panneau Ideas : Hooks · Stats · Quotes · Stories · Insights) :

| Kind        | Description                                     |
| ----------- | ----------------------------------------------- |
| **Hook**    | Un angle / une accroche qui peut ouvrir un post |
| **Stat**    | Un chiffre, une mesure                          |
| **Quote**   | Une citation extraite du contenu source         |
| **Story**   | Une anecdote, un récit                          |
| **Insight** | Une conclusion analytique                       |

### Draft, Post, Top post, Source post

⚠️ **« Post » désigne trois objets distincts.** La ligne de partage est **la publication** — un post programmé reste un **draft**, la Schedule met en file, elle ne publie pas.

| Terme           | Sens                                                      | Store / composant                                                 |
| --------------- | --------------------------------------------------------- | ----------------------------------------------------------------- |
| **Draft**       | Post **non publié**, programmé compris                    | [`posts-store.js`](../../src/posts-store.js), `post-card.js`      |
| **Post**        | Post **publié**                                           | —                                                                 |
| **Top post**    | **Mon** post publié qui a performé (historique de compte) | [`top-posts-store.js`](../../src/top-posts-store.js)              |
| **Source post** | Le post **d'un tiers**, cité comme preuve dans un Topic   | [`social-post-card.js`](../../src/components/social-post-card.js) |

Terme parapluie pour les quatre : **content**. Jamais « posts ».

### Draft (détail)

Un **Draft** est un post candidat pour un réseau social. Stocké dans [`posts-store.js`](../../src/posts-store.js).

`status` : `ready` (prêt à relire) → `scheduled` (dans la file du calendrier). Pendant une réécriture, `isRegenerating` (+ `regenerateStage`) ; `writtenAt` date le texte (une voix changée depuis le dit sur le draft).

### Mention

Un **compte tagué dans un draft** (`@Notion`), qui sera lié une fois publié (flag `draftMentions`). Il appartient au draft et à son réseau. Ne pas confondre avec **Reference** : le `@` du composer et le bouton _Reference in chat_ citent une source, une idée ou un draft **dans la conversation**, ils ne taguent personne.

### Network = Channel = Social

| Term               | Usage                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------- |
| **Network**        | Label UI (LinkedIn, X, Instagram, …) — préféré côté UI                                |
| **Channel**        | Variant historique parfois encore dans le code                                        |
| **Social account** | Le compte concret connecté pour publier — distinct de la liste des networks supportés |

Voir `social-profiles.js` (catalogue des comptes connectés).

### Connector

Une **source live MCP-queryable** (Notion, Slite, Google Drive, Slack, …) que Archie peut interroger en chat. Différent d'une source statique parce que :

- Elle est connectée une fois, puis disponible cross-session
- Une requête déclenche un round-trip MCP simulé (reasoning chip « Searching X… » (then « Searched X ») + réponse citée)
- Géré par [`connectors-store.js`](../../src/connectors-store.js), `status` `connected` / `disconnected`

**Feature flag `connectors`** : default OFF. Activable dans le panneau Admin (⇧D).

### Studio (⚠️ deux sens)

**« Studio » seul = le produit en prod côté Agorapulse.** L'atelier, lui, se nomme toujours en entier : **Image Studio**, **Batch Studio** — un plein écran dédié à **un artefact**, dont on ressort en le rattachant à un draft, et où rien ne survit qui ne soit commité. Ne jamais écrire « le Studio » pour un atelier. Le module `modules/image-studio/` s'appelle « Image Generator » dans le code et les docs, mais **Image Studio** dans l'UI (arbitré le 2026-10-16 ; ni « Image Generator » ni « Image Studio v2 » à l'écran). Voir [`CONCEPTS.md` §5](CONCEPTS.md#5-les-studios--un-atelier-plein-écran-pour-un-artefact).

### Clip

Un extrait d'une vidéo. Dans un chat, les clips sont portés par leur **source vidéo** (`clips[]`, [`sources-stream.js`](../../src/sources-stream.js)) — un clip n'est pas une Source à lui seul ; dans l'espace Clips, par la **Video** de la bibliothèque du Playbook ([`videos-store.js`](../../src/videos-store.js)). Un clip peut ensuite devenir un draft.

### Batch

Un lot de drafts produits en une passe (**Batch Studio** : upload/analyse → review), par opposition au draft-à-draft du chat. Un batch n'est pas un objet stocké : c'est un mode de production.

### Repurpose

Repartir d'un **Top post** pour en produire un nouveau draft ([`top-posts-flow.js`](../../src/top-posts-flow.js)). Le post publié sert de matière ; il n'est jamais modifié.

### Folder

Un dossier de contenu **Agorapulse** dans lequel un draft sauvegardé est classé ([`folders-store.js`](../../src/folders-store.js)). C'est un point de contact avec la plateforme, pas un rangement propre à Archie — voir [`CONCEPTS.md` §6](CONCEPTS.md#6-la-frontière-archie--agorapulse). ⚠️ Ne pas dire « dossier » dans l'UI pour un Topic.

### Owner, Shared with org, Manager (flag `playbookSharing`)

Le vocabulaire de l'appartenance d'un Playbook. **Trois portées**, et ce qui les sépare deux à deux : la liste est **fixe** (nommée) ou **dynamique** (l'org, arrivées comprises).

| Terme UI                                                 | Sens                                                                                                                                         | En code                                         |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| **Owner**                                                | La seule personne qui peut **éditer le contenu** — et, par défaut, tout le reste                                                             | `ctx.ownerId`                                   |
| **Just me**                                              | Le Playbook n'existe que pour son propriétaire (défaut à la création)                                                                        | `ctx.scope === "personal"`                      |
| **Specific people** / badge **« Shared with N people »** | Une liste **fixe** de collègues peut le lire et l'utiliser — personne d'autre, ni les arrivées                                               | `ctx.scope === "members"`, `ctx.sharedWith`     |
| **Everyone at {org}** / badge **« Shared with org »**    | Liste **dynamique** : toute l'organisation, arrivées comprises                                                                               | `ctx.scope === "organization"`                  |
| badge **« Shared by {nom} »**                            | Les deux états partagés, vus de l'autre côté                                                                                                 | `!isMine(ctx) && isShared(ctx)`                 |
| **Manager**                                              | Rôle qui donne la **gouvernance** — partager, transférer, supprimer — sur les Playbooks partagés uniquement. **Jamais** l'édition du contenu | `isManager()`, `localStorage` `archie-org-role` |
| _(journal)_                                              | Qui, quoi, quand — **jamais** de diff ; écrit mais plus rendu (la section « Recent changes » du modal de partage a été retirée)              | `ctx.history`                                   |

⛔️ À ne pas dire : **« invite »**, **« collaborator »**, **« co-editor »**, **« permissions »** — rien de tout ça n'existe dans le modèle. On **partage** une fiche avec des gens ou avec l'org ; on n'invite personne, et un destinataire ne devient jamais co-auteur.

### Publishing, statuts et agents (flag `aPub`)

Le vocabulaire d'APub (FEATURES §22) :

- **Statuts d'un post** : Draft · Scheduled · Queued · To approve (`unapproved`) · Rejected (`unapproved` + `approvalRejected`) · Publishing (`pending`) · Published · Failed. Un post Published ne se déplace pas.
- **Proposition** (_proposed post_ à l'écran quand c'est un post) : ce qu'un agent propose, avec ses preuves ; jamais un post tant qu'on ne l'a pas approuvée. Niveaux **Suggest** (propose seulement) · **Draft** (écrit et pose sur un créneau, sans publier) · **Act** (programme seul, avec une fenêtre d'envoi et Undo).
- **Les cinq agents** : **Planner** (le plan de la semaine), **Trends** (Topics Trending), **Curator** (nom provisoire, Topics To review), **Recycler** (republier), **Guardian** (échecs, créneaux, fenêtre d'envoi). Globaux, pas un par Playbook.
- **Up next** : la page d'ouverture de Publishing ; **Needs you** : ce qui y attend une décision (son compte est celui de la nav).
- **Queue** : une file evergreen à créneaux fixes, dans Library ; **Note** : une note posée sur un jour du calendrier.

### User mode (proto control)

`localStorage.getItem("archie-user-mode")` :

- `"returning"` (default) — stores seedent depuis `mocks.js`, expérience d'un utilisateur établi
- `"new-alt"` — stores vides, force le redirect `/` → `/welcome-alt` (onboarding)

Switch UI : panneau Admin (⇧D). Un reload est forcé pour que les stores re-seedent.

## Vocabulaire UI à éviter

| Mauvais                                | Bon                                 | Pourquoi                                                                                |
| -------------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------- |
| "Context" (UI label)                   | "Playbook"                          | Label canonique, voir plus haut                                                         |
| "Archie did X"                         | "I did X"                           | Archie parle en 1ère personne                                                           |
| "AI-powered", "magic", "seamless"      | concret                             | voir [`../copy/copy-principles.md`](../copy/copy-principles.md) — voice anchor = Linear |
| "Project"                              | "Session" / "Chat" / "Conversation" | "Project" est un terme historique probable-spoon, supprimé                              |
| "Composer"                             | "Archie"                            | "Composer" était un nom interne pré-rebrand                                             |
| "Studio"                               | "Archie" (proto) / "Studio" (prod)  | "Studio" est le label prod côté Agorapulse — le proto reste "Archie standalone"         |
| "le Studio" pour un atelier            | "l'Image Studio", "le Batch Studio" | Collision avec le nom du produit prod — toujours nommer l'atelier en entier             |
| "posts" comme terme parapluie          | "content"                           | "post" veut dire trois choses (draft / publié / post d'un tiers) — voir plus haut       |
| "Connected sources" pour un connecteur | "Connectors"                        | Une Source vit dans un chat ; un connecteur est interrogé en direct                     |
| "channel", "profile" (qui publie)      | "account"                           | Le compte social qui publie ; le réseau reste "network"                                 |
| "Reuse", "winners"                     | "Repurpose", "top posts"            | Voir Repurpose plus haut                                                                |
| "captions", "ratio", "shape"           | "subtitles", "format"               | Un seul mot par notion dans les studios                                                 |
| "Source" pour ce qu'écoute un feed     | "Listening source"                  | Une Source vit dans un chat ; le moniteur d'entrée de l'éditeur de clips est "Original" |
| "Generate N drafts", "Draft them"      | "Write N drafts"                    | Un seul libellé pour produire des drafts, chat et Clips (2026-11-27)                    |

## Voir aussi

- [`../copy/copy-principles.md`](../copy/copy-principles.md) — voice, tone matrix, glossaire éditorial
- [`../audits/PROD-VS-PROTOTYPE.md`](../audits/PROD-VS-PROTOTYPE.md) — différences vocabulaire prod vs proto
- [`STORES.md`](STORES.md) — comment ces concepts sont matérialisés en stores
