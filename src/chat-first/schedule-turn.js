// FS chatFirstPosts — scheduling in the thread (session P3c). Foundation stub:
// a working skeleton for P3c to replace, not the design.
//
//   proposeScheduling(sid, postIds)          Archie poses the scheduling turn
//                                            (variant `cfp-schedule`): the one way
//                                            in, from a card, the turn's Schedule,
//                                            and « schedule all the drafts » typed
//                                            in the chat (drafts-asks.js)
//   renderScheduleTurn(message, sid)         any `cfp-schedule*` turn (thread-render.js)
//   scheduleFromThread(sid, postIds, plan)   what leaves the chat: writes schedule-store
//                                            (apub-bridge writeFromChat, origin.sessionId
//                                            / postId) and marks the drafts. plan =
//                                            { action: "schedule" | "draft" | "assign" |
//                                            "publish", slots: [{ postId, when }],
//                                            reviewerId? } → { ids, before } for Undo
//   undoScheduleFromThread(sid, result)      takes them out of schedule-store, puts
//                                            the drafts back as they were
//   routeScheduleAsk(sid, text) → bool       a typed message, heard first under the
//                                            flag (drafts-asks.js routeTypedAsk): true
//                                            when this module took it. Stub: none.
//
// A scheduled draft stays in the chat (posts-store `status: "scheduled"`,
// `scheduledFor`), its card says so; the other exits leave posts-store as is and
// the card reads where the post went with publishingOf (model.js). The best-time
// grid for the heatmap is schedule-engine.js bestTimeGrid (pure).

import { html } from "../utils.js?v=3360";
import { navigate } from "../router.js?v=3360";
import { getPosts, updatePostContent } from "../posts-store.js?v=3360";
import { planSlots, defaultStrategy } from "../schedule-engine.js?v=3360";
import { writeFromChat, undoFromChat } from "../apub-bridge.js?v=3360";
import { sessionPlaybookId } from "../active-playbook.js?v=3360";
import { networkLabel } from "../social-profiles.js?v=3360";
import { isPostValid } from "../post-validation.js?v=3360";
import { requireAccountFor } from "../components/connect-account-modal.js?v=3360";
import { getThread, postChatFirstTurn, updateChatFirstTurn } from "../assistant.js?v=3360";
import { activeSessionId } from "../components/right-panel.js?v=3360";
import { closePostEditor } from "./post-editor.js?v=3360";
import { publishingOf } from "./model.js?v=3360";

const postsOf = (sid, ids) => ids.map((id) => getPosts(sid).find((p) => p.id === id)).filter(Boolean);
const when = (ts) =>
  new Date(ts).toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

export function proposeScheduling(sessionId, postIds) {
  const posts = postsOf(sessionId, postIds).filter((p) => p.status !== "scheduled");
  if (!posts.length) return;
  closePostEditor(); // the turn lands in the thread: give it the room
  requireAccountFor(posts, () =>
    postChatFirstTurn(sessionId, "cfp-schedule", { postIds: posts.map((p) => p.id), status: "proposed" }),
  );
}

const planOf = (sid, posts) => planSlots(posts, defaultStrategy(sessionPlaybookId(sid)));

export function renderScheduleTurn(message, sessionId) {
  const posts = postsOf(sessionId, message.postIds);
  if (message.status === "done") {
    const n = message.result.ids?.length || 0;
    return html`<div class="chat-turn chat-turn--assistant cfp-schedule">
      <p>Scheduled ${n === 1 ? "1 post" : `${n} posts`}.</p>
      <button type="button" class="ap-button stroked grey" data-cfp-schedule-view>View in Publishing</button>
      <button type="button" class="ap-button stroked grey" data-cfp-schedule-undo="${message.id}">Undo</button>
    </div>`;
  }
  if (message.status === "undone") return "";
  const slots = planOf(sessionId, posts);
  const ready = posts.every(isPostValid);
  return html`<div class="chat-turn chat-turn--assistant cfp-schedule">
    <p>Here's when I'd post them, each at its network's best time.</p>
    ${slots.map((s) => html`<p class="cfp-schedule__row">${networkLabel(s.post.network)} · ${when(s.when)}</p>`)}
    <button
      type="button"
      class="ap-button primary blue"
      data-cfp-schedule-confirm="${message.id}"
      ${ready ? "" : "disabled"}
    >
      Schedule ${posts.length === 1 ? "1 post" : `${posts.length} posts`}
    </button>
  </div>`;
}

export function routeScheduleAsk(_sessionId, _text) {
  return false;
}

// A draft already in schedule-store (a second turn, Save as draft then Schedule)
// isn't written twice.
export function scheduleFromThread(sessionId, postIds, plan) {
  const posts = postsOf(sessionId, postIds).filter((p) => !publishingOf(p.id));
  const whenOf = new Map((plan.slots || []).map((s) => [s.postId, s.when]));
  const fields = {
    schedule: (p) => ({ status: "scheduled", when: whenOf.get(p.id) }),
    draft: () => ({ status: "draft" }),
    assign: () => ({ status: "unapproved", assigneeIds: [plan.reviewerId] }),
    publish: () => ({ status: "published", when: Date.now() }),
  }[plan.action];
  const ids = writeFromChat(posts, { sessionId, playbookId: sessionPlaybookId(sessionId) || null }, fields);
  const before = posts.map((p) => ({ id: p.id, status: p.status, scheduledFor: p.scheduledFor ?? null }));
  if (plan.action === "schedule")
    for (const p of posts) updatePostContent(sessionId, p.id, { status: "scheduled", scheduledFor: whenOf.get(p.id) });
  return { ids, before };
}

export function undoScheduleFromThread(sessionId, result) {
  undoFromChat(result.ids);
  for (const b of result.before) updatePostContent(sessionId, b.id, { status: b.status, scheduledFor: b.scheduledFor });
}

document.addEventListener("click", (event) => {
  const confirm = event.target.closest("[data-cfp-schedule-confirm]");
  const undo = event.target.closest("[data-cfp-schedule-undo]");
  if (event.target.closest("[data-cfp-schedule-view]")) return navigate("/publishing");
  if (!confirm && !undo) return;
  const sid = activeSessionId();
  const message = getThread(sid).find(
    (m) => m.id === (confirm || undo).dataset[confirm ? "cfpScheduleConfirm" : "cfpScheduleUndo"],
  );
  if (!message) return;
  if (confirm) {
    const slots = planOf(sid, postsOf(sid, message.postIds)).map((s) => ({ postId: s.post.id, when: s.when }));
    const result = scheduleFromThread(sid, message.postIds, { action: "schedule", slots });
    updateChatFirstTurn(sid, message.id, { status: "done", result });
  } else {
    undoScheduleFromThread(sid, message.result);
    updateChatFirstTurn(sid, message.id, { status: "undone" });
  }
});
