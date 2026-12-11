# Decisions — the arbitrations behind the code

> Moved here from `CLAUDE.md` on 2026-09-30, unchanged in substance, so the agent brief stays short.
> `CLAUDE.md` keeps one line per decision and links here. **These are not background**: each one records
> something that was argued, shipped and in several cases reverted — read the section before touching
> the surface it names, and update it in the same commit when the user overrules it.

## A settings surface must not aggregate

Three attempts at a general settings page were reverted here: the drawer (`2b0abcf`, the DS ships no side-drawer primitive), a Connectors section (`8cdd7e8`, it duplicated `/connectors`), then `/settings` itself (`6fca0b0`). Config belongs on the entity that owns it (a Playbook's fields live on `/playbook/:id`) or on a route scoped to one feature — never re-hosted in a global page.

Under the `newNav` flag (2026-12-08), the Left Nav's user button opens `/account` (« User settings »). It is a **placeholder**, the product's own user menu stand-in: it must not grow into a place that gathers Playbook, connector or feed config.

Under `agenticInbox` (2026-12-08), **Inbox › Permissions** gathers every Inbox agent's config (autonomy, guidelines, feedback, sources) and the escalation rules, which used to sit in a Configuration tab on each agent and on Escalations — asked for by the user. It is allowed because it is scoped to one feature: the Inbox agents. Nothing else goes there, ever.

## A flag that needs another one forces it, in `isFlagOn`

`agenticInbox` lives in the New Nav's Inbox, so it can't run without `newNav`. The flag catalogue says so (`forcedBy: "agenticInbox"` on `newNav`) and `isFlagOn` reads it, so a shared `?ff=agenticInbox` link, the Admin panel and every reader agree; the Admin row shows New Nav ON and disabled. Don't add the dependency in `toggleFlag` only: a URL would bypass it.

`aPub` (2026-12-11) lives in the New Nav's Publishing for the same reason, so `forcedBy` takes a **list** (`["agenticInbox", "aPub"]`): one of them ON forces New Nav, and the Admin row names the one that does. A third flag that needs New Nav joins the list.

## Playbook sharing: the store holds the facts, `playbook-access` holds the rights

Behind the `playbookSharing` flag a Playbook has an owner and one of **three** scopes — `personal`,
`members` (a **fixed** list of colleagues, in `sharedWith`) or `organization` (a **dynamic** list: the whole
org, joiners included). That fixed-vs-dynamic difference is what the two sharing cards say FIRST — the doc
asks twice for it to be underlined. ⚠️ This shipped with two scopes and a "there is no named sharing" note
for two weeks, on an arbitration nobody ever wrote down; the spec has had three states in every version, so
the doc won and the people-picker is real. An **empty `members` list is not shared** — it reaches nobody, and
a manager's whole reach hangs off that predicate.

**Editing and governing are separate rights.** `canEdit` is the owner, full stop: a shared fiche is
read-only for everyone it reaches, managers included. What a manager gets on a **shared** Playbook lives in
`canGovern` — share it, hand it over, delete it — and `canDelete` / `canManageSharing` / `canTransfer` all
derive from that, never from `canEdit`. A manager with a pencil on a colleague's Playbook was the bug this
replaced.

**A Playbook tied to a social profile (`selectedProfileId`) only reaches people who can reach that
profile.** `profileBlockFor()` runs before every other test in `canView`, and the picker keeps a blocked
teammate in the list — disabled, with the reason — because removing the row would leave the owner hunting
for their colleague. The permission is Agorapulse's, so it is read from `org.js` (`profiles` per member) and
never stored on the fiche; an unresolvable profile **fails open**.

`contexts-store` carries `ownerId` / `scope` / `sharedWith` / `history` but **never filters** —
`getContexts()` keeps returning everything to everyone. That is deliberate: a chat whose Playbook stopped
being shared still has to _name_ it ("this chat runs on Brightline · launch, and Jonas Beck stopped sharing
it"), which means reading a fiche you may no longer open. `src/playbook-access.js` is the only gate —
`canView` / `canUse` / `canEdit` / `canGovern` / `canManageSharing`, plus `visibleContexts()` /
`usableContexts()` / `editableContexts()` that surfaces substitute for `getContexts()`, and
`revokedContextFor()` as the one function allowed to look past it. `sharedWith` survives a trip through
private and back, because the doc promises both directions with no data loss — only `scope` decides who is
in. The flag short-circuits in a single place, so flag OFF is byte-for-byte the pre-sharing behaviour.

Ownership is **metadata, never a section** of the fiche: everything that acts on it is in the Share modal.
A "Sharing" section on the fiche would put operational config on an identity sheet ([`CONCEPTS.md`](CONCEPTS.md) §1,
exceptions de stockage). The degraded chat marks `body.playbook-revoked` — on `<body>`, because the drafts panel
is shell chrome outside `#app` — and one capture-phase listener swallows the generating hooks and says why,
so no card renderer needs to know sharing exists.

## The Image Studio is split by subject, and the engine holds no DOM

> The old Image Studio (`src/image-studio.js`, `components/image-studio-v2/`, `inline-text.js`) was deleted in
> `5364592a3`. What follows is the module that replaced it, `src/modules/image-studio/`.

**State has one home per lifetime.** What outlives the dialog — styles, products, creations, assets — is in
`state/store.js` (read side + subscribe) and written by `state/creation-actions.js` / `state/style-actions.js`
through `storageService`. What lives only while the dialog is open — the brief being built, the focused
variation and slide, the run's status, the edit documents — is the `mountStudio()` closure in
`views/studio.js` (`state`, `entries`, `sources`): no module-level map, nothing to clean up but the closure.
The brand is the Playbook, read through `state/playbook-brand.js` only — the one file that imports Archie's
state (`contexts-store`, `playbook-access`, `active-playbook`); no other file of the module does — the draft comes in as data and goes back through callbacks (`onUse`, `onUseCarousel`, `renderFeedPreview`).

**One render path.** A mutation calls `paint()`, which rebuilds the dialog body from state. The exceptions are
quarantined in **one** place, the editor's **Silent** section (`views/edit/editor.js`): typing in a text
layer, dragging a colour or a slider, and the live gestures patch the DOM by hand, because a re-render would
lose the caret, replace the input mid-drag, or remount an open popover so it replays its entrance. The
Suggest buttons' in-place fill (`suggestInto`) is the only other DOM write, for the same caret reason.
Nothing else may skip `paint()`.

**The prompt is written at generate time** by `buildPrompt()` (`services/prompt.js`), pure and shared by every
implementation of `imageGenerationService` — so a real API gets exactly the prompt the mock shows. The
controls are the brief (Start from · style or image · text on the image · shape · variations · slides): no
prose brief is asked before there is anything to brief about.

**A carousel is one creation, many slides** (2026-10-16, parity with prod's `generateCarousel`). The Slides
control (1–10) is RUN config on the brief, never on the Playbook. One run = one creation, one
`styleSnapshot` — the Style Bible every slide shares — and each variation carries `slides[]` (its own seeds
and a line of the post per slide). `slideOf(c, v, i)` turns a slide into an ordinary (creation, variation)
pair, so drawing, baking, the editor and the edit keys (`variationKey`) work on slides unchanged: edits and
undo stick to their slide, Redraw becomes "Apply to this slide", Regenerate replaces one slide. ⚠️ Don't
model a carousel as N creations: the Style Bible is what makes it a carousel.

The flags of two earlier versions (`imageStudioAutoBrief`, `imageStudioSetupFirst`) are gone.

⚠️ A confirmation inside the studio must NOT be `confirm-modal.js`: it registers with `modal-coordinator`,
whose `requestOpen` closes the active overlay — the studio. Use the module's own `confirmDialog`
(`ui/dialog.js`).

Stylesheets: `src/modules/image-studio/styles/imst-*.css` are the module's (`.imst-*`); the editor reuses the
old studio's markup, so `styles/screens/image-studio-v2.css` (`.isv2-*`) and `image-studio-canvas.css`
(`.image-studio__*`, everything that sits ON the image and must follow a precise pixel) stay, and `.isv2-`
is a naming legacy, not a second studio.

⚠️ Class families assembled by string concatenation — a rename breaks them silently:
`.image-studio__crop-handle--{nw,ne,se,sw}`, `.image-studio__popover--{kind}`, `.image-studio__tt-{kind}`,
`.imst-dialog--{size}`, `.imst-menu--{align}`.

The option previews are inline SVG drawn per style (`render/style-art.js`), every colour a DS token; a Style
holds ONE subject still and varies the TREATMENT.

## Connectors as live, MCP-queryable sources

**Gated behind the `connectors` feature flag (default OFF)** — when off, every connectors surface (gallery route + sidebar nav, modal, composer Add → "Connected sources" submenu, Sources panel "Live connectors", Add-source modal Connectors tab) is hidden. Turn it on in the sidebar cog's Admin popover. Connector management lives only on the `/connectors` page/modal — nothing else duplicates it.

Connectors (Notion, Slite, Google Drive, GitHub, …) are seeded in `mocks.js` (`connectors` + `connectorDocs`) with `category` / `featured` / `accent` / `capabilities`. Once **connected**, a connector becomes a **live source**: the user "asks" it in chat and `assistant.js` `sendConnectorMessage()` simulates an MCP round-trip — a « Searching {name}… » reasoning chip (« Searched {name} » once done) listing tool calls, then a cited mock answer. Entry points: the `/connectors` gallery page (clicking a connector opens its detail in `connectors-modal.js`), the composer **Add** menu, and the right-panel **Sources** "Connect" / "Live connectors" surface. `connectors-view.js` holds the shared render helpers used by both the page and the modal; `connector-ask.js` launches the in-chat ask flow. All connect/disconnect goes through `connectors-store` so the gallery, the modal and the composer stay in sync.

## The Topic Feed — the one place Archie proposes instead of waiting

**Always on**: the `topicFeed` flag was baked ON (2026-10-07) and no longer exists — `/topics`, `/topics/settings`, the sidebar row and its unread count, the Topics on a new chat and the composer's "Pick from the Topic Feed" are always there.

Agorapulse listening pulls social posts against **eight sources** declared in `topics-catalog.js`. That file is **CONFIG, not content**: it ships with the app and must exist in `new-alt` mode too, the same split as `ff-catalog.js` vs `mocks.js`. Only `competitor-posts` and `influencer-posts` are `live`, and that is load-bearing — the feed's default source filter derives from `LIVE_SOURCE_IDS`, so a Topic seeded on a non-live source would be filtered out of its own feed on first paint.

Archie assembles those posts into a **Topic**: a headline (the claim), a written analysis in two sections, and the posts behind it. `/topics` is the **queue you triage it in**.

**⚠️ This replaced a Topics MAGAZINE, which was deleted rather than flagged.** The proto had a cross-Playbook magazine — lead story + grid, `ctx.topics` on the Context, a front page on `/` behind `frontPage`, a three-headline rail in the new-chat hero, Start-a-chat / Dismiss. All of it is gone: 8 modules, 5 stylesheets, the `topics` and `frontPage` flags, the Home nav row. Keeping both meant two nav rows carrying the same antenna, two stores and two settings pages — which is what the fork this was ported from actually shipped. Deleting freed the canonical names (`/topics`, `topics-store.js`, `topic-card.js`, `topic-flow.js`), which the port took instead of installing a third vocabulary (`research` / `lane` / `brief`) beside the Playbook ⇄ Context legacy. **Do not propose bringing the magazine or the front page back behind a flag** — that arbitration is closed. A front page may return, but on the Topic Feed's own data.

## THE INVARIANT: four separate fields

`status` (`new` / `used` / `ignored`), `kind` (`ready` / `later`), `isTrending` and `isUpdated` are four fields in `topics-store`. No signal is a fourth status and nothing a reader does writes `kind`.

The reader sees **six states** — To review · Trending · Updated · Already used · For later · Ignored — on the card and the article header. `topicStates(topic)` derives that flat list from the four fields; `TOPIC_STATES` in `topics-catalog.js` is the single declaration. **That is presentation, not a merge** — and the separation is exactly what makes it work: a Topic can be **Already used and Trending** at once and both show. Collapsing the fields would let one fact hide another, let a re-scan overwrite the reader's own answer, and break the wire contract (`AC-TRK-6`) that reports the three independently.

**The filters are one per field, not the six states.** **Topics** filters `kind` and is **EMPTY at rest — both lanes (To review + For later) show in one list**, ticking a lane narrows to it; **Marked as** filters the ANSWERED statuses (Already used ticked at rest, Ignored not), added on top of the To-review baseline the list shows; **Sources**, where empty means every source — the same rule as Topics, so no group can blank the list. The arbitration: read both lanes by default, narrow if you want. **Trending and Updated are not filters at all** — a signal is a claim about NOW, not a lane. Dropping them from the filter is what lets the ignored rule fall out for free: the predicate never reads a signal, so one can never resurface an ignored Topic. An ignored Topic shows only when **Ignored** is ticked in Marked as. `defaultFilters` / `matchesFilters` / `narrowedGroupCount` in `topics-store` are the three functions this lives in.

**Triage lives in its own `Map`**, never written onto the Topic: a Topic is what the scan returned (server-owned), a triage row is what _this user_ did with it (user-owned). Keeping them apart is what lets a re-scan replace a Topic without clobbering the answer.

**The Topic's trail is two-sided, for the same reason.** `history` on the Topic is what the scan recorded ("Surfaced from the 16 Jun – 16 Jul Instagram scan"); the triage row's `entries` are what this reader did ("Ignored — not our angle"). `withTriage()` concatenates them on read, seeded first, so the trail reads oldest to newest and neither half can overwrite the other. Writing the reader's entries onto the Topic would put them in the path of the next scan — which is precisely what the separate Map exists to prevent. `unignoreTopic` wipes `entries` alongside `reason`, because that is the path the toast's Undo takes and an undo that leaves a footprint has not undone anything.

An **ignored Topic is never surfaced by a signal, anywhere.** Ticking Ignored in the filter is the only way back. The opposite rule — "a spike is never hidden by triage" — was tried and dropped: it made Ignore a suggestion rather than an answer.

`withTriage()` **clears both signals past the first age group**, because Trending and Updated are claims about _now_ and a card carrying either under a three-weeks-ago separator contradicts itself. Enforced on read, not in the seed, so every surface agrees for free.

## Connecting an account: asked in the flow, never as a prerequisite

Connecting an account is never a prerequisite (the `skipConnectProfiles` flag was baked ON on 2026-10-07):
creating a Playbook asks for no account, and the ask comes back where it pays for itself, in the chat flows
that draft FOR an account. In the prototype the connected accounts start as the Admin popover's
« Connected networks » (all six by default, a first-time user included — an Agorapulse user already has
them), so the ask shows once one is unticked. `requireConnectedProfiles()` in
[`connect-profiles-flow.js`](../../src/connect-profiles-flow.js) is the whole feature: it returns straight
through when anything is connected, so callers wrap unconditionally. Otherwise it puts a Quickpicker in the
step's own slot, hands the confirm to
[`connect-account-modal.js`](../../src/components/connect-account-modal.js), then calls `onReady` — so the
flow **resumes where it left off** instead of restarting. The rule is coverage, not convenience: EVERY path
that produces a draft asks — `addPostDraft`'s call sites are the checklist — draft-from-idea and repurpose
(`screens/session/draft-questions.js`), clip drafts (`screens/session/clip-draft-flow.js`), top posts
(`top-posts-flow.js`), the post plan (`post-plan-flow.js`), the Voice step (`network-voice-flow.js`), a
draft's image (`draft-image-flow.js`), and the Clips space's draft step. A batch of posts needs no gate of
its own: it replays its sources through the classic source → idea workflow, which is already gated.

**Under the flag `genWithoutAccounts` (OFF, 2026-12-10) the ask moves from writing to publishing.** Asked:
« l'utilisateur pourrait demander à Archie de générer des posts pour certains réseaux, sans avoir d'accounts
connectés », then « il faudrait aussi que l'utilisateur puisse choisir de le publier au final sur un account
si il le connecte ». Prod blocks all three today (generation, Schedule, Assign); this is past prod, on purpose.
A draft is written for its **network**: it already stores nothing else, the account is derived
(`profileForNetwork`), so « no account » is a derived state with no field, and connecting one later resolves
the draft by itself. Four paths write without asking: a post asked for in a chat with no source,
draft-from-idea, clip drafts in the chat, the Clips space's draft step. They read `draftDestinations()` in
[`social-profiles.js`](../../src/social-profiles.js): the connected accounts plus one account-shaped entry
per network with none (`noAccount`), so the accounts step is never empty and never forces a connection.
**The post asked for in the chat has no post plan under the flag** (« y'a pas besoin de post plan… ça sera
juste le modèle en conversationnel qui va répondre et poser des questions », 2026-12-10):
[`post-chat-flow.js`](../../src/post-chat-flow.js) answers in the conversation and asks in words, one
question at a time, answered in the composer — the networks when the ask names none (`networksNamedIn`, read
before the topic only), then a fact to build on. No card, no picker; never what the Playbook holds (prod's
rule for its model). Flag OFF, the post plan is untouched. Top posts
and repurpose still ask: they read an account's published history. The ask itself is `requireAccountFor()` in
[`connect-account-modal.js`](../../src/components/connect-account-modal.js), called BEFORE Schedule or Assign
opens (a dialog can't open from inside another one): the same consent dialog, for the draft's network, one
network at a time; backing out of any of them schedules nothing. A draft with no account never shows an
identity nobody connected (the mock author, the brand's initials). Flag OFF, the rule above holds unchanged.
**Once the drafts are written, I offer to connect** (asked 2026-12-10: « il faudrait qu'archie, dans la
conversation, propose de connecter les accounts une fois les drafts générés »). `offerAccounts()` in
[`connect-profiles-flow.js`](../../src/connect-profiles-flow.js), called by `postDraftResult`, so every
chat path that writes drafts makes it: a turn in the thread (`connect-offer`), never a gate, the composer
stays open. One row per network the drafts have no account on, in echo to the ask (« LinkedIn account »,
Connect); each row opens that network's consent dialog, then shows the account, connected, and I say the
drafts are ready to schedule. The rows are derived at render, so they stay live after the conversation
moves on. Not now folds the offer and Schedule / Assign still ask. A network already offered in the chat
and still unconnected isn't offered again: its row still works (asked 2026-12-10: « 1 ligne avec
"LinkedIn Account" et un bouton Connect à sa droite, en echo à la demande »).

The Clips space's draft step is the one that can't use the shared step — it has no thread, so it renders
the SAME network cards (`connectableNetworkCards`) in its own chrome instead. (The Clip Studio did the
same until it was deleted on 2026-11-27.)

Two rules this rests on:

- **The step asks, the dialog consents** — the product's own two beats. The step offers NETWORKS,
  as Agorapulse's _Add new social profiles_ does, because that is the real unit: you don't pick from
  accounts you already have, you pick a network and its dialog hands one back. Connecting is an Agorapulse action, not an
  Archie one ([`CONCEPTS.md`](CONCEPTS.md) §6 — the account catalogue belongs to the
  platform). Don't collapse the two into a bare "Connect" button.
- ⚠️ **The step resolves by DESTROYING the picker** (`pick()` deletes the state before
  calling `onPick`). So the dialog must hand control back on cancel — `onDismiss` re-arms the grid.
  Without it, backing out of the dialog leaves the flow with nothing on screen.

**`social-profiles.js` holds the connected state**: a module-level `Set` of connected ids, seeded from the
Admin popover's networks (`archie-connected-networks`, localStorage) and kept in sessionStorage
(`archie-connected-profiles`) so a reload doesn't disconnect them, with `connectAccounts()` writing to it
and a notifier so every surface agrees. `profileForNetwork()` goes through the SAME gate — otherwise the
schedule modal and the top-post cards would show a profile nobody connected. `getConnectableAccounts()`
filters on `handle`, not `status`: the mock's disconnected entries include bare network stubs
(`{ id: "tt", platformLabel: "TikTok" }`) that have nothing to connect to and would render as
"undefined" rows.

**The first-time run asks no account** (`connectFirst` baked ON on 2026-10-29): it is screens, not the chat —
the plan (`/welcome-alt/intro`), one screen per step in one shell, the Playbook filling with the real
answers as you go (`screens/welcome-alt-shell.js`), a reveal
(`/welcome-alt/ready`), then two reviews, the Playbook (`/welcome-alt/recap`) and the voice
(`/welcome-alt/voice`, see « Une voix par réseau »). Every list of steps comes from `altSteps()`, so no
screen announces a step the run won't ask; the steps' effects are context-builder's (`createAltDraft`,
`readAltWebsite`, `readAltFiles`, `writeAltManually`, `analyzeAltInterview`). The Playbook's networks
(`connectedSocials`, network slugs) come from the connected accounts, and the first draft still goes
through `requireConnectedProfiles`. A review shows EVERY block of the Playbook, never a sorted subset,
already in edit. ⚠️ Removed, don't bring back: the chat onboarding and its accounts step, the
connect screen (`/welcome-alt/connect`), a « Where do you post » screen (`/welcome-alt/networks`, one day),
the Skip dialog (`skip-connect-modal.js`).

**One exception (2026-11-27, flag `newChatHero` baked ON 2026-12-08):** the new chat's hero's « No Playbook yet » card
makes the Playbook in the chat ([`playbook-chat-flow.js`](../../src/playbook-chat-flow.js)). It is the run,
not the deleted chat onboarding: the same steps in the same order (`flowSteps()`), the same words
(`STEP_TEXT`, `OTHER_WAYS`, `VOICE_WAYS`, exported from the run's screens), the same draft and save
(context-builder), each step asked in the thread instead of on a screen, and still no accounts step. Everywhere else, New Start's door included, the screens make the Playbook. Asked: « au clic
sur la card, ça devrait commencer une conversation et poser des questions pour créer le playbook », then
« les mêmes questions / step que dans "UP-Interactive Playbook: the run first" mais en mode conversation,
avec des cards de questions comme dans Claude / ChatGPT ».

⚠️ A surface that merely _lists_ profiles is out of scope on purpose — it renders its empty list.
But a surface that makes the user _pick_ one must never render an empty picker: that is a silent
dead end, which is the exact failure this feature removes. Top Posts was gated for that reason after
it was seen doing it.

The same shape serves the first image's look (2026-10-16, `requireImageLook` in
`draft-image-flow.js`): a Playbook with no image look is asked once, in the chat, the first time a
draft's Generate an image runs — then the image is made and every later click is direct. Not now
still makes the image, in a ready-made look. It is not a gate, and not the per-click questions
removed on 2026-10-08.

## The listening config left the Playbook

The magazine kept it as `ctx.topics`. It now lives in `topic-feeds-store.js`, keyed by Playbook: **one feed per Playbook**, provisioned lazily on read (`provisionMissingFeeds`), so a brand new to the app never meets a screen asking it to configure something first — and nothing can _delete_ a feed, since the next read would rebuild it.

Which feeds listen and how often answers "what job should Archie run?", not "who are you?" ([`CONCEPTS.md`](CONCEPTS.md) §1). Data stays per Playbook; only its owner changed. It also buys `websites` — one feed's scan list, which has no place on a fiche whose `websiteUrl` is the brand's canonical address.

## The Playbook scope — `?pb=` and a per-chat Playbook

The fork introduced `active-playbook.js`: a global, `localStorage`-persisted Playbook scope written to by a select sitting in the feed's own filter bar — so a control that promised a page filter silently re-scoped the sidebar, the next new chat and the composer's picker. That version was **deliberately not ported**, on one condition stated at the time: _don't reintroduce a global scope without a permanently visible switcher — a scope that hides is only safe while it is legible._

**The model is per surface.** A chat starts on the default Playbook but isn't locked to it: any Playbook can be used in a conversation, and the composer has no Playbook control since 2026-11-27 ([`CONCEPTS.md`](CONCEPTS.md) §2). The Topic Feed and `/topics/settings` read `?pb=` (the default when it names nothing real) — it survives a link and stops at that screen, and the round trip between the two carries it both ways. The clip / batch / repurpose flows open on the default Playbook and carry their own select. Insights reads one Playbook (`getActivePlaybook()`, persisted in `archie-active-playbook`), and its heading is the picker. New work is born under `playbookForNewWork()` — the default Playbook — and a chat not created yet resolves through `sessionPlaybookId()`, both in [`active-playbook.js`](../../src/active-playbook.js).

**The workspace variant was deleted on 2026-11-27** (asked: « playbook workspace, on supprime »). Behind `playbookWorkspace` (default OFF) the Playbook had become the level above the work: one active Playbook chosen from a switcher under the wordmark in the rail, every surface scoped under it (the chat list, a new chat, the Topic Feed and its count, Insights, the studios' drafts), the six in-flow pickers removed, an account home at `/home` (a hero that started a chat on a picked brand, Chats / Playbooks tabs), and `body.account-scope` dropping the rail on the routes that talked about other brands. It never left its flag. The flag, the switcher, `/home`, `body.account-scope` and the functions that only served it (`isWorkspaceMode`, `isAccountScope`, `scopeSessions`, `catalogueRoute`) went together; don't bring it back as a toggle.

⚠️ Don't reintroduce a global scope without a permanently visible switcher, and don't add a `?pb=` producer that can disagree with the screen it lands on: two scopes that can disagree is the exact failure this section is about.

## One article, three hosts

`topic-article.js` is the render engine — `renderTopicHeader` + `renderTopicArticle` + `renderTopicActions`, pure functions, no DOM and no listeners, the same shape as `playbook-view.js` and `connectors-view.js`. The feed's pane, the picker's dialog and the in-chat dialog all call it, so there is exactly one article.

The identity (`renderTopicHeader`) and the two verbs (`renderTopicActions`) are their own renderers because each host places them itself. Placement is the host's; what the identity and the verbs SAY is not, which is the whole point of rendering both from one place: a second copy for the dialog is how a card and the thing it opens end up saying different sentences about one Topic. Escape closes the pane, wired by the host and removed in teardown. `topicTitle()` is the matching rule for titles: the article's own title wins, `headline` is only the fallback for a Topic with no article yet.

`topic-card.js` emits the same object in TWO shapes — the feed's card and the picker's card, identical part for part — both carrying `data-topic-read`, so a host wires them once. `variant: "widget"` is not a third shape: it is the same body minus the button, because the in-chat picker widget puts it inside a radio `<label>`. The new chat's Fresh-topics grid renders the picker's card too, with `withUse: true` adding the verb on the card face: the body still opens the article, and the button is the second door for a reader who already knows.

## The master–detail: the list SHRINKS

The failure this prevents (it broke the feature on the fork): on a common laptop width, clicking a card rendered the article far below the fold and nothing appeared to happen. So the article pane keeps its reading measure and the list absorbs whatever is left. When it has to stack, opening an article **scrolls it into view** — arithmetic, not `scrollIntoView()`, whose `nearest` declines to move a pane taller than the scrollport and whose `smooth` loses the race against the next repaint.

The split is measured with a **`@container` query on the row**, never a media query: the sidebar collapses and the right panel overlays, so viewport width never tells you content width.

## Two verbs, and only two

**Use in chat** (`topic-flow.js`) marks the Topic **Used**, then opens a **new** chat with it attached as a Source via `addReadySource` — so Extract ideas, Draft, Ask and the Sources panel all light up with no new plumbing and no special case. The mark lands _before_ the chat opens, in one place, so the three surfaces that navigate (feed card, feed article, hero card) mean the same thing. No echo message and no question picker on arrival: the source-intake card already names the Topic.

**The composer's "Pick from the Topic Feed" is the one INLINE exception** (`startTopicPickerInline`): it runs in the chat the reader is already in, the same shape as "Top performing posts" — one Archie line, then a single-select **widget turn** (`renderTopicsWidget`, the feed's draft-ready Topics, newest first, max six), and **Use this Topic** marks it Used, attaches it to _this_ chat via the same `attachTopicToChat`, then offers a next-steps Quickpicker `askSourceUse` (Find post ideas in it / Write a post about it / Sum it up / Ask about it). Every neighbour in the Add menu acts in place; a Topic that opened a second chat was the one item that took the reader away from the chat they had just asked to add to. ⚠️ The dialog's LIST view that used to back this entry point was deleted with it (`git log -S renderListView`) — `topic-picker-modal.js` now opens on the article only.

**Ignore** opens `topic-ignore-modal.js` and asks why. The reason is the only thing a reader ever _tells_ Archie about the listening, and it is what makes the Ignored state readable afterwards — the card prints it back. Not destructive: ignoring hides a Topic that ticking Ignored brings straight back. Reversible via the toast's Undo, which also **clears the reason**. ⚠️ The fork's "Don't show this again" checkbox is not ported — it turned Ignore into a one-click action with no reason, contradicting the same feature's promise that the reason is kept.

## The Clips space: the video first, one editor

Flag `clipsSpace` 2026-10-26, baked ON 2026-11-27 (the Clip Studio and the Video Clips modal deleted), asked as "rethink it whole, not the screens under one menu item". **The object is the Video**, in the Playbook's library and outside any chat (CONCEPTS §3, fourth exception): a video is worked before any post exists. **The order is prod's** — the analysis starts on upload, the options of the whole video (format, subtitles, CTA) come after the clips are picked; a setup step before the analysis was proposed and turned down for that reason. **The editor trims** (2026-11-23, overruling « the editor never retrims » of 2026-10-29): the clip's edges move on the timeline, and I / O start or end the clip at the playhead, within prod's ±2 min window; texts and the teaser stay on their footage (a head trim shifts them), the parts stretch or drop (`retrim`), the captions are cut from the words of the whole window, so trimming back out or Undo brings them back. A suggested clip is also trimmed on the clips page, the way prod trims a candidate (`modal.videoTrim`): « Trim » opens the Start / End dialog that « Add a clip » uses. **There is one clip editor**: the modal's format, prod's subtitle editor, the video-editor playground's text, cleanup and brand template, and the crop editor's reframing are tools of the same surface. **Editing is by selection, not by tool**: select a text layer, a framing part, the captions or a brand item, and its properties are what you edit; nothing selected, the clip's (range, format, teaser). **Every track** (Brand · Text · Subtitles · Video), as in prod's own video-editor playground. **No Audio track** (2026-11-23, « je ne crois pas que j'ai besoin de l'audio »): prod's modal has none (its waveform is a texture, never decoded); the cleanup's hidden spans leave the subtitles only, and the player keeps its volume and mute. Don't add an Audio track back without something in the clip that edits sound. **No markers** (same day): a clip is a few seconds long and the edit points (its edges, parts, texts) are what ↑ / ↓ stop on. **One word per notion in the editor's copy** (2026-11-23, /ux-copy review): _subtitles_ (never _captions_, GLOSSARY), _Output_ for the monitor (not NLE's _Program_), the _split tool_ (not _blade_), buttons as verb + object (_Delete text_, _Remove logo_, _Join next part_), _Set start_ / _Set end_ under Range and Teaser, toasts as past-tense facts without a period, errors that say what to do, and « … here » in the context menu means where you right-clicked (the playhead goes there). The timeline zooms and scrolls over the trim window, has a select tool and a split tool, snapping, a context menu, and the keyboard of a desktop editor (J / K / L, I / O, S, ⌘C / ⌘V / ⌘D, ? lists them). Save changes is the main action, with a confirm on leaving. **No conversation in the space**: Archie works (moments, framing, subtitles, captions), you correct. **A chat's clips are its video's** (2026-11-25, overruling « a chat keeps its clips, imported once »: « les clips affichés dans la partie clips soient les mêmes que dans le panneau de droite »): a chat video with clips lives in its Playbook's library, the video holds the clips and `source.clips` is their mirror — all of them, kept or not, on the same footage; a trim, an add or a delete on either side shows on the other, and the panel's Edit opens the space's editor ("Open in Clips"). The brand's clip look (subtitle preset, logo, intro/outro) is identity, so it sits on the Playbook (Branding), read by the editor, never written by it. **The analysis is the clips page's first state** (2026-11-20): prod's steps (a percentage for the upload only), the look settable while waiting, a toast with Open when it ends elsewhere; « no clips » (NO_SPEECH: Upload another video, Remove) never offers Try again, a crash does. **Step 1 is the clips page**, Opus Clip's model: the video's recap first (player, look, summary, named facts, where the clips fall), a request for other clips (prod's focus), then the clips, each kept, trimmed, edited. A clip starts unkept, so nothing is posted without being ticked. The written drafts are grouped by clip, each group leading to the editor. The editor goes from clip to clip (‹ Clip 2 of 10 ›) and its timeline is the clip on the clip's own clock; it has no « Write a post » (removed 2026-12-03, « ça fait repartir sur le conversationnel »): Write posts stays on the clips page. The library is searched and sorted. Destructive actions behind the confirm modal, a rename through the rename modal. **The reframe is what prod can render** (platform#87544, merged 2026-10-26): no Follow the speaker (on beta it panned onto the largest face, not the framed person), no "apply to every shot of a camera", faces never shown nor clicked, no zoom slider — a window zooms from its corners, and in Two each window has its own zoom — Swap only in a portrait format, and a new format re-crops from the auto framing (a confirm first when the framing holds edits). Don't bring those back in the proto ahead of prod. **Writing the posts follows prod's process** (`set_clip_options` → the account picker → the render job → the posts): the format and the subtitles before the render — set before step 2 (the video's look on the clips page — the video is the page's object; a clip's own in its panel or the editor) and only summed up at step 2 — no format per network; then the CTA, then the accounts, none ticked at first; the run shows prod's two stages (render, then write). The one place this repo differs: with no account connected, the step offers the connect step (asked in the flow) where prod stops.

**Under FS `clipFreeExplo` the editor is the simple editor** (2026-12-01, FEATURES §20 « L'éditeur simple »), the flag OFF keeping the full editor. Its rule is **one home per action**: three directions were rejected first because an action lived in two or three places (trim in three, the hook in three). **Simple means progressive disclosure, never cutting**: every prod clip-editor feature stays (transport ±5 s, trim and extend, 5 ratios with Best for, Reframe by parts, 8 subtitle presets + off, Font, Effects, position, lines, max words, safe area, the transcript's edits, highlights and hiding, Speech cleanup, Text, Teaser, Save / the leave guard, loading / render / unavailable states), plus the FS's text cutting, Cut fillers / pauses distinct from Hide, the hook and its alternatives and the net length. What it drops is the proto's own beyond prod: frame stepping, speed, loop, the context menu, multiple tracks, copy / paste, Brand editing (the Playbook's look still applies, untouched).

**The library is automatic by default** (2026-11-20, after « on a l'impression qu'on est obligé de demander quelque chose de spécifique à Archie »): you stage a video — a file first, a YouTube link second, as in prod; no Drive — and **Find the best moments** runs prod's automatic analysis. Asking for something specific (prod's `ClipFocus`) is optional, never a step and never the default; written, it travels with the video (`addVideo({ focus })`) and only its clips come back. The collection is filtered by state.

**Under FS `clipFreeExplo`, the clips' length and subtitles are asked before the analysis** (2026-12-10, asked: « on avait ajouté à un moment la sélection de combien de temps les clips devraient durer en moyenne et un sélecteur de sous-titres directement au début du flow de clipping… remets ça en place dans le FS Clip explo »; the Clip Studio's setup had both, it was deleted on 2026-11-27). This goes past prod's order (no settings before the analysis) on purpose, under the flag only: two selects in the add box, never a step, Find still starts at once. **Subtitles** is the video's look (`settings.subtitlePreset`, the same field as the Look select of the clips page), started from the Playbook's clip look and never written back to it. **Clip length** (Auto · Up to 30s · 30 to 60s · 60 to 90s) is a launch parameter of the video (`clipLength`, outside prod's `set_clip_options` trio), read by the analysis; « Up to 30s » goes under prod's 30 s floor. Flag OFF, the box is prod's.

**Nothing blocks the work** (2026-11-20): the frequent gestures have no confirm. Trim happens in a dialog that does only that (« une modale spécifique qui ne permet de faire que ça »), on prod's ±2 min window; the editor's main action is **Save changes** (« l'action principale de l'édit devrait être de save »); leaving with unsaved changes asks, and the browser's Back, which can't ask, keeps them; Remove asks nothing and comes back (Undo, then « Removed clips »). From prod: an edited clip shows « Rendering your edited clip… », and a request has prod's two other outcomes in place, NO_MATCH and SPEAKER_UNKNOWN (which voice). ⚠️ One departure from prod to carry: prod has no undo anywhere. Add a clip goes through the same dialog: find the moment on the whole video, then cut it like a Trim. No confirm on Remove.

**Posts are written in a chat** (2026-11-20, the user's flow, step 5: « on se branche sur le conversationnel pour créer des posts comme pour les autres »): Write posts opens a new chat on the video's Playbook, the video joined as a processed source holding just the kept clips, and asks only the accounts (the look was chosen in the space). The space keeps the video, the clips and their editing; the chat owns the posts, like every other source. The space's own drafting step stays only for videos that already have drafts written there — a delete once those are gone.

## The DS ports live in ds-patches.css

`.ap-filter-dropdown` is a **transcription of an Angular-only DS component** from its own SCSS — it does not exist in css-ui, so this is the missing-primitive case `ds-patches.css` is for, and the day it lands in the DS the block is a delete. It is the component the DS's own tie-breaker prescribes: grouped options behind a trigger → filter dropdown (not filter chips, which is right for a small flat always-visible set — what the magazine correctly used for its six sources).

`.ap-segmented-control` is ported in `ds-patches.css` too. Its use, per the DS: a short set of values, all visible, one picked (the Image Generator's Variations, 1 · 2 · 3 · 4); switching pages or views is tabs.

Every token substitution is commented with the value it stands in for, because the `--sys-color-*-interactive-*` family, `--sys-height-control` and `--sys-radius-inner` are **not published yet** (absent from ui-theme 22.0.17). Re-point them the day they land. ⚠️ The `--selected` double dash is the component's own — the DS wrote it that way against its own flat-modifier convention, and a port that "fixed" it would stop matching what it ports.

## Une voix par réseau : une seule règle partout

Plus de flag : `voicePerNetwork` figé ON le 2026-11-19 (demandé : « bake in également les Voice per profile, plus besoin du feature switch »). Revu avec l'utilisateur le 2026-10-27 (« tout a l'air très compliqué ») puis au fil des demandes jusqu'au 2026-11-05 ; ce qui suit est le modèle en vigueur, puis ce qui a été retiré en route — ne pas le reproposer. Code : [`network-voice-flow.js`](../../src/network-voice-flow.js) (le chat), [`voice-parts.js`](../../src/voice-parts.js) (l'état d'une voix), `playbook-view.js` (la fiche et la revue de création), [`voice-proposal-modal.js`](../../src/components/voice-proposal-modal.js) et [`network-voice-modal.js`](../../src/components/network-voice-modal.js) (hors chat), [`voice-intro-modal.js`](../../src/components/voice-intro-modal.js).

**Le modèle :**

- **La default voice est générique, liée à aucun réseau** (2026-10-28) — la voix d'origine du Playbook, ses cinq parties, onglet « Default voice » ; chaque réseau en est une déclinaison, y compris celui d'où le Playbook a été créé. On ne la nomme pas « generic voice » à l'écran : « Too generic » est déjà un motif de feedback.
- **Un réseau a une voix à lui, ou la default voice.** Dans le code, `networkVoice()` rend `own` ou `default` (avec `chosen`, gardé quand l'étape Voice a répondu « default voice », pour ne pas reposer la question) ; à l'écran, il n'y a que deux états.
- **Les mêmes façons partout** : apprendre de ses posts · adapter la default voice (« Adapt my default voice ») · un document · « Write it myself », où chaque partie pose sa question (+ utiliser la default voice quand un draft attend). « A few questions » a été fondu dans « Write it myself » le 2026-11-04 : ne pas rouvrir cette voie.
- **Apprendre propose, l'utilisateur dispose.** Ce qu'Archie apprend est montré, puis enregistré seulement par **Add to Voice profile**, ou ouvert non enregistré dans l'éditeur (`learnedVoiceHtml`). Dans la fiche et dans la revue de création, l'apprentissage joue la scène de la revue dans la page puis ouvre la voix en édition, remplie et non enregistrée (Save changes la garde, Cancel la retire) — pas de modale de proposition (2026-11-05). Ailleurs (le chat, Clips, le feedback d'un draft), la proposition reste.
- **Après « Edit in the Playbook », le flux ne reprend pas tout seul** : on redemande à Archie.
- **Avant le premier draft d'un réseau jamais réglé, l'étape Voice, bloquante** (chat ; un dialog dans Clips). Elle explique ce qui manque et propose les façons de faire la voix (la recommandée en tête). Un draft écrit dans la default voice le dit (« Written in your default voice. No X voice yet. » + « Add a voice for X », `post-card.js`).
- **Une voix qui change ne réécrit pas les drafts** — ils le disent sur le draft (« Your X voice changed since I wrote this draft. » + Rewrite it ; `voiceChangedAt` contre `writtenAt`). Pas de réécriture automatique.
- **Le feedback d'un draft peut mettre à jour la voix** — seulement s'il parle d'écriture, et comme une proposition.
- **Les mots** : default voice · voice for X (« X voice ») · Add to Voice profile ; les éléments d'une voix restent des « rules ». Jamais « Brand voice », « rules for X », « voice learned », « Use this voice » ni « Optimize » (une voix est apprise ou éditée, optimiser n'est jamais un bouton).
- **L'onboarding des utilisateurs existants : le dialog seul** (`voice-intro-modal.js`, + l'infobox de la fiche « Each network can now have its own voice »), une fois, qui fait personnaliser les autres réseaux un par un.
- **La fiche** (2026-11-05, à la demande : « les networks disponibles affichés sont ceux qui ont des profils connectés · il est possible d'ajouter une voice pour un network dont il n'y a pas de profils connectés · sans actions de l'utilisateur, un network utilise la Voice par Default ») : l'onglet Voice profile liste les voix — la default voice, qui nomme les réseaux qui l'utilisent ; _Network voices_, où chaque réseau garde sa place, ses règles comptées s'il a une voix à lui, sinon « X voice · Configure » (dans le run comme dans la fiche) ; puis **Add a voice for another network** (aussi avec un seul réseau connecté). La liste montre les réseaux connectés (dès deux) et tout réseau qui a une voix à lui, même sans compte. La page d'un réseau sans voix : l'infobox « X uses your default voice » et ses façons ; « Use my default voice instead » sur une voix à lui la ramène (confirmé). Un réseau ouvert puis quitté sans voix n'est pas ajouté.
- **Les nudges « voices to finish » restent** (2026-11-05, arbitré : « Keep it as is ») : un réseau connecté sur la default voice, jamais réglé, compte encore dans le compteur de la sidebar, la carte « Finish your voices » du chat neuf, l'infobox du catalogue et le pied des cartes (`voicesToFinish`), même si la fiche le montre sans avertissement. Pas une incohérence à corriger : la fiche dit que ça marche, les nudges disent ce qui reste à personnaliser.
- **La revue Voice de la création suit le même modèle** (`/welcome-alt/voice`, 2026-11-05, « Oui, aligne ») : une action, un libellé. Lignes _Configure_ pour les réseaux connectés, _Add a voice for another network_ sous la liste ; la partie vide d'un réseau propose _Skip for now_, sa corbeille n'apparaît qu'une fois qu'il a une voix ; un réseau ouvert et quitté sans voix n'est pas ajouté (`onLeavePart`). Seules les voix avec des règles sont enregistrées (`reviewedVoices`, `ownNetworkVoices`) : rien n'est appris dans le dos de l'utilisateur, la revue ouverte ou non, et un réseau connecté sans voix est demandé à son premier draft. Archie ne suggère pas quel réseau personnaliser. La voix a sa propre revue, après celle du Playbook qui ne la contient plus (2026-10-29, « séparer + fortement la Voice et le Playbook ») — séparée dans le run seulement : les données restent sur le Playbook, la fiche garde son onglet. Le chat neuf d'après le run trouve son Playbook dans l'URL (`sessionPlaybookId`, active-playbook.js) : lu dans le seul store, il n'en avait pas, et aucune de ses étapes bloquantes ne se déclenchait.

**Retiré (ne pas reproposer) :**

- L'onglet « LinkedIn · Default » et `defaultNetwork` (la default voice = celle du premier réseau, le matin du 2026-10-28), et le **réseau principal** (« Your main network », `mainNetwork()`, 2026-10-28 → 29 : il n'apportait qu'un ordre).
- La case « Learn N voices » qui apprenait tout d'un coup ; une voix de réseau apprise en silence à la création.
- Les deux états `borrowed` / `plain` pour un réseau sans voix ; l'état « default voice choisie » dans la fiche, « Use my default voice for X » et « Remove the X voice » sur sa page, « Keep the default voice » (2026-11-05).
- « Le run ne laisse aucun réseau sans réponse » (2026-11-04 : un réseau coché laissé vide recevait la default voice, choisie) et la boîte « Continue with N empty voices? » — remplacés le 2026-11-05 par le modèle ci-dessus.
- Un bouton « Optimize for X » / « Optimize the Brand voice », « Re-optimize » et l'état **stale** d'une voix de réseau quand la default voice change.
- La ligne « Written in the LinkedIn voice » sous un draft (un draft dans la voix de son réseau ne dit rien).
- La **comparaison** « le même post dans chaque voix » dans le chat et dans la review de création, et le post avant / après sous une voix apprise.
- L'intro dans la review de création : un nouvel utilisateur n'a pas connu l'app avant.

## APub : ce qu'un agent fait seul, et ce qui se défait

Tranché en P3c le 2026-12-11 (FEATURES §22 Agents).

- **Undo** : un déplacement fait seul par un agent se défait tant que le post n'est pas parti (le seed montre un déplacement du Guardian vieux de deux jours, et le Calendar le marque « Moved by Guardian · Undo ») ; un post qu'un agent a écrit et programmé seul se défait pendant 30 minutes et avant son départ (il retourne en Drafts) ; un fix déjà retenté ne se défait pas. Vos propres approbations se défont depuis le toast qui les suit (Schedule, Retry, Move dans Up next) : Undo retire le post (ou remet le créneau, ou le texte et le statut d'avant le fix), rouvre la proposition et remet le Topic dans son état de triage ; passé le toast, elles ne se défont plus que dans le Calendar, pas depuis l'Activity.
- **Une règle de voix ne s'écrit jamais depuis Publishing** : l'approuver ouvre la voix du réseau dans le Playbook (`/playbook/:id?tab=voice&voice=`), où vous l'ajoutez. Le Playbook ne montre pas encore de règle en attente : à faire du côté du Playbook, pas des agents.
- **Pause all et l'alerte critique ne figent pas les agents** : ils proposent toujours ; ce qu'ils publieraient seuls reste une proposition ouverte au niveau Draft. Un déplacement reste permis. Rien ne reprend seul : Resume all now, ou It's handled.
- **Ce qui retient un post** (P5, 2026-12-11) : Pause all retient tout post qui partirait, le vôtre comme celui d'un agent ; l'alerte critique ne retient que ceux des agents ; une queue en pause, les siens. Un post retenu garde sa date et son statut, le Calendar le marque On hold avec la raison, il sort de la fenêtre d'envoi et rien ne le publie ; seuls les posts d'une queue en pause sortent aussi de ce qui part (`getQueue`), parce que la queue elle-même est arrêtée. Une seule règle, `holdReason`, que lisent le Calendar, Needs you, Up next et l'horloge de démo.
- **L'Activity n'a pas de journal à elle** : elle se lit dans l'historique des propositions (`done` par un agent = fait seul ; `approved` ; `edited` par vous ; `dismissed` = Rejected ; `undone`).
