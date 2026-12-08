// Agentic Inbox — the pages: the Overview (/inbox/agents), To review, an agent's
// feed under one tab per agent (/inbox/review[/:key]), Activity, Escalations (/inbox/escalations) and Permissions
// (/inbox/permissions[/:key]). Every agent's config and the escalation rules
// live on Permissions only: scoped to the Inbox agents, never a global page
// (DECISIONS « A settings surface must not aggregate »).

import {
  INBOX_ESCALATION_CASES as ECASE,
  INBOX_POSTS as POSTS,
  INBOX_PROFILES as PROF,
  INBOX_TEAM as TEAM,
} from "../../mocks.js?v=3130";
import {
  AG,
  S,
  agOf,
  agDaily,
  agProfiles,
  agStats,
  allPending,
  autoReady,
  AUTO_RATE,
  countBy,
  escalations,
  escOpen,
  isUnfiltered,
  logRows,
  queue,
  REVERSIBLE,
  actCount,
  activityRows,
  actions,
  afActive,
  afCount,
} from "./state.js?v=3130";
import {
  DONE,
  KIND,
  NETI,
  TYI,
  MODES,
  agAvatar,
  art,
  avatar,
  brandAvatar,
  card,
  empty,
  esc,
  escCard,
  kf,
  NETN,
  ago,
  modePill,
  rel,
  stack,
  teamAvatar,
  meAvatar,
  byWho,
  doneStatus,
  viewTabs,
} from "./ui.js?v=3130";

// ---------- Overview: a grid of agents, the picked one in a panel on the right
const netIcon = (p) => `<i class="ap-icon-${NETI[PROF[p].net]}" title="${esc(PROF[p].label)}" aria-hidden="true"></i>`;
function agentCard(k) {
  const a = AG[k],
    st = agStats(k),
    m = S.mode[k],
    profs = agProfiles(k),
    total = agDaily(k).reduce((x, y) => x + y, 0);
  const fig = (v, l) => `<span class="ai-agent__fig"><b>${v}</b><span>${l}</span></span>`;
  // The card is a container, not a button: the ready strip carries its own CTA.
  return `<article class="ai-agent ${m === "off" ? "is-off" : ""} ${S.ovSel === k ? "is-sel" : ""} ${autoReady(k) ? "is-ready" : ""}" style="--c: ${a.color}">
  <button type="button" class="ai-agent__sel" data-ai-ovsel="${k}" aria-pressed="${S.ovSel === k}">
    <span class="ai-agent__head">${agAvatar(k, 40)}<span class="ai-agent__name"><span class="ai-agent__title"><b>${a.name}</b>${modePill(k)}</span><span>${a.role}</span></span></span>
    <span class="ai-agent__perf"><span class="ai-agent__figs">${fig(m === "off" ? "–" : st.todo, m === "off" ? "not running" : "to review")}${fig(st.rate + "%", "accepted as is")}${fig(total, "handled in 14 days")}</span>
    ${chart(k, true)}</span>
  </button>
  <div class="ai-agent__foot"><span class="ai-agent__profs"><span class="ai-agent__nets">${profs.map(netIcon).join("")}</span>Works on ${profs.length} profile${profs.length > 1 ? "s" : ""}</span>${m !== "off" && st.todo ? `<button type="button" class="ap-button stroked grey" data-ai-go="/inbox/review/${k}">Review ${st.todo} ${m === "auto" ? "item" : "suggestion"}${st.todo > 1 ? "s" : ""}</button>` : ""}</div>
  ${autoReady(k) ? readyStrip(k) : ""}
  </article>`;
}
// Ready for Auto, on the card: the verdict, what Auto changes, the switch. The
// evidence (rate against the bar) lives in the panel, never twice on the card.
const readyStrip = (k) => `<div class="ai-ready">
    <i class="ap-icon-sparkles" aria-hidden="true"></i>
    <p><b>Ready for Auto</b><span>It acts on its own when it's sure and sends you the rest.</span></p>
    <button type="button" class="ap-button primary orange" data-ai-setmode="${k}:auto" data-ai-undoable>Switch to Auto</button>
  </div>`;
// The rate against the bar Auto asks for: the one figure that earns the switch.
const readyMeter = (
  st,
) => `<div class="ai-meter" role="img" aria-label="${st.rate}% accepted as is, Auto is offered from ${AUTO_RATE}%">
    <span class="ai-meter__track"><span class="ai-meter__fill" style="width: ${st.rate}%"></span><span class="ai-meter__bar" style="left: ${AUTO_RATE}%"></span></span>
    <span class="ai-meter__legend"><span><b>${st.rate}%</b> accepted as is</span><span>Auto from ${AUTO_RATE}%</span></span>
  </div>`;
function escBand() {
  const o = escOpen();
  if (!o.length) return "";
  return note(
    "warning",
    `<b>${o.length} escalation${o.length > 1 ? "s" : ""} to handle</b> · the oldest is ${ECASE[o[0].c].l.toLowerCase()}, ${rel(o[0].at)} ago`,
    `<button type="button" class="ap-button stroked grey" data-ai-go="/inbox/escalations">Open escalations</button>`,
  );
}
// compact: the card's version, no axis (its figure already says "in 14 days").
function chart(k, compact = false) {
  const days = agDaily(k),
    max = Math.max(...days, 1),
    total = days.reduce((x, y) => x + y, 0);
  return `<${compact ? "span" : "div"} class="ai-chart ${compact ? "ai-chart--card" : ""}" role="img" aria-label="${total} items handled in the last 14 days, ${days.at(-1)} today">
    <span class="ai-chart__bars">${days.map((n, i) => `<span style="--h: ${(n / max) * 100}%" title="${n} handled ${i === 13 ? "today" : `${13 - i} d ago`}"></span>`).join("")}</span>
    ${compact ? "" : `<span class="ai-chart__axis"><span>2 weeks ago</span><span>Today</span></span>`}
  </${compact ? "span" : "div"}>`;
}
// The agent's panel, on protopulse's object-panel anatomy: a fixed head (identity,
// mode, close), then what waits on you (absent when nothing
// does), how it does, how it's set up, the last actions as a feed.
const VERB = {
  edit: "replied to",
  reply: "replied to",
  like: "liked",
  likerep: "liked and replied to",
  hide: "hid",
  delete: "deleted",
  keep: "kept",
  refuse: "refused the suggestion for",
};
// Prod's history badges (BADGE_BY_TYPE): the action's symbol, on its tone.
const HIST = {
  edit: ["paper-plane", "success"],
  reply: ["paper-plane", "success"],
  likerep: ["paper-plane", "success"],
  like: ["heart", "success"],
  hide: ["eye-off", "neutral"],
  delete: ["trash", "danger"],
  keep: ["eye-on", "info"],
  refuse: ["thumb-down", "warning"],
};
function panelAsk(k, st) {
  const a = AG[k];
  // What waits on you is an infobox, like every other status line of the module.
  const ask = (title, body) => note("info", `<b>${title}</b> ${body}`);
  if (autoReady(k))
    return `<section class="ai-ask ai-ask--ready" aria-label="Waiting on you"><h3>${a.name} is ready to work on its own</h3>
      ${readyMeter(st)}
      <p>You sent ${st.acc} of its ${st.rev} suggestions without changing a word.</p>
      <ul class="ai-ask__shift">
        <li><i class="ap-icon-sparkles" aria-hidden="true"></i><span><b>When it's sure</b>, it acts on its own.</span></li>
        <li><i class="ap-icon-user" aria-hidden="true"></i><span><b>When it's not</b>, it sends you the item, like today.</span></li>
      </ul></section>`;
  if (S.mode[k] === "off") return ask(`${a.name} is off`, "New items stay in your regular inbox.");
  if (st.todo)
    return S.mode[k] === "auto"
      ? ask(
          `${st.todo} item${st.todo > 1 ? "s" : ""} waiting for you`,
          "It handles what it's sure about on its own. These need your call.",
        )
      : ask(
          `${st.todo} suggestion${st.todo > 1 ? "s" : ""} to review`,
          "Each one has an answer ready. Nothing goes out until you approve it.",
        );
  return "";
}
// One line of history, as prod's post history: a badge toned by the action, the
// sentence (who, the verb in that tone, whose item), the time on the right, their words.
// The agent panel's last actions and the activity drawer.
function histLine(e) {
  const auto = e.by === "auto",
    [icon, tone] = HIST[e.act] || ["pen", "neutral"];
  return `<li class="ai-hist__row" data-tone="${tone}"><span class="ai-hist__badge"><i class="ap-icon-${icon}" aria-hidden="true"></i></span><div class="ai-hist__body">
      <div class="ai-hist__head"><p class="ai-hist__sentence"><span class="ai-hist__who">${auto ? agAvatar(e.ag, 16) : meAvatar(16)}${auto ? AG[e.ag].name : "You"}</span> <span class="ai-hist__verb">${VERB[e.act] || DONE[e.act].toLowerCase()}</span> <span class="ai-hist__who ai-hist__entity">${avatar(e.a, e.net, 16)}${esc(e.a)}'s ${KIND[e.kind].toLowerCase()}</span>${e.act === "keep" ? " visible" : ""}</p><time>${rel(e.t)}</time></div>
      <blockquote class="ai-hist__quote">${esc(e.txt)}</blockquote></div></li>`;
}
// « See activity » on a page: the last actions in the side drawer, scoped as the
// page is (one agent on To review, every agent elsewhere), and the way to Activity.
// The same rows as Activity (actions()), never its filters: those are the page's.
export function activityDrawer(scope) {
  const one = AG[scope],
    rows = actions()
      .filter((e) => !e.undone && (!one || e.ag === scope))
      .slice(0, 20);
  const link = one ? `data-ai-agact="${scope}"` : `data-ai-go="/inbox/activity"`;
  return `<header class="ai-panel__head"><div><div class="ai-panel__title"><h2>Activity</h2></div><span class="ai-panel__sub">${one ? `What ${one.name} did lately` : "What your agents did lately"}</span></div><button type="button" class="ap-icon-button transparent" data-ai-logclose aria-label="Close" data-tooltip="Close"><i class="ap-icon-close"></i></button></header>
    <div class="ai-panel__body">${
      rows.length
        ? `<ol class="ai-hist">${rows.map(histLine).join("")}</ol>`
        : `<p class="ai-hint">${one ? `${one.name} hasn't done anything yet.` : "Your agents haven't done anything yet."}</p>`
    }</div>
    <footer class="ai-panel__foot"><button type="button" class="ap-link standalone" ${link}>Open Activity<i class="ap-icon-arrow-right"></i></button></footer>`;
}
function agentPanel(k) {
  const a = AG[k],
    st = agStats(k),
    owner = TEAM[S.escCfg.owner],
    recent = S.log
      .filter((e) => e.ag === k && e.act !== "resolved" && !e.undone)
      .sort((x, y) => y.t - x.t)
      .slice(0, 5),
    total = agDaily(k).reduce((x, y) => x + y, 0);
  const fact = (l, v, cls = "") => `<div class="${cls}"><dt>${l}</dt><dd>${v}</dd></div>`;
  const fig = (v, l) => `<span class="ai-agent__fig"><b>${v}</b><span>${l}</span></span>`;
  // Four groups, by the question each answers: its state (head + ask), how it does
  // (figures and the 14 days, one band), how it's set up (facts side by side, then
  // the guidelines), what it did lately (the feed, last and quietest).
  return `<aside class="ai-ovpanel ai-ovpanel--agent" style="--c: ${a.color}" aria-label="${a.name}">
    <header class="ai-ovpanel__head">${agAvatar(k, 40)}<div class="ai-agent__name"><div class="ai-agent__title"><h2>${a.name}</h2>${modePill(k)}</div><span>${a.role}</span></div>
      <span class="ai-ovpanel__tools"><button type="button" class="ap-icon-button transparent" data-ai-ovclose aria-label="Close" data-tooltip="Close"><i class="ap-icon-close"></i></button></span></header>
    <div class="ai-ovpanel__body">
      ${panelAsk(k, st)}
      <section class="ai-ovpanel__perf" aria-label="Handled">
        <div class="ai-ovpanel__figs">${autoReady(k) ? "" : fig(`${st.rate}%`, `accepted as is · ${st.acc} of ${st.rev}`)}${fig(total, "handled in 14 days")}</div>
        ${chart(k)}
      </section>
      <section class="ai-ovpanel__setup" aria-label="Details"><h3>Details</h3>
        <dl class="ai-ovpanel__facts">
          ${fact("Escalates to", `<span class="ai-ovpanel__inline">${teamAvatar(S.escCfg.owner, 24)}${owner.n}</span>`)}
          ${fact(
            "Profiles",
            agProfiles(k)
              .map((p) => `<span class="ai-ovpanel__inline">${netIcon(p)}${esc(PROF[p].label.split(" · ")[1])}</span>`)
              .join(""),
          )}
          ${fact("Sources", a.sources.map((x) => `<span class="ap-status grey">${esc(x)}</span>`).join(""), "is-wide")}
        </dl>
        <div class="ai-ovpanel__rules"><h4>Guidelines<button type="button" class="ap-link standalone" data-ai-go="/inbox/permissions/${k}">Edit</button></h4><div class="ai-ovpanel__guide"><p>${esc(S.guide[k])}</p></div></div>
      </section>
      <section class="ai-ovpanel__hist" aria-label="Last actions"><h3>Last actions<button type="button" class="ap-link standalone" data-ai-go="/inbox/activity">See all</button></h3>${
        recent.length
          ? `<ol class="ai-hist">${recent.map(histLine).join("")}</ol>`
          : `<p class="ai-hint">Nothing handled yet.</p>`
      }</section>
    </div>
  </aside>`;
}
// Every agent's last 14 days on one band. One figure leads (the total), today
// against the daily average backs it, then a row per agent, busiest first: a bar
// per day on one scale for all agents, so the rows compare. Counts are agDaily's,
// the cards' "handled in 14 days", so the band and the cards always agree.
function activityBand() {
  const rows = Object.keys(AG)
      .map((k) => ({ k, days: agDaily(k) }))
      .map((r) => ({ ...r, sum: r.days.reduce((x, y) => x + y, 0) }))
      .sort((a, b) => b.sum - a.sum),
    total = rows.reduce((s, r) => s + r.sum, 0),
    today = rows.reduce((s, r) => s + r.days.at(-1), 0),
    avg = Math.round(total / 14),
    max = Math.max(1, ...rows.flatMap((r) => r.days));
  const vs =
    today > avg
      ? `<span class="ap-status green">Above average</span>`
      : today < avg
        ? `<span class="ap-status grey">Below average</span>`
        : "";
  const row = ({ k, days, sum }) => {
    const off = S.mode[k] === "off";
    return `<div class="ai-band__row ${off ? "is-off" : ""}" style="--c: ${off ? "var(--ref-color-grey-40)" : AG[k].color}">
      <span class="ai-band__name">${agAvatar(k, 24)}<span>${AG[k].name}</span>${off ? `<span class="ai-band__off">Off</span>` : ""}</span>
      <span class="ai-band__bars" role="img" aria-label="${AG[k].name}: ${sum} handled in 14 days, ${days.at(-1)} today">${days
        .map(
          (n, i) =>
            `<span ${n ? `style="--h: ${Math.max(8, Math.round((n / max) * 100))}%"` : `class="is-empty"`} title="${n} handled ${i === 13 ? "today" : i === 12 ? "yesterday" : `${13 - i} days ago`}"></span>`,
        )
        .join("")}</span>
      <span class="ai-band__sum-row"><b>${sum}</b><span>${total ? Math.round((sum / total) * 100) : 0}% of all</span></span>
    </div>`;
  };
  return `<section class="ai-band" aria-label="Agents activity">
    <div class="ai-band__lead">
      <h2>Last 14 days</h2>
      <p class="ai-band__total"><b>${kf(total)}</b><span>handled by your agents</span></p>
      <dl class="ai-band__facts">
        <div><dt>Today</dt><dd><b>${today}</b>${vs}</dd></div>
        <div><dt>Daily average</dt><dd><b>${avg}</b></dd></div>
      </dl>
      <button type="button" class="ap-button stroked grey" data-ai-actlog="all" aria-haspopup="dialog">See activity</button>
    </div>
    <div class="ai-band__chart">
      <div class="ai-band__head"><span>Agent</span><span>Per day</span><span>Handled</span></div>
      ${rows.map(row).join("")}
      <span class="ai-chart__axis ai-band__axis"><span>2 weeks ago</span><span>Today</span></span>
    </div>
  </section>`;
}
export function overview() {
  return `<div class="ai-ov ${S.ovSel ? "has-panel" : ""}">
    <div class="ai-ov__main"><div class="ai-page">
      ${escBand()}
      ${activityBand()}
      <section class="ai-agents" aria-label="Agents">${Object.keys(AG).map(agentCard).join("")}</section>
    </div></div>
    ${S.ovSel ? agentPanel(S.ovSel) : ""}
  </div>`;
}

// ---------- the agent's feed
const FLABEL = {
  prof: ["Profile", "All profiles"],
  kind: ["Type", "All types"],
  ag: ["Agent", "All agents"],
  act: ["Action", "All actions"],
};
const KICON = {
  comment: "single-chat-bubble",
  reply: "double-chat-bubbles",
  dm: "envelope",
  mention: "at",
  review: "star",
};
const FOPTS = {
  prof: () =>
    Object.entries(PROF).map(([k, p]) => ({
      v: k,
      l: p.label.split(" · ")[1],
      cap: p.label.split(" · ")[0],
      lead: brandAvatar(p.net),
    })),
  kind: () =>
    Object.entries(KIND)
      .filter(([k]) => k !== "spike")
      .map(([k, l]) => ({
        v: k,
        l,
        lead: `<i class="ap-icon-${KICON[k]} ap-select-option-icon" aria-hidden="true"></i>`,
      })),
};
// Activity's own two: who did it, what it did. An edited reply counts as a reply.
const AICON = { reply: "reply", likerep: "reply", like: "heart", hide: "eye-off", delete: "trash" };
FOPTS.ag = () => Object.keys(AG).map((k) => ({ v: k, l: AG[k].name, lead: agAvatar(k, 24) }));
FOPTS.act = () =>
  Object.keys(AICON).map((k) => ({
    v: k,
    l: DONE[k],
    lead: `<i class="ap-icon-${AICON[k]} ap-select-option-icon" aria-hidden="true"></i>`,
  }));
export const filterOptions = (f) => FOPTS[f]();
// The feed of an agent filters its queue (S.f), Activity its log (S.af).
export const filterSet = () => (S.page === "activity" ? S.af : S.f);
function multiSelect(f) {
  const inAct = S.page === "activity",
    sel = filterSet()[f],
    // On an agent's queue, only what it has waiting (or what's picked).
    opts = FOPTS[f]().filter((o) => inAct || sel.has(o.v) || countBy((x) => x[f] === o.v)),
    chosen = opts.filter((o) => sel.has(o.v));
  const allOn = opts.every((o) => sel.has(o.v));
  const val = !chosen.length
    ? `<span class="ap-select-value ap-select-placeholder">${FLABEL[f][1]}</span>`
    : `<span class="ap-select-labels"><span class="ap-label">${esc(chosen[0].l)}</span>${chosen.length > 1 ? `<span class="ap-select-label-count">+${chosen.length - 1}</span>` : ""}</span>`;
  return `<details class="ap-select ai-msel" data-ai-msel="${f}" ${S.openSel === f ? "open" : ""}>
    <summary class="ap-select-trigger" aria-label="Filter by ${FLABEL[f][0].toLowerCase()}"><span class="ap-select-inline-label">${FLABEL[f][0]}</span>${val}<i class="ap-icon-chevron-down ap-select-arrow"></i></summary>
    <div class="ap-select-dropdown" role="listbox" aria-multiselectable="true">
      <div class="ap-select-all"><label class="ap-checkbox-container"><input type="checkbox" data-ai-fall="${f}" ${allOn ? "checked" : ""}><i></i><span>Select all</span></label></div>
      <div class="ap-select-divider"></div>
      <div class="ap-select-options">${opts
        .map(
          (o) => `<label class="ap-select-option ${o.cap ? "two-lines" : ""} ${sel.has(o.v) ? "selected" : ""}">
          <span class="ap-checkbox-container"><input type="checkbox" class="ap-select-option-checkbox" data-ai-fopt="${f}:${o.v}" ${sel.has(o.v) ? "checked" : ""}><i></i></span>
          ${o.lead}
          ${o.cap ? `<span class="ap-select-option-content"><span class="ap-select-option-title">${esc(o.l)}</span><span class="ap-select-option-caption">${o.cap}</span></span>` : `<span class="ap-select-option-text">${esc(o.l)}</span>`}
          <span class="ap-select-option-badge">${inAct ? afCount(f, o.v) : countBy((x) => x[f] === o.v)}</span>
        </label>`,
        )
        .join("")}</div>
    </div>
  </details>`;
}
// The prod Inbox « Filter items by post »: a button that opens post cards, the selected one on top.
function postCard(pid) {
  const p = POSTS[pid],
    n = allPending().filter((x) => x.post === pid).length;
  return `<button type="button" class="ai-postcard ${S.post === pid ? "is-active" : ""}" data-ai-postsel="${pid}">
    <span class="ai-postcard__top">${brandAvatar(p.net, 32)}<span class="ai-card__who"><b>Halden &amp; Co</b><span class="ai-meta"><span>${p.date}</span></span></span></span>
    <span class="ai-postcard__body"><span>${esc(p.cap)}</span><span class="ai-thumb ai-thumb--lg">${art(pid)}</span></span>
    <span class="ai-postcard__foot"><span>${kf(p.likes)} likes · ${p.comments} comments</span>${n ? `<span class="ap-status blue">${n} to review</span>` : ""}</span>
  </button>`;
}
function postFilter() {
  const q = S.pvQ.trim().toLowerCase(),
    pend = allPending();
  const ids = Object.keys(POSTS)
    .filter((pid) => (!q || POSTS[pid].cap.toLowerCase().includes(q)) && (!S.pvRev || pend.some((x) => x.post === pid)))
    .sort((a, b) => (a === S.post ? -1 : b === S.post ? 1 : 0));
  const menu = S.pvOpen
    ? `<div class="ap-action-dropdown ai-postmenu" role="dialog" aria-label="Filter items by post">
        <h3>Filter items by post</h3>
        <div class="ap-input-group ai-postmenu__search"><i class="ap-icon-search" aria-hidden="true"></i><input type="text" data-ai-pvq placeholder="Search posts" value="${esc(S.pvQ)}" aria-label="Search posts"></div>
        <label class="ap-checkbox-container"><input type="checkbox" data-ai-pvrev ${S.pvRev ? "checked" : ""}><i></i><span>Only show posts with items to review</span></label>
        <div class="ai-postmenu__list">${ids.length ? ids.map(postCard).join("") : `<p class="ai-hint">No posts found</p>`}</div>
      </div>`
    : "";
  return `<div class="ai-postfilter"><button type="button" class="ap-button stroked grey" data-ai-pv aria-expanded="${S.pvOpen}"><i class="ap-icon-post"></i>Post${S.post ? `<span class="ap-counter normal blue">1</span>` : ""}</button>${menu}</div>`;
}
const BULK = {
  reply: [
    ["reply", "check", "Accept", true],
    ["refuse", "close", "Refuse"],
  ],
  like: [
    ["likerep", "check", "Like and reply", true],
    ["like", "heart", "Like only"],
    ["refuse", "close", "Refuse"],
  ],
  mod: [
    ["hide", "eye-off", "Hide", true],
    ["delete", "trash", "Delete"],
    ["keep", "eye-on", "Keep visible"],
  ],
};
const bulkSet = (k) => (k === "moderation" ? "mod" : k === "engagement" ? "like" : "reply");
// The queue's own head, no band of its own: where you are (« 1 of N ») and the
// view. One at a time, you go through the pile: no filters. The list is where
// you sort and act in bulk: Profile / Type / Post there, and picking items
// swaps them for the group actions.
function queueHead(q) {
  const n = q.filter((x) => S.sel.has(x.id)).length,
    all = q.length && n === q.length,
    list = S.view === "list";
  const cur = Math.max(
    0,
    q.findIndex((x) => x.id === S.cur),
  );
  const where = !q.length
    ? ""
    : list
      ? `<span class="ai-review__count"><b>${q.length}</b> to review</span>`
      : `<span class="ai-review__count" aria-live="polite"><b>${cur + 1}</b> of ${q.length}</span>`;
  const pick = list
    ? `<label class="ap-checkbox-container" data-tooltip="Select all"><input type="checkbox" data-ai-selall ${all ? "checked" : ""} ${q.length ? "" : "disabled"} aria-label="Select all ${q.length} items"><i></i></label>`
    : "";
  const mid = n
    ? `<span class="ai-bar__count">${n} selected</span>${BULK[bulkSet(S.agSel)].map(([k, icn, l, prim]) => `<button type="button" class="ap-button ${prim ? "primary blue" : "stroked grey"}" data-ai-bulk="${k}"><i class="ap-icon-${icn}"></i>${l}</button>`).join("")}<button type="button" class="ap-link standalone" data-ai-selnone>Clear</button>`
    : `${where}<span class="ai-review__filters">${list ? ["prof", "kind"].map(multiSelect).join("") + postFilter() : ""}${isUnfiltered() ? "" : `<button type="button" class="ap-link standalone" data-ai-clear>Clear filters</button>`}</span>`;
  return `<div class="ai-review__head">${pick}${mid}<span class="ai-bar__end">${viewTabs()}</span></div>`;
}
// Under the pile: pass it or bring the last one back.
function pileNav(n, attr = "data-ai-skip") {
  const off = n < 2 ? "disabled" : "";
  return `<nav class="ai-review__nav" aria-label="Move through the items">
    <button type="button" class="ap-button ghost blue" ${attr}="-1" ${off}><i class="ap-icon-arrow-left"></i>Previous</button>
    <button type="button" class="ap-button ghost blue" ${attr}="1" ${off}>Skip</button>
  </nav>`;
}
function bulkPanel() {
  const keep = S.bulkRf === "keep",
    n = S.sel.size,
    a = AG[S.agSel];
  return `<div class="ai-refuse ai-refuse--bulk" role="group" aria-label="Why">
    <div class="ai-refuse__head"><b>${keep ? `Why keep these ${n} visible?` : `Why refuse these ${n} suggestions?`}</b><span>${a.name} learns from it</span></div>
    <div class="ap-textarea-field"><textarea rows="2" data-ai-rwhy="bulk" aria-label="Your feedback" placeholder="Tell ${a.name} what was wrong">${esc(S.rr)}</textarea></div>
    <div class="ai-refuse__foot"><span>Saved in the activity log</span><button type="button" class="ap-button ghost grey" data-ai-bcancel>Cancel</button><button type="button" class="ap-button primary blue" data-ai-rsend="bulk:${S.bulkRf}" ${S.rr.trim() ? "" : "disabled"}>${keep ? `Keep ${n} visible` : `Refuse ${n}`}</button></div>
  </div>`;
}
function emptyQueue(k) {
  const a = AG[k];
  if (S.mode[k] === "off")
    return empty(
      "pause",
      `${a.name} is off`,
      "It doesn't read new items. They stay in your regular inbox.",
      `<button type="button" class="ap-button stroked grey" data-ai-go="/inbox/permissions/${k}">Turn it on in Permissions</button>`,
    );
  if (!isUnfiltered())
    return empty(
      "filter",
      "Nothing matches these filters",
      "Clear them to see everything waiting for you.",
      `<button type="button" class="ap-button stroked grey" data-ai-clear>Clear filters</button>`,
    );
  if (autoReady(k)) {
    const st = agStats(k);
    return empty(
      "rounded-check",
      "All caught up",
      `You accepted ${st.rate}% of ${a.name}'s suggestions as is. Let it handle the next ones on its own.`,
      `<button type="button" class="ap-button primary orange" data-ai-setmode="${k}:auto" data-ai-undoable>Switch to Auto</button><button type="button" class="ap-link standalone" data-ai-agact="${k}:you">See what it would have done</button>`,
    );
  }
  return empty(
    "rounded-check",
    "All caught up",
    S.mode[k] === "auto"
      ? `${a.name} handles new items on its own. What it isn't sure about lands here.`
      : "New items land here as they come in.",
  );
}
// The DS infobox, with its variant's own status icon, centered on the line (has-title); `close` is the autohide key of a dismissible one.
const NOTE_ICON = { info: "info_fill", warning: "warning_fill", success: "rounded-check_fill", error: "error_fill" };
const note = (variant, html, actions, close) =>
  `<div class="ap-infobox ${variant} has-title" role="note"><i class="ap-icon-${NOTE_ICON[variant]}" aria-hidden="true"></i><div class="ap-infobox-content"><div class="ap-infobox-texts"><span class="ap-infobox-message">${html}</span></div>${actions || ""}</div>${
    close
      ? `<button type="button" class="ap-infobox-close" data-ai-autohide="${close}" aria-label="Dismiss"><i class="ap-icon-close" aria-hidden="true"></i></button>`
      : ""
  }</div>`;
// Above the agent's card, its name (the switcher: it never comes first), its
// mode, its activity and config. Turning it off lives in Permissions › Autonomy. The card is what it has to say:
// one sentence that names who needs you first, then three named figures.
function agentPicker(k) {
  const opt = (j) => {
    const n = S.mode[j] === "off" ? 0 : agStats(j).todo;
    return `<button type="button" class="ap-action-dropdown-item ${j === k ? "selected" : ""}" role="menuitem" ${j === k ? "data-ai-agpick" : `data-ai-go="/inbox/review/${j}"`}><i class="${AG[j].icon}" aria-hidden="true"></i><span class="ap-action-dropdown-item-label">${AG[j].name}</span>${n ? `<span class="ap-counter normal grey">${n}</span>` : ""}</button>`;
  };
  return `<div class="ai-brief__pick"><button type="button" class="ai-brief__name" data-ai-agpick aria-haspopup="menu" aria-expanded="${!!S.agPick}" aria-label="Review another agent">${AG[k].name}<i class="ap-icon-chevron-down" aria-hidden="true"></i></button>${
    S.agPick
      ? `<div class="ap-action-dropdown ai-brief__menu" role="menu">${Object.keys(AG).map(opt).join("")}</div>`
      : ""
  }</div>`;
}
// The agent speaks: what it did, what waits, and who to start with (a link
// that brings that item to the front).
function briefSay(k, st, q) {
  const m = S.mode[k],
    n = q.length;
  if (m === "off") return "I'm off. New items stay in your regular inbox.";
  if (!n)
    return m === "auto"
      ? `I handled ${st.auto} on my own since Sunday. Nothing waits on you.`
      : "Nothing waits on you. I'll put new suggestions here.";
  const first = q.reduce((o, x) => (x.at < o.at ? x : o));
  const who = `<button type="button" class="ap-link standalone" data-ai-jump="${first.id}">${esc(first.a)}</button>`;
  return m === "auto"
    ? `I handled ${st.auto} on my own since Sunday; ${n} need${n > 1 ? "" : "s"} you, ${who} first.`
    : `${k === "moderation" ? `I flagged ${n} item${n > 1 ? "s" : ""}` : `I drafted ${n} answer${n > 1 ? "s" : ""}`} for you; ${who} has waited longest.`;
}
function agentHead(k) {
  const a = AG[k];
  return `<header class="ai-agenthead">${agentPicker(k)}${modePill(k)}
    <span class="ai-agenthead__tools"><button type="button" class="ap-link standalone" data-ai-actlog="${k}" aria-haspopup="dialog">See activity</button><button type="button" class="ap-icon-button transparent" data-ai-go="/inbox/permissions/${k}" aria-label="${a.name} permissions" data-tooltip="Permissions"><i class="ap-icon-cog"></i></button></span></header>`;
}
// One named figure of a brief card, large, in its own cell.
const briefFig = (label, value, { unit = "", sub = "", viz = "" } = {}) =>
  `<div class="ai-brief__fig"><span class="ai-brief__k">${label}</span><span class="ai-brief__val"><b class="ai-brief__v">${value}</b>${unit ? `<span class="ai-brief__unit">${unit}</span>` : ""}${viz}</span>${sub ? `<span class="ai-brief__sub">${sub}</span>` : ""}</div>`;
// The agent's figures ignore the queue's filters: they say what waits, not what shows.
function agentBrief(k) {
  const a = AG[k],
    st = agStats(k),
    q = S.mode[k] === "off" ? [] : allPending().filter((x) => agOf(x) === k),
    oldest = q.length ? Math.min(...q.map((x) => x.at)) : 0,
    days = agDaily(k).reduce((x, y) => x + y, 0);
  const fig = briefFig;
  return `<section class="ai-brief" aria-label="${a.name}">
    <div class="ai-brief__say"><span class="ai-brief__mark" style="--c: ${a.color}" aria-hidden="true"><i class="${a.icon}"></i></span><p class="ai-brief__line">${briefSay(k, st, q)}</p></div>
    ${fig("Waiting on you", q.length, { sub: q.length ? `Oldest ${ago(oldest)}` : S.mode[k] === "off" ? "Reads nothing while off" : "All caught up" })}
    ${fig("Your approvals", st.rate + "%", { unit: "accepted as is", sub: `${st.acc} of ${st.rev} suggestions` })}
    ${fig("Handled · 14 days", days, { viz: `<span class="ai-brief__viz" style="--c: ${a.color}">${chart(k, true)}</span>`, sub: `${st.handled} since Sunday · ${st.refused} refused by you` })}
  </section>`;
}
export function agentPage() {
  const k = S.agSel,
    a = AG[k],
    m = S.mode[k];
  const q = m === "off" ? [] : queue();
  const nEsc = escOpen().filter((e) => e.ag === k).length;
  const escNote = nEsc
    ? note(
        "warning",
        `<b>${nEsc} item${nEsc > 1 ? "s" : ""} escalated by ${a.name}.</b> ${nEsc > 1 ? "They're" : "It's"} with a person, not in this queue.`,
        `<button type="button" class="ap-link standalone" data-ai-go="/inbox/escalations">See escalations</button>`,
      )
    : "";
  const nudge =
    q.length && autoReady(k) && !S.autoHide.has(k)
      ? note(
          "info",
          `<b>${a.name} is ready for Auto.</b> It can send what it's sure about on its own and leave you the rest.`,
          `<button type="button" class="ap-button primary orange" data-ai-setmode="${k}:auto" data-ai-undoable>Switch to Auto</button>`,
          k,
        )
      : q.length && m === "auto" && !S.autoHide.has(k + ":auto")
        ? note(
            "success",
            `<b>${a.name} is in Auto.</b> Only the items it couldn't handle on its own land here.`,
            `<button type="button" class="ap-link standalone" data-ai-agact="${k}:auto">See what it handled</button>`,
            k + ":auto",
          )
        : "";
  const postNote = S.post
    ? note(
        "info",
        `Items from the post published <b>${POSTS[S.post].date}</b>`,
        `<button type="button" class="ap-link standalone" data-ai-postclear>Clear</button>`,
      )
    : "";
  let queueHtml;
  if (m === "off") queueHtml = emptyQueue(k);
  else {
    const cur = q.find((x) => x.id === S.cur) || q[0];
    if (cur) S.cur = cur.id;
    const body = !q.length
      ? emptyQueue(k)
      : S.view === "stack"
        ? stack(card(cur), q.length - 1) + pileNav(q.length)
        : `<div class="ai-list">${q.map((x) => card(x)).join("")}</div>`;
    queueHtml = `${queueHead(q)}${S.bulkRf ? bulkPanel() : ""}${postNote}${body}`;
  }
  return `<div class="ai-page ai-review">${agentHead(k)}${agentBrief(k)}${escNote}${nudge}<div class="ai-review__band"><section class="ai-review__queue" aria-label="To review">${queueHtml}</section></div></div>`;
}

// ---------- Permissions: one tab per agent, then Red lines (/inbox/permissions/:key,
// :key = an agent or "red-lines"; none = the first agent). One column: what
// the tab's agent is for (the tab names it), Autonomy (three options on one track, in a card like the others),
// then one card per setting. Never a card in a card.
const pcard = (title, hint, body) =>
  `<section class="ai-panelcard ai-pcard" aria-label="${title}"><header><h3>${title}</h3>${hint ? `<p>${hint}</p>` : ""}</header>${body}</section>`;
function permTab(key, label) {
  const on = S.permTab === key;
  return `<button type="button" role="tab" class="ap-tabs-tab ${on ? "active" : ""}" aria-selected="${on}" data-ai-go="/inbox/permissions/${key}">${label}</button>`;
}
export function permsPage() {
  const t = S.permTab;
  const tabs = Object.entries(AG)
    .map(([k, a]) => permTab(k, a.name))
    .join("");
  return `<div class="ai-page">
    <div class="ap-tabs ai-perms__tabs"><div class="ap-tabs-nav" role="tablist" aria-label="Permissions">${tabs}${permTab("red-lines", "Red lines")}</div></div>
    <div class="ai-perms" role="tabpanel" aria-label="${AG[t] ? AG[t].name : "Red lines"}">${AG[t] ? agentConfig(t) : escConfig()}</div>
  </div>`;
}

// Autonomy: a card like its siblings. Its body is one grey track of three
// options (Off · Suggest · Auto, ordered by how much the agent does), the picked
// one lifting white, then what that mode does with the agent's real volume.
const MODE_ICON = { off: "user", suggest: "pen", auto: "paper-plane" };
// The last 14 days of the agent's items, split the way the picked mode would
// have handled them. Same total in every mode, so the bar moves when the mode
// does. Alone in Auto = the share you accepted as is (the rate "ready for Auto"
// reads); a red line always goes to a person.
// ponytail: acceptance rate as the "sure" share, a per-item confidence if the mock grows one.
function autoSplit(k, m) {
  const total = agDaily(k).reduce((x, y) => x + y, 0);
  const never = Math.min(total, escalations.filter((e) => e.ag === k && S.escCfg.on[e.c]).length);
  const rest = total - never;
  const alone = m === "auto" ? Math.round((rest * agStats(k).rate) / 100) : 0;
  return { total, alone, you: rest - alone, never };
}
function autonomyBody(k, m) {
  const a = AG[k],
    sp = autoSplit(k, m);
  const opts = ["off", "suggest", "auto"]
    .map(
      (v) =>
        `<button type="button" role="radio" aria-checked="${m === v}" class="ai-auto__opt${m === v ? " is-on" : ""}" data-ai-modeset="${k}:${v}"><i class="ap-icon-${MODE_ICON[v]}" aria-hidden="true"></i><span><b>${MODES[v][0]}</b><span>${MODES[v][1]}</span></span></button>`,
    )
    .join("");
  const seg = (n, cls) => (n ? `<span class="ai-auto__seg ai-auto__seg--${cls}" style="flex-grow: ${n}"></span>` : "");
  const sum = sp.total
    ? `<div class="ai-auto__sum">
        <p>Of its <b>${sp.total}</b> items in the last 14 days: answers <b>${sp.alone}</b> on its own · sends you <b>${sp.you}</b> · leaves <b>${sp.never}</b> to a person</p>
        <div class="ai-auto__bar" style="--ag: ${a.color}" aria-hidden="true">${seg(sp.alone, "alone")}${seg(sp.you, "you")}${seg(sp.never, "never")}</div>
      </div>`
    : `<div class="ai-auto__sum"><p>No items in the last 14 days yet.</p></div>`;
  return `<div class="ai-auto__track" role="radiogroup" aria-label="${a.name} autonomy">${opts}</div>${sum}`;
}

// ---------- an agent's configuration (its Permissions tab)
function agentConfig(k) {
  const a = AG[k],
    st = agStats(k),
    m = S.mode[k];
  const g = S.gEdit[k] ?? S.guide[k],
    dirty = g !== S.guide[k];
  const rec = m === "suggest" && st.ready;
  const learned = S.log.filter((e) => e.ag === k && e.why && e.act !== "resolved").sort((x, y) => y.t - x.t);
  const srcIcon = (x) => (/\.\w+\//.test(x) ? "link" : "file--text");
  return `
    <header class="ai-perms__id"><h2 class="ai-perms__name">${a.name}</h2><p>${esc(a.role)}</p><button type="button" class="ap-link standalone" data-ai-go="/inbox/review/${k}">Review<i class="ap-icon-arrow-right"></i></button></header>
    <section class="ai-panelcard ai-pcard ai-auto" aria-label="Autonomy">
      <header><h3>Autonomy</h3><p>How much ${a.name} does without asking you</p></header>
      ${autonomyBody(k, m)}
      ${rec ? note("info", `<b>${a.name} is ready for Auto.</b> You accepted ${st.rate}% of its suggestions as is (${st.acc} of ${st.rev}).`, `<button type="button" class="ap-link standalone" data-ai-agact="${k}:you">See what it would have done</button>`) : ""}
    </section>
    ${pcard(
      "Guidelines",
      `${a.name} follows these on every item. Brief it like a teammate: what to say, what never to say, when to leave it to you.`,
      `<div class="ap-textarea-field"><textarea rows="4" data-ai-guide="${k}" aria-label="${a.name} guidelines">${esc(g)}</textarea></div>
      <div class="ai-config__foot">${dirty ? `<button type="button" class="ap-button ghost grey" data-ai-gcancel="${k}">Cancel</button>` : ""}<button type="button" class="ap-button primary blue" data-ai-gsave="${k}" ${dirty ? "" : "disabled"}>Save guidelines</button></div>`,
    )}
    ${
      learned.length
        ? pcard(
            "From your feedback",
            "Reasons you gave when you refused a suggestion. Add one to the guidelines so it sticks.",
            `<div class="ai-rows">${learned
              .slice(0, 5)
              .map(
                (e) =>
                  `<div class="ai-row">${avatar(e.a, e.net)}<div><b>“${esc(e.why)}”</b><span>${DONE[e.act]} on ${esc(e.a)}'s ${KIND[e.kind].toLowerCase()} · ${rel(e.t)}</span></div><button type="button" class="ap-link standalone" data-ai-gadd="${e.lid}">Add to guidelines</button></div>`,
              )
              .join("")}</div>`,
          )
        : ""
    }
    ${pcard(
      "Sources",
      `What ${a.name} reads to answer`,
      `<div class="ai-rows">${a.sources.map((x) => `<div class="ai-row"><span class="ai-pcard__icon" aria-hidden="true"><i class="ap-icon-${srcIcon(x)}"></i></span><div><b>${esc(x)}</b></div></div>`).join("")}</div>
      <div><button type="button" class="ap-button ghost grey" data-ai-addsrc><i class="ap-icon-plus"></i>Add source</button></div>`,
    )}`;
}

// ---------- Escalations' rules (the red lines)
function escConfig() {
  const C = S.escCfg,
    on = Object.values(C.on).filter(Boolean).length;
  return `
    <header class="ai-perms__id"><h2 class="ai-perms__name">Red lines</h2><p>What makes an agent stop and send an item to a person, whatever its autonomy.</p></header>
    ${pcard(
      "When to escalate",
      `${on} of ${Object.keys(ECASE).length} cases on`,
      `<div class="ai-rows">${Object.entries(ECASE)
        .map(
          ([k, c]) =>
            `<div class="ai-row ${C.on[k] ? "" : "is-off"}"><span class="ai-case" aria-hidden="true"><i class="ap-icon-${c.i}"></i></span><div><b>${c.l}</b><span>${c.d}</span>${k === "crisis" ? `<span class="ai-threshold">From <span class="ap-input-group"><input type="number" min="3" max="99" data-ai-escspike value="${C.spike}" aria-label="Number of negative comments"></span> negative comments in 1 h</span>` : ""}</div><label class="ap-toggle-container"><input type="checkbox" role="switch" data-ai-esccase="${k}" ${C.on[k] ? "checked" : ""} aria-label="${c.l}"><i></i></label></div>`,
        )
        .join("")}</div>`,
    )}
    ${pcard(
      "Who gets them",
      "One person for every case. They can assign each item to someone else.",
      `<div class="ai-radios ai-radios--3">${Object.entries(TEAM)
        .map(
          ([k, mb]) =>
            `<label class="ap-radio-card card ai-radio"><input type="radio" name="ai-escown" data-ai-escown="${k}" ${C.owner === k ? "checked" : ""}><span class="ai-radio__who">${teamAvatar(k)}<span><b>${mb.n}</b><span>${mb.r}</span></span></span></label>`,
        )
        .join("")}</div>`,
    )}
    ${pcard("Notify them by", "", `<div class="ai-checks"><label class="ap-checkbox-container"><input type="checkbox" data-ai-escnt="email" ${C.email ? "checked" : ""}><i></i><span>Email</span></label><label class="ap-checkbox-container"><input type="checkbox" data-ai-escnt="slack" ${C.slack ? "checked" : ""}><i></i><span>Slack · #customer-care</span></label></div>`)}`;
}
// Escalations: the To review chassis. The brief card (the red mark, one sentence,
// three named figures), then the queue in its band, one at a time or as a list,
// then what the team resolved, in the Activity table.
export function escPage() {
  const o = escOpen(),
    done = S.log.filter((e) => e.act === "resolved").length;
  const owner = S.escCfg.owner === "me" ? "you get" : `${TEAM[S.escCfg.owner].n} gets`;
  const who = S.escCfg.owner === "me" ? "You get" : `${TEAM[S.escCfg.owner].n} gets`;
  // Why the agents stopped: one entry per case that has items, most first.
  const why = Object.entries(o.reduce((m, e) => ((m[e.c] = (m[e.c] || 0) + 1), m), {})).sort((x, y) => y[1] - x[1]);
  // The whole page's reasons, so they sit in the brief card, not the queue's head.
  const whyList = why.length
    ? `<div class="ai-eswhy"><span class="ai-brief__k">Why they stopped</span><ul>${why.map(([c, n]) => `<li><i class="ap-icon-${ECASE[c].i}" aria-hidden="true"></i>${ECASE[c].l}<b>${n}</b></li>`).join("")}</ul></div>`
    : "";
  const head = `<header class="ai-agenthead"><span class="ai-agenthead__tools"><button type="button" class="ap-link standalone" data-ai-actlog="all" aria-haspopup="dialog">See activity</button><button type="button" class="ap-icon-button transparent" data-ai-go="/inbox/permissions/red-lines" aria-label="When to escalate" data-tooltip="When to escalate"><i class="ap-icon-cog"></i></button></span></header>`;
  const brief = `<section class="ai-brief" aria-label="Escalations">
    <div class="ai-brief__say"><span class="ai-brief__mark ai-brief__mark--esc" aria-hidden="true"><i class="ap-icon-flag"></i></span><p class="ai-brief__line">${
      o.length
        ? `<b>${o.length} ${o.length === 1 ? "item waits" : "items wait"} for a person.</b> ${who} notified.`
        : `Nothing waits for a person. ${who} notified when an agent stops.`
    }</p></div>
    ${briefFig("Waiting on a person", o.length, { sub: o.length ? `Oldest ${ago(o[0].at)}` : "All caught up" })}
    ${briefFig("Resolved this week", done, { sub: "By your team" })}
    ${briefFig("Median time to resolve", 3, { unit: "hours" })}
    ${whyList}
  </section>`;
  const cur = o.find((e) => e.id === S.escCur) || o[0];
  if (cur) S.escCur = cur.id;
  const i = Math.max(0, o.indexOf(cur));
  const qhead = o.length
    ? `<div class="ai-review__head">${
        S.view === "stack"
          ? `<span class="ai-review__count" aria-live="polite"><b>${i + 1}</b> of ${o.length}</span>`
          : `<span class="ai-review__count"><b>${o.length}</b> to handle</span>`
      }<span class="ai-bar__end">${viewTabs()}</span></div>`
    : "";
  const body = !o.length
    ? empty(
        "rounded-check",
        "Nothing to handle",
        `When an agent stops on something risky, it lands here and ${owner} notified.`,
      )
    : S.view === "stack"
      ? stack(escCard(cur), o.length - 1) + pileNav(o.length, "data-ai-escskip")
      : `<div class="ai-list">${o.map(escCard).join("")}</div>`;
  const rows = logRows(),
    shown = rows.slice(0, S.logN);
  const log = rows.length
    ? `<div class="ai-esclog">${actTable(shown, { pick: false })}</div>` +
      (rows.length > shown.length
        ? `<div class="ai-esclog__more"><button type="button" class="ap-button ghost grey" data-ai-logmore>Show ${Math.min(12, rows.length - shown.length)} more</button></div>`
        : "")
    : empty("history", "Nothing resolved yet", "What your team resolves shows here.");
  return `<div class="ai-page ai-review">${head}${brief}
    <div class="ai-review__band"><section class="ai-review__queue" aria-label="To handle">${qhead}${body}</section></div>
    <section class="ai-section" aria-label="Resolved" id="ai-log"><header class="ai-section__head"><h2>Resolved</h2><p>Escalations your team closed</p></header>${log}</section>
  </div>`;
}

// ---------- Activity (/inbox/activity): everything the agents did, by day; a
// row opens its detail on the right.
const NOUN = {
  comment: "comment",
  reply: "reply",
  dm: "message",
  mention: "mention",
  review: "review",
  spike: "comment",
};
// What it did, the person left out: the panel's head already names them.
function did(e) {
  const n = NOUN[e.kind];
  if (e.act === "like") return `Liked the ${n}`;
  if (e.act === "likerep") return `Liked the ${n} and replied`;
  if (e.act === "hide") return `Hid the ${n}`;
  if (e.act === "delete") return `Deleted the ${n}`;
  return e.kind === "dm" ? "Answered the message" : `Replied to the ${n}`;
}
const by = (e) => (e.by === "auto" ? "On its own" : e.act === "edit" ? "You edited and approved" : "You approved");
const hhmm = (t) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
function day(t) {
  const d = new Date(t),
    n = new Date();
  const k = Math.round((new Date(n.toDateString()) - new Date(d.toDateString())) / 864e5);
  return k === 0
    ? "Today"
    : k === 1
      ? "Yesterday"
      : d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
}
const FINAL = {
  reply: "A sent reply stays online. Delete it from the network if you need to.",
  edit: "A sent reply stays online. Delete it from the network if you need to.",
  likerep: "The reply stays online, even if the like is removed.",
  delete: "A deleted comment can't be brought back.",
};
const trailing = (e) =>
  e.undone
    ? "" // the Action column already says Undone
    : REVERSIBLE.has(e.act)
      ? `<button type="button" class="ap-button stroked grey" data-ai-undo="${e.lid}"><i class="ap-icon-rotate-left" aria-hidden="true"></i><span>Undo</span></button>`
      : FINAL[e.act]
        ? `<span class="ai-act__final" data-tooltip="${FINAL[e.act]}">Final</span>`
        : "";
const handle = (e) => esc(PROF[e.prof].label.split(" · ")[1]);
const netIco = (e) => `<i class="ap-icon-${NETI[e.net]}" aria-hidden="true"></i>`;

// pick: the row opens its detail (Activity). Elsewhere the row is read only.
function actRow(e, wide, pick = true) {
  const on = S.actSel === e.lid;
  const sel = pick ? `data-ai-actsel="${e.lid}" tabindex="0" aria-selected="${on}"` : "";
  return `<tr class="${on && pick ? "selected" : ""} ${e.undone ? "is-undone" : ""} ${!pick && S.flash === e.lid ? "is-new" : ""}" ${sel}>
    <td class="ai-act__time">${hhmm(e.t)}</td>
    <td><div class="ap-table-cell-content">${agAvatar(e.ag, 24)}${wide ? `<span class="ap-table-cell-text ai-act__agname">${AG[e.ag].name}</span>` : `<span class="ai-sr">${AG[e.ag].name}</span>`}</div></td>
    <td class="ai-act__msgcell"><div class="ap-table-cell-content">${avatar(e.a, e.net, 32)}<div class="ap-table-cell-text-container"><span class="ap-table-cell-text bold">${esc(e.a)}</span><span class="ap-table-cell-description ai-act__clip">${KIND[e.kind]} · “${esc(e.txt)}”</span></div></div></td>
    <td class="ai-act__outcell"><div class="ap-table-cell-text-container">${doneStatus(e)}${e.out ? `<span class="ap-table-cell-description ai-act__clip">“${esc(e.out)}”</span>` : e.act === "resolved" && e.why ? `<span class="ap-table-cell-description ai-act__clip">“${esc(e.why)}”</span>` : ""}</div></td>
    ${wide ? `<td><div class="ap-table-cell-content ai-act__prof">${netIco(e)}<span class="ap-table-cell-text">${handle(e)}</span></div></td><td>${byWho(e)}</td>` : ""}
    <td class="right">${trailing(e)}</td>
  </tr>`;
}

// What a hide means, under the card's title (the other actions say it all in the title).
const OUTCOME = { hide: ["eye-off", "Hidden from the public. The author still sees it."] };
const UNDO = { like: "Undo removes the like.", hide: "Undo shows the comment again." };
function onPost(pid) {
  const p = POSTS[pid];
  return `<div class="ai-act__post"><span class="ai-thumb">${art(pid)}</span><div><p>${esc(p.cap)}</p><span>${NETN[p.net]} · ${p.date} · ${kf(p.likes)} likes · ${p.comments} comments</span></div></div>`;
}

// The reference is the item card of the review queue: the person in the head (who,
// state, kind · profile · when), then the agent's card, one grey-05 band: its tile and
// what it did, the reply in its tint, the outcome, then what you can still do behind the
// card's only hairline. Below, on white: the conversation it answered, then why it could.
// Up and down walk the list as it's filtered; disabled at either end.
function step(e, d, icon, label) {
  const rows = activityRows(),
    i = rows.findIndex((r) => r.lid === e.lid);
  const off = i < 0 || !rows[i + d];
  return `<button type="button" class="ap-icon-button transparent" data-ai-actstep="${d}" aria-label="${label}" data-tooltip="${label}" ${off ? "disabled" : ""}><i class="ap-icon-chevron-${icon}"></i></button>`;
}
function actDetail(e) {
  const a = AG[e.ag],
    canUndo = !e.undone && REVERSIBLE.has(e.act),
    ty = TYI[e.kind] || TYI.comment;
  const line = (icon, text) =>
    `<p class="ai-act__line"><i class="ap-icon-${icon}" aria-hidden="true"></i><span>${text}</span></p>`;
  const foot = canUndo
    ? `<div class="ai-act__acts"><button type="button" class="ap-button stroked grey" data-ai-undo="${e.lid}"><i class="ap-icon-rotate-left" aria-hidden="true"></i><span>Undo</span></button><span>${UNDO[e.act]} Nothing else changes.</span></div>`
    : line(
        e.undone ? "rotate-left" : "lock-on",
        e.undone ? `Undone.${e.id ? " The item is back in its agent's queue." : ""}` : FINAL[e.act],
      );
  return `<aside class="ai-ovpanel ai-act__detail" style="--c: ${a.color}" aria-label="What ${a.name} did">
    <header class="ai-ovpanel__head">${avatar(e.a, e.net, 40)}<div class="ai-agent__name"><div class="ai-agent__title"><h2>${esc(e.a)}</h2>${doneStatus(e)}</div>
      <span class="ai-meta"><span><i class="ap-icon-${ty[0]}" aria-hidden="true"></i>${KIND[e.kind]}</span><span>${netIco(e)}${handle(e)}</span><span>${day(e.t)} ${hhmm(e.t)}</span></span></div>
      <span class="ai-ovpanel__tools">${step(e, -1, "up", "Previous")}${step(e, 1, "down", "Next")}<button type="button" class="ap-icon-button transparent" data-ai-actclose aria-label="Close" data-tooltip="Close"><i class="ap-icon-close"></i></button></span></header>
    <div class="ai-ovpanel__body">
      <section class="ai-act__card" aria-label="What ${a.name} did">
        <div class="ai-act__cardhead">${agAvatar(e.ag, 32)}<div><h3>${did(e)}</h3><span class="ai-meta"><span>${a.name}</span><span>${by(e)}</span><span>${hhmm(e.t)}</span></span></div></div>
        <div class="ai-act__cardbody">
          ${e.out ? `<p class="ai-act__reply">${esc(e.out)}</p>` : ""}
          ${OUTCOME[e.act] ? line(OUTCOME[e.act][0], OUTCOME[e.act][1]) : ""}
          <div class="ai-act__foot">${foot}</div>
        </div>
      </section>
      <section class="ai-act__conv" aria-label="Conversation"><h3>Conversation</h3>
        ${e.post && POSTS[e.post] ? onPost(e.post) : ""}
        <div class="ai-thread__msg">${avatar(e.a, e.net, 32)}<div class="ai-thread__body"><span class="ai-thread__who"><b>${esc(e.a)}</b>${KIND[e.kind]} · ${handle(e)}</span><p class="ai-thread__bubble">${esc(e.txt)}</p></div></div>
      </section>
      <section class="ai-act__why" aria-label="Why it could"><h3>Why it could<button type="button" class="ap-link standalone" data-ai-go="/inbox/permissions/${e.ag}">Edit</button></h3>
        <div class="ai-act__decided">${byWho(e)}<p>${e.by === "auto" ? `${a.name} was in Auto: it acted without asking you.` : e.act === "edit" ? "You edited its suggestion, then approved it." : "You approved its suggestion as is."}</p></div>
        <div class="ai-ovpanel__guide"><p>${esc(S.guide[e.ag])}</p></div>
      </section>
    </div>
  </aside>`;
}

// The Activity table, grouped by day. Escalations reuses it read only (pick: false).
function actTable(rows, { wide = true, pick = true } = {}) {
  const groups = [];
  for (const e of rows) {
    const d = day(e.t);
    if (groups.at(-1)?.d !== d) groups.push({ d, rows: [] });
    groups.at(-1).rows.push(e);
  }
  return `<table class="ap-table outer-border header-background ${pick ? "clickable-rows" : ""} ai-act__table">
    <colgroup><col class="ai-act__c-time"><col class="ai-act__c-ag${wide ? "" : " is-icon"}"><col><col class="ai-act__c-act">${wide ? `<col class="ai-act__c-prof"><col class="ai-act__c-by">` : ""}<col class="ai-act__c-end"></colgroup>
    <thead><tr><th>Time</th><th>Agent</th><th>Message</th><th>Action</th>${wide ? "<th>Profile</th><th>Decided by</th>" : ""}<th class="right"><span class="ai-sr">Undo</span></th></tr></thead>
    ${groups.map((g) => `<tbody><tr class="ai-act__dayrow"><th colspan="${wide ? 7 : 5}" scope="colgroup">${g.d}<span class="ap-counter normal grey">${g.rows.length}</span></th></tr>${g.rows.map((e) => actRow(e, wide, pick)).join("")}</tbody>`).join("")}
  </table>`;
}

export function activityPage() {
  const rows = activityRows();
  const cur = S.actSel && actionsById(S.actSel);
  const tab = (f, label) =>
    `<button type="button" role="tab" class="ap-tabs-tab ${S.actF === f ? "active" : ""}" aria-selected="${S.actF === f}" data-ai-actf="${f}">${label}<span class="ap-counter normal ${S.actF === f ? "blue" : "grey"}">${actCount(f)}</span></button>`;
  const filtered = afActive();
  // With the detail open, Profile and Decided by leave the row: the detail says both.
  const table = rows.length
    ? actTable(rows, { wide: !cur })
    : empty(
        filtered ? "filter" : "history",
        filtered ? "Nothing matches these filters" : "No activity here",
        filtered ? "Try another search, or clear the filters." : "Your agents haven't done anything of this kind yet.",
        filtered ? `<button type="button" class="ap-button stroked grey" data-ai-clear>Clear filters</button>` : "",
      );
  return `<div class="ai-act ${cur ? "has-detail" : ""}">
    <div class="ai-act__list">
      <div class="ai-act__bar">
        <div class="ap-tabs ai-tabs"><div class="ap-tabs-nav" role="tablist">${tab("all", "All")}${tab("auto", "On its own")}${tab("you", "You approved")}${tab("undone", "Undone")}</div></div>
        <div class="ai-act__barrow">
          <div class="ap-input-group ai-act__search"><i class="ap-icon-search" aria-hidden="true"></i><input type="text" data-ai-actq placeholder="Search activity" value="${esc(S.actQ)}" aria-label="Search people, messages and replies"></div>
          ${["ag", "prof", "act", "kind"].map(multiSelect).join("")}
          ${filtered ? `<button type="button" class="ap-link standalone" data-ai-clear>Clear filters</button>` : ""}
          <span class="ai-act__count">${rows.length} action${rows.length === 1 ? "" : "s"}</span>
        </div>
      </div>
      ${table}
    </div>
    ${cur ? actDetail(cur) : ""}
  </div>`;
}
const actionsById = (lid) => S.log.find((e) => e.lid === lid);
