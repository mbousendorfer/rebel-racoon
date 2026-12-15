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

import { html, raw, escapeText, escapeHtml, formatTimeOfDay } from "../utils.js?v=3364";
import { parseHashParams } from "../url-state.js?v=3364";
import { iconFor } from "../file-kinds.js?v=3364";
import {
  networkIcon,
  networkLabel,
  networkMeta,
  networksNamedIn,
  getConnectedProfiles,
  profileForNetwork,
} from "../social-profiles.js?v=3364";
import { validatePost, isPostValid } from "../post-validation.js?v=3364";
import {
  getPosts,
  addPostDraft,
  updatePostContent,
  attachImageToDraft,
  subscribe as subscribePosts,
} from "../posts-store.js?v=3364";
import {
  postDraftResult,
  postUserTurn,
  postAssistantMessage,
  reportDraftFailure,
  refreshThread,
  getThread,
} from "../assistant.js?v=3364";
import { withPendingChip } from "../draft-flow.js?v=3364";
import { requireNetworkVoices } from "../network-voice-flow.js?v=3364";
import { requireConnectedProfiles } from "../connect-profiles-flow.js?v=3364";
import { startDraftImageFlow } from "../draft-image-flow.js?v=3364";
import * as inlineQuestion from "../inline-question.js?v=3364";
import { getSources, setSourceUse } from "../sources-stream.js?v=3364";
import { activeSessionId, getPanelView, subscribe as subscribePanel } from "../components/right-panel.js?v=3364";
import { isChatFirst, turnPosts, versionOf, publishingOf, editingIn } from "./model.js?v=3364";
import { openPostEditor } from "./post-editor.js?v=3364";
import { proposeScheduling } from "./schedule-turn.js?v=3364";

const postsWord = (n) => (n === 1 ? "1 post" : `${n} posts`);
const dayTime = (ts) =>
  `${new Date(ts).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })} · ${formatTimeOfDay(ts)}`;
const listWords = (words) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;

// ── The card ─────────────────────────────────────────────────────────────

// Where a draft stands: in the chat (Ready / Needs a fix), or gone to Publishing
// (scheduled here, or one of the other exits, read from schedule-store).
export function cardState(post) {
  if (post.status === "scheduled")
    return {
      tone: "blue",
      label: `Scheduled · ${post.scheduledFor ? dayTime(post.scheduledFor) : post.scheduledForLabel || ""}`,
    };
  const left = publishingOf(post.id);
  if (left?.status === "scheduled") return { tone: "blue", label: `Scheduled · ${dayTime(left.when)}` };
  if (left?.status === "unapproved") return { tone: "orange", label: "In review" };
  if (left?.status === "published") return { tone: "green", label: "Published" };
  if (left) return { tone: "grey", label: "Saved as draft" };
  return isPostValid(post) ? { tone: "green", label: "Ready" } : { tone: "red", label: "Needs a fix" };
}

// What the view holds, not the store: the earlier version being read, per draft
// (an index in post.versions), and the card just signalled.
const peeking = new Map();
let signal = { id: null, until: 0 };

const paragraphs = (text) => raw((text || []).map((t) => `<p>${escapeText(t)}</p>`).join(""));

function renderText(post, locked) {
  const peek = peeking.get(post.id);
  const old = peek != null ? post.versions?.[peek] : null;
  if (old) return html`<div class="cfp-card__text is-peek">${paragraphs(old.text)}</div>`;
  if (post.isRegenerating)
    return html`<div class="cfp-card__text is-busy" aria-busy="true">
      <p class="cfp-card__note">Rewriting…</p>
      ${post.regenerateStage === "thinking" ? paragraphs(post.text) : ""}
    </div>`;
  // Edited in place: a click puts the caret in the text. Locked once scheduled.
  const body = paragraphs(post.text).value;
  if (locked) return `<div class="cfp-card__text">${body}</div>`;
  // No whitespace inside: the editable text is exactly its paragraphs.
  return (
    `<div class="cfp-card__text" contenteditable="plaintext-only" role="textbox" aria-multiline="true"` +
    ` aria-label="${escapeHtml(networkLabel(post.network))} post text" data-cfp-text="${escapeHtml(post.id)}"` +
    ` data-cfp-editing>${body}</div>`
  );
}

function renderMedia(post, locked) {
  if (post.clipRef)
    return html`<p class="cfp-card__media-note">
      <i class="ap-icon-file--video" aria-hidden="true"></i>
      <span>Clip from ${post.clipRef.sourceName || "your video"}</span>
    </p>`;
  if (post.isGeneratingImage)
    return html`<div class="cfp-card__slot" aria-busy="true"><p class="cfp-card__note">Making an image…</p></div>`;
  const url = post.imageUrl || post.carousel?.[0];
  if (url)
    return html`<figure class="cfp-card__image">
      <img src="${url}" alt="" />
      ${raw(post.carousel?.length > 1 ? html`<figcaption>${post.carousel.length} images</figcaption>` : "")}
    </figure>`;
  const needs = networkMeta(post.network)?.requiresMedia;
  if (!needs || needs === "video" || locked) return "";
  return html`<div class="cfp-card__slot">
    <span class="cfp-card__note">No image yet.</span>
    <button type="button" class="ap-button stroked grey" data-cfp-image-generate="${post.id}">
      <i class="ap-icon-sparkles" aria-hidden="true"></i><span>Generate an image</span>
    </button>
    <button type="button" class="ap-button ghost grey" data-cfp-image-add="${post.id}">
      <i class="ap-icon-image" aria-hidden="true"></i><span>Add image</span>
    </button>
  </div>`;
}

function renderChecks(post) {
  const { errors, warnings } = validatePost(post);
  return [...errors.map((e) => ["error", e]), ...warnings.map((w) => ["warning", w])].map(
    ([kind, e]) =>
      html`<div class="ap-infobox ${kind} cfp-card__check">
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
    return html`<span class="cfp-card__version">
      v${v} ·
      <button type="button" class="ap-link small cfp-card__peek" data-cfp-peek="${post.id}" data-cfp-peek-at="${v - 2}">
        See v${v - 1}
      </button>
    </span>`;
  return html`<span class="cfp-card__version">
    Reading v${peek + 1}
    ${raw(
      peek > 0
        ? html`·
            <button
              type="button"
              class="ap-link small cfp-card__peek"
              data-cfp-peek="${post.id}"
              data-cfp-peek-at="${peek - 1}"
            >
              See v${peek}
            </button>`
        : "",
    )}
    ·
    <button type="button" class="ap-link small cfp-card__peek" data-cfp-peek="${post.id}" data-cfp-peek-at="">
      Back to v${v}
    </button>
  </span>`;
}

function renderCard(post) {
  const state = cardState(post);
  const locked = post.status === "scheduled";
  const account = profileForNetwork(post.network)?.name;
  const signalled = signal.id === post.id && Date.now() < signal.until;
  return html`<article
    class="cfp-card${signalled ? " is-signalled" : ""}"
    data-cfp-card="${post.id}"
    aria-label="${networkLabel(post.network)} post"
  >
    <header class="cfp-card__head">
      <i class="${networkIcon(post.network)} cfp-card__network" aria-hidden="true"></i>
      ${raw(account ? html`<span class="cfp-card__account">${account}</span>` : "")}
      <span class="cfp-card__net">${networkLabel(post.network)}</span>
      <span class="ap-status ${state.tone} cfp-card__state">${state.label}</span>
    </header>
    ${raw(renderText(post, locked))} ${raw(post.cta ? html`<p class="cfp-card__tags">${post.cta}</p>` : "")}
    ${raw(
      post.hashtags?.length
        ? html`<p class="cfp-card__tags">${post.hashtags.map((h) => `#${h.replace(/^#/, "")}`).join(" ")}</p>`
        : "",
    )}
    ${raw(renderMedia(post, locked))} ${renderChecks(post)}
    <footer class="cfp-card__foot">
      ${raw(renderVersion(post))}
      <button type="button" class="ap-button ghost grey" data-cfp-preview="${post.id}">
        <i class="ap-icon-eye-on" aria-hidden="true"></i><span>Preview</span>
      </button>
    </footer>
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
  // The turn's own way to schedule: once every draft of it that's still here is ready.
  const open = posts.filter((p) => p.status !== "scheduled" && !publishingOf(p.id));
  // Not while a scheduling turn already proposes them.
  const proposed = getThread(sessionId).some(
    (m) =>
      m.variant?.startsWith("cfp-schedule") && m.status === "proposed" && open.every((p) => m.postIds?.includes(p.id)),
  );
  const canSchedule = open.length > 0 && open.every(isPostValid) && !proposed;
  return html`<div class="chat-turn chat-turn--assistant cfp-turn" data-cfp-turn="${message.id}">
    <div class="cfp-turn__head">
      <p class="cfp-turn__line">${postsWord(posts.length)}${from ? ` · ${from}` : ""}</p>
      ${raw(
        canSchedule
          ? html`<button type="button" class="ap-button stroked grey" data-cfp-schedule="${message.id}">
              <i class="ap-icon-calendar" aria-hidden="true"></i>
              <span>${open.length === posts.length ? "Schedule" : `Schedule ${postsWord(open.length)}`}</span>
            </button>`
          : "",
      )}
    </div>
    ${posts.map(renderCard)}
  </div>`;
}

export function renderThreadTurn(_message, _sessionId) {
  return "";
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
          caption: `From ${a.source.filename}`,
        })),
        multi: true,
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
  const { open, ready } = now;
  const prev = seen.get(sessionId);
  seen.set(sessionId, now);
  if (!ready) return;
  if (prev?.ready && open.every((p) => prev.ids.has(p.id))) return; // nothing new is ready
  const asked = thread.some(
    (m) => m.variant?.startsWith("cfp-schedule") && open.every((p) => m.postIds?.includes(p.id)),
  );
  if (!asked)
    proposeScheduling(
      sessionId,
      open.map((p) => p.id),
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
  if (el) editing = { id: el.dataset.cfpText, before: el.innerText };
});

// Written through as it's typed, so a repaint of the thread loses the caret, not the words.
document.addEventListener("input", (event) => {
  const el = event.target.closest?.("[data-cfp-text]");
  const sid = el && activeSessionId();
  if (sid) updatePostContent(sid, el.dataset.cfpText, { text: paragraphsOf(el) });
});

// The edit lands on blur: a hand edit drops Archie's last change (no Undo of it
// over the words you typed), and repaints the card (its state, its checks).
document.addEventListener("focusout", (event) => {
  const el = event.target.closest?.("[data-cfp-text]");
  if (!el || !editing) return;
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
