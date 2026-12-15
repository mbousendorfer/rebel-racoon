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

import { html, raw, plural } from "../../../utils.js?v=3426";
import {
  getConnectedProfiles,
  getAccountById,
  renderAvatar,
  networkLabel,
  NETWORK_ICON_BY_PLATFORM,
} from "../../../social-profiles.js?v=3426";
import { memberName } from "../../../org.js?v=3426";
import { renderEmptyState } from "../../../components/empty-state.js?v=3426";
import { notesBetween } from "../state/collections.js?v=3426";
import { agentOf } from "../agents/catalog.js?v=3426";
import { HOOKS } from "../hooks.js?v=3426";
import { STOP_REASONS } from "../agents/actions.js?v=3426";
import { brakes, agentAvatar, asPost, stripOf } from "../agents/pages.js?v=3426";
import { renderListCard } from "../../../components/post-preview.js?v=3426";
import * as D from "./dates.js?v=3426";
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
} from "./model.js?v=3426";

export const NOTE_COLORS = ["yellow", "purple", "pink", "red", "blue", "green", "orange", "mint", "cyan", "grey"];
// One status tone per post, prod's (list-status.tones.ts): it colours the card's
// bar, the List pill, the Month chip and the Grid dot. A post to approve that is
// assigned to you is prod's « assigned to me » tone.
export const tone = (p) => (statusKey(p) === "unapproved" && p.assigneeIds?.includes("u-me") ? "mine" : statusKey(p));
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

// Prod's list status: a dot and the state, on the state's tint.
export const status = (p) =>
  html`<span class="apub-cal-pill is-${tone(p)}"><i aria-hidden="true"></i>${STATUS_LABEL[statusKey(p)]}</span>`;

// A post keeps the account it was written for, connected or not (getAccountById):
// never the brand's « NS » initials on a grey disc.
export function avatar(profileId, network, size = 24) {
  const prof = getAccountById(profileId);
  return renderAvatar({ photo: prof?.photo, initials: prof?.initials, network, size });
}
export const profileName = (id, network) => getAccountById(id)?.handle || networkLabel(network);

// In a Month chip the exception says itself with an icon too, never by its tint alone.
const STATE_ICON = { failed: "ap-icon-error", unapproved: "ap-icon-clock", rejected: "ap-icon-warning" };

const MEDIA_ICON = { image: "ap-icon-image", video: "ap-icon-video", document: "ap-icon-file" };
const mediaIcon = (media) =>
  media.length > 1 && media[0].kind === "image" ? "ap-icon-multiple-images" : MEDIA_ICON[media[0].kind];
export function mediaChip(media) {
  if (!media?.length) return "";
  const first = media[0];
  const name = media.length > 1 ? `${first.name} + ${media.length - 1}` : first.name;
  return html`<span class="apub-cal-media"
    ><i class="${mediaIcon(media)}" aria-hidden="true"></i><span>${name}</span></span
  >`;
}
// The media's picture; without one (attached from the form), prod's fallback tile: the media's glyph on grey-05.
const thumb = (media, cls = "") =>
  media?.[0]?.src
    ? html`<span class="apub-cal-thumb ${cls}" aria-hidden="true"><img src="${media[0].src}" alt="" /></span>`
    : media?.length
      ? html`<span class="apub-cal-thumb ${cls}" aria-hidden="true"><i class="${mediaIcon(media)}"></i></span>`
      : html`<span class="apub-cal-thumb is-empty ${cls}" aria-hidden="true"></span>`;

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
export function select(id, inline, value, options, { multi = false, icon = "", label = "", cls = "" } = {}) {
  return pop(
    id,
    html`${inline ? raw(html`<span class="ap-select-inline-label">${inline}</span>`) : ""}
      ${icon ? raw(`<i class="${icon} apub-cal-select__icon" aria-hidden="true"></i>`) : ""}
      <span class="ap-select-value">${value}</span>
      <i class="ap-icon-chevron-down ap-select-arrow" aria-hidden="true"></i>`,
    html`<div class="ap-select-dropdown" role="${multi ? "group" : "listbox"}" aria-label="${inline || label || id}">
      <div class="ap-select-options">${raw(options)}</div>
    </div>`,
    { cls: `ap-select apub-cal-select ${cls}`, sumCls: "ap-select-trigger", label: inline ? null : label || null },
  );
}

// ── Toolbar: prod's calendar nav. Today · ← → · the period · the timezone, the
// view switch in the middle (prod's wide mode), then display, Create post, more. ──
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
    html`<div class="ap-action-dropdown apub-cal-menu apub-cal-display is-right">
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
      ? raw(menu([{ label: "Create note", icon: "ap-icon-note--plus", attrs: { "data-apub-cal-note-new": q.date } }]))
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
            html`<button type="button" class="ap-button stroked grey transparent" data-apub-cal-nav="today">
                Today
              </button>
              <span class="apub-cal__arrows">
                <button type="button" class="ap-icon-button" aria-label="Previous ${unit}" data-apub-cal-nav="prev">
                  <i class="ap-icon-arrow-left"></i>
                </button>
                <button type="button" class="ap-icon-button" aria-label="Next ${unit}" data-apub-cal-nav="next">
                  <i class="ap-icon-arrow-right"></i>
                </button>
              </span>`,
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
      <span class="apub-cal__tz">${raw(tzSelect())}</span>
    </div>
    ${raw(tabs)}
    <div class="apub-cal__tools">${raw(display)} ${raw(create)} ${raw(more)}</div>
  </div>`;
}

// Prod's timezone: a quiet select, a clock and the zone's name.
function tzSelect() {
  return select(
    "tz",
    "",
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
    { icon: "ap-icon-clock", label: "Timezone", cls: "apub-cal-select--quiet" },
  );
}

// Prod's filter bar: the saved view, the profiles, the search, Filters, Assigned to me.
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
    "",
    ui.savedViews.find((v) => v.id === ui.savedId)?.name || "All posts",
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
    { label: "Saved views", cls: "apub-cal-select--quiet" },
  );
  const prof = select(
    "profiles",
    "",
    profileValue,
    [
      check("data-apub-cal-profiles-all", "all", "All profiles", !q.profiles || picked.length === profiles.length),
      html`<div class="ap-select-divider"></div>`,
      ...profiles.map((p) =>
        check("data-apub-cal-profile", p.id, `${p.handle} · ${networkLabel(p.platform)}`, profileOn(q, p.id)),
      ),
    ].join(""),
    { multi: true, label: "Profiles", cls: "apub-cal-select--quiet" },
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
      <button
        type="button"
        class="ap-button stroked grey transparent"
        aria-expanded="${String(!!ui.filtersOpen)}"
        data-apub-cal-filters
      >
        <i class="ap-icon-filter"></i><span>Filters${n ? ` (${n})` : ""}</span>
      </button>
      <button type="button" class="ap-filter-chip" aria-pressed="${mineOn}" data-apub-cal-mine>
        <i class="ap-icon-user--arrow-right" aria-hidden="true"></i>Assigned to me (${mine})
      </button>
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
// Week: prod's week card. On top, the state that asks for you (prod's status
// header: an approval, a failure); a grey-05 head with the status bar, the
// account and the time; the text; the labels; the agents' marks at the foot.
// Month (compact): prod's one-line chip, the bar, the account, the time, the text.
// The invisible button over a whole card: it opens the post's panel.
const openButton = (p) =>
  html`<button
    type="button"
    class="apub-cal-post__open"
    data-apub-cal-open="${p.id}"
    aria-label="${STATUS_LABEL[statusKey(p)]} post on ${profileName(p.profileId, p.network)}${p.when
      ? `, ${D.clock(p.when)}`
      : ""}: ${p.text}"
  ></button>`;
const draggable = (p) => p.status !== "published" && p.status !== "pending";

// The day panel's post: prod's List card (list-preview-card), the post as its
// network shows it, the agents' marks in its grey footer. The whole card opens it.
export function dayPost(p, { moves, windows } = {}) {
  return html`<div
    class="apub-cal-daypost"
    ${attrs({ "data-apub-cal-post": p.id, draggable: draggable(p) ? "true" : "false" })}
  >
    ${raw(openButton(p))}
    ${raw(
      renderListCard(asPost(p), {
        status: topCard(p),
        strip: stripOf(p),
        foot: marks(p, moves?.get(p.id), windows?.get(p.id)),
      }),
    )}
  </div>`;
}

export function postCard(p, { moves, windows, compact = false } = {}) {
  const move = moves?.get(p.id);
  const win = windows?.get(p.id);
  const drag = draggable(p);
  const key = statusKey(p);
  const open = openButton(p);
  const time = p.when == null ? "No date" : D.clock(p.when);
  const shell = (body) =>
    html`<div
      class="apub-cal-post is-${tone(p)}${raw(compact ? " is-compact" : "")}"
      ${attrs({ "data-apub-cal-post": p.id, draggable: drag ? "true" : "false" })}
    >
      ${raw(open)}${raw(body)}${raw(marks(p, move, win))}
    </div>`;
  if (compact)
    return shell(
      html`<span class="apub-cal-post__bar" aria-hidden="true"></span>${raw(avatar(p.profileId, null, 16))}
        <span class="apub-cal-post__time">${time}</span>
        <span class="apub-cal-post__text">${p.text}</span>
        ${STATE_ICON[key] ? raw(`<i class="${STATE_ICON[key]} apub-cal-post__state" aria-hidden="true"></i>`) : ""}
        <i class="${NETWORK_ICON_BY_PLATFORM[p.network] || ""} apub-cal-post__net" aria-hidden="true"></i>`,
    );
  return shell(
    html`${raw(topCard(p))}
      <span class="apub-cal-post__head">
        <span class="apub-cal-post__bar" aria-hidden="true"></span>
        ${raw(avatar(p.profileId, p.network, 24))}
        <span class="apub-cal-post__who">${profileName(p.profileId, p.network)}</span>
        <span class="apub-cal-post__time">${time}</span>
      </span>
      <span class="apub-cal-post__body">
        <span class="apub-cal-post__text">${p.text}</span>
        ${raw(mediaChip(p.media))}
      </span>
      ${p.labels?.length || p.paid ? raw(html`<span class="apub-cal-post__foot">${raw(labels(p))}</span>`) : ""}`,
  );
}

// Prod's status header on a card (ap-status-card): an approval, or a failure.
function topCard(p) {
  if (p.failure)
    return html`<span class="ap-status-card red apub-cal-post__top">
      <span class="upper"
        ><i class="ap-icon-error" aria-hidden="true"></i><span class="flow"><span>Failed</span></span></span
      >
      <span class="apub-cal-post__reason">${p.failure.message}</span>
    </span>`;
  if (p.status !== "unapproved") return "";
  // Who asked for changes comes from the history, as in the post panel.
  const asked = p.approvalRejected && [...p.history].reverse().find((h) => h.note || h.to === "unapproved");
  const who = p.approvalRejected
    ? agentOf(asked?.by)?.name || memberName(asked?.by)
    : p.assigneeIds?.length
      ? memberName(p.assigneeIds[0])
      : "approval";
  return html`<span
    class="ap-status-card ${raw(
      p.approvalRejected ? "red" : tone(p) === "mine" ? "orange" : "tagOrange",
    )} apub-cal-post__top"
  >
    <span class="upper"
      ><i class="ap-icon-user" aria-hidden="true"></i
      ><span class="flow"
        >${p.approvalRejected ? "Changes requested by" : "Waiting for"} <span>${who}</span></span
      ></span
    >
  </span>`;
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

// A proposal on its slot, in the post's own anatomy, dashed: the whole ghost is
// the hook (the agents open it). A post of the week's plan reads To approve.
const ghostWhat = (x) => {
  const by = agentOf(x.agent)?.name;
  return x.planId ? "To approve · the week's plan" : x.post ? `Proposed by ${by}` : `${by} suggests this time`;
};
const ghostHooks = (x) => attrs({ [HOOKS.proposal]: x.id, [HOOKS.plan]: x.planId || null });
export function ghostCard(x, { compact = false } = {}) {
  const net = ghostNetwork(x);
  return html`<button
    type="button"
    class="apub-cal-ghost${raw(compact ? " is-compact" : "")}${raw(x.planId ? " is-plan" : "")}"
    ${ghostHooks(x)}
  >
    ${compact
      ? raw(
          html`<span class="apub-cal-post__bar" aria-hidden="true"></span>${raw(agentAvatar(x.agent, 16))}
            <span class="apub-cal-post__time">${D.clock(x.slot.when)}</span>
            <span class="apub-cal-post__text">${ghostText(x)}</span>
            <i class="${NETWORK_ICON_BY_PLATFORM[net] || ""} apub-cal-post__net" aria-hidden="true"></i>`,
        )
      : raw(
          html`<span class="apub-cal-post__head">
              <span class="apub-cal-post__bar" aria-hidden="true"></span>
              ${raw(avatar(x.slot.profileId, net, 24))}
              <span class="apub-cal-post__who">${profileName(x.slot.profileId, net)}</span>
              <span class="apub-cal-post__time">${D.clock(x.slot.when)}</span>
            </span>
            <span class="apub-cal-post__body">
              <span class="apub-cal-ghost__by">${raw(agentAvatar(x.agent, 16))}<span>${ghostWhat(x)}</span></span>
              <span class="apub-cal-post__text">${ghostText(x)}</span>
            </span>`,
        )}
  </button>`;
}

// Prod's Now marker (the List's): an orange dot, the time, Now, a line.
const nowLine = (now) =>
  html`<div class="apub-cal-now" ${attrs({ [HOOKS.now]: now })}>
    <i aria-hidden="true"></i><span>${D.clock(now)}</span><b>Now</b>
  </div>`;

// The items of a day, by time; the Now line among them on today.
function dayItems(key, posts, ghosts, now, opts) {
  const items = [
    ...posts.filter((p) => D.keyOf(p.when) === key).map((p) => [p.when, postCard(p, opts)]),
    ...ghosts.filter((x) => D.keyOf(x.slot.when) === key).map((x) => [x.slot.when, ghostCard(x, opts)]),
  ];
  if (key === D.keyOf(now) && opts.nowLine) items.push([now, nowLine(now)]);
  return items.sort((a, b) => a[0] - b[0]).map(([, h]) => h);
}

// Prod's calendar note: its colour as a light ground and a saturated edge.
const NOTE_LIMIT = 2;
const notesOf = (key, notes) => {
  const from = D.whenOf(key);
  const to = D.whenOf(D.addDays(key, 1));
  return notes.filter((n) => n.start < to && n.end >= from);
};
function dayNotes(key, notes) {
  if (!ui.display.notes) return "";
  return notesOf(key, notes)
    .slice(0, NOTE_LIMIT)
    .map(
      (n) =>
        html`<button type="button" class="apub-cal-note is-${n.color}" data-apub-cal-note="${n.id}" title="${n.body}">
          <span>${n.title}</span>
        </button>`,
    )
    .join("");
}

// Prod's day head: the day and its date (today on a blue disc), Create note and
// Schedule as round buttons on the day you point at.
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
        class="ap-icon-button blue"
        aria-label="Create note on ${D.dayShort(key)}"
        title="Create note"
        data-apub-cal-note-new="${key}"
      >
        <i class="ap-icon-note--plus"></i>
      </button>
      <button
        type="button"
        class="ap-icon-button blue"
        aria-label="Schedule on ${D.dayShort(key)}"
        title="Schedule"
        data-apub-cal-schedule="${key}"
      >
        <i class="ap-icon-paper-plane"></i>
      </button>
    </span>
  </div>`;
}
const dayCls = (key) => (key === D.todayKey() ? " is-today" : key < D.todayKey() ? " is-past" : "");

// ── The views ─────────────────────────────────────────────────────────────
function week(q, days, ctx) {
  return html`<div class="apub-cal-week" style="--apub-cal-cols: ${days.length}">
    ${days.map(
      (key) =>
        html`<section class="apub-cal-day${raw(dayCls(key))}" data-apub-cal-day="${key}" aria-label="${D.dayLong(key)}">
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
      const hidden = items.length - MONTH_ITEMS;
      const notesHidden = ui.display.notes ? Math.max(0, notesOf(key, ctx.notes).length - NOTE_LIMIT) : 0;
      return html`<section
        class="apub-cal-day apub-cal-month__cell${raw(key.slice(0, 7) !== inMonth ? " is-out" : "")}${raw(dayCls(key))}"
        data-apub-cal-day="${key}"
        aria-label="${D.dayLong(key)}"
      >
        ${raw(dayHead(key))}
        <div class="apub-cal-day__notes">${raw(dayNotes(key, ctx.notes))}</div>
        <div class="apub-cal-day__items">${items.slice(0, MONTH_ITEMS)}</div>
        ${hidden > 0 || notesHidden
          ? raw(
              html`<button
                type="button"
                class="ap-link small standalone apub-cal-month__more"
                data-apub-cal-day-open="${key}"
              >
                More
                (${[hidden > 0 && plural(hidden, "post"), notesHidden && plural(notesHidden, "note")]
                  .filter(Boolean)
                  .join(" + ")})
              </button>`,
            )
          : ""}
      </section>`;
    })}
  </div>`;
}

// The List: prod's list page. A day head (Today, the day, its count), a Now
// marker, one row per post: when (select, time, account), what (media, text),
// labels, state, and its actions on the row you point at.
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
  return html`<div class="apub-cal-list${raw(preview ? " is-preview" : "")}">
    <div class="apub-cal-list__cols">
      <span class="apub-cal-list__when">
        <label class="ap-checkbox-container" aria-label="Select all ${selectable.length} posts"
          ><input type="checkbox" data-apub-cal-select-all ${raw(allOn ? "checked" : "")} /><i></i
        ></label>
        <span>When</span>
      </span>
      <span class="apub-cal-list__what">Post</span>
      <span class="apub-cal-list__labels">Labels</span>
      <span class="apub-cal-list__state">Status</span>
      <span class="apub-cal-list__gutter"></span>
    </div>
    ${keys.map((key) => {
      const items = byDay.get(key).sort((a, b) => a[0] - b[0]);
      const count = items.filter(([, k]) => k !== "now").length;
      return html`<section class="apub-cal-list__group" aria-label="${key === "none" ? "No date" : D.dayLong(key)}">
        <h3 class="apub-cal-list__day">
          <span>${key === "none" ? "No date" : key === today ? `Today · ${D.dayLong(key)}` : D.dayLong(key)}</span>
          <span class="ap-counter normal grey">${String(count)}</span>
        </h3>
        ${items.map(([, kind, item]) =>
          kind === "now" ? nowLine(now) : kind === "ghost" ? ghostRow(item) : listRow(item, ctx, preview),
        )}
      </section>`;
    })}
  </div>`;
}

function ghostRow(x) {
  const net = ghostNetwork(x);
  return html`<button type="button" class="apub-cal-row is-ghost${raw(x.planId ? " is-plan" : "")}" ${ghostHooks(x)}>
    <span class="apub-cal-list__when">
      <span class="apub-cal-list__check" aria-hidden="true"></span>
      <span class="apub-cal-list__time">${D.clock(x.slot.when)}</span>${raw(avatar(x.slot.profileId, net, 24))}
    </span>
    <span class="apub-cal-list__what">
      ${raw(thumb(x.post?.media))}
      <span class="apub-cal-list__copy">
        <span class="apub-cal-ghost__by">${raw(agentAvatar(x.agent, 16))}<span>${ghostWhat(x)}</span></span>
        <span class="apub-cal-list__text">${ghostText(x)}</span>
      </span>
    </span>
    <span class="apub-cal-list__labels"></span>
    <span class="apub-cal-list__state"
      ><span class="apub-cal-pill is-${x.planId ? "mine" : "draft"}"
        ><i aria-hidden="true"></i>${x.planId ? "To approve" : "Proposed"}</span
      ></span
    >
    <span class="apub-cal-list__gutter"></span>
  </button>`;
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
  const on = ui.selected.has(p.id);
  return html`<div
    class="apub-cal-row is-${tone(p)}${raw(on ? " is-selected" : "")}"
    ${attrs({ "data-apub-cal-post": p.id, draggable: "false" })}
  >
    <span class="apub-cal-list__when">
      <label class="ap-checkbox-container apub-cal-list__check" aria-label="Select this post"
        ><input type="checkbox" data-apub-cal-select="${p.id}" ${raw(on ? "checked" : "")} /><i></i
      ></label>
      <span class="apub-cal-list__time">${p.when == null ? "No date" : D.clock(p.when)}</span>
      ${group.length > 1
        ? raw(
            html`<span class="ap-avatar-group" title="${plural(group.length, "profile")}"
              >${group.slice(0, 2).map((g) => avatar(g.profileId, g.network))}</span
            >`,
          )
        : raw(avatar(p.profileId, p.network))}
    </span>
    <span class="apub-cal-list__what">
      ${raw(thumb(p.media))}
      <span class="apub-cal-list__copy">
        ${preview
          ? raw(
              html`<span class="apub-cal-list__who"
                >${group.length > 1 ? plural(group.length, "profile") : profileName(p.profileId, p.network)}</span
              >`,
            )
          : ""}
        <button type="button" class="apub-cal-list__text" data-apub-cal-open="${p.id}">${p.text}</button>
        ${preview ? raw(mediaChip(p.media)) : ""} ${raw(marks(p, move, win))}
      </span>
    </span>
    <span class="apub-cal-list__labels">${raw(labels(p))}</span>
    <span class="apub-cal-list__state">${raw(status(p))}</span>
    <span class="apub-cal-list__gutter">
      ${raw(
        pop(`row:${p.id}`, `<i class="ap-icon-more"></i>`, menu(rowMenu, "is-right"), {
          sumCls: "ap-icon-button",
          label: "Post actions",
        }),
      )}
    </span>
  </div>`;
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

// The Grid: prod's Instagram grid. On the left the posts, newest first, under
// their month; on the right the feed as it will look on a phone. The seed's media
// carry no picture, so a tile is prod's fallback: the media's glyph on grey-05,
// its state as a dot.
// A tile with no media: prod's error placeholder, the image glyph.
const NO_MEDIA = [{ kind: "image" }];
function grid(q, ctx) {
  const posts = gridPosts(q);
  const ghosts = ctx.ghosts.filter((x) => ghostNetwork(x) === "instagram");
  const all = [...ghosts.map((x) => [x.slot.when, "ghost", x]), ...posts.map((p) => [p.when, "post", p])].sort(
    (a, b) => b[0] - a[0],
  );
  const event = ([when, kind, it]) =>
    kind === "ghost"
      ? html`<button type="button" class="apub-cal-ev is-ghost${raw(it.planId ? " is-plan" : "")}" ${ghostHooks(it)}>
          <span class="apub-cal-ev__bar" aria-hidden="true"></span>${raw(thumb(it.post?.media, "is-lg"))}
          <span class="apub-cal-ev__copy">
            <span class="apub-cal-ghost__by">${raw(agentAvatar(it.agent, 16))}<span>${ghostWhat(it)}</span></span>
            <span class="apub-cal-ev__text">${ghostText(it)}</span>
            <span class="apub-cal-ev__when">${D.dayShort(D.keyOf(when))}, ${D.clock(when)}</span>
          </span>
        </button>`
      : html`<div class="apub-cal-ev is-${tone(it)}" ${attrs({ "data-apub-cal-post": it.id, draggable: "false" })}>
          <button
            type="button"
            class="apub-cal-post__open"
            data-apub-cal-open="${it.id}"
            aria-label="${STATUS_LABEL[statusKey(it)]} Instagram post, ${D.dayShort(D.keyOf(when))} ${D.clock(
              when,
            )}: ${it.text}"
          ></button>
          <span class="apub-cal-ev__bar" aria-hidden="true"></span>${raw(thumb(it.media, "is-lg"))}
          <span class="apub-cal-ev__copy">
            <span class="apub-cal-ev__text">${it.text?.trim() || "No text"}</span>
            <span class="apub-cal-ev__when">${D.dayShort(D.keyOf(when))}, ${D.clock(when)} ${raw(status(it))}</span>
          </span>
        </div>`;
  const months = [];
  for (const row of all) {
    const m = D.monthLabel(D.keyOf(row[0]));
    if (months.at(-1)?.[0] !== m) months.push([m, []]);
    months.at(-1)[1].push(row);
  }
  const tile = ([, kind, it]) =>
    kind === "ghost"
      ? html`<button type="button" class="apub-cal-tile is-ghost" ${ghostHooks(it)} aria-label="${ghostWhat(it)}">
          ${raw(thumb(it.post?.media?.length ? it.post.media : NO_MEDIA))}
        </button>`
      : html`<div class="apub-cal-tile is-${tone(it)}" ${attrs({ "data-apub-cal-post": it.id, draggable: "false" })}>
          <button
            type="button"
            class="apub-cal-post__open"
            data-apub-cal-open="${it.id}"
            aria-label="${STATUS_LABEL[statusKey(it)]} Instagram post, ${D.dayShort(D.keyOf(it.when))} ${D.clock(
              it.when,
            )}"
          ></button>
          ${raw(thumb(it.media?.length ? it.media : NO_MEDIA))}<span
            class="apub-cal-tile__dot"
            aria-hidden="true"
          ></span>
        </div>`;
  const ids = [...new Set(posts.map((p) => p.profileId))];
  const who =
    ids.length === 1
      ? html`${raw(avatar(ids[0], null, 40))}<span
            ><b>${profileName(ids[0], "instagram")}</b><span>Instagram</span></span
          >`
      : html`<i class="ap-icon-instagram-official" aria-hidden="true"></i
          ><span><b>${plural(ids.length, "Instagram profile")}</b><span>Feed preview</span></span>`;
  return html`<div class="apub-cal-gridview">
    <div class="apub-cal-events">
      ${months.map(
        ([m, rows]) =>
          html`<section class="apub-cal-events__month" aria-label="${m}">
            <h3>${m}</h3>
            ${rows.map(event)}
          </section>`,
      )}
    </div>
    <section class="apub-cal-phone" aria-label="Instagram feed preview">
      <header class="apub-cal-phone__head">${raw(who)}</header>
      <div class="apub-cal-grid">${all.map(tile)}</div>
    </section>
  </div>`;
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
    ${raw(ui.agents ? brakes() : "")} ${raw(toolbar(q, days))} ${raw(filterBar(q))} ${raw(bulkBar(q, ctx))} ${raw(note)}
    <div class="apub-cal__view is-${q.view}">${raw(body)}</div>
  </div>`;
}
