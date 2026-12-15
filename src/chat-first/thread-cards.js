// FS chatFirstPosts — the thread (session P3a, FEATURES §23 « Le fil »).
//
//   renderDraftTurn(message, sid)   a `variant: "draft"` turn → a head line
//                                   (« 3 posts · From 2 angles ») and one card per
//                                   draft (thread-render.js calls it under the flag)
//   renderThreadTurn(message, sid)  any other `cfp-*` turn but `cfp-schedule*`:
//                                   none yet (the angles are an inline question)
//   routeThreadAsk(sid, text) → bool « write a LinkedIn and an X post from these »
//                                   in a chat with sources → the angles. Edits of a
//                                   card stay drafts-asks.js's (they version under
//                                   the flag), « let's schedule » is P3c's.
//   afterTurn(sid, messages)        after every thread change (session.js), and on
//                                   every posts-store / panel change of the chat:
//                                   notices « done » and poses the scheduling turn
//                                   (proposeScheduling, the one way to P3c)
//   askAngles(sid, sources, networks?)
//                                   the way from sources to posts: a question card
//                                   (DS checkboxes), then one post per network. No
//                                   Idea is created.
//   showCard(postId) → bool         scrolls the thread to a card and signals it
//                                   (`?card=`, an Outputs row, a post ref in a reply)
//
// A card: `data-cfp-card` (the card), `data-cfp-text` (its text, edited in place:
// a hand edit, no version), `data-cfp-preview` (→ openPostEditor), `data-cfp-peek`
// (an earlier version, read-only), `data-cfp-image-generate` / `-add` (its image
// slot), and `data-cfp-schedule` on the turn (→ proposeScheduling).
//
// Repaint contract (model.js): the thread is rebuilt with innerHTML; a card's
// state is the draft (posts-store). What only the view holds (the version being
// read, the card being signalled) is module state here, never the DOM.

import { html, raw, escapeText, escapeHtml } from "../utils.js?v=3380";
import { parseHashParams } from "../url-state.js?v=3380";
import { iconFor } from "../file-kinds.js?v=3380";
import {
  networkIcon,
  networkLabel,
  networkMeta,
  networksNamedIn,
  getConnectedProfiles,
  profileForNetwork,
} from "../social-profiles.js?v=3380";
import { validatePost, isPostValid } from "../post-validation.js?v=3380";
import {
  getPosts,
  addPostDraft,
  updatePostContent,
  attachImageToDraft,
  subscribe as subscribePosts,
} from "../posts-store.js?v=3380";
import {
  postDraftResult,
  postUserTurn,
  postAssistantMessage,
  reportDraftFailure,
  refreshThread,
  getThread,
} from "../assistant.js?v=3380";
import { withPendingChip } from "../draft-flow.js?v=3380";
import { requireNetworkVoices } from "../network-voice-flow.js?v=3380";
import { requireConnectedProfiles } from "../connect-profiles-flow.js?v=3380";
import { startDraftImageFlow } from "../draft-image-flow.js?v=3380";
import * as inlineQuestion from "../inline-question.js?v=3380";
import { getSources, setSourceUse } from "../sources-stream.js?v=3380";
import { activeSessionId, getPanelView, subscribe as subscribePanel } from "../components/right-panel.js?v=3380";
import { isChatFirst, turnPosts, versionOf, publishingOf, editingIn } from "./model.js?v=3380";
import { openPostEditor } from "./post-editor.js?v=3380";
import { proposeScheduling } from "./schedule-turn.js?v=3380";
import { formatDayTime, postChip } from "./model.js?v=3380";
import { revisionSummary, revisionGroupSummary } from "../draft-rewrite.js?v=3380";
import { renderMessageBubble } from "../screens/session/thread-turns.js?v=3380";

const postsWord = (n) => (n === 1 ? "1 post" : `${n} posts`);
const dayTime = formatDayTime;
const listWords = (words) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;

// ── The card ─────────────────────────────────────────────────────────────

// Where a draft stands: in the chat (Ready / Needs a fix), or gone to Publishing
// (scheduled here, or one of the other exits, read from schedule-store).
export function cardState(post) {
  if (post.status === "scheduled")
    return {
      tone: "blue",
      label: `Scheduled · ${dayTime(post.scheduledFor ?? publishingOf(post.id)?.when) || post.scheduledForLabel || ""}`,
    };
  const left = publishingOf(post.id);
  if (left?.status === "scheduled") return { tone: "blue", label: `Scheduled · ${dayTime(left.when)}` };
  if (left?.status === "unapproved") return { tone: "orange", label: "In review" };
  if (left?.status === "published") return { tone: "green", label: "Published" };
  if (left) return { tone: "grey", label: "Saved as draft" };
  if (isPostValid(post)) return { tone: "green", label: "Ready" };
  // Only the media is missing: a next step, not an error.
  return validatePost(post).errors.every((e) => e.field === "media")
    ? { tone: "orange", label: needsMedia(post) }
    : { tone: "red", label: "Needs a fix" };
}

const needsMedia = (post) =>
  networkMeta(post.network)?.requiresMedia === "video" ? "Needs a video" : "Needs an image";

// What the view holds, not the store: the earlier version being read, per draft
// (an index in post.versions), and the card just signalled.
const peeking = new Map();
let signal = { id: null, until: 0 };

const paragraphs = (text) => raw((text || []).map((t) => `<p>${escapeText(t)}</p>`).join(""));

function renderText(post, locked) {
  const peek = peeking.get(post.id);
  const old = peek != null ? post.versions?.[peek] : null;
  if (old) return html`<div class="cfp-post__text is-peek">${paragraphs(old.text)}</div>`;
  if (post.isRegenerating)
    return html`<div class="cfp-post__text is-busy" aria-busy="true">
      <p class="cfp-post__note">Rewriting…</p>
      ${post.regenerateStage === "thinking" ? paragraphs(post.text) : ""}
    </div>`;
  // Edited in place: a click puts the caret in the text. Locked once scheduled.
  const body = paragraphs(post.text).value;
  if (locked) return `<div class="cfp-post__text">${body}</div>`;
  // No whitespace inside: the editable text is exactly its paragraphs.
  return (
    `<div class="cfp-post__text" contenteditable="plaintext-only" role="textbox" aria-multiline="true"` +
    ` aria-label="${escapeHtml(networkLabel(post.network))} post text" data-cfp-text="${escapeHtml(post.id)}"` +
    ` data-cfp-editing>${body}</div>`
  );
}

// The media sits beside the words: the image as a thumbnail, or, when the
// network can't go out without one, the next step in place (no studio).
function renderMedia(post) {
  if (post.clipRef)
    return html`<div class="cfp-post__media is-clip" title="Clip from ${post.clipRef.sourceName || "your video"}">
      <i class="ap-icon-file--video" aria-hidden="true"></i>
    </div>`;
  if (post.isGeneratingImage)
    return html`<div class="cfp-post__media is-busy" aria-busy="true">
      <span class="cfp-post__note">Making an image…</span>
    </div>`;
  const url = post.imageUrl || post.carousel?.[0];
  if (!url) return "";
  return html`<figure class="cfp-post__media">
    <img src="${url}" alt="" />
    ${raw(post.carousel?.length > 1 ? html`<figcaption>${post.carousel.length} images</figcaption>` : "")}
  </figure>`;
}

// What's left before this post can go out, with the way to do it right there.
function renderNextStep(post, locked) {
  if (locked || post.imageUrl || post.carousel?.length || post.clipRef || post.isGeneratingImage) return "";
  const needs = networkMeta(post.network)?.requiresMedia;
  if (!needs || needs === "video") return "";
  return html`<div class="cfp-post__next">
    <span>${networkLabel(post.network)} needs an image to go out.</span>
    <button type="button" class="ap-button mermaid" data-cfp-image-generate="${post.id}">
      <i class="ap-icon-sparkles-mermaid" aria-hidden="true"></i><span>Generate an image</span>
    </button>
    <button type="button" class="ap-button ghost grey" data-cfp-image-add="${post.id}">
      <i class="ap-icon-image" aria-hidden="true"></i><span>Add image</span>
    </button>
  </div>`;
}

// What blocks the words themselves (the media's need is the next step above).
function renderChecks(post) {
  const { errors, warnings } = validatePost(post);
  return [
    ...errors.filter((e) => e.field !== "media").map((e) => ["error", e]),
    ...warnings.map((w) => ["warning", w]),
  ].map(
    ([kind, e]) =>
      html`<div class="ap-infobox ${kind} cfp-post__check">
        <i class="${kind === "error" ? "ap-icon-error_fill" : "ap-icon-warning"}" aria-hidden="true"></i>
        <div class="ap-infobox-content">
          <div class="ap-infobox-texts"><span class="ap-infobox-message">${e.message}</span></div>
        </div>
      </div>`,
  );
}

function renderVersion(post) {
  const v = versionOf(post);
  if (v < 2) return "";
  const peek = peeking.get(post.id);
  if (peek == null)
    return html`<span class="cfp-post__version">
      v${v} ·
      <button type="button" class="ap-link small cfp-post__peek" data-cfp-peek="${post.id}" data-cfp-peek-at="${v - 2}">
        See v${v - 1}
      </button>
    </span>`;
  return html`<span class="cfp-post__version">
    Reading v${peek + 1}
    ${raw(
      peek > 0
        ? html`·
            <button
              type="button"
              class="ap-link small cfp-post__peek"
              data-cfp-peek="${post.id}"
              data-cfp-peek-at="${peek - 1}"
            >
              See v${peek}
            </button>`
        : "",
    )}
    ·
    <button type="button" class="ap-link small cfp-post__peek" data-cfp-peek="${post.id}" data-cfp-peek-at="">
      Back to v${v}
    </button>
  </span>`;
}

const previewing = () => {
  const v = getPanelView();
  return v?.name === "editor" ? v.props?.postId : null;
};

// One post, one section of the turn's sheet: the network is the gutter, the
// words are the body, the media sits beside them.
function renderCard(post) {
  const state = cardState(post);
  const locked = post.status === "scheduled";
  const account = profileForNetwork(post.network)?.name;
  const signalled = signal.id === post.id && Date.now() < signal.until;
  const open = previewing() === post.id;
  return html`<article
    class="cfp-post${signalled ? " is-signalled" : ""}${open ? " is-previewing" : ""}"
    data-cfp-card="${post.id}"
    aria-label="${networkLabel(post.network)} post"
  >
    <i class="${networkIcon(post.network)} cfp-post__network" aria-hidden="true"></i>
    <div class="cfp-post__main">
      <header class="cfp-post__head">
        ${raw(account ? html`<span class="cfp-post__account">${account}</span>` : "")}
        <span>${networkLabel(post.network)}</span>
        <span class="ap-status ${state.tone} cfp-post__state">${state.label}</span>
        <button
          type="button"
          class="ap-icon-button transparent grey cfp-post__preview"
          data-cfp-preview="${post.id}"
          aria-pressed="${open ? "true" : "false"}"
          aria-label="Preview the ${networkLabel(post.network)} post"
          data-tooltip="Preview"
        >
          <i class="ap-icon-eye-on" aria-hidden="true"></i>
        </button>
      </header>
      ${raw(renderText(post, locked))} ${raw(post.cta ? html`<p class="cfp-post__tags">${post.cta}</p>` : "")}
      ${raw(
        post.hashtags?.length
          ? html`<p class="cfp-post__tags">${post.hashtags.map((h) => `#${h.replace(/^#/, "")}`).join(" ")}</p>`
          : "",
      )}
      ${renderChecks(post)} ${raw(renderNextStep(post, locked))} ${raw(renderVersion(post))}
    </div>
    ${raw(renderMedia(post))}
  </article>`;
}

// ── The turn ─────────────────────────────────────────────────────────────

// What the turn came from, in words: its angles, its video, its sources, else
// what the flow named it.
function fromLine(message, posts, sessionId) {
  const angles = new Set(posts.map((p) => p.angle).filter(Boolean)).size;
  if (angles) return angles === 1 ? "From 1 angle" : `From ${angles} angles`;
  const clip = posts.find((p) => p.clipRef)?.clipRef;
  if (clip?.sourceName) return `From ${clip.sourceName}`;
  const ids = new Set(posts.flatMap((p) => p.sourceIds || []));
  if (ids.size > 1) return `From ${ids.size} sources`;
  if (ids.size === 1) {
    const src = getSources(sessionId).find((s) => ids.has(s.id));
    if (src) return `From ${src.filename}`;
  }
  // Seeded before the flag: drafts written from Ideas.
  const ideas = new Set(posts.flatMap((p) => p.ideaIds || [])).size;
  if (ideas) return ideas === 1 ? "From 1 idea" : `From ${ideas} ideas`;
  return message.ideaTitle ? `On “${message.ideaTitle}”` : "";
}

let focusedHash = null; // `?card=` signals its card once per visit
window.addEventListener("hashchange", () => {
  if (window.location.hash !== focusedHash) focusedHash = null; // left: the next visit signals again
});

// What I say over the sheet: what I wrote, then what's left, from the stores.
function sayOver(posts, from, open) {
  const wrote = `I wrote ${postsWord(posts.length)}${from ? ` ${from.charAt(0).toLowerCase()}${from.slice(1)}` : ""}.`;
  if (!open.length)
    return `${wrote} ${posts.length === 1 ? "It's" : `All ${posts.length} are`} on their way to Publishing.`;
  const gone = posts.length - open.length;
  const left = gone ? `${gone} already left for Publishing. ` : "";
  const todo = open.filter((p) => !isPostValid(p));
  if (!todo.length)
    return `${wrote} ${left}${open.length === posts.length ? (open.length === 1 ? "It's" : "They're") : `The other ${open.length === 1 ? "is" : `${open.length} are`}`} ready to schedule.`;
  if (todo.length === 1) {
    const what = cardState(todo[0]).label.toLowerCase();
    return `${wrote} The ${networkLabel(todo[0].network)} post ${what} before it can go out.`;
  }
  return `${wrote} The ${listWords(todo.map((p) => networkLabel(p.network)))} posts aren't ready to go out yet.`;
}

export function renderDraftTurn(message, sessionId) {
  const posts = turnPosts(sessionId, message);
  if (!posts.length) return "";
  const card = parseHashParams().get("card");
  if (card && posts.some((p) => p.id === card) && focusedHash !== window.location.hash) {
    focusedHash = window.location.hash;
    // Once the screen has mounted the thread and set its own scroll.
    const tryShow = (left) => !showCard(card, { smooth: false }) && left && setTimeout(() => tryShow(left - 1), 100);
    setTimeout(() => tryShow(10), 150);
  }
  const from = fromLine(message, posts, sessionId);
  // The ones still here (not scheduled, not gone to Publishing).
  const open = posts.filter((p) => p.status !== "scheduled" && !publishingOf(p.id));
  // Not while a scheduling turn already proposes them.
  const proposed = getThread(sessionId).some(
    (m) =>
      m.variant?.startsWith("cfp-schedule") && m.status === "proposed" && open.every((p) => m.postIds?.includes(p.id)),
  );
  const ready = open.length > 0 && open.every(isPostValid);
  const action = !open.length
    ? ""
    : proposed
      ? html`<span class="cfp-sheet__hint">Scheduling below</span>`
      : html`<button
          type="button"
          class="ap-button stroked grey"
          data-cfp-schedule="${message.id}"
          ${raw(ready ? "" : "disabled")}
          ${raw(ready ? "" : `data-tooltip="Every post needs to be ready first"`)}
        >
          <i class="ap-icon-calendar" aria-hidden="true"></i>
          <span
            >${open.length === posts.length
              ? `Schedule ${postsWord(open.length)}`
              : `Schedule ${open.length} more`}</span
          >
        </button>`;
  const nets = [...new Set(posts.map((p) => p.network))];
  return html`<div class="chat-turn chat-turn--ai cfp-turn" data-cfp-turn="${message.id}">
    <i class="ap-icon-archie-official chat-turn-avatar" aria-hidden="true"></i>
    <div class="cfp-turn__body">
      <p class="cfp-turn__say">${sayOver(posts, from, open)}</p>
      <section class="cfp-sheet" aria-label="${postsWord(posts.length)}">
        <header class="cfp-sheet__head">
          <span class="cfp-sheet__nets" aria-hidden="true"
            >${raw(nets.map((n) => `<i class="${networkIcon(n)}"></i>`).join(""))}</span
          >
          <span class="cfp-sheet__title">${postsWord(posts.length)}${from ? ` · ${from}` : ""}</span>
          ${raw(action)}
        </header>
        ${posts.map(renderCard)}
      </section>
    </div>
  </div>`;
}

export function renderThreadTurn(_message, _sessionId) {
  return "";
}

// Archie's reply to an edit asked in the chat carries the post it changed, at
// its smallest: the change comes to the reader, the card above changes in place.
// A click on the chip brings the card into view.
export function renderRevisionEcho(message, sessionId) {
  const items = message.variant === "revision-group" ? message.items : [message];
  const posts = getPosts(sessionId);
  const subject = items.length === 1 ? `the ${networkLabel(items[0].network)} post` : `your ${items.length} posts`;
  const say =
    items.length === 1
      ? revisionSummary(message.intent, message.before, message.after, subject)
      : revisionGroupSummary(message.intent, items, subject);
  const chips = items
    .map((i) => posts.find((p) => p.id === i.postId))
    .filter(Boolean)
    .map((p) =>
      postChip({
        network: p.network,
        text: p.text?.[0],
        meta: `v${versionOf(p)}`,
        tag: "button",
        attrs: `data-cfp-show="${escapeHtml(p.id)}" aria-label="Show the ${escapeHtml(networkLabel(p.network))} post"`,
      }),
    )
    .join("");
  return renderMessageBubble({
    role: "assistant",
    text: `${escapeText(say)}${chips ? `<span class="cfp-echo">${chips}</span>` : ""}`,
  });
}

// One way to bring a card into view, for `?card=`, an Outputs row and a post ref
// in a reply. False when the card isn't in the thread on screen.
export function showCard(postId, { smooth = true } = {}) {
  const el = document.querySelector(`[data-cfp-card="${CSS.escape(postId)}"]`);
  if (!el) return false;
  signal = { id: postId, until: Date.now() + 2000 };
  el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "center" });
  el.classList.remove("is-signalled");
  void el.offsetWidth; // restart the animation
  el.classList.add("is-signalled");
  return true;
}

// ── The angles ───────────────────────────────────────────────────────────

// How a post can take a source: flow config, not a mock (like the source
// treatments of draft-questions.js). Two per source, four at most.
const ANGLES = [
  {
    title: "The constraint nobody names",
    body: "Every plan in here works around one limit it never states. Here's the limit, and what changes once you say it out loud.",
  },
  {
    title: "The call that kept us on schedule",
    body: "One decision, made early, held everything else in place. It felt slow at the time. It's the reason we shipped.",
  },
  {
    title: "What we'd do differently next time",
    body: "Three things we'd change, in the order we'd change them, and the one we'd keep no matter what.",
  },
  {
    title: "The number worth remembering",
    body: "One figure in here says more than the rest of it. Here's the figure, and what it means for your team.",
  },
];

const anglesFor = (sources) => sources.flatMap((source, i) => [0, 1].map((k) => ({ ...ANGLES[i * 2 + k], source })));

// The networks come from the ask; with none named, the connected ones (a video
// only network can't take a text post). Never an empty list when one is connected.
function networksFor(named) {
  const connected = [...new Set(getConnectedProfiles().map((p) => p.platform))].filter(
    (n) => networkMeta(n)?.requiresMedia !== "video",
  );
  const asked = named.filter((n) => connected.includes(n));
  return asked.length ? asked : connected.slice(0, 3);
}

export function askAngles(sessionId, all, named = []) {
  // Two angles a source, four at most: the first two sources.
  const sources = all.slice(0, ANGLES.length / 2);
  if (!sources.length) return;
  requireConnectedProfiles(sessionId, {
    onReady: () => {
      const networks = networksFor(named);
      if (!networks.length) {
        postAssistantMessage(
          sessionId,
          "I can't find an account that takes a text post. Connect one, then ask me again.",
        );
        return;
      }
      const angles = anglesFor(sources);
      const labels = networks.map(networkLabel);
      postAssistantMessage(
        sessionId,
        `I found ${angles.length} angles in ${sources.length === 1 ? sources[0].filename : `${sources[0].filename} and ${sources[1].filename}`}.`,
      );
      inlineQuestion.ask(sessionId, {
        title: "Which angles should I write from?",
        subtitle: `One post each for ${listWords(labels)}.`,
        items: angles.map((a, i) => ({
          value: String(i),
          label: a.title,
          // What the post would say, so the pick isn't blind; then where it comes from.
          caption: `${a.body} From ${a.source.filename}.`,
        })),
        multi: true,
        // A step of the run the user asked for: Skip shows (I pick), the answer
        // folds to « 2 angles ».
        blocking: true,
        answerLabel: (values) => `${values.length} ${values.length === 1 ? "angle" : "angles"}`,
        defaultSelected: ["0"],
        submitLabel: `Write ${postsWord(networks.length)}`,
        onPick: (values) =>
          writePosts(
            sessionId,
            sources,
            networks,
            (Array.isArray(values) ? values : [values]).map((v) => angles[Number(v)]).filter(Boolean),
          ),
        // Skipped: I pick the angles myself.
        onSkip: () => writePosts(sessionId, sources, networks, angles.slice(0, 1)),
      });
    },
  });
}

// One post per network; the angles taken in turn.
function writePosts(sessionId, sources, networks, angles) {
  const ids = sources.map((s) => s.id);
  requireNetworkVoices(sessionId, networks, () =>
    withPendingChip(
      sessionId,
      () => {
        const drafts = networks.map((network, i) => {
          const angle = angles[i % angles.length];
          // X takes the short form: the angle and its first sentence.
          const text =
            network === "x" ? [`${angle.title}. ${angle.body.split(". ")[0]}.`] : [`${angle.title}.`, angle.body];
          const d = addPostDraft(sessionId, { network, text });
          d.sourceIds = ids;
          d.angle = angle.title;
          return d;
        });
        setSourceUse(sessionId, ids, "post");
        postDraftResult(sessionId, { ideaTitle: sources.map((s) => s.filename).join(", "), drafts });
      },
      (err) => reportDraftFailure(sessionId, err, () => writePosts(sessionId, sources, networks, angles)),
    ),
  );
}

// ── Typed asks ───────────────────────────────────────────────────────────

const WRITE_ASK = /\b(write|draft|create)\b[^.?!]*\bposts?\b/i;
// An edit of the drafts here, or another flow's ask: not a new batch.
const NOT_A_NEW_BATCH =
  /\b(shorter|shorten|longer|rewrite|rephrase|reword|translat\w*|warmer|formal|punchier|emojis?|cta|call to action|image|visual|picture|first comment|schedule|delete|remove|review|mention)\b/i;

export function routeThreadAsk(sessionId, text) {
  const sources = getSources(sessionId).filter((s) => s.status !== "Processing");
  if (!sources.length || !WRITE_ASK.test(text) || NOT_A_NEW_BATCH.test(text)) return false;
  postUserTurn(sessionId, text);
  askAngles(sessionId, sources, networksNamedIn(text));
  return true;
}

// ── « Done » ─────────────────────────────────────────────────────────────
// Archie poses the scheduling turn when the drafts become ready: every draft
// still in the chat passes validatePost, and that's new (a batch just landed
// ready, or the last fix just made). Never while something runs, a question
// is open, a message waits for its answer, or a draft is being typed in; never
// twice for the same drafts (an Undo or a dismissed turn doesn't ask again).

const watched = new Set();
const seen = new Map(); // sid → { ready, ids } as last looked at
const queued = new Set();

// Where the chat's drafts stand: the ones still in it (not scheduled, not gone
// to Publishing), and whether they all pass validatePost.
function standing(sessionId) {
  const open = getPosts(sessionId).filter((p) => p.status !== "scheduled" && !publishingOf(p.id));
  return { open, ready: open.length > 0 && open.every(isPostValid), ids: new Set(open.map((p) => p.id)) };
}

export function afterTurn(sessionId, _messages) {
  if (!watched.has(sessionId)) {
    watched.add(sessionId);
    // The first look, taken now, before the change that called it plays out (a
    // write ask is busy until its drafts land): opening a chat proposes nothing.
    seen.set(sessionId, standing(sessionId));
    subscribePosts(sessionId, () => queueCheck(sessionId));
    if (watched.size === 1) subscribePanel(() => activeSessionId() && queueCheck(activeSessionId()));
  }
  queueCheck(sessionId);
}

// Off the notify that called it: the proposal is a thread change of its own.
function queueCheck(sessionId) {
  if (queued.has(sessionId)) return;
  queued.add(sessionId);
  setTimeout(() => {
    queued.delete(sessionId);
    checkDone(sessionId);
  }, 0);
}

function checkDone(sessionId) {
  if (!isChatFirst() || activeSessionId() !== sessionId) return;
  const thread = getThread(sessionId);
  const posts = getPosts(sessionId);
  const busy =
    thread.some((m) => m.status === "loading") ||
    posts.some((p) => p.isRegenerating || p.isGeneratingImage) ||
    inlineQuestion.isActive(sessionId) ||
    editingIn(document.body) ||
    getPanelView()?.name === "editor";
  if (busy) return; // looked at again once it's over
  if (thread.at(-1)?.role === "user") return; // looked at again once answered
  const now = standing(sessionId);
  const { open } = now;
  const prev = seen.get(sessionId);
  seen.set(sessionId, now);
  // The batch that just got ready: the last drafts turn's posts still here
  // (an older draft left as it was doesn't hold the new ones back).
  const last = [...thread].reverse().find((m) => m.variant === "draft" && turnPosts(sessionId, m).length);
  const batch = last ? open.filter((p) => last.drafts.some((d) => d.id === p.id)) : open;
  if (!batch.length || !batch.every(isPostValid)) return;
  if (prev?.ready && open.every((p) => prev.ids.has(p.id))) return; // nothing new is ready
  const asked = thread.some(
    (m) => m.variant?.startsWith("cfp-schedule") && batch.every((p) => m.postIds?.includes(p.id)),
  );
  if (!asked)
    proposeScheduling(
      sessionId,
      batch.map((p) => p.id),
    );
}

// ── Gestures ─────────────────────────────────────────────────────────────

const paragraphsOf = (el) =>
  el.innerText
    .split(/\n{2,}/)
    .map((t) => t.trim())
    .filter(Boolean);

let editing = null; // { id, before } while a card's text has the focus

document.addEventListener("focusin", (event) => {
  const el = event.target.closest?.("[data-cfp-text]");
  // keepCaret refocuses the same card: the edit it started goes on.
  if (el && editing?.id !== el.dataset.cfpText) editing = { id: el.dataset.cfpText, before: el.innerText };
});

// Written on a pause (each store write tells every subscriber of the chat),
// and flushed before anything rebuilds the thread (keepCaret) and on blur.
let typed = null;
let typedTimer = 0;
export function flushCardEdit() {
  clearTimeout(typedTimer);
  if (!typed) return;
  const { sid, id, text } = typed;
  typed = null;
  updatePostContent(sid, id, { text });
}

document.addEventListener("input", (event) => {
  const el = event.target.closest?.("[data-cfp-text]");
  const sid = el && activeSessionId();
  if (!sid) return;
  typed = { sid, id: el.dataset.cfpText, text: paragraphsOf(el) };
  clearTimeout(typedTimer);
  typedTimer = setTimeout(flushCardEdit, 250);
});

// A rebuild of the thread while a card is typed in (a reply landing, the panel
// moving) puts the caret back where it was, in the same card.
export function keepCaret(root, rebuild) {
  const el = document.activeElement?.closest?.("[data-cfp-text]");
  if (!el || !root?.contains(el)) return rebuild();
  flushCardEdit();
  const sel = window.getSelection();
  let at = null;
  if (sel.rangeCount && el.contains(sel.anchorNode)) {
    const r = document.createRange();
    r.selectNodeContents(el);
    r.setEnd(sel.anchorNode, sel.anchorOffset);
    at = r.toString().length;
  }
  const id = el.dataset.cfpText;
  rebuild();
  const next = root.querySelector(`[data-cfp-text="${CSS.escape(id)}"]`);
  if (!next) return;
  next.focus({ preventScroll: true });
  if (at == null) return;
  const walk = document.createTreeWalker(next, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (at <= n.length) return sel.collapse(n, at);
    at -= n.length;
  }
}

// The edit lands on blur: a hand edit drops Archie's last change (no Undo of it
// over the words you typed), and repaints the card (its state, its checks).
document.addEventListener("focusout", (event) => {
  const el = event.target.closest?.("[data-cfp-text]");
  if (!el || !editing) return;
  flushCardEdit();
  const sid = activeSessionId();
  const changed = el.innerText !== editing.before;
  const id = editing.id;
  editing = null;
  setTimeout(() => sid && updatePostContent(sid, id, changed ? { revision: null } : {}), 0);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && event.target.closest?.("[data-cfp-text]")) event.target.blur();
});

document.addEventListener("click", (event) => {
  const sid = activeSessionId();
  const t = event.target;
  const show = t.closest("[data-cfp-show]");
  if (show) return showCard(show.dataset.cfpShow);
  const preview = t.closest("[data-cfp-preview]");
  if (preview) return openPostEditor(sid, preview.dataset.cfpPreview);
  const peek = t.closest("[data-cfp-peek]");
  if (peek) {
    const at = peek.dataset.cfpPeekAt;
    if (at === "") peeking.delete(peek.dataset.cfpPeek);
    else peeking.set(peek.dataset.cfpPeek, Number(at));
    return refreshThread(sid);
  }
  const generate = t.closest("[data-cfp-image-generate]");
  if (generate) return startDraftImageFlow(sid, generate.dataset.cfpImageGenerate, { repaint: () => {} });
  const add = t.closest("[data-cfp-image-add]");
  if (add) {
    const input = Object.assign(document.createElement("input"), { type: "file", accept: "image/*" });
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (file) attachImageToDraft(sid, add.dataset.cfpImageAdd, URL.createObjectURL(file));
    });
    return input.click();
  }
  const schedule = t.closest("[data-cfp-schedule]");
  if (schedule) {
    const message = getThread(sid).find((m) => m.id === schedule.dataset.cfpSchedule);
    if (!message) return;
    const ids = turnPosts(sid, message)
      .filter((p) => p.status !== "scheduled" && !publishingOf(p.id))
      .map((p) => p.id);
    proposeScheduling(sid, ids);
  }
});

// A post named in a reply (« I made [[post]] shorter ») points at its card in
// the thread, not at a panel: under the flag the cards are the drafts.
document.addEventListener(
  "click",
  (event) => {
    if (!isChatFirst()) return;
    const ref = event.target.closest?.('[data-chat-ref^="post:"]');
    if (ref && showCard(ref.dataset.chatRef.slice(5))) {
      event.preventDefault();
      event.stopPropagation();
    }
  },
  true,
);
