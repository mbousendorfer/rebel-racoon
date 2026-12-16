// FS chatFirstPosts — scheduling in the thread (session P3c, FEATURES §23 « Programmer »).
//
//   proposeScheduling(sid, postIds)          Archie poses the scheduling turn
//                                            (variant `cfp-schedule`): the one way
//                                            in, from a card, the turn's Schedule,
//                                            and « schedule all the drafts » typed
//                                            in the chat (drafts-asks.js). A new one
//                                            replaces the open one, never stacks.
//   renderScheduleTurn(message, sid)         any `cfp-schedule*` turn (thread-render.js):
//                                            the plan (`cfp-schedule`) and each exit's
//                                            result line (`cfp-schedule-result`)
//   routeScheduleAsk(sid, text) → bool       a typed message, heard first under the
//                                            flag (drafts-asks.js routeTypedAsk): true
//                                            only when a turn is open AND the words
//                                            set one of its controls (« skip weekends »)
//   scheduleFromThread(sid, postIds, plan)   what leaves the chat: writes schedule-store
//                                            (apub-bridge writeFromChat, origin.sessionId
//                                            / postId) and marks the drafts. plan =
//                                            { action: "schedule" | "draft" | "assign" |
//                                            "publish", slots: [{ postId, when }],
//                                            reviewerId? } → { ids, before } for Undo
//   undoScheduleFromThread(sid, result)      takes them out of schedule-store, puts
//                                            the drafts back as they were
//
// The turn's whole state lives in its message fields (the repaint contract):
// `strategy` (cadence, timeOfDay, skip, startFrom), `pins` (postId → when, set by
// hand), `selected` (the draft the heatmap shows and a click moves), `adjust`,
// `menu`. One reducer (`apply`) takes the clicks, the drag and the typed words, so
// a message and a control always say the same thing. The turn lists only the
// drafts still here: not scheduled, not already in schedule-store (publishingOf).
// Each exit posts its own result turn with its Undo (a post to review, another
// kept as a draft: two lines).
//
// The heatmap is per network: it shows the selected draft's network
// (schedule-engine.js bestTimeGrid, prod's shape), every pin visible. Rows are
// the dates from the start to the last slot (7 at least), a weekday header
// toggles `skip[dow]` — the same field as Adjust's checkboxes.

import { html, raw, fold, formatDayLabel, formatTimeOfDay } from "../utils.js?v=3425";
import { isFlagOn } from "../feature-flags.js?v=3425";
import { navigate } from "../router.js?v=3425";
import { getPosts, updatePostContent } from "../posts-store.js?v=3425";
import {
  planSlots,
  defaultStrategy,
  startOfDay,
  bestTimeGrid,
  networkOf,
  firstLine,
  CADENCES,
} from "../schedule-engine.js?v=3425";
import { getPreset, savePreset } from "../schedule-presets-store.js?v=3425";
import { getContextById } from "../contexts-store.js?v=3425";
import { canEdit } from "../playbook-access.js?v=3425";
import { writeFromChat, undoFromChat } from "../apub-bridge.js?v=3425";
import { sessionPlaybookId } from "../active-playbook.js?v=3425";
import { networkLabel, networkIcon, networksNamedIn, normalizeNetwork } from "../social-profiles.js?v=3425";
import { isPostValid } from "../post-validation.js?v=3425";
import { MEMBERS, EXTERNAL_REVIEWERS, getReviewer } from "../org.js?v=3425";
import { requireAccountFor } from "../components/connect-account-modal.js?v=3425";
import { open as openAssign } from "../components/assign-modal.js?v=3425";
import { open as openConfirm } from "../components/confirm-modal.js?v=3425";
import {
  getThread,
  postChatFirstTurn,
  updateChatFirstTurn,
  postUserTurn,
  postAssistantMessage,
} from "../assistant.js?v=3425";
import { activeSessionId } from "../components/right-panel.js?v=3425";
import { closePostEditor } from "./post-editor.js?v=3425";
import { publishingOf, formatDayTime, postChip } from "./model.js?v=3425";

// The schedule modal's choices (schedule-modal.js keeps its own copy: it is the
// flag-OFF surface and doesn't export them).
const TIMES_OF_DAY = [
  { id: null, label: "Best time" },
  { id: "morning", label: "Morning" },
  { id: "afternoon", label: "Afternoon" },
  { id: "evening", label: "Evening" },
];
const WEEKDAYS = [
  { dow: 1, short: "Mon", long: "Monday" },
  { dow: 2, short: "Tue", long: "Tuesday" },
  { dow: 3, short: "Wed", long: "Wednesday" },
  { dow: 4, short: "Thu", long: "Thursday" },
  { dow: 5, short: "Fri", long: "Friday" },
  { dow: 6, short: "Sat", long: "Saturday" },
  { dow: 0, short: "Sun", long: "Sunday" },
];
const DAY_MS = 86400000;

const postsWord = (n) => (n === 1 ? "1 post" : `${n} posts`);
const at = formatDayTime;
const hourLabel = (h) => formatTimeOfDay(new Date(2026, 0, 1, h).getTime());
const listWords = (words) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;

const postsOf = (sid, ids) => ids.map((id) => getPosts(sid).find((p) => p.id === id)).filter(Boolean);
// The drafts a turn still holds: not scheduled, not already sent to Publishing.
const openPosts = (sid, message) =>
  postsOf(sid, message.postIds).filter((p) => p.status !== "scheduled" && !publishingOf(p.id));

const turnOf = (sid, id) => getThread(sid).find((m) => m.id === id);
const openTurn = (sid) =>
  [...getThread(sid)].reverse().find((m) => m.variant === "cfp-schedule" && m.status === "proposed");

// ── The plan ────────────────────────────────────────────────────────────────
function planFor(sid, message) {
  const posts = openPosts(sid, message);
  const pins = message.pins || {};
  const prev = posts.filter((p) => pins[p.id]).map((p) => ({ post: p, when: pins[p.id], pinned: true }));
  return planSlots(posts, message.strategy, prev);
}

// ── The way in ──────────────────────────────────────────────────────────────
export function proposeScheduling(sessionId, postIds) {
  const posts = postsOf(sessionId, postIds).filter((p) => p.status !== "scheduled" && !publishingOf(p.id));
  if (!posts.length) return;
  closePostEditor(); // the turn lands in the thread: give it the room
  requireAccountFor(posts, () => {
    const open = openTurn(sessionId);
    if (open) updateChatFirstTurn(sessionId, open.id, { status: "replaced" });
    postChatFirstTurn(sessionId, "cfp-schedule", {
      postIds: posts.map((p) => p.id),
      status: "proposed",
      strategy: defaultStrategy(sessionPlaybookId(sessionId)),
      pins: {},
      selected: posts[0].id,
      adjust: false,
      menu: null,
    });
  });
}

// ── The one reducer: a click, a drag and a typed message all end here ──────
// Returns the patch to apply, or null when nothing changes.
function apply(sid, message, change) {
  const s = message.strategy;
  switch (change.type) {
    case "skip": {
      const skip = new Set(s.skip);
      for (const dow of change.dows) change.on ? skip.add(dow) : skip.delete(dow);
      if (skip.size === 7) return null; // never every day
      return { strategy: { ...s, skip: [...skip].sort() } };
    }
    case "cadence":
      return { strategy: { ...s, cadence: change.id } };
    case "tod":
      return { strategy: { ...s, timeOfDay: change.id } };
    case "start":
      return { strategy: { ...s, startFrom: change.ts } };
    case "rhythm": // the Playbook's saved rhythm, back
      return { strategy: { ...s, ...change.preset } };
    case "pin": {
      if (change.when <= Date.now()) return null;
      return { pins: { ...message.pins, [change.postId]: change.when }, selected: change.postId, week: null };
    }
    case "unpin": {
      const pins = { ...message.pins };
      delete pins[change.postId];
      return { pins };
    }
    case "select": // the grid follows the draft to its week
      return { selected: change.postId, week: null };
    case "week":
      return { week: change.monday };
    default:
      return null;
  }
}

function change(sid, message, ch) {
  const patch = apply(sid, message, ch);
  if (patch) updateChatFirstTurn(sid, message.id, { ...patch, menu: null });
  return !!patch;
}

// ── The exits ───────────────────────────────────────────────────────────────
// A draft already in schedule-store (a second turn, Save as draft then Schedule)
// isn't written twice.
export function scheduleFromThread(sessionId, postIds, plan) {
  const posts = postsOf(sessionId, postIds).filter((p) => !publishingOf(p.id));
  const whenOf = new Map((plan.slots || []).map((s) => [s.postId, s.when]));
  const fields = {
    schedule: (p) => ({ status: "scheduled", when: whenOf.get(p.id) }),
    draft: () => ({ status: "draft" }),
    // Sent for review at its planned slot (Matt, 2026-12-15): the Calendar shows it
    // there, In review, where it is approved.
    assign: (p) => ({ status: "unapproved", assigneeIds: [plan.reviewerId], when: whenOf.get(p.id) ?? null }),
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

// Gate, then ask what each exit needs (a reviewer, a confirmation), then write.
function exit(sid, message, action, postIds, { reviewerId = null } = {}) {
  const posts = postsOf(sid, postIds).filter((p) => p.status !== "scheduled" && !publishingOf(p.id));
  if (!posts.length) return false;
  if (action !== "draft" && !posts.every(isPostValid)) return false; // the button is disabled; a typed ask lands here
  if (message.menu) updateChatFirstTurn(sid, message.id, { menu: null });
  const go = (extra = {}) => {
    const slots = planFor(sid, message)
      .filter((s) => postIds.includes(s.post.id))
      .map((s) => ({ postId: s.post.id, when: s.when }));
    const result = scheduleFromThread(
      sid,
      posts.map((p) => p.id),
      { action, slots, ...extra },
    );
    postChatFirstTurn(sid, "cfp-schedule-result", {
      action,
      postIds: posts.map((p) => p.id),
      slots,
      reviewerId: extra.reviewerId || null,
      result,
      status: "done",
    });
  };
  if (action === "assign")
    openAssign({ posts, reviewerId, onConfirm: ({ reviewer }) => go({ reviewerId: reviewer.id }) });
  else if (action === "publish")
    openConfirm({
      title: `Publish ${postsWord(posts.length)} now?`,
      body: `${posts.length === 1 ? "It goes" : "They go"} out on ${listWords([
        ...new Set(posts.map((p) => networkLabel(networkOf(p)))),
      ])} right away.`,
      confirmLabel: "Publish now",
      onConfirm: () => go(),
    });
  else go();
  return true;
}

// ── Render ──────────────────────────────────────────────────────────────────
export function renderScheduleTurn(message, sessionId) {
  if (message.variant === "cfp-schedule-result") return renderResult(message, sessionId);
  if (message.status !== "proposed") return "";
  const posts = openPosts(sessionId, message);
  if (!posts.length) return ""; // every draft left: the result lines say where
  const slots = planFor(sessionId, message);
  const selected = posts.find((p) => p.id === message.selected) || posts[0];
  const valid = posts.every(isPostValid);
  const n = postsWord(posts.length);
  return html`<div class="chat-turn chat-turn--ai cfp-turn cfp-schedule" data-cfp-schedule-turn="${message.id}">
    <i class="ap-icon-archie-official chat-turn-avatar" aria-hidden="true"></i>
    <div class="cfp-turn__body">
      <p class="cfp-turn__say">${raw(planSentence(sessionId, message, posts))}</p>
      <section class="cfp-sheet" aria-label="Schedule ${n}">
        <header class="cfp-sheet__head">
          <i class="ap-icon-calendar cfp-schedule__icon" aria-hidden="true"></i>
          <span class="cfp-sheet__title">Schedule ${n}</span>
          <button
            type="button"
            class="ap-button ghost grey"
            data-cfp-schedule-adjust
            aria-expanded="${message.adjust ? "true" : "false"}"
          >
            <i class="ap-icon-cog" aria-hidden="true"></i><span>${message.adjust ? "Done" : "Adjust"}</span>
          </button>
        </header>
        ${message.adjust ? raw(renderAdjust(sessionId, message, posts)) : ""}
        <ul class="cfp-schedule__rows">
          ${slots.map((s) => renderRow(message, s, s.post.id === selected.id))}
        </ul>
        ${raw(renderHeat(message, slots, selected))}
        ${valid ? "" : raw(`<p class="cfp-schedule__note">Fix the posts marked above before they go out.</p>`)}
        <footer class="cfp-schedule__foot">
          <button type="button" class="ap-button ghost grey" data-cfp-schedule-go="draft">Save as drafts</button>
          <button
            type="button"
            class="ap-button stroked grey"
            data-cfp-schedule-go="assign"
            ${raw(valid ? "" : "disabled")}
          >
            Assign for review
          </button>
          <div class="cfp-schedule__split">
            <div class="ap-split-button primary blue">
              <button type="button" data-cfp-schedule-go="schedule" ${raw(valid ? "" : "disabled")}>
                <span>Schedule ${n}</span>
              </button>
              <button
                type="button"
                class="${message.menu === "all" ? "open" : ""}"
                aria-label="More ways to send ${n}"
                aria-haspopup="menu"
                aria-expanded="${String(message.menu === "all")}"
                data-cfp-schedule-menu="all"
                ${raw(valid ? "" : "disabled")}
              >
                <i class="ap-icon-chevron-down" aria-hidden="true"></i>
              </button>
            </div>
            ${message.menu === "all"
              ? raw(
                  menu([
                    { label: "Publish now", icon: "ap-icon-paper-plane", attrs: 'data-cfp-schedule-go="publish"' },
                  ]),
                )
              : ""}
          </div>
        </footer>
      </section>
    </div>
  </div>`;
}

const menu = (items) =>
  html`<div class="ap-action-dropdown cfp-schedule__menu" role="menu">
    ${items.map(
      (it) =>
        html`<button
          type="button"
          class="ap-action-dropdown-item"
          role="menuitem"
          ${raw(it.attrs)}
          ${raw(it.disabled ? "disabled" : "")}
        >
          <i class="${it.icon}" aria-hidden="true"></i><span class="ap-action-dropdown-item-label">${it.label}</span>
        </button>`,
    )}
  </div>`;

// One sentence that says the plan: the rhythm, the start, the time, the skipped days.
function planSentence(sid, message, posts) {
  const s = message.strategy;
  const b = (t) => html`<b>${t}</b>`;
  const tod = TIMES_OF_DAY.find((t) => t.id === s.timeOfDay);
  const bestOf = posts.length === 1 ? `${networkLabel(networkOf(posts[0]))}'s best time` : "each network's best time";
  const time = s.timeOfDay ? `in the ${b(tod.label.toLowerCase())}` : `at ${b(bestOf)}`;
  const skip = s.skip.length
    ? `, skipping ${listWords(WEEKDAYS.filter((w) => s.skip.includes(w.dow)).map((w) => w.short))}`
    : "";
  const cadence = CADENCES.find((c) => c.id === s.cadence) || CADENCES[0];
  const rhythm = posts.length > 1 ? `${b(cadence.label)} from` : "The first good day from";
  const pb = playbookOf(sid);
  const lead = pb && sameRhythm(getPreset(pb.id), s) ? "This Playbook's rhythm: " : "";
  return `Here's when I'd post ${posts.length === 1 ? "it" : `these ${posts.length}`}. ${lead}${rhythm} ${b(
    formatDayLabel(s.startFrom),
  )}, ${time}${skip}.`;
}

function renderRow(message, slot, isSelected) {
  const p = slot.post;
  const net = networkOf(p);
  const pinned = !!message.pins?.[p.id];
  const reason = pinned
    ? html`Set by you · <button type="button" class="ap-link" data-cfp-schedule-reset="${p.id}">Reset</button>`
    : html`${networkLabel(net)}'s best time${message.strategy.timeOfDay ? ` in the ${message.strategy.timeOfDay}` : ""}`;
  const invalid = !isPostValid(p);
  return html`<li class="cfp-schedule__row${isSelected ? " is-selected" : ""}">
    <button
      type="button"
      class="cfp-schedule__pick"
      data-cfp-schedule-select="${p.id}"
      aria-pressed="${isSelected ? "true" : "false"}"
      aria-label="${networkLabel(net)} post, ${at(slot.when)}. Select to move it on the grid"
    >
      <i class="${networkIcon(net)} cfp-schedule__net" aria-hidden="true"></i>
      <span class="cfp-schedule__text">${firstLine(p)}</span>
      <span class="cfp-schedule__when">${at(slot.when)}</span>
    </button>
    <span class="cfp-schedule__reason">${invalid ? "Needs a fix" : raw(reason)}</span>
    <span class="cfp-schedule__more">
      <button
        type="button"
        class="ap-icon-button ghost"
        aria-label="More for the ${networkLabel(net)} post"
        aria-haspopup="menu"
        aria-expanded="${String(message.menu === p.id)}"
        data-cfp-schedule-menu="${p.id}"
      >
        <i class="ap-icon-more" aria-hidden="true"></i>
      </button>
      ${message.menu === p.id
        ? raw(
            menu([
              {
                label: "Save as draft",
                icon: "ap-icon-file--text",
                attrs: `data-cfp-schedule-go="draft" data-cfp-schedule-one="${p.id}"`,
              },
              {
                label: "Assign for review",
                icon: "ap-icon-user--arrow-right",
                attrs: `data-cfp-schedule-go="assign" data-cfp-schedule-one="${p.id}"`,
                disabled: invalid,
              },
              {
                label: "Publish now",
                icon: "ap-icon-paper-plane",
                attrs: `data-cfp-schedule-go="publish" data-cfp-schedule-one="${p.id}"`,
                disabled: invalid,
              },
            ]),
          )
        : ""}
    </span>
  </li>`;
}

// The grid is a week, Monday first, days as columns: the geometry of
// Publishing's calendar, where these posts land. It shows the selected draft's
// week unless the pager moved it; the hours run 8am to 9pm, widened to hold
// every slot. A plan longer than a week pages, it never grows the grid.
const mondayOf = (ts) => {
  const d = startOfDay(ts);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
};
const addDays = (ts, n) => {
  const d = new Date(ts);
  d.setDate(d.getDate() + n);
  return d.getTime();
};

function weekFrame(message, slots, selected) {
  const sel = slots.find((s) => s.post.id === selected.id) || slots[0];
  const monday = message.week ?? mondayOf(sel ? sel.when : message.strategy.startFrom);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const hrs = slots.map((s) => new Date(s.when).getHours());
  const lo = Math.min(8, ...hrs);
  const hi = Math.max(21, ...hrs);
  const first = mondayOf(Math.min(Date.now(), ...slots.map((s) => s.when)));
  const last = mondayOf(Math.max(...slots.map((s) => s.when), Date.now()));
  return { monday, days, hours: Array.from({ length: hi - lo + 1 }, (_, i) => lo + i), first, last };
}

function renderHeat(message, slots, selected) {
  const { monday, days, hours, first, last } = weekFrame(message, slots, selected);
  const net = networkOf(selected);
  const name = networkLabel(net);
  const grid = bestTimeGrid(net, days, hours); // a row per day, a cell per hour
  const max = Math.max(...grid.flatMap((r) => r.cells.map((c) => c.interactions)));
  const pinsAt = new Map(); // "day|hour" → slots
  for (const s of slots) {
    const k = `${startOfDay(s.when).getTime()}|${new Date(s.when).getHours()}`;
    pinsAt.set(k, [...(pinsAt.get(k) || []), s]);
  }
  const skip = new Set(message.strategy.skip);
  const now = Date.now();
  const selSlot = slots.find((s) => s.post.id === selected.id);
  // Roving tabindex: the one stop is the selected draft's cell, else the first.
  const focusKey = selSlot ? `${startOfDay(selSlot.when).getTime()}|${new Date(selSlot.when).getHours()}` : null;
  const focusInWeek = focusKey && days.some((d) => focusKey.startsWith(`${d}|`));
  const today = startOfDay(now).getTime();
  const head = days
    .map((ts, c) => {
      const dow = new Date(ts).getDay();
      const off = skip.has(dow);
      const w = WEEKDAYS.find((x) => x.dow === dow);
      const d = new Date(ts);
      return html`<span role="columnheader" class="cfp-schedule__dayhead"
        ><button
          type="button"
          class="cfp-schedule__day${off ? " is-off" : ""}${ts === today ? " is-today" : ""}"
          tabindex="-1"
          data-cfp-schedule-day="${dow}"
          data-r="-1"
          data-c="${c}"
          aria-pressed="${off ? "true" : "false"}"
          aria-label="${off ? `${w.long}s skipped. Include ${w.long}s` : `Skip ${w.long}s`}"
          data-tooltip="${off ? `Include ${w.long}s` : `Skip ${w.long}s`}"
        >
          <span>${w.short}</span> <span class="cfp-schedule__date">${d.getDate()}</span>
        </button></span
      >`;
    })
    .join("");
  const rows = hours
    .map((hour, r) => {
      const cells = days
        .map((ts, c) => {
          const cell = grid[c].cells.find((x) => x.hour === hour) || { interactions: 0, bestTime: false };
          const off = skip.has(grid[c].dow);
          const when = new Date(ts);
          when.setHours(hour, 0, 0, 0);
          const k = `${ts}|${hour}`;
          const here = pinsAt.get(k) || [];
          const past = when.getTime() <= now;
          const lvl = Math.max(1, Math.round((cell.interactions / max) * 5));
          const label = [
            `${formatDayLabel(ts)}, ${hourLabel(hour)}`,
            `${cell.interactions} interactions on past ${name} posts`,
            cell.bestTime ? `${name}'s best time` : "",
            off ? "day skipped" : "",
            ...here.map((s) => `${networkLabel(networkOf(s.post))} post here`),
          ]
            .filter(Boolean)
            .join(", ");
          const cls = [
            "cfp-schedule__cell",
            off || past ? "is-off" : `is-l${lvl}`,
            cell.bestTime && !past ? "is-best" : "",
            here.length ? "has-pin" : "",
            here.some((s) => s.post.id === selected.id) ? "is-selected" : "",
          ]
            .filter(Boolean)
            .join(" ");
          const tab = (focusInWeek ? k === focusKey : r === 0 && c === 0) ? "0" : "-1";
          return html`<button
            type="button"
            class="${cls}"
            role="gridcell"
            tabindex="${tab}"
            data-cfp-schedule-cell="${when.getTime()}"
            data-r="${r}"
            data-c="${c}"
            ${raw(here.length ? `data-cfp-schedule-pin="${here[0].post.id}"` : "")}
            ${raw(past ? 'aria-disabled="true"' : "")}
            aria-label="${label}"
            data-tooltip="${label}"
          >
            ${raw(
              here
                .slice(0, 2)
                .map((s) => `<i class="${networkIcon(networkOf(s.post))}" aria-hidden="true"></i>`)
                .join(""),
            )}
          </button>`;
        })
        .join("");
      return `<div role="row" class="cfp-schedule__grid-row"><span role="rowheader" class="cfp-schedule__hour">${
        hour % 2 === 0 ? hourLabel(hour) : ""
      }</span>${cells}</div>`;
    })
    .join("");
  // The other weeks of the plan: how many posts each side.
  const before = slots.filter((s) => s.when < monday).length;
  const after = slots.filter((s) => s.when >= addDays(monday, 7)).length;
  const pager = html`<div class="cfp-schedule__week">
    <button
      type="button"
      class="ap-icon-button ghost"
      data-cfp-schedule-week="${addDays(monday, -7)}"
      aria-label="Previous week${before ? `, ${postsWord(before)}` : ""}"
      ${raw(monday <= first ? "disabled" : "")}
    >
      <i class="ap-icon-chevron-left" aria-hidden="true"></i>
    </button>
    <span class="cfp-schedule__week-label">Week of ${formatDayLabel(monday)}</span>
    <button
      type="button"
      class="ap-icon-button ghost"
      data-cfp-schedule-week="${addDays(monday, 7)}"
      aria-label="Next week${after ? `, ${postsWord(after)}` : ""}"
      ${raw(monday >= last ? "disabled" : "")}
    >
      <i class="ap-icon-chevron-right" aria-hidden="true"></i>
    </button>
    ${raw(
      before || after
        ? `<span class="cfp-schedule__elsewhere">${[
            before ? `${postsWord(before)} the week before` : "",
            after ? `${postsWord(after)} later` : "",
          ]
            .filter(Boolean)
            .join(" · ")}</span>`
        : "",
    )}
  </div>`;
  return html`<div class="cfp-schedule__heat">
    ${raw(pager)}
    <div
      class="cfp-schedule__grid"
      role="grid"
      aria-label="Interactions on past ${name} posts, by day and hour. Pick a time to move the ${name} post there"
    >
      <div role="row" class="cfp-schedule__grid-row cfp-schedule__grid-head"><span></span>${raw(head)}</div>
      ${raw(rows)}
    </div>
    <p class="cfp-schedule__legend">
      <span>Interactions on past ${name} posts, by hour</span>
      <span class="cfp-schedule__swatches" aria-hidden="true"
        ><span class="cfp-schedule__cell is-l1"></span><span class="cfp-schedule__cell is-l3"></span
        ><span class="cfp-schedule__cell is-l5"></span
      ></span>
      <span>fewer to more</span>
      <span class="cfp-schedule__swatches" aria-hidden="true"
        ><span class="cfp-schedule__cell is-l3 is-best"></span
      ></span>
      <span>${name}'s best time</span>
    </p>
    <p class="cfp-schedule__hint">
      Drag a post to another time, or select it above and pick a time. Click a day to skip it.
    </p>
  </div>`;
}

// ── Adjust: the schedule modal's options, as DS controls ───────────────────
function renderAdjust(sid, message, posts) {
  const s = message.strategy;
  const cadence = CADENCES.find((c) => c.id === s.cadence) || CADENCES[0];
  const name = `cfp-tod-${message.id}`;
  const cadenceField =
    posts.length > 1
      ? html`<span class="cfp-schedule__label" id="${message.id}-rhythm">Posting rhythm</span>
          <details class="ap-select cfp-schedule__select">
            <summary class="ap-select-trigger" aria-labelledby="${message.id}-rhythm">
              <span class="ap-select-value">${cadence.label}</span>
              <i class="ap-icon-chevron-down ap-select-arrow" aria-hidden="true"></i>
            </summary>
            <div class="ap-select-dropdown" role="listbox" aria-labelledby="${message.id}-rhythm">
              <div class="ap-select-options">
                ${CADENCES.map(
                  (c) =>
                    html`<div
                      class="ap-select-option${c.id === cadence.id ? " selected" : ""}"
                      role="option"
                      tabindex="0"
                      aria-selected="${String(c.id === cadence.id)}"
                      data-cfp-schedule-cadence="${c.id}"
                    >
                      <span class="ap-select-option-text">${c.label}</span>
                    </div>`,
                )}
              </div>
            </div>
          </details>`
      : "";
  return html`<div class="cfp-schedule__adjust">
    ${raw(cadenceField)}
    <label class="cfp-schedule__label" for="${message.id}-start">Starting</label>
    <div class="ap-input-group cfp-schedule__start">
      <i class="ap-icon-calendar" aria-hidden="true"></i>
      <input
        type="date"
        id="${message.id}-start"
        value="${dateInput(s.startFrom)}"
        min="${dateInput(Date.now())}"
        data-cfp-schedule-start
      />
    </div>
    <span class="cfp-schedule__label" id="${message.id}-tod">Time of day</span>
    <div class="cfp-schedule__choices" role="radiogroup" aria-labelledby="${message.id}-tod">
      ${TIMES_OF_DAY.map(
        (t) =>
          html`<label class="ap-radio-container"
            ><input
              type="radio"
              name="${name}"
              value="${t.id || ""}"
              data-cfp-schedule-tod
              ${raw((s.timeOfDay || null) === t.id ? "checked" : "")}
            /><span>${t.label}</span></label
          >`,
      )}
    </div>
    <span class="cfp-schedule__label" id="${message.id}-skip">Skip</span>
    <div class="cfp-schedule__choices" role="group" aria-labelledby="${message.id}-skip">
      ${WEEKDAYS.map(
        (w) =>
          html`<label class="ap-checkbox-container"
            ><input
              type="checkbox"
              value="${w.dow}"
              data-cfp-schedule-skip
              ${raw(s.skip.includes(w.dow) ? "checked" : "")}
            /><i></i><span>${w.short}</span></label
          >`,
      )}
    </div>
    ${raw(renderRhythm(sid, s))}
  </div>`;
}

const dateInput = (ts) => {
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const playbookOf = (sid) => {
  const id = sessionPlaybookId(sid);
  return id ? getContextById(id) : null;
};

const sameRhythm = (a, b) =>
  !!a &&
  a.cadence === b.cadence &&
  (a.timeOfDay || null) === (b.timeOfDay || null) &&
  [...a.skip].sort().join() === [...b.skip].sort().join();

// The Playbook's rhythm, in its three states: none saved, these settings are
// it, or they drift from it (Restore for anyone, Update for the owner). A change
// for one batch never rewrites the brand's.
function renderRhythm(sid, s) {
  const pb = playbookOf(sid);
  if (!pb) return "";
  const owner = canEdit(pb);
  const saved = getPreset(pb.id);
  let body;
  if (!saved)
    body = owner
      ? html`<button type="button" class="ap-button ghost blue" data-cfp-schedule-preset="save">
          <i class="ap-icon-bookmark" aria-hidden="true"></i><span>Save rhythm for this Playbook</span>
        </button>`
      : html`<span>Only the owner of ${pb.name} can save its posting rhythm.</span>`;
  else if (sameRhythm(saved, s))
    body = html`<span class="cfp-schedule__saved"
      ><i class="ap-icon-check" aria-hidden="true"></i>This Playbook's rhythm</span
    >`;
  else
    body = html`<span
      >Not this Playbook's rhythm ·
      <button type="button" class="ap-link" data-cfp-schedule-preset="restore">Restore</button>
      ${raw(
        owner ? `· <button type="button" class="ap-link" data-cfp-schedule-preset="save">Update rhythm</button>` : "",
      )}</span
    >`;
  return html`<span></span>
    <div class="cfp-schedule__rhythm" title="${pb.name}">${raw(body)}</div>`;
}

// ── The result line of an exit, with its Undo ──────────────────────────────
function renderResult(message, sid) {
  const n = message.postIds.length;
  const posts = postsOf(sid, message.postIds);
  // Their drafts deleted (from Publishing): no line about posts that are gone.
  if (!posts.length) return "";
  const nets = listWords([...new Set(posts.map((p) => networkLabel(networkOf(p))))]);
  const reviewer = message.reviewerId ? getReviewer(message.reviewerId) : null;
  const first = message.slots?.length ? Math.min(...message.slots.map((s) => s.when)) : null;
  const said = {
    schedule: `Scheduled ${postsWord(n)}${first ? `, ${n === 1 ? "for" : "the first on"} ${at(first)}` : ""}.`,
    draft: `Saved ${postsWord(n)} as ${n === 1 ? "a draft" : "drafts"} in Publishing.`,
    assign: `Sent ${postsWord(n)} to ${reviewer?.name || "a reviewer"} for review${first ? `, ${n === 1 ? "for" : "the first on"} ${at(first)}` : ""}.`,
    publish: `Published ${postsWord(n)} on ${nets}.`,
  }[message.action];
  if (message.status === "undone")
    return html`<div class="chat-turn chat-turn--ai cfp-turn cfp-schedule-result">
      <div class="cfp-turn__body">
        <p class="cfp-turn__say">Undone. ${n === 1 ? "The post is" : `The ${n} posts are`} back in this chat.</p>
      </div>
    </div>`;
  // Where Publishing shows them: the week of the first one the stock dated (a
  // draft or a review without a date sits under « No date »).
  const dates = message.postIds.map((id) => publishingOf(id)?.when).filter((w) => w != null);
  const landed = dates.length ? Math.min(...dates) : null;
  // The posts that left, each at its smallest with where it went.
  const whenOf = new Map((message.slots || []).map((sl) => [sl.postId, sl.when]));
  const where = (p) =>
    ({
      schedule: formatDayTime(whenOf.get(p.id)),
      draft: "Draft",
      assign: whenOf.get(p.id) ? `In review · ${formatDayTime(whenOf.get(p.id))}` : "In review",
      publish: "Published",
    })[message.action];
  const chips = posts
    .map((p) =>
      postChip({
        network: networkOf(p),
        text: firstLine(p),
        meta: where(p),
        tag: "button",
        attrs: `data-cfp-show="${p.id}" aria-label="Show the ${networkLabel(networkOf(p))} post"`,
      }),
    )
    .join("");
  return html`<div class="chat-turn chat-turn--ai cfp-turn cfp-schedule-result">
    <div class="cfp-turn__body">
      <p class="cfp-turn__say">${said}</p>
      <div class="cfp-echo">${raw(chips)}</div>
      <p class="cfp-turn__links">
        ${raw(
          [
            // No link to a page without the posts: a published post is in no upcoming
            // view, and without APub an undated one is a draft that stays here.
            message.action === "publish" || (!landed && !isFlagOn("aPub"))
              ? ""
              : html`<button
                  type="button"
                  class="ap-link"
                  data-cfp-schedule-view="${landed ? new Date(mondayOf(landed)).toLocaleDateString("en-CA") : ""}"
                >
                  View in Publishing
                </button>`,
            // A real publish can't be taken back: the confirmation was the last word (Matt, 2026-12-15).
            message.action === "publish"
              ? ""
              : `<button type="button" class="ap-link" data-cfp-schedule-undo="${message.id}">Undo</button>`,
          ]
            .filter(Boolean)
            .join(" · "),
        )}
      </p>
    </div>
  </div>`;
}

// ── What a typed message can set ───────────────────────────────────────────
// This hears every message first while a turn is open, so it only takes words
// that can mean nothing but scheduling; in doubt it returns null and the
// message goes on to the cards (« ok, make the X post shorter » is an edit).
const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const DAY_RE = /\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)s?\b/g;
const dowIn = (t) => [...t.matchAll(DAY_RE)].map((m) => DAY_NAMES.indexOf(m[1]));

// "6pm", "18:00", "at 9" → an hour (minutes dropped: the grid is hourly).
function hourIn(t) {
  const m = t.match(/\b(\d{1,2}):(\d{2})\b|\b(\d{1,2})\s*(am|pm)\b|\bat (\d{1,2})\b/);
  if (!m) return null;
  let h = Number(m[1] ?? m[3] ?? m[5]);
  if (m[4] === "pm" && h < 12) h += 12;
  if (m[4] === "am" && h === 12) h = 0;
  return h >= 0 && h < 24 ? h : null;
}

// The next date on that weekday, from the turn's start.
function nextDow(from, dow) {
  const d = startOfDay(from);
  while (d.getDay() !== dow) d.setDate(d.getDate() + 1);
  return d;
}

const THEM = "(them|it|these|those|all of them|everything)";
const SKIP_WORDS = /\b(skip|no|avoid|exclude|without|never on|not on)\b/;
const UNSKIP_WORDS = /\b(include|allow|add back|ok on|fine on)\b/;

// Each understood ask → { change | action, said }.
function readAsk(sid, message, text) {
  const t = text.toLowerCase().trim();
  const posts = openPosts(sid, message);
  // Move one post: « put the LinkedIn post on Thursday at 6pm »
  const nets = networksNamedIn(t);
  if (nets.length === 1 && /\b(move|put|pin|reschedule)\b/.test(t) && dowIn(t).length) {
    const post = posts.find((p) => normalizeNetwork(networkOf(p)) === nets[0]);
    const h = hourIn(t);
    if (post && h != null) {
      const when = nextDow(message.strategy.startFrom, dowIn(t)[0]);
      when.setHours(h, 0, 0, 0);
      return {
        change: { type: "pin", postId: post.id, when: when.getTime() },
        said: `Done: the ${networkLabel(nets[0])} post goes out ${at(when.getTime())}.`,
      };
    }
  }
  // Skipped days: « skip weekends », « no Mondays », « include weekends »
  const unskip = UNSKIP_WORDS.test(t);
  if (/\bweekends?\b/.test(t) && (unskip || SKIP_WORDS.test(t)))
    return {
      change: { type: "skip", dows: [6, 0], on: !unskip },
      said: unskip ? "Weekends are back in." : "Okay, nothing on Saturdays or Sundays.",
    };
  if (dowIn(t).length && (unskip || SKIP_WORDS.test(t))) {
    const dows = dowIn(t);
    const names = listWords(WEEKDAYS.filter((w) => dows.includes(w.dow)).map((w) => `${w.long}s`));
    return {
      change: { type: "skip", dows, on: !unskip },
      said: unskip ? `${names} are back in.` : `Okay, nothing on ${names}.`,
    };
  }
  // Time of day: « in the mornings », « evenings only », « at the best time »
  const tod = (
    t.match(/\b(?:in the|only in the|every) (morning|afternoon|evening)s?\b|\b(morning|afternoon|evening)s\b/) || []
  )
    .slice(1)
    .find(Boolean);
  if (tod) return { change: { type: "tod", id: tod }, said: `Okay, every post goes out in the ${tod}.` };
  if (/\b(at|use) (the |their |each network's )?best times?\b/.test(t))
    return { change: { type: "tod", id: null }, said: "Okay, each post at its network's best time." };
  // Rhythm: the modal's own words only
  const cadence = [
    [/\bevery weekday\b/, "weekdays"],
    [/\b(3|three) times a week\b/, "thrice"],
    [/\b(twice|2 times|two times) a week\b/, "twice"],
    [/\bevery other day\b/, "alternate"],
    [/\bonce a week\b/, "once"],
  ].find(([re]) => re.test(t));
  if (cadence && posts.length > 1) {
    const c = CADENCES.find((x) => x.id === cadence[1]);
    return { change: { type: "cadence", id: c.id }, said: `Okay: ${c.label.toLowerCase()}.` };
  }
  // Start: « start Monday », « starting next week »
  const start = t.match(
    /\bstart(?:ing)? (?:on |from )?(tomorrow|next week|(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday))\b/,
  );
  if (start) {
    const ts =
      start[1] === "tomorrow"
        ? startOfDay(Date.now() + DAY_MS).getTime()
        : nextDow(Date.now() + DAY_MS, start[1] === "next week" ? 1 : DAY_NAMES.indexOf(start[1])).getTime();
    return { change: { type: "start", ts }, said: `Okay, starting ${formatDayLabel(ts)}.` };
  }
  // The exits: a verb on « them », never a word in passing
  if (new RegExp(`\\b(publish|post) ${THEM} (right )?now\\b|^publish now[.!]?$`).test(t)) return { action: "publish" };
  if (new RegExp(`\\b(save|keep) ${THEM} as drafts?\\b`).test(t)) return { action: "draft" };
  if (new RegExp(`\\b(send|assign|give) ${THEM}\\b.*\\b(review|approval|to [a-zà-ÿ]+)\\b`).test(t)) {
    const plain = t.normalize("NFD").replace(/\p{Diacritic}/gu, "");
    const reviewer = [...MEMBERS, ...EXTERNAL_REVIEWERS].find((m) =>
      new RegExp(`\\bto ${fold(m.name.split(" ")[0])}\\b`).test(plain),
    );
    return { action: "assign", reviewerId: reviewer?.id || null };
  }
  if (
    /^(ok(ay)?|yes|yep|sure|go( ahead)?|looks good|perfect|great|do it)[.!]*$/.test(t) ||
    new RegExp(`^(let's |please )?schedule ${THEM}( now)?[.!]*$`).test(t)
  )
    return { action: "schedule" };
  return null;
}

// « schedule them » with no turn open: the turn, for the chat's ready drafts
// (never new drafts: the write asks would take it otherwise).
const COLD_SCHEDULE = new RegExp(`^(let's |please |can you )?schedule ${THEM}( now)?[.!?]*$`);

function coldSchedule(sessionId, text) {
  if (!COLD_SCHEDULE.test(text.trim().toLowerCase())) return false;
  const open = getPosts(sessionId).filter((p) => p.status !== "scheduled" && !publishingOf(p.id));
  if (!open.length) return false;
  postUserTurn(sessionId, text);
  const ready = open.filter(isPostValid);
  if (ready.length)
    proposeScheduling(
      sessionId,
      ready.map((p) => p.id),
    );
  else postAssistantMessage(sessionId, "None of these posts can go out yet. Open one to see what it needs.");
  return true;
}

export function routeScheduleAsk(sessionId, text) {
  const message = openTurn(sessionId);
  if (!message || !openPosts(sessionId, message).length) return coldSchedule(sessionId, text);
  const ask = readAsk(sessionId, message, text);
  if (!ask) return false;
  postUserTurn(sessionId, text);
  if (ask.action) {
    const ids = openPosts(sessionId, message).map((p) => p.id);
    if (exit(sessionId, message, ask.action, ids, ask) === false)
      postAssistantMessage(sessionId, "Some of these posts need a fix first: I marked them in the plan.");
    return true;
  }
  if (!change(sessionId, message, ask.change)) {
    postAssistantMessage(
      sessionId,
      ask.change.type === "pin"
        ? "That time has passed: pick a later one."
        : "I can't skip every day of the week: keep at least one.",
    );
    return true;
  }
  postAssistantMessage(sessionId, ask.said);
  return true;
}

// ── Gestures (delegated; nothing outside `[data-cfp-schedule-*]`) ──────────
function refocus(selector) {
  requestAnimationFrame(() => document.querySelector(selector)?.focus());
}

function ctx(el) {
  const sid = activeSessionId();
  const id = el.closest("[data-cfp-schedule-turn]")?.dataset.cfpScheduleTurn;
  const message = id && turnOf(sid, id);
  return message ? { sid, message } : null;
}

let suppressClick = false;

document.addEventListener("click", (event) => {
  const t = event.target;
  const view = t.closest("[data-cfp-schedule-view]");
  // Publishing opens on the week the first post went to: where it was placed.
  // Publishing is the Calendar (APub's, or without the agents under this FS).
  // Undated (saved as draft, in review): APub's Drafts; without APub there is
  // no link (the post stays in this chat).
  if (view) {
    const week = view.dataset.cfpScheduleView;
    return navigate(week ? `/calendar?view=week&date=${week}` : "/drafts");
  }
  const undo = t.closest("[data-cfp-schedule-undo]");
  if (undo) {
    const sid = activeSessionId();
    const message = turnOf(sid, undo.dataset.cfpScheduleUndo);
    if (!message || message.status !== "done" || message.action === "publish") return;
    undoScheduleFromThread(sid, message.result);
    updateChatFirstTurn(sid, message.id, { status: "undone" });
    return;
  }
  const el = t.closest(
    "[data-cfp-schedule-cell],[data-cfp-schedule-week],[data-cfp-schedule-day],[data-cfp-schedule-select],[data-cfp-schedule-reset],[data-cfp-schedule-adjust],[data-cfp-schedule-cadence],[data-cfp-schedule-preset],[data-cfp-schedule-go],[data-cfp-schedule-menu]",
  );
  const c = el && ctx(el);
  if (!c) return;
  const { sid, message } = c;
  const d = el.dataset;
  if (d.cfpScheduleCell) {
    if (suppressClick) return void (suppressClick = false);
    if (el.getAttribute("aria-disabled") === "true") return;
    // A pin of another draft: select it. Anywhere else: move the selected draft here.
    const posts = openPosts(sid, message);
    const selected = (posts.find((p) => p.id === message.selected) || posts[0])?.id;
    const pinsHere = el.querySelectorAll("i").length && d.cfpSchedulePin;
    if (pinsHere && el.classList.contains("is-selected")) return; // already here
    if (pinsHere && d.cfpSchedulePin !== selected) change(sid, message, { type: "select", postId: d.cfpSchedulePin });
    else if (selected) change(sid, message, { type: "pin", postId: selected, when: Number(d.cfpScheduleCell) });
    refocus(`[data-cfp-schedule-turn="${message.id}"] [data-r="${d.r}"][data-c="${d.c}"]`);
  } else if (d.cfpScheduleWeek) {
    if (el.disabled) return;
    change(sid, message, { type: "week", monday: Number(d.cfpScheduleWeek) });
  } else if (d.cfpScheduleDay) {
    const dow = Number(d.cfpScheduleDay);
    change(sid, message, { type: "skip", dows: [dow], on: !message.strategy.skip.includes(dow) });
    refocus(`[data-cfp-schedule-turn="${message.id}"] [data-cfp-schedule-day="${dow}"]`);
  } else if (d.cfpScheduleSelect) {
    change(sid, message, { type: "select", postId: d.cfpScheduleSelect });
    refocus(`[data-cfp-schedule-turn="${message.id}"] [data-cfp-schedule-select="${d.cfpScheduleSelect}"]`);
  } else if (d.cfpScheduleReset) {
    change(sid, message, { type: "unpin", postId: d.cfpScheduleReset });
  } else if (d.cfpScheduleAdjust !== undefined) {
    updateChatFirstTurn(sid, message.id, { adjust: !message.adjust, menu: null });
    refocus(`[data-cfp-schedule-turn="${message.id}"] [data-cfp-schedule-adjust]`);
  } else if (d.cfpScheduleCadence) {
    change(sid, message, { type: "cadence", id: d.cfpScheduleCadence });
  } else if (d.cfpSchedulePreset) {
    const pb = playbookOf(sid);
    if (!pb) return;
    if (d.cfpSchedulePreset === "restore") change(sid, message, { type: "rhythm", preset: getPreset(pb.id) });
    else if (canEdit(pb)) {
      const { cadence, timeOfDay, skip } = message.strategy;
      savePreset(pb.id, { cadence, timeOfDay, skip }); // ⚠️ the second writer, after the schedule modal
      updateChatFirstTurn(sid, message.id, {});
    }
  } else if (d.cfpScheduleMenu) {
    updateChatFirstTurn(sid, message.id, { menu: message.menu === d.cfpScheduleMenu ? null : d.cfpScheduleMenu });
    if (message.menu) refocus(`[data-cfp-schedule-turn="${message.id}"] .cfp-schedule__menu .ap-action-dropdown-item`);
  } else if (d.cfpScheduleGo) {
    if (el.disabled) return;
    const ids = d.cfpScheduleOne ? [d.cfpScheduleOne] : openPosts(sid, message).map((p) => p.id);
    exit(sid, message, d.cfpScheduleGo, ids);
  }
});

document.addEventListener("change", (event) => {
  const el = event.target.closest("[data-cfp-schedule-tod],[data-cfp-schedule-skip],[data-cfp-schedule-start]");
  const c = el && ctx(el);
  if (!c) return;
  const { sid, message } = c;
  if (el.matches("[data-cfp-schedule-tod]")) {
    change(sid, message, { type: "tod", id: el.value || null });
    refocus(`[data-cfp-schedule-turn="${message.id}"] [data-cfp-schedule-tod][value="${el.value}"]`);
  } else if (el.matches("[data-cfp-schedule-skip]")) {
    const ok = change(sid, message, { type: "skip", dows: [Number(el.value)], on: el.checked });
    if (!ok) el.checked = false;
    refocus(`[data-cfp-schedule-turn="${message.id}"] [data-cfp-schedule-skip][value="${el.value}"]`);
  } else if (el.value) {
    const [y, m, d] = el.value.split("-").map(Number);
    const ts = new Date(y, m - 1, d).getTime();
    if (ts >= startOfDay(Date.now()).getTime()) change(sid, message, { type: "start", ts });
  }
});

// The grid moves with the arrows (one Tab stop); Escape closes an open menu.
document.addEventListener("keydown", (event) => {
  const cell = event.target.closest?.("[data-cfp-schedule-cell],[data-cfp-schedule-day]");
  if (cell) {
    const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[event.key];
    if (!step) return;
    const grid = cell.closest(".cfp-schedule__grid");
    const next = grid.querySelector(
      `[data-r="${Number(cell.dataset.r) + step[0]}"][data-c="${Number(cell.dataset.c) + step[1]}"]`,
    );
    if (!next) return;
    event.preventDefault();
    cell.tabIndex = -1;
    next.tabIndex = 0;
    next.focus();
    return;
  }
  const option = event.target.closest?.("[data-cfp-schedule-cadence]");
  if (option && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
    option.click();
    return;
  }
  if (event.key === "Escape") {
    const el = event.target.closest?.("[data-cfp-schedule-turn]");
    const c = el && ctx(el);
    if (c?.message.menu) {
      updateChatFirstTurn(c.sid, c.message.id, { menu: null });
      refocus(`[data-cfp-schedule-turn="${c.message.id}"] [data-cfp-schedule-menu="${c.message.menu}"]`);
    }
  }
});

// Drag a pin: pointer events, committed on pointerup only (a repaint mid-gesture
// would drop the DOM under the pointer). The listeners live for one gesture.
document.addEventListener("pointerdown", (event) => {
  const from = event.target.closest("[data-cfp-schedule-pin]");
  if (!from || event.button !== 0) return;
  const c = ctx(from);
  if (!c) return;
  const postId = from.dataset.cfpSchedulePin;
  const x0 = event.clientX;
  const y0 = event.clientY;
  let over = null;
  let moved = false;
  const cellAt = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-cfp-schedule-cell]");
  const move = (e) => {
    if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 4) return;
    moved = true;
    from.classList.add("is-dragging");
    const cell = cellAt(e);
    if (cell === over) return;
    over?.classList.remove("is-drop");
    over = cell && cell.closest(".cfp-schedule__grid") === from.closest(".cfp-schedule__grid") ? cell : null;
    over?.classList.add("is-drop");
  };
  const up = () => {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", up);
    document.removeEventListener("pointercancel", up);
    from.classList.remove("is-dragging");
    over?.classList.remove("is-drop");
    if (!moved) return;
    suppressClick = true;
    setTimeout(() => (suppressClick = false), 0);
    if (!over || over === from || over.getAttribute("aria-disabled") === "true") return;
    const { r, c: col } = over.dataset;
    change(c.sid, c.message, { type: "pin", postId, when: Number(over.dataset.cfpScheduleCell) });
    refocus(`[data-cfp-schedule-turn="${c.message.id}"] [data-r="${r}"][data-c="${col}"]`);
  };
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", up);
  document.addEventListener("pointercancel", up);
});
