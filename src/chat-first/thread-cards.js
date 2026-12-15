// FS chatFirstPosts — the thread (session P3a). Foundation stub: a working
// skeleton for P3a to replace, not the design.
//
//   renderDraftTurn(message, sid)   a `variant: "draft"` turn → its cards, one per
//                                   draft (thread-render.js calls it under the flag)
//   renderThreadTurn(message, sid)  any other `cfp-*` turn but `cfp-schedule*`
//                                   (assistant.postChatFirstTurn posts them)
//   routeThreadAsk(sid, text) → bool a typed message (an edit of a card, « on
//                                   programme »), heard under the flag after the
//                                   scheduling turn (drafts-asks.js): true when
//                                   taken. Stub: none, the drafts asks run as before.
//   afterTurn(sid, messages)        after every thread change (session.js): where
//                                   « done » is noticed. Must be idempotent and must
//                                   not post synchronously in a loop. Stub: nothing.
//   askAngles(sid, sources)         the way from sources to posts (askSourceUse
//                                   routes « Find post ideas » and « Write a post »
//                                   here): no Idea is created. Stub: one draft per
//                                   connected network, straight away.
//
// The hooks of a card: `data-cfp-card="<postId>"` on the card, `data-cfp-preview`
// (→ openPostEditor), `data-cfp-schedule` on the turn (→ proposeScheduling). A
// chat opened on `?card=<postId>` (cardLink) scrolls to that card and signals it.
//
// Repaint contract: the thread is rebuilt with innerHTML on every thread notify
// and, under the flag, on every posts-store change of the chat (session.js). Keep
// a card's state in the stores (posts-store, the turn's fields), never in the DOM.
// Under the flag a repaint keeps the scroll unless a message was added, and a
// posts-store repaint is skipped while the focus is inside `[data-cfp-editing]`
// (a card or the editor being typed in, model.js editingIn): commit the edit on
// blur, and that commit repaints.

import { html, raw, escapeText, formatTimeOfDay } from "../utils.js?v=3359";
import { parseHashParams } from "../url-state.js?v=3359";
import { networkIcon, networkLabel, networkMeta, getConnectedProfiles } from "../social-profiles.js?v=3359";
import { validatePost } from "../post-validation.js?v=3359";
import { addPostDraft } from "../posts-store.js?v=3359";
import { postDraftResult, startPending, finishPending, getThread } from "../assistant.js?v=3359";
import { requireConnectedProfiles } from "../connect-profiles-flow.js?v=3359";
import { setSourceUse } from "../sources-stream.js?v=3359";
import { activeSessionId } from "../components/right-panel.js?v=3359";
import { turnPosts, versionOf, draftsReady } from "./model.js?v=3359";
import { openPostEditor } from "./post-editor.js?v=3359";
import { proposeScheduling } from "./schedule-turn.js?v=3359";

const dayLabel = (ts) =>
  `${new Date(ts).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })} · ${formatTimeOfDay(ts)}`;

function renderCard(post) {
  const errors = validatePost(post).errors;
  const state =
    post.status === "scheduled"
      ? `Scheduled · ${post.scheduledFor ? dayLabel(post.scheduledFor) : post.scheduledForLabel}`
      : errors.length
        ? "Needs a fix"
        : "Ready";
  const v = versionOf(post);
  return html`<article class="cfp-card" data-cfp-card="${post.id}">
    <header class="cfp-card__head">
      <i class="${networkIcon(post.network)}" aria-hidden="true"></i>
      <span>${networkLabel(post.network)}</span>
      <span class="cfp-card__state">${state}</span>
    </header>
    <div class="cfp-card__body">${raw((post.text || []).map((t) => `<p>${escapeText(t)}</p>`).join(""))}</div>
    <footer class="cfp-card__foot">
      ${v > 1 ? `v${v}` : ""}
      <button type="button" class="ap-button stroked grey" data-cfp-preview="${post.id}">Preview</button>
    </footer>
  </article>`;
}

let focusedHash = null; // `?card=` signals its card once per visit

export function renderDraftTurn(message, sessionId) {
  const posts = turnPosts(sessionId, message);
  if (!posts.length) return "";
  const card = parseHashParams().get("card");
  if (card && posts.some((p) => p.id === card) && focusedHash !== window.location.hash) {
    focusedHash = window.location.hash;
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-cfp-card="${CSS.escape(card)}"]`);
      el?.scrollIntoView({ block: "center" });
      el?.classList.add("is-focused");
    });
  }
  const n = posts.length;
  return html`<div class="chat-turn chat-turn--assistant cfp-turn" data-cfp-turn="${message.id}">
    <p class="cfp-turn__line">${n === 1 ? "1 post" : `${n} posts`}</p>
    ${posts.map(renderCard)}
    ${raw(
      draftsReady(sessionId)
        ? html`<button type="button" class="ap-button stroked grey" data-cfp-schedule="${message.id}">Schedule</button>`
        : "",
    )}
  </div>`;
}

export function renderThreadTurn(_message, _sessionId) {
  return "";
}

export function routeThreadAsk(_sessionId, _text) {
  return false;
}

export function afterTurn(_sessionId, _messages) {}

export function askAngles(sessionId, sources) {
  requireConnectedProfiles(sessionId, {
    onReady: () => {
      // Text posts: the stub writes no media, so no network that needs one.
      const networks = [...new Set(getConnectedProfiles().map((p) => p.platform))]
        .filter((n) => !networkMeta(n)?.requiresMedia)
        .slice(0, 3);
      const pendingId = startPending(sessionId, "Writing posts…");
      setTimeout(() => {
        finishPending(sessionId, pendingId);
        const about = sources.map((s) => s.filename).join(", ");
        const drafts = networks.map((network) => {
          const d = addPostDraft(sessionId, { network, text: [`What we learned from ${about}.`] });
          d.sourceIds = sources.map((s) => s.id);
          return d;
        });
        setSourceUse(
          sessionId,
          sources.map((s) => s.id),
          "post",
        );
        postDraftResult(sessionId, { ideaTitle: about, drafts });
      }, 1200);
    },
  });
}

document.addEventListener("click", (event) => {
  const preview = event.target.closest("[data-cfp-preview]");
  if (preview) {
    openPostEditor(activeSessionId(), preview.dataset.cfpPreview);
    return;
  }
  const schedule = event.target.closest("[data-cfp-schedule]");
  if (schedule) {
    const sid = activeSessionId();
    const message = getThread(sid).find((m) => m.id === schedule.dataset.cfpSchedule);
    if (message)
      proposeScheduling(
        sid,
        turnPosts(sid, message).map((p) => p.id),
      );
  }
});
