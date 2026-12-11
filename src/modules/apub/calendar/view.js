// APub Calendar — the page: the toolbar, the filter bar, the List's bulk bar and
// the four views (List · Week · Month · Grid). Pure: reads model.js, returns HTML.
// Every control carries a data-apub-cal-* attribute that index.js handles.
//
// The agents' marks carry exactly the hooks of ../hooks.js, and only the mark
// itself does (screen.js hands any click inside a hook to the agents, so a hook
// on a whole post card would swallow its own Open, menu and checkbox):
//   ghost       data-apub-proposal="<id>" (+ data-apub-plan="<planId>" for a post of
//               the week's plan): the whole ghost, in Week, Month, List and Grid.
//   move        data-apub-moved="<proposal id>" data-apub-from="<epoch ms>": the
//               « Moved by Guardian from 12pm · Undo » line inside the moved post;
//               Undo is data-apub-hook="undo".
//   window      data-apub-window="<post id>" data-apub-until="<epoch ms>": the
//               « Goes out at 6:30pm unless you stop it » line inside the post;
//               Stop opens a menu of reasons, each data-apub-hook="stop" + data-reason.
//   now         data-apub-now="<epoch ms>": the Now line, in Week and in List (a
//               marker, not handed to the agents).
// Beside them, not a hook: « On hold » on a post that won't go out at its time,
// and the brakes (Pause all, the critical alert) said once above the view.

import { html, raw, plural } from "../../../utils.js?v=3311";
import { getConnectedProfiles, getAccountById, renderAvatar, networkLabel } from "../../../social-profiles.js?v=3311";
import { memberName } from "../../../org.js?v=3311";
import { renderEmptyState } from "../../../components/empty-state.js?v=3311";
import { notesBetween } from "../state/collections.js?v=3311";
import { agentOf } from "../agents/catalog.js?v=3311";
import { HOOKS } from "../hooks.js?v=3311";
import { STOP_REASONS } from "../agents/actions.js?v=3311";
import { brakes, agentAvatar } from "../agents/pages.js?v=3311";
import * as D from "./dates.js?v=3311";
import {
  ui,
  VIEWS,
  FILTERS,
  STATUS_LABEL,
  statusKey,
  period,
  bounds,
  postsFor,
  gridPosts,
  ghostsIn,
  ghostText,
  ghostNetwork,
  movesByPost,
  movedFrom,
  windowsByPost,
  holdReason,
  activeFilterCount,
  hasFilters,
  profileOn,
  assignedToMe,
} from "./model.js?v=3311";

export const NOTE_COLORS = ["yellow", "purple", "pink", "red", "blue", "green", "orange", "mint", "cyan", "grey"];
const STATUS_TONE = {
  scheduled: "grey",
  queued: "grey",
  pending: "grey",
  published: "green",
  unapproved: "orange",
  failed: "red",
  rejected: "red",
  draft: "grey",
};
// A repaint replaces the markup: the focused control is found again by its
// data-apub-cal-* hook (name and value), so the keyboard keeps its place.
export function keepFocus(root, paint) {
  const a = document.activeElement;
  const attr = root.contains(a) && [...a.attributes].find((x) => x.name.startsWith("data-apub-cal-"));
  const caret = attr && a.selectionStart;
  paint();
  if (!attr) return;
  const sel = attr.value ? `[${attr.name}="${CSS.escape(attr.value)}"]` : `[${attr.name}]`;
  const next = root.querySelector(sel);
  if (!next) return;
  next.focus({ preventScroll: true });
  if (typeof caret === "number") next.setSelectionRange?.(caret, caret);
}

export const BULK_MAX = 200;

const attrs = (pairs) =>
  raw(
    Object.entries(pairs)
      .filter(([, v]) => v != null && v !== false)
      .map(([k, v]) => html`${raw(k)}="${v}"`)
      .join(" "),
  );

export const status = (p) =>
  html`<span class="ap-status ${STATUS_TONE[statusKey(p)]}">${STATUS_LABEL[statusKey(p)]}</span>`;

// A post keeps the account it was written for, connected or not (getAccountById):
// never the brand's « NS » initials on a grey disc.
export function avatar(profileId, network, size = 24) {
  const prof = getAccountById(profileId);
  return renderAvatar({ photo: prof?.photo, initials: prof?.initials, network, size });
}
export const profileName = (id, network) => getAccountById(id)?.handle || networkLabel(network);

// On a card, as in prod, the routine states (Published, Scheduled, Queued) carry no
// chip: the Now line and the muted text of what went out say it, and the card's
// Open button names it. The states that ask for you keep the DS chip, so they
// stand out of the column. List and Grid show every state.
const QUIET = new Set(["published", "scheduled", "queued"]);
// In a Month cell the exception says itself with an icon too, never by its border alone.
const STATE_ICON = { failed: "ap-icon-error", unapproved: "ap-icon-clock", rejected: "ap-icon-warning" };

const MEDIA_ICON = { image: "ap-icon-image", video: "ap-icon-video", document: "ap-icon-file" };
export function mediaChip(media) {
  if (!media?.length) return "";
  const first = media[0];
  const icon = media.length > 1 && first.kind === "image" ? "ap-icon-multiple-images" : MEDIA_ICON[first.kind];
  const name = media.length > 1 ? `${first.name} + ${media.length - 1}` : first.name;
  return html`<span class="apub-cal-media"><i class="${icon}" aria-hidden="true"></i><span>${name}</span></span>`;
}

// The labels, and « Boosted » on paid content (prod's card tag).
const labels = (p) =>
  p.labels?.length || p.paid
    ? html`<span class="apub-cal-labels"
        >${p.paid
          ? raw(
              `<span class="ap-tag menthol mini"><i class="ap-icon-dollar-sign" aria-hidden="true"></i><span>Boosted</span></span>`,
            )
          : ""}${(p.labels || []).map((l) => html`<span class="ap-tag grey mini"><span>${l}</span></span>`)}</span
      >`
    : "";

// ── Popovers: a <details> whose open state lives in ui.pop (a repaint would
// otherwise close it); the summary's click toggles it (index.js). ───────────
export function pop(id, summary, body, { cls = "", sumCls = "", label = null } = {}) {
  return html`<details class="apub-cal-pop ${cls}" ${raw(ui.pop === id ? "open" : "")}>
    <summary
      class="${sumCls}"
      data-apub-cal-pop="${id}"
      ${raw(label ? html`aria-label="${label}" title="${label}"` : "")}
    >
      ${raw(summary)}
    </summary>
    ${raw(body)}
  </details>`;
}
export const menu = (items, cls = "") =>
  html`<div class="ap-action-dropdown apub-cal-menu ${cls}" role="menu">
    ${items.map((it) =>
      it === "-"
        ? html`<div class="ap-action-dropdown-divider"></div>`
        : html`<button
            type="button"
            class="ap-action-dropdown-item"
            role="menuitem"
            ${attrs(it.attrs)}
            ${raw(it.disabled ? "disabled" : "")}
          >
            ${it.icon ? raw(`<i class="${it.icon}" aria-hidden="true"></i>`) : ""}<span
              class="ap-action-dropdown-item-label"
              >${it.label}</span
            >
          </button>`,
    )}
  </div>`;
export const check = (attr, value, label, on) =>
  html`<label class="ap-select-option ap-checkbox-container">
    <input type="checkbox" value="${value}" ${attrs({ [attr]: value })} ${raw(on ? "checked" : "")} />
    <i aria-hidden="true"></i><span class="ap-select-option-text">${label}</span>
  </label>`;
export function select(id, inline, value, options, { multi = false } = {}) {
  return pop(
    id,
    html`${inline ? raw(html`<span class="ap-select-inline-label">${inline}</span>`) : ""}
      <span class="ap-select-value">${value}</span>
      <i class="ap-icon-chevron-down ap-select-arrow" aria-hidden="true"></i>`,
    html`<div class="ap-select-dropdown" role="${multi ? "group" : "listbox"}" aria-label="${inline || id}">
      <div class="ap-select-options">${raw(options)}</div>
    </div>`,
    { cls: "ap-select apub-cal-select", sumCls: "ap-select-trigger" },
  );
}

// ── Toolbar ───────────────────────────────────────────────────────────────
function toolbar(q, days) {
  const unit = { week: "week", month: "month", list: "month" }[q.view];
  const label =
    q.view === "week"
      ? D.periodLabel(days[0], days.at(-1))
      : q.view === "grid"
        ? "Instagram grid"
        : D.monthLabel(q.date);
  const tabs = html`<div class="ap-tabs apub-cal-tabs">
    <div class="ap-tabs-nav" role="tablist" aria-label="Calendar view">
      ${VIEWS.map(
        ([id, name]) =>
          html`<button
            type="button"
            class="ap-tabs-tab${raw(q.view === id ? " active" : "")}"
            role="tab"
            aria-selected="${q.view === id}"
            data-apub-cal-view="${id}"
          >
            ${name}
          </button>`,
      )}
    </div>
  </div>`;
  const d = ui.display;
  const display = pop(
    "display",
    `<i class="ap-icon-cog"></i>`,
    html`<div class="ap-action-dropdown apub-cal-menu apub-cal-display">
      ${[
        ["compact", "Compact", q.view === "list" && !d.preview],
        ["preview", "Preview", q.view === "list" && d.preview],
      ].map(([k, l, on]) =>
        q.view === "list"
          ? html`<label class="ap-radio-container apub-cal-display__row"
              ><input
                type="radio"
                name="apub-cal-density"
                ${attrs({ "data-apub-cal-display": k })}
                ${raw(on ? "checked" : "")}
              /><i></i><span>${l}</span></label
            >`
          : "",
      )}
      ${[
        ["group", "Group posts", q.view === "list"],
        ["notes", "Show calendar notes", q.view !== "grid"],
        ["weekends", "Show weekends", q.view === "week" || q.view === "month"],
      ].map(([k, l, shown]) =>
        shown
          ? html`<label class="ap-toggle-container apub-cal-display__row"
              ><input type="checkbox" ${attrs({ "data-apub-cal-display": k })} ${raw(d[k] ? "checked" : "")} /><i></i
              ><span>${l}</span></label
            >`
          : "",
      )}
    </div>`,
    { sumCls: "ap-icon-button stroked", label: "Display options" },
  );
  const create = html`<div class="apub-cal-create">
    <div class="ap-split-button primary blue">
      <button type="button" data-apub-cal-create>
        <i class="ap-icon-plus" aria-hidden="true"></i><span>Create post</span>
      </button>
      <button
        type="button"
        class="${ui.pop === "create" ? "open" : ""}"
        aria-label="More ways to create"
        aria-haspopup="menu"
        aria-expanded="${String(ui.pop === "create")}"
        data-apub-cal-pop="create"
      >
        <i class="ap-icon-chevron-down" aria-hidden="true"></i>
      </button>
    </div>
    ${ui.pop === "create"
      ? raw(menu([{ label: "Create note", icon: "ap-icon-note", attrs: { "data-apub-cal-note-new": q.date } }]))
      : ""}
  </div>`;
  const more = pop(
    "more",
    `<i class="ap-icon-more"></i>`,
    menu([{ label: "Export Calendar", icon: "ap-icon-download", attrs: { "data-apub-cal-export": "" } }], "is-right"),
    { sumCls: "ap-icon-button stroked", label: "More actions" },
  );
  return html`<div class="apub-cal__bar">
    <div class="apub-cal__period">
      ${q.view === "grid"
        ? ""
        : raw(
            html`<button type="button" class="ap-button stroked grey" data-apub-cal-nav="today">Today</button>
              <button
                type="button"
                class="ap-icon-button stroked"
                aria-label="Previous ${unit}"
                data-apub-cal-nav="prev"
              >
                <i class="ap-icon-chevron-left"></i>
              </button>
              <button type="button" class="ap-icon-button stroked" aria-label="Next ${unit}" data-apub-cal-nav="next">
                <i class="ap-icon-chevron-right"></i>
              </button>`,
          )}
      <label class="apub-cal__range">
        <span class="apub-cal__range-label">${label}</span>
        ${q.view === "grid"
          ? ""
          : raw(
              html`<span class="ap-input-group apub-cal__range-input"
                ><input type="date" aria-label="Go to a date" value="${q.date}" data-apub-cal-date
              /></span>`,
            )}
      </label>
    </div>
    ${raw(tabs)}
    <div class="apub-cal__tools">${raw(display)} ${raw(create)} ${raw(more)}</div>
  </div>`;
}

function tzSelect() {
  return select(
    "tz",
    "Timezone",
    D.tzLabel(),
    D.TIMEZONES.map(
      ([id, name]) =>
        html`<button
          type="button"
          class="ap-select-option${raw(D.getTz() === id ? " selected" : "")}"
          role="option"
          aria-selected="${D.getTz() === id}"
          data-apub-cal-tz="${id}"
        >
          <span class="ap-select-option-text">${name}</span>
        </button>`,
    ).join(""),
  );
}

function filterBar(q) {
  const profiles = getConnectedProfiles();
  const picked = profiles.filter((p) => profileOn(q, p.id));
  const profileValue = !q.profiles
    ? "All profiles"
    : picked.length === 0
      ? "No profile"
      : picked.length === 1
        ? picked[0].handle
        : `${picked.length} profiles`;
  const views = select(
    "views",
    "Saved views",
    ui.savedViews.find((v) => v.id === ui.savedId)?.name || "None",
    [
      ...ui.savedViews.map(
        (v) =>
          html`<button
            type="button"
            class="ap-select-option${raw(ui.savedId === v.id ? " selected" : "")}"
            role="option"
            aria-selected="${ui.savedId === v.id}"
            data-apub-cal-saved="${v.id}"
          >
            <span class="ap-select-option-text">${v.name}</span>
          </button>`,
      ),
      html`<div class="ap-select-divider"></div>`,
      html`<button type="button" class="ap-select-option" data-apub-cal-save-view>
        <i class="ap-icon-plus ap-select-option-icon" aria-hidden="true"></i
        ><span class="ap-select-option-text">Save this view</span>
      </button>`,
    ].join(""),
  );
  const prof = select(
    "profiles",
    "Profiles",
    profileValue,
    [
      check("data-apub-cal-profiles-all", "all", "All profiles", !q.profiles || picked.length === profiles.length),
      html`<div class="ap-select-divider"></div>`,
      ...profiles.map((p) =>
        check("data-apub-cal-profile", p.id, `${p.handle} · ${networkLabel(p.platform)}`, profileOn(q, p.id)),
      ),
    ].join(""),
    { multi: true },
  );
  const n = activeFilterCount(q);
  const mine = assignedToMe();
  const mineOn = q.filters.assignee.length === 1 && q.filters.assignee[0] === "u-me";
  return html`<div class="apub-cal__filterbar">
      ${raw(views)} ${raw(prof)}
      <div class="ap-input-group apub-cal__search">
        <i class="ap-icon-search"></i>
        <input
          type="search"
          placeholder="Search post content"
          aria-label="Search post content"
          value="${ui.search}"
          data-apub-cal-search
        />
      </div>
      <button type="button" class="ap-filter-chip" aria-pressed="${mineOn}" data-apub-cal-mine>
        Assigned to me (${mine})
      </button>
      <button
        type="button"
        class="ap-button stroked grey"
        aria-expanded="${String(!!ui.filtersOpen)}"
        data-apub-cal-filters
      >
        <i class="ap-icon-filter"></i><span>Filters${n ? ` (${n})` : ""}</span>
      </button>
      <span class="apub-cal__tz">${raw(tzSelect())}</span>
    </div>
    ${ui.filtersOpen ? raw(filterRow(q)) : ""}`;
}

function filterRow(q) {
  return html`<div class="apub-cal__filterrow" role="group" aria-label="Filters">
    ${FILTERS.map((f) => {
      const on = q.filters[f.key];
      const opts = f.options();
      const value = !on.length
        ? f.all
        : on.length === 1
          ? opts.find(([id]) => id === on[0])?.[1] || on[0]
          : `${on.length} selected`;
      return select(
        `f-${f.key}`,
        f.label,
        value,
        opts.map(([id, name]) => check(`data-apub-cal-filter`, `${f.key}:${id}`, name, on.includes(id))).join(""),
        { multi: true },
      );
    })}
    ${hasFilters(q)
      ? raw(html`<button type="button" class="ap-button ghost grey" data-apub-cal-clear>Clear all filters</button>`)
      : ""}
  </div>`;
}

// ── A post on the calendar ────────────────────────────────────────────────
// A <div> with a stretched Open button, so the marks inside it (Undo, Stop) stay
// their own buttons. A published or publishing post doesn't drag.
export function postCard(p, { moves, windows, compact = false } = {}) {
  const move = moves?.get(p.id);
  const win = windows?.get(p.id);
  const drag = p.status !== "published" && p.status !== "pending";
  const head = html`<span class="apub-cal-post__head">
    ${raw(avatar(p.profileId, p.network, compact ? 16 : 24))}
    <span class="apub-cal-post__time">${p.when == null ? "No date" : D.clock(p.when)}</span>
    ${compact && STATE_ICON[statusKey(p)]
      ? raw(`<i class="${STATE_ICON[statusKey(p)]} apub-cal-post__state" aria-hidden="true"></i>`)
      : ""}
  </span>`;
  return html`<div
    class="apub-cal-post is-${statusKey(p)}${raw(compact ? " is-compact" : "")}"
    ${attrs({ "data-apub-cal-post": p.id, draggable: drag ? "true" : "false" })}
  >
    <button
      type="button"
      class="apub-cal-post__open"
      data-apub-cal-open="${p.id}"
      aria-label="${STATUS_LABEL[statusKey(p)]} post on ${profileName(p.profileId, p.network)}${p.when
        ? `, ${D.clock(p.when)}`
        : ""}: ${p.text}"
    ></button>
    ${raw(head)}
    ${compact || QUIET.has(statusKey(p)) ? "" : raw(`<span class="apub-cal-post__status">${status(p)}</span>`)}
    <span class="apub-cal-post__text">${p.text}</span>
    ${compact ? "" : raw(mediaChip(p.media) + labels(p))}
    ${!compact && p.status === "unapproved"
      ? raw(
          html`<span class="apub-cal-post__line"
            >${p.approvalRejected ? "Changes requested" : "Waiting for"}
            ${p.assigneeIds?.length ? memberName(p.assigneeIds[0]) : "approval"}</span
          >`,
        )
      : ""}
    ${!compact && p.failure
      ? raw(
          html`<span class="apub-cal-post__line is-error"
            ><i class="ap-icon-error" aria-hidden="true"></i>${p.failure.message}</span
          >`,
        )
      : ""}
    ${raw(marks(p, move, win))}
  </div>`;
}

// The agents' marks on a post, in a card and in a List row: moved (Undo), in the
// send window (Stop, with its reason), on hold (Pause all, the alert, a paused queue).
function marks(p, move, win) {
  const from = move && movedFrom(move);
  const hold = holdReason(p);
  return [
    move &&
      html`<span class="apub-cal-mark" ${attrs({ [HOOKS.moved]: move.id, "data-apub-from": from ?? "" })}>
        ${raw(agentAvatar(move.agent, 16))}
        <span>Moved by ${agentOf(move.agent)?.name}${from ? ` from ${D.clock(from)}` : ""}</span>
        <button type="button" class="ap-link small standalone" ${attrs({ [HOOKS.gesture]: "undo" })}>Undo</button>
      </span>`,
    win &&
      html`<span class="apub-cal-mark is-window" ${attrs({ [HOOKS.window]: p.id, "data-apub-until": p.when })}>
        <i class="ap-icon-clock" aria-hidden="true"></i>
        <span>Goes out at ${D.clock(p.when)} unless you stop it</span>
        ${raw(
          pop(
            `stop:${p.id}`,
            "Stop",
            menu(
              STOP_REASONS.map((r) => ({
                label: `Stop: ${r.toLowerCase()}`,
                attrs: { [HOOKS.gesture]: "stop", "data-reason": r },
              })),
              "is-right",
            ),
            { cls: "apub-cal-mark__stop", sumCls: "ap-link small standalone" },
          ),
        )}
      </span>`,
    hold &&
      html`<span class="apub-cal-mark is-hold">
        <i class="ap-icon-pause" aria-hidden="true"></i><span>On hold: ${hold}</span>
      </span>`,
  ]
    .filter(Boolean)
    .join("");
}

// A proposal on its slot: the whole ghost is the hook (the agents open it).
export function ghostCard(x, { compact = false } = {}) {
  const by = agentOf(x.agent)?.name;
  const what = x.planId ? "To approve · the week's plan" : x.post ? `Proposed by ${by}` : `${by} suggests this time`;
  return html`<button
    type="button"
    class="apub-cal-ghost${raw(compact ? " is-compact" : "")}"
    ${attrs({
      [HOOKS.proposal]: x.id,
      [HOOKS.plan]: x.planId || null,
    })}
  >
    <span class="apub-cal-post__head">
      ${raw(avatar(x.slot.profileId, ghostNetwork(x), compact ? 16 : 24))}
      <span class="apub-cal-post__time">${D.clock(x.slot.when)}</span>
    </span>
    ${compact ? "" : raw(html`<span class="apub-cal-ghost__by">${raw(agentAvatar(x.agent, 16))}${what}</span>`)}
    <span class="apub-cal-post__text">${ghostText(x)}</span>
  </button>`;
}

const nowLine = (now) =>
  html`<div class="apub-cal-now" ${attrs({ [HOOKS.now]: now })}><span>Now ${D.clock(now)}</span></div>`;

// The items of a day, by time; the Now line among them on today.
function dayItems(key, posts, ghosts, now, opts) {
  const items = [
    ...posts.filter((p) => D.keyOf(p.when) === key).map((p) => [p.when, postCard(p, opts)]),
    ...ghosts.filter((x) => D.keyOf(x.slot.when) === key).map((x) => [x.slot.when, ghostCard(x, opts)]),
  ];
  if (key === D.keyOf(now) && opts.nowLine) items.push([now, nowLine(now)]);
  return items.sort((a, b) => a[0] - b[0]).map(([, h]) => h);
}

const NOTE_LIMIT = 2;
function dayNotes(key, notes) {
  if (!ui.display.notes) return "";
  const from = D.whenOf(key);
  const to = D.whenOf(D.addDays(key, 1));
  return notes
    .filter((n) => n.start < to && n.end >= from)
    .slice(0, NOTE_LIMIT)
    .map(
      (n) =>
        html`<button type="button" class="apub-cal-note is-${n.color}" data-apub-cal-note="${n.id}" title="${n.body}">
          <span class="apub-cal-note__dot" aria-hidden="true"></span><span>${n.title}</span>
        </button>`,
    )
    .join("");
}

function dayHead(key, { long = false } = {}) {
  const today = key === D.todayKey();
  return html`<div class="apub-cal-day__head">
    <button
      type="button"
      class="apub-cal-day__date${raw(today ? " is-today" : "")}"
      data-apub-cal-day-open="${key}"
      aria-label="Open ${D.dayLong(key)}"
    >
      ${long ? raw(html`<span>${D.dayName(key)}</span>`) : ""}<b>${D.dayNum(key)}</b>
    </button>
    <span class="apub-cal-day__actions">
      <button
        type="button"
        class="ap-icon-button"
        aria-label="Add note on ${D.dayShort(key)}"
        title="Add note"
        data-apub-cal-note-new="${key}"
      >
        <i class="ap-icon-note"></i>
      </button>
      <button
        type="button"
        class="ap-icon-button"
        aria-label="Schedule on ${D.dayShort(key)}"
        title="Schedule"
        data-apub-cal-schedule="${key}"
      >
        <i class="ap-icon-calendar--plus"></i>
      </button>
    </span>
  </div>`;
}

// ── The views ─────────────────────────────────────────────────────────────
function week(q, days, ctx) {
  return html`<div class="apub-cal-week" style="--apub-cal-cols: ${days.length}">
    ${days.map(
      (key) =>
        html`<section
          class="apub-cal-day${raw(key === D.todayKey() ? " is-today" : "")}"
          data-apub-cal-day="${key}"
          aria-label="${D.dayLong(key)}"
        >
          ${raw(dayHead(key, { long: true }))}
          <div class="apub-cal-day__notes">${raw(dayNotes(key, ctx.notes))}</div>
          <div class="apub-cal-day__items">
            ${dayItems(key, ctx.posts, ctx.ghosts, ctx.now, { ...ctx, nowLine: true })}
          </div>
        </section>`,
    )}
  </div>`;
}

const MONTH_ITEMS = 3;
function month(q, days, ctx) {
  const inMonth = q.date.slice(0, 7);
  const cols = ui.display.weekends ? 7 : 5;
  return html`<div class="apub-cal-month" style="--apub-cal-cols: ${cols}">
    ${days.slice(0, cols).map((k) => html`<div class="apub-cal-month__dow" aria-hidden="true">${D.dayName(k)}</div>`)}
    ${days.map((key) => {
      const items = dayItems(key, ctx.posts, ctx.ghosts, ctx.now, { ...ctx, compact: true });
      return html`<section
        class="apub-cal-day apub-cal-month__cell${raw(key.slice(0, 7) !== inMonth ? " is-out" : "")}${raw(
          key === D.todayKey() ? " is-today" : "",
        )}"
        data-apub-cal-day="${key}"
        aria-label="${D.dayLong(key)}"
      >
        ${raw(dayHead(key))}
        <div class="apub-cal-day__notes">${raw(dayNotes(key, ctx.notes))}</div>
        <div class="apub-cal-day__items">${items.slice(0, MONTH_ITEMS)}</div>
        ${items.length > MONTH_ITEMS
          ? raw(
              html`<button
                type="button"
                class="ap-link small standalone apub-cal-month__more"
                data-apub-cal-day-open="${key}"
              >
                ${items.length - MONTH_ITEMS} more
              </button>`,
            )
          : ""}
      </section>`;
    })}
  </div>`;
}

// The List: grouped by day (Today; No date for the drafts), a Now row, one row
// per post — or per group of posts under Group posts.
function listView(q, ctx) {
  const now = ctx.now;
  const today = D.todayKey();
  let rows = ctx.posts;
  if (ui.display.group) {
    const seen = new Set();
    rows = rows.filter((p) => !seen.has(p.groupId) && seen.add(p.groupId));
  }
  const byDay = new Map();
  const put = (key, item) => byDay.set(key, [...(byDay.get(key) || []), item]);
  for (const p of rows) put(p.when == null ? "none" : D.keyOf(p.when), [p.when ?? Infinity, "post", p]);
  for (const x of ctx.ghosts) put(D.keyOf(x.slot.when), [x.slot.when, "ghost", x]);
  if (ctx.days.includes(today) && byDay.has(today)) put(today, [now, "now"]);
  const keys = [...byDay.keys()].sort((a, b) => (a === "none" ? 1 : b === "none" ? -1 : a < b ? -1 : 1));
  const selectable = rows.slice(0, BULK_MAX);
  const allOn = selectable.length > 0 && selectable.every((p) => ui.selected.has(p.id));
  const preview = ui.display.preview;
  return html`<table class="ap-table apub-cal-list${raw(preview ? "" : " is-compact")}">
    <thead>
      <tr>
        <th class="apub-cal-list__check">
          <label class="ap-checkbox-container" aria-label="Select all ${selectable.length} posts"
            ><input type="checkbox" data-apub-cal-select-all ${raw(allOn ? "checked" : "")} /><i></i
          ></label>
        </th>
        <th>When</th>
        <th>Post</th>
        <th>Labels</th>
        <th>Status</th>
        <th aria-label="Actions"></th>
      </tr>
    </thead>
    ${keys.map(
      (key) =>
        html`<tbody>
          <tr class="apub-cal-list__day">
            <th colspan="6" scope="rowgroup">
              ${key === "none" ? "No date" : key === today ? `Today · ${D.dayShort(key)}` : D.dayLong(key)}
            </th>
          </tr>
          ${byDay
            .get(key)
            .sort((a, b) => a[0] - b[0])
            .map(([, kind, item]) =>
              kind === "now"
                ? html`<tr class="apub-cal-list__now">
                    <td colspan="6">${raw(nowLine(now))}</td>
                  </tr>`
                : kind === "ghost"
                  ? html`<tr class="apub-cal-list__ghost">
                      <td></td>
                      <td colspan="5">${raw(ghostCard(item))}</td>
                    </tr>`
                  : listRow(item, ctx, preview),
            )}
        </tbody>`,
    )}
  </table>`;
}

function listRow(p, ctx, preview) {
  const group = ui.display.group ? ctx.groups.get(p.groupId) || [p] : [p];
  const move = ctx.moves.get(p.id);
  const win = ctx.windows.get(p.id);
  const rowMenu = [
    {
      label: "Publish now",
      icon: "ap-icon-arrow-right",
      attrs: { "data-apub-cal-act": "publish", "data-id": p.id },
      disabled: p.status === "published" || p.status === "pending",
    },
    { label: "Duplicate post", icon: "ap-icon-copy", attrs: { "data-apub-cal-act": "duplicate", "data-id": p.id } },
    ...(ctx.groups.get(p.groupId)?.length > 1
      ? [
          {
            label: "Duplicate group of posts",
            icon: "ap-icon-copy",
            attrs: { "data-apub-cal-act": "duplicate-group", "data-id": p.id },
          },
        ]
      : []),
    "-",
    { label: "Delete this post", icon: "ap-icon-trash", attrs: { "data-apub-cal-act": "delete", "data-id": p.id } },
    ...(ctx.groups.get(p.groupId)?.length > 1
      ? [
          {
            label: "Delete the group of posts",
            icon: "ap-icon-trash",
            attrs: { "data-apub-cal-act": "delete-group", "data-id": p.id },
          },
        ]
      : []),
  ];
  return html`<tr
    class="apub-cal-list__row${raw(ui.selected.has(p.id) ? " is-selected" : "")}"
    ${attrs({ "data-apub-cal-post": p.id, draggable: "false" })}
  >
    <td class="apub-cal-list__check">
      <label class="ap-checkbox-container" aria-label="Select this post"
        ><input type="checkbox" data-apub-cal-select="${p.id}" ${raw(ui.selected.has(p.id) ? "checked" : "")} /><i></i
      ></label>
    </td>
    <td class="apub-cal-list__when">${p.when == null ? "No date" : D.clock(p.when)}</td>
    <td>
      <div class="apub-cal-list__what">
        <span class="apub-cal-list__who">
          ${group.length > 1
            ? raw(
                html`<span class="ap-avatar-group">${group.map((g) => avatar(g.profileId, g.network))}</span
                  ><span>${plural(group.length, "profile")}</span>`,
              )
            : raw(html`${raw(avatar(p.profileId, p.network))}<span>${profileName(p.profileId, p.network)}</span>`)}
        </span>
        <button type="button" class="apub-cal-list__text" data-apub-cal-open="${p.id}">${p.text}</button>
        ${preview ? raw(mediaChip(p.media)) : ""} ${raw(marks(p, move, win))}
      </div>
    </td>
    <td>${raw(labels(p))}</td>
    <td>${raw(status(p))}</td>
    <td class="apub-cal-list__menu">
      ${raw(
        pop(`row:${p.id}`, `<i class="ap-icon-more"></i>`, menu(rowMenu, "is-right"), {
          sumCls: "ap-icon-button",
          label: "Post actions",
        }),
      )}
    </td>
  </tr>`;
}

function bulkBar(q, ctx) {
  const n = ui.selected.size;
  if (!n || q.view !== "list") return "";
  const total = Math.min(ctx.posts.length, BULK_MAX);
  const usedLabels = [
    ...new Set(
      FILTERS.find((f) => f.key === "label")
        .options()
        .slice(1)
        .map(([id]) => id),
    ),
  ];
  return html`<div class="apub-cal-bulk" role="toolbar" aria-label="Bulk actions">
    <span class="apub-cal-bulk__count">${plural(n, "post")} selected</span>
    ${n < total
      ? raw(
          html`<button type="button" class="ap-link standalone" data-apub-cal-select-all-period>
            Select all ${total}
          </button>`,
        )
      : ""}
    <button type="button" class="ap-button stroked grey" data-apub-cal-bulk="approve">
      Approve the groups of posts
    </button>
    ${raw(
      pop(
        "bulk-label",
        `<span>Label the groups of posts</span><i class="ap-icon-chevron-down"></i>`,
        menu(usedLabels.map((l) => ({ label: l, icon: "ap-icon-tag", attrs: { "data-apub-cal-bulk": `label:${l}` } }))),
        { sumCls: "ap-button stroked grey" },
      ),
    )}
    <button type="button" class="ap-button stroked grey" data-apub-cal-bulk="send">
      Send the groups of posts for approval
    </button>
    ${raw(
      pop(
        "bulk-more",
        `<i class="ap-icon-more"></i>`,
        menu([
          {
            label: "Delete the groups of posts",
            icon: "ap-icon-trash",
            attrs: { "data-apub-cal-bulk": "delete-groups" },
          },
          { label: "Delete selected posts", icon: "ap-icon-trash", attrs: { "data-apub-cal-bulk": "delete-posts" } },
        ]),
        { sumCls: "ap-icon-button stroked", label: "More bulk actions" },
      ),
    )}
    <button type="button" class="ap-button ghost grey" data-apub-cal-bulk="clear">Clear selection</button>
  </div>`;
}

// The Grid: the Instagram feed as it will look, newest first, in a card headed by
// the profile it previews. The seed's media carry no picture, so a tile reads as
// its post: the media it holds, the first lines of the text, its state and date.
function grid(q, ctx) {
  const posts = gridPosts(q);
  const tiles = [
    ...ctx.ghosts.filter((x) => ghostNetwork(x) === "instagram").map((x) => [x.slot.when, ghostCard(x)]),
    ...posts.map((p) => [
      p.when,
      html`<div class="apub-cal-tile is-${statusKey(p)}" ${attrs({ "data-apub-cal-post": p.id, draggable: "false" })}>
        <button
          type="button"
          class="apub-cal-post__open"
          data-apub-cal-open="${p.id}"
          aria-label="${STATUS_LABEL[statusKey(p)]} Instagram post, ${D.dayShort(D.keyOf(p.when))} ${D.clock(
            p.when,
          )}: ${p.text}"
        ></button>
        ${raw(
          mediaChip(p.media) ||
            html`<span class="apub-cal-media"
              ><i class="ap-icon-image" aria-hidden="true"></i><span>No media</span></span
            >`,
        )}
        <span class="apub-cal-tile__text">${p.text?.trim() || "No text"}</span>
        <span class="apub-cal-tile__foot"
          >${raw(status(p))}<span>${D.dayShort(D.keyOf(p.when))}, ${D.clock(p.when)}</span></span
        >
      </div>`,
    ]),
  ].sort((a, b) => b[0] - a[0]);
  const ids = [...new Set(posts.map((p) => p.profileId))];
  const who =
    ids.length === 1
      ? html`${raw(avatar(ids[0], "instagram", 32))}<b>${profileName(ids[0], "instagram")}</b>`
      : html`<i class="ap-icon-instagram" aria-hidden="true"></i><b>${ids.length} Instagram profiles</b>`;
  return html`<section class="apub-cal-feed" aria-label="Instagram feed preview">
    <header class="apub-cal-feed__head">${raw(who)}<span>Feed preview, newest first</span></header>
    <div class="apub-cal-grid">${tiles.map(([, h]) => h)}</div>
  </section>`;
}

function empty(kind, q) {
  const E = {
    profile: ["ap-icon-user", "No profile selected", "Pick at least one profile in the list to see its posts.", ""],
    filters: [
      "ap-icon-filter",
      "No posts match these filters",
      "Try widening the date range, or clearing a profile filter.",
      html`<button type="button" class="ap-button primary blue" data-apub-cal-clear>Clear all filters</button>`,
    ],
    period: [
      "ap-icon-calendar",
      "Nothing scheduled for this period",
      "Pick another period, or create your first post for these dates.",
      html`<button type="button" class="ap-button primary blue" data-apub-cal-create>Create post</button>`,
    ],
    grid: [
      "ap-icon-instagram-official",
      "No Instagram profile selected",
      "The Grid shows your Instagram feed. Pick an Instagram profile in Profiles.",
      "",
    ],
  }[kind];
  return renderEmptyState({
    icon: E[0],
    title: E[1],
    body: E[2],
    actionHtml: E[3],
    wrapperClass: "session__empty apub-cal__empty",
  });
}

export function renderPage(q) {
  const days = period(q);
  const [from, to] = bounds(days);
  const now = Date.now();
  const posts = q.view === "grid" ? [] : postsFor(q, days);
  const groups = new Map();
  for (const p of posts) groups.set(p.groupId, [...(groups.get(p.groupId) || []), p]);
  const ghosts = q.view === "grid" ? ghostsIn(q, now - 365 * 86400000, now + 365 * 86400000) : ghostsIn(q, from, to);
  const ctx = {
    days,
    now,
    posts,
    groups,
    ghosts,
    notes: notesBetween(from, to),
    moves: movesByPost(),
    windows: windowsByPost(now),
  };
  const noProfile = q.profiles && q.profiles.length === 0;
  const noIg =
    q.view === "grid" && !getConnectedProfiles().some((p) => p.platform === "instagram" && profileOn(q, p.id));
  let body;
  if (noProfile) body = empty("profile", q);
  else if (noIg) body = empty("grid", q);
  else if (q.view === "week") body = week(q, days, ctx);
  else if (q.view === "month") body = month(q, days, ctx);
  else if (q.view === "grid")
    body = gridPosts(q).length || ctx.ghosts.length ? grid(q, ctx) : empty(hasFilters(q) ? "filters" : "period", q);
  else body = posts.length || ghosts.length ? listView(q, ctx) : empty(hasFilters(q) ? "filters" : "period", q);
  // Week and Month keep their grid when empty, and say why under the bar.
  const note =
    !noProfile && (q.view === "week" || q.view === "month") && !posts.length && !ghosts.length
      ? html`<p class="apub-cal__hint">
          ${hasFilters(q) ? "No posts match these filters." : "Nothing scheduled for this period."}
        </p>`
      : "";
  return html`<div class="apub-cal" data-apub-cal-root>
    ${raw(brakes())} ${raw(toolbar(q, days))} ${raw(filterBar(q))} ${raw(bulkBar(q, ctx))} ${raw(note)}
    <div class="apub-cal__view is-${q.view}">${raw(body)}</div>
  </div>`;
}
