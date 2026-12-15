// FS chatFirstPosts — Publishing, the minimal one (session P3d).
//
//   renderPublishing(params, target)   /publishing while chatFirstPosts is ON and
//                                      aPub OFF (app.js); aPub ON, the route is
//                                      APub's Up next and nothing here shows.
//
// Reads schedule-store, the one stock (a chat's posts land there through
// apub-bridge writeFromChat): what goes out from today on, in a month calendar
// or a list by day, and beside it what has no date (drafts, in review). No
// agents, no queues, no Library, no post detail. A post written in a chat
// reopens it on its card (origin.sessionId / postId → cardLink, model.js);
// any other post has nowhere to open. Repaints on every store change.
//
// URL (hash query, kept on reload): view = week (default) · month · list,
// week = YYYY-MM-DD (the Monday shown, never before this week), month = YYYY-MM
// (never before this month), network, playbook. The week is the scheduling
// turn's geometry (days as columns, Monday first): a post lands where it was placed.

import { html, raw, escapeHtml } from "../utils.js?v=3390";
import { navigate } from "../router.js?v=3390";
import { parseHashParams, setHashQuery } from "../url-state.js?v=3390";
import { setTopbarActions } from "../components/topbar.js?v=3390";
import { renderEmptyState } from "../components/empty-state.js?v=3390";
import { getPosts, subscribe } from "../schedule-store.js?v=3390";
import { firstLine } from "../schedule-engine.js?v=3390";
import { networkLabel, networkIcon, normalizeNetwork, NETWORKS } from "../social-profiles.js?v=3390";
import { getContextById } from "../contexts-store.js?v=3390";
import { canView } from "../playbook-access.js?v=3390";
import { cardLink } from "../chat-first/model.js?v=3390";
import { dsSelect, bindSelectDismiss } from "./clips/shared.js?v=3390";
import * as D from "../modules/apub/calendar/dates.js?v=3390";

const PATH = "/publishing";

const STATUS = {
  draft: "Draft",
  scheduled: "Scheduled",
  queued: "Queued",
  unapproved: "In review",
  pending: "Publishing",
  failed: "Failed",
};
const statusLabel = (p) => (p.approvalRejected ? "Rejected" : STATUS[p.status] || "Scheduled");

function readQuery() {
  const q = parseHashParams();
  const thisMonth = D.todayKey().slice(0, 7);
  const month = /^\d{4}-\d{2}$/.test(q.get("month") || "") && q.get("month") > thisMonth ? q.get("month") : thisMonth;
  const thisWeek = D.weekStart(D.todayKey());
  const asked = /^\d{4}-\d{2}-\d{2}$/.test(q.get("week") || "") ? D.weekStart(q.get("week")) : thisWeek;
  return {
    view: ["list", "month"].includes(q.get("view")) ? q.get("view") : "week",
    month,
    thisMonth,
    week: asked > thisWeek ? asked : thisWeek,
    thisWeek,
    network: q.get("network") || "",
    playbook: q.get("playbook") || "",
  };
}

function writeQuery(patch) {
  const q = parseHashParams();
  for (const [k, v] of Object.entries(patch)) v ? q.set(k, v) : q.delete(k);
  setHashQuery(PATH, q);
}

// A Playbook the viewer may not see is never named nor offered as a filter.
const playbookOf = (p) => {
  const ctx = p.playbookId ? getContextById(p.playbookId) : null;
  return ctx && canView(ctx) ? ctx : null;
};

// Everything the screen shows: dated from today on (published excluded), and
// the drafts and reviews with no date. Posts with no Playbook show under All only.
function stock() {
  const from = D.whenOf(D.todayKey());
  const dated = getPosts({ from }).filter((p) => p.status !== "published");
  const undated = getPosts({ status: ["draft", "unapproved"] }).filter((p) => p.when == null);
  return { dated, undated };
}

const matches = (q) => (p) =>
  (!q.network || normalizeNetwork(p.network) === q.network) && (!q.playbook || p.playbookId === q.playbook);

const chatOf = (p) => (p.origin?.kind === "chat" ? cardLink(p.origin.sessionId, p.origin.postId) : null);

function netIcon(p) {
  return html`<i
    class="${networkIcon(p.network)} publishing__net"
    role="img"
    aria-label="${networkLabel(p.network)}"
  ></i>`;
}

// ── Filters: the DS select with its inline label; options are the networks and
// Playbooks the stock holds, so a picker never offers an empty choice. ──────────
function filters(q, all) {
  const nets = Object.keys(NETWORKS).filter((n) => all.some((p) => normalizeNetwork(p.network) === n));
  const pbs = [
    ...new Map(
      all
        .map((p) => playbookOf(p))
        .filter(Boolean)
        .map((c) => [c.id, c]),
    ).values(),
  ].sort((a, b) => a.name.localeCompare(b.name));
  const network = dsSelect({
    label: "Network",
    valueHtml: escapeHtml(q.network ? networkLabel(q.network) : "All"),
    options: [
      { id: "", label: "All networks" },
      ...nets.map((n) => ({
        id: n,
        label: networkLabel(n),
        lead: `<i class="${networkIcon(n)} publishing__net" aria-hidden="true"></i>`,
      })),
    ],
    attr: "data-publishing-network",
    current: q.network,
    extraClass: "publishing__select",
  });
  const playbook = dsSelect({
    label: "Playbook",
    valueHtml: escapeHtml(pbs.find((c) => c.id === q.playbook)?.name || "All"),
    options: [{ id: "", label: "All Playbooks" }, ...pbs.map((c) => ({ id: c.id, label: c.name }))],
    attr: "data-publishing-playbook",
    current: q.playbook,
    extraClass: "publishing__select",
  });
  const clear =
    q.network || q.playbook
      ? html`<button type="button" class="ap-button ghost grey" data-publishing-clear>Clear filters</button>`
      : "";
  // A filter with nothing to pick (a first-time user has no Playbook post) isn't shown.
  return html`<div class="publishing__filters">
    ${raw(nets.length ? network : "")}${raw(pbs.length ? playbook : "")}${raw(clear)}
  </div>`;
}

function tabs(q) {
  return html`<div class="ap-tabs publishing__tabs">
    <div class="ap-tabs-nav" role="tablist" aria-label="Publishing view">
      ${[
        ["week", "Week"],
        ["month", "Month"],
        ["list", "List"],
      ].map(
        ([id, name]) =>
          html`<button
            type="button"
            class="ap-tabs-tab${raw(q.view === id ? " active" : "")}"
            role="tab"
            aria-selected="${q.view === id}"
            data-publishing-view="${id}"
          >
            ${name}
          </button>`,
      )}
    </div>
  </div>`;
}

// ── One post, as a row (the list, No date) ──────────────────────────────────
function row(p) {
  const chat = chatOf(p);
  const pb = playbookOf(p);
  const meta = [networkLabel(p.network), p.when != null ? D.clock(p.when) : null, pb?.name].filter(Boolean);
  return html`<li class="publishing__row">
    ${raw(netIcon(p))}
    <div class="publishing__row-main">
      <p class="publishing__row-text">${firstLine(p)}</p>
      <p class="publishing__row-meta">
        <span>${meta.join(" · ")}</span><span class="ap-tag grey mini"><span>${statusLabel(p)}</span></span>
      </p>
    </div>
    ${raw(
      chat
        ? html`<button type="button" class="ap-button stroked grey publishing__open" data-publishing-open="${chat}">
            Open in chat
          </button>`
        : "",
    )}
  </li>`;
}

// ── Calendar: the month as whole weeks, Monday first, from this week on. A day
// before today or outside the month is inert; a chat's post is a button that reopens it. ─────
function chip(p) {
  const chat = chatOf(p);
  // A dated post that isn't going out on its own yet says so (In review, Draft…).
  const status = statusLabel(p);
  const body = html`${raw(netIcon(p))}<span class="publishing__chip-time">${D.clock(p.when)}</span>${raw(
      status === "Scheduled" ? "" : html`<span class="publishing__chip-status">${status}</span>`,
    )}<span class="publishing__chip-text">${firstLine(p)}</span>`;
  const name = `${networkLabel(p.network)}, ${D.clock(p.when)}, ${statusLabel(p)}: ${firstLine(p)}`;
  return chat
    ? html`<button
        type="button"
        class="publishing__chip is-open"
        data-publishing-open="${chat}"
        aria-label="Open in chat: ${name}"
        title="Open in chat"
      >
        ${raw(body)}
      </button>`
    : html`<div class="publishing__chip">${raw(body)}</div>`;
}

function calendar(q, posts) {
  const today = D.todayKey();
  // This month starts on this week: the weeks gone by hold nothing to come.
  const days = D.monthGrid(`${q.month}-01`).filter((k) => k >= D.weekStart(today));
  const byDay = Map.groupBy(posts, (p) => D.keyOf(p.when));
  const head = html`<div class="publishing__month">
    <button type="button" class="ap-button stroked grey" data-publishing-month="${q.thisMonth}">Today</button>
    <button
      type="button"
      class="ap-icon-button ghost"
      aria-label="Previous month"
      data-publishing-month="${D.addDays(`${q.month}-01`, -1).slice(0, 7)}"
      ${raw(q.month === q.thisMonth ? "disabled" : "")}
    >
      <i class="ap-icon-chevron-left" aria-hidden="true"></i>
    </button>
    <button
      type="button"
      class="ap-icon-button ghost"
      aria-label="Next month"
      data-publishing-month="${D.addDays(`${q.month}-01`, 31).slice(0, 7)}"
    >
      <i class="ap-icon-chevron-right" aria-hidden="true"></i>
    </button>
    <h2 class="publishing__month-label">${D.monthLabel(`${q.month}-01`)}</h2>
  </div>`;
  return html`${raw(head)}
    <div class="publishing__grid">
      ${days.slice(0, 7).map((k) => html`<div class="publishing__dow">${D.dayName(k)}</div>`)}
      ${days.map((k) => {
        const out = k.slice(0, 7) !== q.month;
        const past = k < today;
        const list = out ? [] : byDay.get(k) || [];
        return html`<div
          class="publishing__day${raw(out ? " is-out" : "")}${raw(past ? " is-past" : "")}${raw(
            k === today ? " is-today" : "",
          )}"
        >
          <span class="publishing__day-num">${D.dayNum(k)}</span>
          ${list.map(chip)}
        </div>`;
      })}
    </div>`;
}

// ── Week: a column a day, Monday first, the posts in time order. A day gone
// by is inert; a chat's post is a button that reopens it on its card. ─────────
function card(p) {
  const chat = chatOf(p);
  const status = statusLabel(p);
  const body = html`<span class="publishing__card-head"
      >${raw(netIcon(p))}${raw(
        p.when != null ? html`<span class="publishing__card-time">${D.clock(p.when)}</span>` : "",
      )}${raw(status === "Scheduled" ? "" : html`<span class="publishing__card-status">${status}</span>`)}</span
    ><span class="publishing__card-text">${firstLine(p)}</span>`;
  return chat
    ? html`<button
        type="button"
        class="publishing__card is-open"
        data-publishing-open="${chat}"
        aria-label="Open in chat: ${[networkLabel(p.network), p.when != null ? D.clock(p.when) : "", status]
          .filter(Boolean)
          .join(", ")}: ${firstLine(p)}"
      >
        ${raw(body)}
      </button>`
    : html`<div class="publishing__card">${raw(body)}</div>`;
}

function week(q, posts) {
  const today = D.todayKey();
  const days = D.range(q.week, 7);
  const byDay = Map.groupBy(posts, (p) => D.keyOf(p.when));
  const head = html`<div class="publishing__month">
    <button type="button" class="ap-button stroked grey" data-publishing-week="${q.thisWeek}">Today</button>
    <button
      type="button"
      class="ap-icon-button ghost"
      aria-label="Previous week"
      data-publishing-week="${D.addDays(q.week, -7)}"
      ${raw(q.week <= q.thisWeek ? "disabled" : "")}
    >
      <i class="ap-icon-chevron-left" aria-hidden="true"></i>
    </button>
    <button
      type="button"
      class="ap-icon-button ghost"
      aria-label="Next week"
      data-publishing-week="${D.addDays(q.week, 7)}"
    >
      <i class="ap-icon-chevron-right" aria-hidden="true"></i>
    </button>
    <h2 class="publishing__month-label">Week of ${D.dayShort(q.week)}</h2>
  </div>`;
  return html`${raw(head)}
    <div class="publishing__week">
      ${days.map((k) => {
        const list = (byDay.get(k) || []).sort((a, b) => a.when - b.when);
        return html`<section
          class="publishing__wday${raw(k < today ? " is-past" : "")}${raw(k === today ? " is-today" : "")}"
          aria-label="${D.dayLong(k)}"
        >
          <h3 class="publishing__wday-head">
            <span>${D.dayName(k)}</span> <span class="publishing__wday-num">${D.dayNum(k)}</span>
          </h3>
          ${list.map(card)}
        </section>`;
      })}
    </div>`;
}

// ── List: the posts by day, from today on ────────────────────────────────────
function list(posts, filtered) {
  if (!posts.length)
    return filtered
      ? html`<p class="publishing__none">No posts match these filters.</p>`
      : renderEmptyState({
          icon: "ap-icon-feature-publishing",
          title: "Nothing scheduled yet",
          body: "Posts you schedule from a chat show up here.",
          wrapperClass: "publishing__empty",
        });
  const today = D.todayKey();
  const tomorrow = D.addDays(today, 1);
  const days = Map.groupBy(posts, (p) => D.keyOf(p.when));
  return html`${[...days].map(
    ([k, ps]) =>
      html`<section class="publishing__group">
        <h2 class="publishing__group-title">${k === today ? "Today" : k === tomorrow ? "Tomorrow" : D.dayLong(k)}</h2>
        <ul class="publishing__rows">
          ${ps.map(row)}
        </ul>
      </section>`,
  )}`;
}

function undatedPanel(posts) {
  return html`<aside class="publishing__aside" aria-labelledby="publishing-nodate">
    <h2 class="publishing__group-title" id="publishing-nodate">
      No date <span class="ap-counter">${posts.length}</span>
    </h2>
    ${raw(
      posts.length
        ? html`<div class="publishing__cards">${posts.map(card)}</div>`
        : html`<p class="publishing__none">Drafts and posts in review without a date show up here.</p>`,
    )}
  </aside>`;
}

export function renderPublishing(_params, target) {
  setTopbarActions(PATH, "", { left: html`<h1 class="app-topbar__title">Publishing</h1>` });
  const q = readQuery();
  const paint = () => {
    const { dated, undated } = stock();
    const keep = matches(q);
    const shown = dated.filter(keep);
    // Nothing in the stock at all (a first-time user): the empty state, in every view.
    if (!dated.length && !undated.length) {
      target.innerHTML = html`<div class="publishing" data-publishing>${raw(list([], false))}</div>`;
      return;
    }
    target.innerHTML = html`<div class="publishing" data-publishing>
      ${raw(tabs(q))}
      <div class="publishing__bar">${raw(filters(q, [...dated, ...undated]))}</div>
      <div class="publishing__body">
        <div class="publishing__main">
          ${raw(
            q.view === "list"
              ? list(shown, !!(q.network || q.playbook))
              : q.view === "month"
                ? calendar(q, shown)
                : week(q, shown),
          )}
        </div>
        ${raw(undatedPanel(undated.filter(keep)))}
      </div>
    </div>`;
  };
  paint();
  const off = subscribe(paint);
  const offSelects = bindSelectDismiss(target);
  const onClick = (e) => {
    const t = e.target.closest(
      "[data-publishing-open], [data-publishing-view], [data-publishing-week], [data-publishing-month], [data-publishing-network], [data-publishing-playbook], [data-publishing-clear]",
    );
    if (!t || t.disabled) return;
    const d = t.dataset;
    if (d.publishingOpen) navigate(d.publishingOpen);
    else if (d.publishingView) writeQuery({ view: d.publishingView === "week" ? "" : d.publishingView });
    else if (d.publishingWeek) writeQuery({ week: d.publishingWeek === q.thisWeek ? "" : d.publishingWeek });
    else if (d.publishingMonth) writeQuery({ month: d.publishingMonth === q.thisMonth ? "" : d.publishingMonth });
    else if ("publishingNetwork" in d) writeQuery({ network: d.publishingNetwork });
    else if ("publishingPlaybook" in d) writeQuery({ playbook: d.publishingPlaybook });
    else if ("publishingClear" in d) writeQuery({ network: "", playbook: "" });
  };
  target.addEventListener("click", onClick);
  return () => {
    off();
    offSelects();
    target.removeEventListener("click", onClick);
  };
}
