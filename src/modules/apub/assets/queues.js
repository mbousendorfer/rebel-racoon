// APub — Queues (/library/queues · /library/queues/:id · ?view=timeslots),
// transcribed from prod (content/library/frontend/libs/library/queues:
// library-queue-container, -nav-top, -content-view, -content-view-detail,
// -content-view-detail-entry, -edit-modal, -color-picker, -timeslot-view,
// -edit-timeslot). The top bar (Content | Timeslots, the queue shown, Create a
// new queue, Add queued post); Content: one 362px column per queue, its header
// in the queue's colour (the name pill, the count, Paused, the queue's menu),
// its profiles, Add queued post, its posts in order; Timeslots: the week, a
// slot per weekday × time, added from an empty cell, edited from a slot.
// A queue = a name, a colour, profiles, timeslots, paused or not, where a new
// post lands (top or bottom) and « Skip an item if it has already been
// published in the » last N days. Its posts are posts of schedule-store with
// status "queued" and its queueId; each group takes the next free timeslot, in
// queue order, so the Calendar (which reads the store) shows them on their
// slots. Any change to the order or the timeslots re-slots them.

import { html, raw, plural, formatDayLabel, formatTimeOfDay, newId } from "../../../utils.js?v=3424";
import { getPosts, addToQueue, movePost, updatePost } from "../../../schedule-store.js?v=3424";
import { list, get, add, update, remove } from "../state/collections.js?v=3424";
import { agentOf } from "../agents/catalog.js?v=3424";
import { asPost } from "../agents/pages.js?v=3424";
import { memberName } from "../../../org.js?v=3424";
import {
  getConnectedProfiles,
  getConnectedProfileById,
  getAccountById,
  renderAvatar,
  renderProfileTag,
  networkLabel,
} from "../../../social-profiles.js?v=3424";
import { renderCompactBody } from "../../../components/post-preview.js?v=3424";
import { setHashQuery } from "../../../url-state.js?v=3424";
import { navigate } from "../../../router.js?v=3424";
import { dsSelect } from "../../../screens/clips/shared.js?v=3424";
import { open as confirm } from "../../../components/confirm-modal.js?v=3424";
import { openDialog, closeDialog } from "./dialog.js?v=3424";
import * as M from "../menu.js?v=3424";

const P = "assets";
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
// Prod's queue colours (queues.constant.ts COLORS): user data, so hex in JS, never tokens.
const COLORS = ["#6554C0", "#FFE91F", "#61A4E4", "#64C8BC", "#E81313", "#FBB500", "#FF6726", "#45B854"];
const COLOR_NAMES = ["Purple", "Yellow", "Blue", "Mint", "Red", "Amber", "Orange", "Green"];
// The colour names queues were saved with before.
const LEGACY = { purple: 0, yellow: 1, blue: 2, mint: 3, red: 4, orange: 6, green: 7, grey: 0 };
// Prod's « Skip an item if it has already been published in the: » options, in days.
const SKIP = [
  [1, "Previous day"],
  [2, "Previous 2 days"],
  [3, "Previous 3 days"],
  [4, "Previous 4 days"],
  [5, "Previous 5 days"],
  [6, "Previous 6 days"],
  [7, "Previous week"],
  [14, "Previous 2 weeks"],
  [31, "Previous month"],
];
const ROW = 57; // prod's half-hour row
let root = null;
let ctx = null;

// ── The slots ───────────────────────────────────────────────────────────────
// The next `count` timeslots after `from`, in time order. Monday = 0.
function nextSlots(queue, count, from = Date.now()) {
  const out = [];
  if (!queue.slots.length) return out;
  const start = new Date(from);
  for (let day = 0; out.length < count && day < 7 * 60; day++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + day);
    const times = queue.slots
      .filter((s) => s.dow === (d.getDay() + 6) % 7)
      .map((s) => s.time)
      .sort();
    for (const time of times) {
      const [h, m] = time.split(":").map(Number);
      const t = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime();
      if (t > from && out.length < count) out.push(t);
    }
  }
  return out;
}

// The queue's posts, one entry per group, in queue order (by date, undated last).
function groupsOf(queueId) {
  const groups = new Map();
  for (const p of getPosts({ queueId, status: "queued" })) groups.set(p.groupId, [...(groups.get(p.groupId) || []), p]);
  return [...groups.values()];
}

// Give each group, in `order`, the next free timeslot.
function reslot(queue, order = groupsOf(queue.id)) {
  const times = nextSlots(queue, order.length);
  order.forEach((posts, i) => posts.forEach((p) => p.when !== (times[i] ?? null) && movePost(p.id, times[i] ?? null)));
}

// ── The colour ──────────────────────────────────────────────────────────────
const hexOf = (c) => (/^#[0-9a-f]{6}$/i.test(c || "") ? c : COLORS[LEGACY[c] ?? 0]);
// The colour is a fill only, every text on it grey-100: prod's solid pill with white
// text fails 4.5:1 on five of its eight colours, and on green neither white nor
// grey-100 passes, so the pill is the colour's tint (apub-assets.css).
const tint = (c) => `--q: ${hexOf(c)}`;
const skipOf = (n) => SKIP.find(([d]) => d === n) || [n, `Previous ${n} days`];
const time12 = (t) => formatTimeOfDay(new Date(`2000-01-01T${t}`).getTime());

// ── Pieces ──────────────────────────────────────────────────────────────────
const current = () => (ctx.params.id ? get("queues", ctx.params.id) : null);
const shownQueues = () => (current() ? [current()] : list("queues"));

function accounts(q) {
  const rows = q.profileIds
    .map((id) => getAccountById(id))
    .filter(Boolean)
    .map(
      (a) =>
        html`<li class="apub-q__account">
          ${raw(renderAvatar({ photo: a.photo, initials: a.initials, network: a.platform, size: 24 }))}<span
            >${a.handle}</span
          >
        </li>`,
    );
  return rows.length
    ? html`<ul class="apub-q__accounts">
        ${rows}
      </ul>`
    : html`<p class="apub-q__noprofile">No profile</p>`;
}

function entry(posts, i, groups, q) {
  const p = posts[0];
  const by = p.origin?.kind === "agent" ? agentOf(p.origin.agent)?.name : memberName(p.createdBy);
  const others = posts.slice(1);
  const text = p.text?.trim() || "No text";
  return html`<li class="apub-q__entry" data-apub-assets-post="${p.id}">
    <button type="button" class="apub-q__open" aria-label="Open the post: ${text}"></button>
    <div class="apub-q__entry-head">
      <span class="apub-q__date"
        >${q.paused ? "Paused" : p.when ? `${formatDayLabel(p.when)}, ${formatTimeOfDay(p.when)}` : "No timeslot"}</span
      >
      ${raw(
        M.menu(P, `post:${p.id}`, `Action menu for the post ${text}`, [
          [`edit:${p.id}`, "Edit", "ap-icon-pen"],
          [`up:${p.groupId}`, "Move up", "ap-icon-arrow-up", { disabled: !i }],
          [`down:${p.groupId}`, "Move down", "ap-icon-arrow-down", { disabled: i === groups.length - 1 }],
          [`unqueue:${q.id}|${p.groupId}`, "Remove from queue", "ap-icon-trash"],
        ]),
      )}
    </div>
    ${raw(renderCompactBody(asPost(p)))}
    <p class="apub-q__by">Created by ${by || "Deleted user"}</p>
    ${others.length
      ? raw(
          html`<p class="apub-q__also">
            Also queued on
            ${others.map(
              (x) =>
                html`<span data-tooltip="${getAccountById(x.profileId)?.handle || networkLabel(x.network)}"
                  ><i class="ap-icon-${x.network}-official" aria-hidden="true"></i
                  ><span class="apub-sr">${networkLabel(x.network)}</span></span
                >`,
            )}
          </p>`,
        )
      : ""}
  </li>`;
}

// One queue: prod's 362px column.
function column(q) {
  const groups = groupsOf(q.id);
  return html`<section class="apub-q__col" style="${tint(q.color)}" aria-label="${q.name}">
    <header class="apub-q__head${q.paused ? " is-paused" : ""}">
      <div class="apub-q__title">
        <a class="apub-q__pill" href="#/library/queues/${q.id}" title="${q.name}">${q.name}</a>
        <span class="apub-q__count">${String(groups.length)}<span class="apub-sr"> posts</span></span>
        ${q.paused
          ? raw(
              html`<span class="apub-q__paused" data-tooltip="Its content will not be published until you resume it"
                ><i class="ap-icon-pause" aria-hidden="true"></i>Paused<span class="apub-sr"
                  >: its content will not be published until you resume it</span
                ></span
              >`,
            )
          : ""}
        ${raw(
          M.menu(P, `queue:${q.id}`, `Action menu for the queue ${q.name}`, [
            q.paused
              ? [`pause:${q.id}`, "Resume queue", "ap-icon-play"]
              : [`pause:${q.id}`, "Pause this queue", "ap-icon-pause"],
            [`edit-queue:${q.id}`, "Edit queue", "ap-icon-pen"],
            [`duplicate:${q.id}`, "Duplicate queue", "ap-icon-copy"],
            [`delqueue:${q.id}`, "Delete queue", "ap-icon-trash"],
            [`shuffle:${q.id}`, "Shuffle queue", "ap-icon-shuffle", { disabled: groups.length < 2 }],
          ]),
        )}
      </div>
      ${raw(accounts(q))}
    </header>
    <button type="button" class="ap-button stroked blue apub-q__add" data-apub-assets-act="addpost:${q.id}">
      <i class="ap-icon-plus" aria-hidden="true"></i><span>Add queued post</span>
    </button>
    ${q.slots.length
      ? ""
      : raw(
          html`<div class="apub-q__noslot">
            <p>You need to create timeslots for this queue, otherwise your content will never get published.</p>
            <a class="ap-button stroked blue" href="#/library/queues/${q.id}?view=timeslots">Add timeslots</a>
          </div>`,
        )}
    ${groups.length
      ? raw(
          html`<ol class="apub-q__posts">
            ${groups.map((g, i) => entry(g, i, groups, q))}
          </ol>`,
        )
      : ""}
  </section>`;
}

function contentView(queues) {
  return html`<div class="apub-q__cols">${queues.map(column)}</div>`;
}

// Prod's week: half-hour rows, a slot drawn as 15 minutes in its queue's colour.
function weekView(queues) {
  const hours = Array.from(
    { length: 48 },
    (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`,
  );
  return html`<div class="apub-q__week" data-apub-assets-week>
    <div class="apub-q__weekhead">
      <span class="apub-q__clock"><i class="ap-icon-clock" aria-hidden="true"></i></span>
      ${DAYS.map((d) => html`<span>${d.slice(0, 3)}</span>`)}
    </div>
    <div class="apub-q__weekbody">
      <div class="apub-q__hours" aria-hidden="true">
        ${hours.map((t, i) => html`<span>${i ? (i % 2 ? "" : time12(t)) : ""}</span>`)}
      </div>
      ${DAYS.map(
        (d, dow) =>
          html`<div class="apub-q__day" role="group" aria-label="${d}">
            ${hours.map(
              (t) =>
                html`<button
                  type="button"
                  class="apub-q__cell"
                  tabindex="-1"
                  data-apub-assets-act="newslot:${dow}|${t}"
                  aria-label="Add a timeslot on ${d} at ${time12(t)}"
                >
                  <i class="ap-icon-plus" aria-hidden="true"></i>
                </button>`,
            )}
            ${queues.flatMap((q) =>
              q.slots
                .filter((s) => s.dow === dow)
                .map((s) => {
                  const [h, m] = s.time.split(":").map(Number);
                  // Two queues on one time share the cell, side by side.
                  const same = queues.filter((x) => x.slots.some((y) => y.dow === dow && y.time === s.time));
                  const k = same.indexOf(q);
                  return html`<button
                    type="button"
                    class="apub-q__slot"
                    style="${tint(q.color)}; top: ${((h * 60 + m) / 30) * ROW}px; --n: ${same.length}; --k: ${k}"
                    data-apub-assets-act="editslot:${q.id}|${dow}|${s.time}"
                    aria-label="${q.name}, ${d} at ${time12(s.time)}"
                  >
                    <b>${q.name}</b><span>${time12(s.time).toLowerCase()}</span>
                  </button>`;
                }),
            )}
          </div>`,
      )}
    </div>
  </div>`;
}

function topBar(view, queues) {
  const q = current();
  const tab = (id, label) =>
    `<a class="ap-tabs-tab${view === id ? ' active" aria-current="page' : ""}" href="#/library/queues${q ? `/${q.id}` : ""}${id === "timeslots" ? "?view=timeslots" : ""}">${label}</a>`;
  return html`<div class="apub-q__bar">
    <nav class="ap-tabs apub-q__views" aria-label="View">
      <div class="ap-tabs-nav">${raw(tab("content", "Content") + tab("timeslots", "Timeslots"))}</div>
    </nav>
    ${list("queues").length
      ? raw(
          dsSelect({
            label: "Queue",
            valueHtml: html`${q?.name || "All queues"}`,
            options: [{ id: "", label: "All queues" }, ...list("queues").map((x) => ({ id: x.id, label: x.name }))],
            attr: "data-apub-assets-queuepick",
            current: q?.id || "",
          }),
        )
      : ""}
    <span class="apub-q__tools">
      <button
        type="button"
        class="ap-button ${q || (view === "timeslots" && queues.length) ? "stroked grey" : "primary blue"}"
        data-apub-assets-act="create"
      >
        <i class="ap-icon-plus" aria-hidden="true"></i><span>Create a new queue</span>
      </button>
      ${view === "timeslots" && queues.length
        ? raw(
            html`<button type="button" class="ap-button primary blue" data-apub-assets-act="newslot">
              <i class="ap-icon-plus" aria-hidden="true"></i><span>Add timeslot</span>
            </button>`,
          )
        : ""}
      ${q && view === "content"
        ? raw(
            html`<button type="button" class="ap-button primary blue" data-apub-assets-act="addpost:${q.id}">
              <i class="ap-icon-plus" aria-hidden="true"></i><span>Add queued post</span>
            </button>`,
          )
        : ""}
    </span>
  </div>`;
}

const emptyView = () =>
  html`<div class="apub-q__empty">
    <img src="./assets/illustrations/library/empty_folder.png" alt="" width="152" height="145" />
    <h2 class="ap-h1">No queues yet</h2>
    <p class="ap-subtitle">
      Queue up your evergreen content so it's automatically published at the predefined recurring timeslot.
    </p>
    <button type="button" class="ap-button primary blue" data-apub-assets-act="create">
      <i class="ap-icon-plus" aria-hidden="true"></i><span>Create a new queue</span>
    </button>
  </div>`;

export function render(target, c) {
  root = target;
  ctx = c;
  if (c.params.id && !get("queues", c.params.id)) return navigate("/library/queues");
  const view = c.query.get("view") === "timeslots" ? "timeslots" : "content";
  const queues = shownQueues();
  target.innerHTML = html`<div class="apub-q">
    ${raw(topBar(view, queues))}
    <div class="apub-q__content">
      ${raw(!queues.length ? emptyView() : view === "timeslots" ? weekView(queues) : contentView(queues))}
    </div>
  </div>`;
  // The week opens on the working day, as prod's (scrolled to about 7:30).
  const week = target.querySelector("[data-apub-assets-week] .apub-q__weekbody");
  if (week && !week.dataset.scrolled) week.scrollTop = 15 * ROW;
}

// ── Dialogs ─────────────────────────────────────────────────────────────────
// Prod's queue modal: name, colour, « Skip an item… », profiles, where a new post goes.
function queueDialog(q = null) {
  const profiles = getConnectedProfiles();
  const v = q || { name: "", color: COLORS[0], profileIds: [], position: "bottom", skipIfPublishedDays: 3 };
  const hex = hexOf(v.color);
  const custom = !COLORS.includes(hex);
  const skips = SKIP.some(([d]) => d === v.skipIfPublishedDays) ? SKIP : [...SKIP, skipOf(v.skipIfPublishedDays)];
  openDialog({
    title: q ? "Edit queue" : "Create a new queue",
    confirmLabel: q ? "Update" : "Create",
    cls: "apub-dialog--md",
    body: html`<label class="apub-dialog__field">
        <span class="apub-dialog__label">Queue name</span>
        <span class="ap-input-group apub-dialog__w256"
          ><input type="text" maxlength="30" value="${v.name}" data-q="name" placeholder="Name your queue"
        /></span>
      </label>
      <fieldset class="apub-dialog__field">
        <legend class="apub-dialog__label">Color</legend>
        <span class="apub-q__colors">
          ${COLORS.map(
            (c, i) =>
              html`<label class="apub-q__color" style="--q: ${c}" data-tooltip="${COLOR_NAMES[i]}"
                ><input type="radio" name="apubQColor" value="${c}" ${raw(c === hex ? "checked" : "")} /><span
                  class="apub-sr"
                  >${COLOR_NAMES[i]}</span
                ></label
              >`,
          )}
          <span class="apub-q__colorsep" aria-hidden="true"></span>
          <label
            class="apub-q__color is-custom"
            style="--q: ${custom ? hex : "transparent"}"
            data-tooltip="Add custom color"
            ><input type="radio" name="apubQColor" value="custom" ${raw(custom ? "checked" : "")} /><i
              class="ap-icon-plus"
              aria-hidden="true"
            ></i
            ><span class="apub-sr">Add custom color</span></label
          >
          <input type="color" value="${custom ? hex : "#6554c0"}" data-q="custom" aria-label="Custom color" />
        </span>
      </fieldset>
      <label class="apub-dialog__field">
        <span class="apub-dialog__label">Skip an item if it has already been published in the:</span>
        <select class="ap-native-select apub-dialog__w256" data-q="skip">
          ${skips.map(
            ([d, l]) => html`<option value="${d}" ${raw(d === v.skipIfPublishedDays ? "selected" : "")}>${l}</option>`,
          )}
        </select>
      </label>
      <fieldset class="apub-dialog__field apub-dialog__scroll">
        <legend class="apub-dialog__label">Social profiles</legend>
        ${profiles.length
          ? profiles.map(
              (a) =>
                html`<label class="apub-dialog__choice"
                  ><span class="ap-checkbox-container"
                    ><input
                      type="checkbox"
                      value="${a.id}"
                      data-q-profile
                      ${raw(v.profileIds.includes(a.id) ? "checked" : "")} /><i></i></span
                  >${raw(renderProfileTag(a))}</label
                >`,
            )
          : raw(html`<p class="apub-dialog__hint">No profile connected yet. The queue can wait for one.</p>`)}
      </fieldset>
      <fieldset class="apub-dialog__field">
        <legend class="apub-dialog__label">Set a default queue option</legend>
        ${[
          ["bottom", "Bottom", "Will add this post to the bottom of your queue to be published last."],
          ["top", "Top", "Will add this post to the top of your queue to be published next."],
        ].map(
          ([id, label, desc]) =>
            html`<label class="apub-q__option"
              ><span class="ap-radio-container"
                ><input type="radio" name="apubQPos" value="${id}" ${raw(id === v.position ? "checked" : "")} /></span
              ><span><b>${label}</b><span>${desc}</span></span></label
            >`,
        )}
      </fieldset>`,
    onMount(el) {
      // The custom chip opens the browser's colour picker; picking ticks it.
      el.querySelector(".apub-q__color.is-custom").addEventListener("click", () =>
        el.querySelector('[data-q="custom"]').click(),
      );
      el.querySelector('[data-q="custom"]').addEventListener("input", (e) => {
        const chip = el.querySelector(".apub-q__color.is-custom");
        chip.style.setProperty("--q", e.target.value);
        chip.querySelector("input").checked = true;
      });
    },
    onConfirm(el) {
      const name = el.querySelector('[data-q="name"]').value.trim();
      if (!name) return false;
      const picked = el.querySelector("input[name=apubQColor]:checked")?.value || COLORS[0];
      const fields = {
        name,
        color: picked === "custom" ? el.querySelector('[data-q="custom"]').value : picked,
        profileIds: [...el.querySelectorAll("[data-q-profile]:checked")].map((x) => x.value),
        position: el.querySelector("input[name=apubQPos]:checked")?.value || "bottom",
        skipIfPublishedDays: Number(el.querySelector('[data-q="skip"]').value) || 3,
      };
      if (q) update("queues", q.id, fields);
      else navigate(`/library/queues/${add("queues", { ...fields, paused: false, slots: [] }).id}?view=timeslots`);
    },
  });
}

// Prod's « New Timeslot »: the queue(s), the time, the days it repeats on.
function newSlotDialog(dow = 0, time = "09:00") {
  const queues = shownQueues();
  openDialog({
    title: "New Timeslot",
    confirmLabel: "Create",
    body: html`${queues.length > 1
        ? raw(
            html`<fieldset class="apub-dialog__field">
              <legend class="apub-dialog__label">Select your queue(s)</legend>
              ${queues.map(
                (q) =>
                  html`<label class="apub-dialog__choice"
                    ><span class="ap-checkbox-container"
                      ><input type="checkbox" value="${q.id}" data-slot-queue checked /><i></i></span
                    ><span class="apub-q__chip" style="${tint(q.color)}">${q.name}</span></label
                  >`,
              )}
            </fieldset>`,
          )
        : raw(html`<p class="apub-dialog__hint">Queue: <b>${queues[0].name}</b></p>`)}
      <label class="apub-dialog__field">
        <span class="apub-dialog__label">Time</span>
        <span class="ap-input-group apub-dialog__w256"
          ><input type="time" value="${time}" data-slot-time required
        /></span>
      </label>
      <fieldset class="apub-dialog__field">
        <legend class="apub-dialog__label">Repeat on</legend>
        <span class="apub-dialog__row">
          ${DAYS.map(
            (d, i) =>
              html`<label class="apub-dialog__choice"
                ><span class="ap-checkbox-container"
                  ><input type="checkbox" value="${i}" data-slot-day ${raw(i === dow ? "checked" : "")} /><i></i></span
                ><span>${d}</span></label
              >`,
          )}
        </span>
      </fieldset>`,
    onConfirm(el) {
      const t = el.querySelector("[data-slot-time]").value;
      const days = [...el.querySelectorAll("[data-slot-day]:checked")].map((x) => Number(x.value));
      const ids =
        queues.length > 1 ? [...el.querySelectorAll("[data-slot-queue]:checked")].map((x) => x.value) : [queues[0].id];
      if (!t || !days.length || !ids.length) return false;
      for (const id of ids) {
        const q = get("queues", id);
        const slots = [
          ...q.slots,
          ...days.filter((d) => !q.slots.some((s) => s.dow === d && s.time === t)).map((d) => ({ dow: d, time: t })),
        ];
        reslot(update("queues", id, { slots }));
      }
    },
  });
}

// Prod's « Edit Timeslot »: the time, Update; Delete removes this one slot.
function editSlotDialog(queueId, dow, time) {
  const q = get("queues", queueId);
  const drop = () =>
    reslot(update("queues", q.id, { slots: q.slots.filter((s) => !(s.dow === dow && s.time === time)) }));
  openDialog({
    title: "Edit Timeslot",
    confirmLabel: "Update",
    body: html`<p class="apub-dialog__hint">
        Selected queue: <span class="apub-q__chip" style="${tint(q.color)}">${q.name}</span> · ${DAYS[dow]}
      </p>
      <label class="apub-dialog__field">
        <span class="apub-dialog__label">Time</span>
        <span class="ap-input-group apub-dialog__w256"
          ><input type="time" value="${time}" data-slot-time required
        /></span>
      </label>
      <button type="button" class="ap-button ghost red apub-dialog__start" data-slot-delete>
        <i class="ap-icon-trash" aria-hidden="true"></i><span>Delete</span>
      </button>`,
    onMount(el) {
      el.querySelector("[data-slot-delete]").addEventListener("click", () => {
        drop();
        closeDialog();
      });
    },
    onConfirm(el) {
      const t = el.querySelector("[data-slot-time]").value;
      if (!t) return false;
      const slots = q.slots.filter((s) => !(s.dow === dow && s.time === time));
      if (!slots.some((s) => s.dow === dow && s.time === t)) slots.push({ dow, time: t });
      reslot(update("queues", q.id, { slots }));
    },
  });
}

// ── Gestures ────────────────────────────────────────────────────────────────
function openPost(id) {
  const qs = new URLSearchParams(ctx.query);
  qs.set("post", id);
  setHashQuery(ctx.path, qs);
}

function addPost(q) {
  const profileId = q.profileIds[0] || null;
  const network = getConnectedProfileById(profileId)?.platform || null;
  const id = newId("post");
  const groups = groupsOf(q.id);
  addToQueue({
    id,
    status: "queued",
    queueId: q.id,
    when: null,
    text: "",
    profileId,
    network,
    createdBy: "u-me",
    history: [{ at: Date.now(), kind: "created", by: "u-me" }],
  });
  const mine = getPosts({ queueId: q.id, groupId: id });
  reslot(q, q.position === "top" ? [mine, ...groups] : [...groups, mine]);
  openPost(id);
}

// Two neighbours trade their timeslots; the rest of the queue keeps its dates.
function swap(groupId, step) {
  const queueId = getPosts({ groupId })[0]?.queueId;
  const groups = groupsOf(queueId);
  const i = groups.findIndex((g) => g[0].groupId === groupId);
  const j = i + step;
  if (i < 0 || j < 0 || j >= groups.length) return;
  const [a, b] = [groups[i][0].when, groups[j][0].when];
  groups[i].forEach((p) => movePost(p.id, b));
  groups[j].forEach((p) => movePost(p.id, a));
}

const act = {
  create: () => queueDialog(),
  "edit-queue": (id) => queueDialog(get("queues", id)),
  // Pausing is undone by resuming: no confirm (the house's destructive pattern).
  pause: (id) => update("queues", id, { paused: !get("queues", id).paused }),
  duplicate(id) {
    const { id: _, ...q } = get("queues", id);
    add("queues", { ...q, name: `Copy of ${q.name}`.slice(0, 30), slots: [...q.slots] });
  },
  shuffle(id) {
    const q = get("queues", id);
    confirm({
      title: "Shuffle this queue?",
      body: "This queue will be shuffled. Its content will be ordered randomly.",
      confirmLabel: "Shuffle",
      onConfirm() {
        const order = groupsOf(id);
        for (let i = order.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [order[i], order[j]] = [order[j], order[i]];
        }
        reslot(q, order);
      },
    });
  },
  delqueue(id) {
    const q = get("queues", id);
    const posts = getPosts({ queueId: id, status: "queued" });
    confirm({
      title: `Delete the queue "${q.name}"?`,
      body: posts.length
        ? `${posts.length === 1 ? "Its post becomes a draft" : `Its ${posts.length} posts become drafts`}. The queue can't be brought back.`
        : "The queue can't be brought back.",
      confirmLabel: "Delete queue",
      danger: true,
      onConfirm() {
        for (const p of posts) updatePost(p.id, { status: "draft", queueId: null, when: null });
        remove("queues", id);
        if (ctx.params.id === id) navigate("/library/queues");
      },
    });
  },
  addpost: (id) => addPost(get("queues", id)),
  edit: openPost,
  up: (g) => swap(g, -1),
  down: (g) => swap(g, 1),
  unqueue(arg) {
    const [queueId, groupId] = arg.split("|");
    for (const p of getPosts({ queueId, groupId })) updatePost(p.id, { status: "draft", queueId: null, when: null });
    reslot(get("queues", queueId));
  },
  newslot(arg) {
    const [dow, time] = (arg || "0|09:00").split("|");
    newSlotDialog(Number(dow), time);
  },
  editslot(arg) {
    const [queueId, dow, time] = arg.split("|");
    editSlotDialog(queueId, Number(dow), time);
  },
};

export function onClick(e) {
  if (!root) return;
  if (M.menuClick(e, root, P)) return;
  const a = e.target.closest("[data-apub-assets-act]");
  if (a) {
    if (a.disabled) return;
    const [name, arg] = a.dataset.apubAssetsAct.split(/:(.*)/s);
    return act[name]?.(arg);
  }
  const pick = e.target.closest("[data-apub-assets-queuepick]");
  if (pick) {
    pick.closest("details")?.removeAttribute("open");
    const view = ctx.query.get("view") === "timeslots" ? "?view=timeslots" : "";
    return navigate(
      `/library/queues${pick.dataset.apubAssetsQueuepick ? `/${pick.dataset.apubAssetsQueuepick}` : ""}${view}`,
    );
  }
  // The whole post opens it, as a Calendar card does; its menu sits above.
  const post = e.target.closest("[data-apub-assets-post]");
  if (post && !e.target.closest(".apub-menu, a")) openPost(post.dataset.apubAssetsPost);
}

export const onKeydown = (e) => M.menuKeydown(e, root);
