// APub — Queues (/library/queues · /library/queues/:id?view=timeslots). A queue
// = a name, a colour, profiles, timeslots (a weekday × a time), paused or not,
// where a new post lands (top or bottom) and « Skip an item if it has already
// been published in the last N days ». Its posts are posts of schedule-store
// with status "queued" and its queueId; each group takes the next free
// timeslot, in queue order, so the Calendar (which reads the store) shows them
// on their slots. Any change to the order or the timeslots re-slots them.

import { html, raw, plural, formatDayLabel, formatTimeOfDay, newId } from "../../../utils.js?v=3311";
import { getPosts, addToQueue, movePost, updatePost } from "../../../schedule-store.js?v=3311";
import { list, get, add, update, remove } from "../state/collections.js?v=3311";
import { agentOf } from "../agents/catalog.js?v=3311";
import {
  getConnectedProfiles,
  getConnectedProfileById,
  getAccountById,
  renderProfileTag,
} from "../../../social-profiles.js?v=3311";
import { setHashQuery } from "../../../url-state.js?v=3311";
import { navigate } from "../../../router.js?v=3311";
import { renderEmptyState } from "../../../components/empty-state.js?v=3311";
import { open as confirm } from "../../../components/confirm-modal.js?v=3311";
import { openDialog } from "./dialog.js?v=3311";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
// The DS colours a queue can wear (prod offers a palette plus a custom one).
const COLORS = ["blue", "green", "orange", "purple", "red", "yellow", "grey"];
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

// ── Pages ───────────────────────────────────────────────────────────────────
const dot = (color) => raw(html`<span class="apub-queue__dot apub-queue__dot--${color}" aria-hidden="true"></span>`);
const profilesOf = (q) =>
  q.profileIds
    .map((id) => getAccountById(id))
    .filter(Boolean)
    .map((a) => renderProfileTag(a))
    .join("") || "No profile";

function listPage() {
  const queues = list("queues");
  // Create queue sits on the tabs' row, as the Library's tools do (apub-assets.css).
  const head = html`<span class="apub-assets__tools">
      <button type="button" class="ap-button primary blue" data-apub-assets-act="create">
        <i class="ap-icon-plus" aria-hidden="true"></i><span>Create queue</span>
      </button>
    </span>
    <div class="apub-assets__head">
      <p class="apub-assets__hint">A queue publishes its posts, in order, on its own timeslots.</p>
    </div>`;
  if (!queues.length)
    return (
      head +
      renderEmptyState({
        icon: "ap-icon-numbered-list",
        title: "No queues yet",
        body: "Create a queue to publish evergreen posts on a steady rhythm.",
        wrapperClass: "apub-empty",
        level: 2,
      })
    );
  return html`${raw(head)}
    <table class="ap-table outer-border header-background clickable-rows apub-assets__table">
      <thead>
        <tr>
          <th scope="col">Queue</th>
          <th scope="col">Profiles</th>
          <th scope="col">Timeslots</th>
          <th scope="col">Posts in the queue</th>
          <th scope="col">Next post</th>
          <th scope="col">Status</th>
        </tr>
      </thead>
      <tbody>
        ${queues.map((q) => {
          const groups = groupsOf(q.id);
          const next = groups[0]?.[0]?.when;
          return html`<tr data-apub-assets-queue="${q.id}">
            <td><a class="apub-queue__name" href="#/library/queues/${q.id}">${dot(q.color)}${q.name}</a></td>
            <td><span class="apub-queue__profiles">${raw(profilesOf(q))}</span></td>
            <td>${plural(q.slots.length, "timeslot")} a week</td>
            <td class="apub-assets__num">${groups.length}</td>
            <td>${q.paused ? "On hold" : next ? `${formatDayLabel(next)}, ${formatTimeOfDay(next)}` : "–"}</td>
            <td>
              ${raw(
                q.paused
                  ? `<span class="ap-status orange">Paused</span>`
                  : `<span class="ap-status green">Active</span>`,
              )}
            </td>
          </tr>`;
        })}
      </tbody>
    </table>`;
}

function contentView(q) {
  const groups = groupsOf(q.id);
  if (!groups.length)
    return renderEmptyState({
      icon: "ap-icon-numbered-list",
      title: "This queue is empty",
      body: q.slots.length
        ? "Add a post: it takes the next free timeslot."
        : "Add timeslots first, then posts: each one takes the next free timeslot.",
      actionHtml: `<button type="button" class="ap-button primary blue" data-apub-assets-act="addpost">Add queued post</button>`,
      wrapperClass: "apub-empty",
      level: 2,
    });
  return html`<table class="ap-table outer-border header-background clickable-rows apub-assets__table">
    <thead>
      <tr>
        <th scope="col" class="apub-assets__num">Order</th>
        <th scope="col">Goes out</th>
        <th scope="col">Profile</th>
        <th scope="col">Post</th>
        <th scope="col"><span class="apub-sr">Actions</span></th>
      </tr>
    </thead>
    <tbody>
      ${groups.map((posts, i) => {
        const p = posts[0];
        const by = p.origin?.kind === "agent" ? agentOf(p.origin.agent)?.name : null;
        return html`<tr data-apub-assets-post="${p.id}">
          <td class="apub-assets__num">${i + 1}</td>
          <td>${p.when ? `${formatDayLabel(p.when)}, ${formatTimeOfDay(p.when)}` : "No timeslot"}</td>
          <td>
            <span class="apub-queue__profiles"
              >${raw(
                posts.map((x) => renderProfileTag(getAccountById(x.profileId), { network: x.network })).join(""),
              )}</span
            >
          </td>
          <td>
            <span class="apub-queue__text">${p.text?.trim() || "No text"}</span>
            ${by ? raw(html`<span class="apub-queue__by">Added by ${by}</span>`) : ""}
          </td>
          <td class="apub-assets__rowactions">
            <span class="apub-assets__actions">
              <button
                type="button"
                class="ap-icon-button transparent grey"
                data-apub-assets-act="up:${p.groupId}"
                aria-label="Move up"
                data-tooltip="Move up"
                ${raw(i ? "" : "disabled")}
              >
                <i class="ap-icon-chevron-up" aria-hidden="true"></i>
              </button>
              <button
                type="button"
                class="ap-icon-button transparent grey"
                data-apub-assets-act="down:${p.groupId}"
                aria-label="Move down"
                data-tooltip="Move down"
                ${raw(i < groups.length - 1 ? "" : "disabled")}
              >
                <i class="ap-icon-chevron-down" aria-hidden="true"></i>
              </button>
              <button type="button" class="ap-button ghost grey" data-apub-assets-act="unqueue:${p.groupId}">
                Remove from queue
              </button>
            </span>
          </td>
        </tr>`;
      })}
    </tbody>
  </table>`;
}

function timeslotsView(q) {
  const times = [...new Set(q.slots.map((s) => s.time))].sort();
  const on = (dow, time) => q.slots.some((s) => s.dow === dow && s.time === time);
  return html`<div class="apub-assets__head">
      <p class="apub-assets__hint">Tick a day to publish at that time. ${plural(q.slots.length, "timeslot")} a week.</p>
      <button type="button" class="ap-button stroked grey" data-apub-assets-act="addslot">
        <i class="ap-icon-plus" aria-hidden="true"></i><span>Add timeslot</span>
      </button>
    </div>
    ${times.length
      ? raw(
          html`<table class="ap-table outer-border header-background apub-assets__table apub-queue__slots">
            <thead>
              <tr>
                <th scope="col">Time</th>
                ${DAYS.map((d) => html`<th scope="col">${d.slice(0, 3)}</th>`)}
                <th scope="col"><span class="apub-sr">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              ${times.map(
                (time) =>
                  html`<tr>
                    <th scope="row">${formatTimeOfDay(new Date(`2000-01-01T${time}`).getTime())}</th>
                    ${DAYS.map(
                      (d, dow) =>
                        html`<td>
                          <label class="ap-checkbox-container"
                            ><input
                              type="checkbox"
                              data-apub-assets-slot="${dow}|${time}"
                              ${raw(on(dow, time) ? "checked" : "")}
                              aria-label="${d} at ${time}" /><i></i
                          ></label>
                        </td>`,
                    )}
                    <td class="apub-assets__rowactions">
                      <button
                        type="button"
                        class="ap-icon-button transparent grey"
                        data-apub-assets-act="droptime:${time}"
                        aria-label="Remove ${time} on every day"
                        data-tooltip="Remove this time"
                      >
                        <i class="ap-icon-trash" aria-hidden="true"></i>
                      </button>
                    </td>
                  </tr>`,
              )}
            </tbody>
          </table>`,
        )
      : raw(
          renderEmptyState({
            icon: "ap-icon-clock",
            title: "No timeslots yet",
            body: "Nothing in this queue goes out until it has one.",
            wrapperClass: "apub-empty",
            level: 2,
          }),
        )}`;
}

function queuePage(q, view) {
  const tab = (id, label) =>
    `<a class="ap-tabs-tab${view === id ? ' active" aria-current="page' : ""}" href="#/library/queues/${q.id}${id === "content" ? "" : "?view=timeslots"}">${label}</a>`;
  return html`<nav class="apub-assets__crumbs" aria-label="Queue">
      <a href="#/library/queues">Queues</a><i class="ap-icon-chevron-right" aria-hidden="true"></i
      ><span aria-current="page">${q.name}</span>
    </nav>
    <div class="apub-assets__head">
      <h2 class="apub-queue__title">${dot(q.color)}${q.name}</h2>
      ${raw(q.paused ? `<span class="ap-status orange">Paused</span>` : "")}
      <span class="apub-queue__profiles">${raw(profilesOf(q))}</span>
      <span class="apub-assets__tools">
        <button type="button" class="ap-button stroked grey" data-apub-assets-act="pause">
          <i class="${q.paused ? "ap-icon-play" : "ap-icon-pause"}" aria-hidden="true"></i
          ><span>${q.paused ? "Resume" : "Pause"}</span>
        </button>
        <button type="button" class="ap-button stroked grey" data-apub-assets-act="edit">
          <i class="ap-icon-pen" aria-hidden="true"></i><span>Edit queue</span>
        </button>
        <button
          type="button"
          class="ap-icon-button transparent grey"
          data-apub-assets-act="delqueue"
          aria-label="Delete the queue"
          data-tooltip="Delete the queue"
        >
          <i class="ap-icon-trash" aria-hidden="true"></i>
        </button>
        <button type="button" class="ap-button primary blue" data-apub-assets-act="addpost">
          <i class="ap-icon-plus" aria-hidden="true"></i><span>Add queued post</span>
        </button>
      </span>
    </div>
    ${q.paused
      ? raw(
          html`<div class="ap-infobox info" role="status">
            <i class="ap-icon-pause" aria-hidden="true"></i>
            <div class="ap-infobox-content">
              <div class="ap-infobox-texts">
                <span class="ap-infobox-message"
                  >This queue is paused: nothing in it goes out until you resume it.</span
                >
              </div>
            </div>
          </div>`,
        )
      : ""}
    <div class="ap-tabs">
      <div class="ap-tabs-nav">${raw(tab("content", "Content") + tab("timeslots", "Timeslots"))}</div>
    </div>
    ${raw(view === "timeslots" ? timeslotsView(q) : contentView(q))}`;
}

export function render(target, c) {
  root = target;
  ctx = c;
  const q = c.params.id && get("queues", c.params.id);
  if (c.params.id && !q) return navigate("/library/queues");
  target.innerHTML = q ? queuePage(q, c.query.get("view") === "timeslots" ? "timeslots" : "content") : listPage();
}

// ── Gestures ────────────────────────────────────────────────────────────────
const current = () => get("queues", ctx.params.id);

function queueDialog(q = null) {
  const profiles = getConnectedProfiles();
  const v = q || {
    name: "",
    color: "blue",
    profileIds: [],
    paused: false,
    position: "bottom",
    skipIfPublishedDays: 30,
  };
  openDialog({
    title: q ? `Edit the queue "${q.name}"` : "Create queue",
    confirmLabel: q ? "Save" : "Create queue",
    body: html`<label class="apub-dialog__field">
        <span class="apub-dialog__label">Name</span>
        <span class="ap-input-group"
          ><input type="text" value="${v.name}" data-q="name" placeholder="Queue name"
        /></span>
      </label>
      <fieldset class="apub-dialog__field">
        <legend class="apub-dialog__label">Colour</legend>
        <span class="apub-dialog__row">
          ${COLORS.map(
            (c) =>
              html`<label class="apub-dialog__choice"
                ><span class="ap-radio-container"
                  ><input type="radio" name="apubQColor" value="${c}" ${raw(c === v.color ? "checked" : "")} /></span
                >${dot(c)}<span>${c[0].toUpperCase() + c.slice(1)}</span></label
              >`,
          )}
        </span>
      </fieldset>
      <fieldset class="apub-dialog__field apub-dialog__scroll">
        <legend class="apub-dialog__label">Profiles</legend>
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
        <legend class="apub-dialog__label">A new post goes</legend>
        <span class="apub-dialog__row">
          ${[
            ["bottom", "At the bottom of the queue"],
            ["top", "At the top of the queue"],
          ].map(
            ([id, label]) =>
              html`<label class="apub-dialog__choice"
                ><span class="ap-radio-container"
                  ><input type="radio" name="apubQPos" value="${id}" ${raw(id === v.position ? "checked" : "")} /></span
                ><span>${label}</span></label
              >`,
          )}
        </span>
      </fieldset>
      <label class="apub-dialog__field">
        <span class="apub-dialog__label">Skip an item if it has already been published in the last</span>
        <span class="ap-input-group apub-dialog__num"
          ><input type="number" min="0" max="365" value="${v.skipIfPublishedDays}" data-q="skip" /><span
            >days</span
          ></span
        >
      </label>
      <label class="ap-toggle-container">
        <input type="checkbox" data-q="paused" ${raw(v.paused ? "checked" : "")} /><i></i><span>Paused</span>
      </label>`,
    onConfirm(el) {
      const name = el.querySelector('[data-q="name"]').value.trim();
      if (!name) return false;
      const fields = {
        name,
        color: el.querySelector("input[name=apubQColor]:checked")?.value || "blue",
        profileIds: [...el.querySelectorAll("[data-q-profile]:checked")].map((x) => x.value),
        position: el.querySelector("input[name=apubQPos]:checked")?.value || "bottom",
        skipIfPublishedDays: Math.max(0, Number(el.querySelector('[data-q="skip"]').value) || 0),
        paused: el.querySelector('[data-q="paused"]').checked,
      };
      if (q) update("queues", q.id, fields);
      else navigate(`/library/queues/${add("queues", { ...fields, slots: [] }).id}?view=timeslots`);
    },
  });
}

function addSlotDialog(q) {
  openDialog({
    title: "Add timeslot",
    confirmLabel: "Add timeslot",
    body: html`<label class="apub-dialog__field">
        <span class="apub-dialog__label">Time</span>
        <span class="ap-input-group"><input type="time" value="09:00" data-slot-time required /></span>
      </label>
      <fieldset class="apub-dialog__field">
        <legend class="apub-dialog__label">Repeat on</legend>
        <span class="apub-dialog__row">
          ${DAYS.map(
            (d, dow) =>
              html`<label class="apub-dialog__choice"
                ><span class="ap-checkbox-container"
                  ><input type="checkbox" value="${dow}" data-slot-day ${raw(dow < 5 ? "checked" : "")} /><i></i></span
                ><span>${d}</span></label
              >`,
          )}
        </span>
      </fieldset>`,
    onConfirm(el) {
      const time = el.querySelector("[data-slot-time]").value;
      const days = [...el.querySelectorAll("[data-slot-day]:checked")].map((x) => Number(x.value));
      if (!time || !days.length) return false;
      const slots = [
        ...q.slots,
        ...days.filter((dow) => !q.slots.some((s) => s.dow === dow && s.time === time)).map((dow) => ({ dow, time })),
      ];
      reslot(update("queues", q.id, { slots }));
    },
  });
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
  const qs = new URLSearchParams(ctx.query);
  qs.set("post", id);
  setHashQuery(ctx.path, qs);
}

// Two neighbours trade their timeslots; the rest of the queue keeps its dates.
function swap(groupId, step) {
  const groups = groupsOf(current().id);
  const i = groups.findIndex((g) => g[0].groupId === groupId);
  const j = i + step;
  if (i < 0 || j < 0 || j >= groups.length) return;
  const [a, b] = [groups[i][0].when, groups[j][0].when];
  groups[i].forEach((p) => movePost(p.id, b));
  groups[j].forEach((p) => movePost(p.id, a));
}

const act = {
  create: () => queueDialog(),
  edit: () => queueDialog(current()),
  pause: () => update("queues", current().id, { paused: !current().paused }),
  addslot: () => addSlotDialog(current()),
  addpost: () => addPost(current()),
  up: (g) => swap(g, -1),
  down: (g) => swap(g, 1),
  unqueue(groupId) {
    const q = current();
    for (const p of getPosts({ queueId: q.id, groupId }))
      updatePost(p.id, { status: "draft", queueId: null, when: null });
    reslot(q);
  },
  droptime(time) {
    const q = current();
    reslot(update("queues", q.id, { slots: q.slots.filter((s) => s.time !== time) }));
  },
  delqueue() {
    const q = current();
    const posts = getPosts({ queueId: q.id, status: "queued" });
    confirm({
      title: `Delete the queue "${q.name}"?`,
      body: posts.length
        ? `${posts.length === 1 ? "Its post becomes a draft" : `Its ${posts.length} posts become drafts`}. The queue can't be brought back.`
        : "The queue can't be brought back.",
      confirmLabel: "Delete queue",
      danger: true,
      onConfirm() {
        for (const p of posts) updatePost(p.id, { status: "draft", queueId: null, when: null });
        remove("queues", q.id);
        navigate("/library/queues");
      },
    });
  },
};

export function onClick(e) {
  if (!root) return;
  const a = e.target.closest("[data-apub-assets-act]");
  if (a) {
    const [name, arg] = a.dataset.apubAssetsAct.split(/:(.*)/s);
    return act[name]?.(arg);
  }
  const row = e.target.closest("[data-apub-assets-queue]");
  if (row && !e.target.closest("a")) return navigate(`/library/queues/${row.dataset.apubAssetsQueue}`);
  const post = e.target.closest("[data-apub-assets-post]");
  if (post && !e.target.closest("button, a")) {
    const qs = new URLSearchParams(ctx.query);
    qs.set("post", post.dataset.apubAssetsPost);
    setHashQuery(ctx.path, qs);
  }
}

export function onChange(e) {
  const t = e.target;
  if (!t.matches("[data-apub-assets-slot]")) return;
  const q = current();
  const [dow, time] = t.dataset.apubAssetsSlot.split("|");
  const slot = { dow: Number(dow), time };
  const slots = t.checked ? [...q.slots, slot] : q.slots.filter((s) => !(s.dow === slot.dow && s.time === slot.time));
  reslot(update("queues", q.id, { slots }));
}
