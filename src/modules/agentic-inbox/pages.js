// Agentic Inbox — the four pages: the Overview (/inbox/agents), an agent's feed
// (/inbox/agents/:key), Escalations (/inbox/escalations) and Permissions
// (/inbox/permissions[/:key]). Every agent's config and the escalation rules
// live on Permissions only: scoped to the Inbox agents, never a global page
// (DECISIONS « A settings surface must not aggregate »).

import {
  INBOX_ESCALATION_CASES as ECASE,
  INBOX_POSTS as POSTS,
  INBOX_PROFILES as PROF,
  INBOX_TEAM as TEAM,
} from "../../mocks.js?v=3065";
import {
  AG,
  S,
  agDaily,
  agProfiles,
  agStats,
  allPending,
  autoReady,
  countBy,
  escOpen,
  isUnfiltered,
  logRows,
  queue,
  REVERSIBLE,
  actCount,
  activityRows,
} from "./state.js?v=3065";
import {
  DONE,
  KIND,
  ME,
  NETI,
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
  logTable,
  NETN,
  ago,
  modePill,
  rel,
  stack,
  queuePos,
  stackFoot,
  teamAvatar,
  toggle,
  viewTabs,
} from "./ui.js?v=3065";

const stat = (l, v) => `<div><dt>${l}</dt><dd>${v}</dd></div>`;

// ---------- Overview: a grid of agents, the picked one in a panel on the right
const netIcon = (p) => `<i class="ap-icon-${NETI[PROF[p].net]}" title="${esc(PROF[p].label)}" aria-hidden="true"></i>`;
function agentCard(k) {
  const a = AG[k],
    st = agStats(k),
    m = S.mode[k],
    profs = agProfiles(k),
    total = agDaily(k).reduce((x, y) => x + y, 0);
  const fig = (v, l) => `<span class="ai-agent__fig"><b>${v}</b><span>${l}</span></span>`;
  return `<button type="button" class="ai-agent ${m === "off" ? "is-off" : ""} ${S.ovSel === k ? "is-sel" : ""}" style="--c: ${a.color}" data-ai-ovsel="${k}" aria-pressed="${S.ovSel === k}">
    <span class="ai-agent__head">${agAvatar(k, 40)}<span class="ai-agent__name"><span class="ai-agent__title"><b>${a.name}</b>${modePill(k)}</span><span>${a.role}</span></span></span>
    <span class="ai-agent__figs">${fig(m === "off" ? "–" : st.todo, m === "off" ? "not running" : "to review")}${fig(st.rate + "%", "accepted as is")}${fig(total, "handled in 14 days")}</span>
    ${chart(k, true)}
    <span class="ai-agent__profs"><span class="ai-agent__nets">${profs.map(netIcon).join("")}</span>Works on ${profs.length} profile${profs.length > 1 ? "s" : ""}</span>
  </button>`;
}
function escBand() {
  const o = escOpen();
  if (!o.length) return "";
  return note(
    "warning",
    "flag",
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
// standing tools), then what waits on you (absent when nothing does), Details as
// label │ value rows, the 14 days, the guidelines, the last actions as a feed.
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
function panelAsk(k, st) {
  const a = AG[k],
    feed = (cls) => `<button type="button" class="ap-button ${cls}" data-ai-go="/inbox/agents/${k}">Open feed</button>`;
  const ask = (title, body, acts) =>
    `<section class="ai-ask" aria-label="Waiting on you"><h3>${title}</h3><p>${body}</p><div class="ai-ask__acts">${acts}</div></section>`;
  if (autoReady(k))
    return ask(
      `${a.name} is ready to work on its own`,
      `You approved ${st.rate}% of its suggestions as is (${st.acc} of ${st.rev}). In Auto, it acts when it's sure and sends you the rest.`,
      `<button type="button" class="ap-button primary orange" data-ai-setmode="${k}:auto" data-ai-undoable>Switch to Auto</button>${st.todo ? feed("stroked grey") : ""}`,
    );
  if (S.mode[k] === "off")
    return ask(`${a.name} is off`, "New items stay in your regular inbox until you turn it back on.", toggle(k));
  if (st.todo)
    return S.mode[k] === "auto"
      ? ask(
          `${st.todo} item${st.todo > 1 ? "s" : ""} waiting for you`,
          "It handles what it's sure about on its own. These need your call.",
          feed("primary blue"),
        )
      : ask(
          `${st.todo} suggestion${st.todo > 1 ? "s" : ""} to review`,
          "Each one has an answer ready. Nothing goes out until you approve it.",
          feed("primary blue"),
        );
  return "";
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
  const row = (l, v) => `<div><dt>${l}</dt><dd>${v}</dd></div>`;
  const line = (e) => {
    const auto = e.by === "auto";
    return `<li>${auto ? agAvatar(k, 24) : `<span class="ap-avatar size-24" aria-hidden="true">${ME}</span>`}<div class="ai-feed__main">
      <p><b>${auto ? a.name : "You"}</b> ${VERB[e.act] || DONE[e.act].toLowerCase()} ${esc(e.a)}'s ${KIND[e.kind].toLowerCase()}${e.act === "keep" ? " visible" : ""}<time>${rel(e.t)}</time></p>
      <p class="ai-feed__said">${esc(e.txt)}</p></div></li>`;
  };
  return `<aside class="ai-ovpanel" style="--c: ${a.color}" aria-label="${a.name}">
    <header class="ai-ovpanel__head">${agAvatar(k, 40)}<div class="ai-agent__name"><h2>${a.name}</h2><span>${a.role}</span></div>
      <span class="ai-ovpanel__tools"><button type="button" class="ap-icon-button transparent" data-ai-go="/inbox/agents/${k}" aria-label="Open ${a.name}'s feed" data-tooltip="Open feed"><i class="ap-icon-arrow-right"></i></button><button type="button" class="ap-icon-button transparent" data-ai-go="/inbox/permissions/${k}" aria-label="${a.name} permissions" data-tooltip="Permissions"><i class="ap-icon-cog"></i></button><span class="ai-ovpanel__sep" aria-hidden="true"></span><button type="button" class="ap-icon-button transparent" data-ai-ovclose aria-label="Close" data-tooltip="Close"><i class="ap-icon-close"></i></button></span></header>
    <div class="ai-ovpanel__body">
      ${panelAsk(k, st)}
      <section aria-label="Details"><h3>Details</h3><dl class="ai-props">
        ${row("Mode", `<span class="ai-ovpanel__inline">${modePill(k)}${toggle(k)}</span>`)}
        ${row("Accepted as is", `${st.rate}%<span class="ai-hint">${st.acc} of ${st.rev}</span>`)}
        ${row("Escalates to", `<span class="ai-ovpanel__inline"><span class="ap-avatar size-24" aria-hidden="true">${owner.i}</span>${owner.n}</span>`)}
        ${row(
          "Profiles",
          agProfiles(k)
            .map((p) => `<span class="ai-ovpanel__inline">${netIcon(p)}${esc(PROF[p].label.split(" · ")[1])}</span>`)
            .join(""),
        )}
        ${row("Sources", a.sources.map((x) => `<span class="ap-status grey">${esc(x)}</span>`).join(""))}
      </dl></section>
      <section aria-label="Handled"><h3>Handled<span class="ai-hint">${total} in the last 14 days</span></h3>${chart(k)}</section>
      <section aria-label="Guidelines"><h3>Guidelines<button type="button" class="ap-link standalone" data-ai-go="/inbox/permissions/${k}">Edit</button></h3><div class="ai-ovpanel__guide ${S.ovMore ? "is-open" : ""}"><p>${esc(S.guide[k])}</p></div>${
        // ponytail: length stands in for "clamped"; measure the <p> if guidelines get short lines
        S.guide[k].length > 140
          ? `<button type="button" class="ap-link standalone" data-ai-ovmore>${S.ovMore ? "Show less" : "Show all"}</button>`
          : ""
      }</section>
      <section aria-label="Last actions"><h3>Last actions<button type="button" class="ap-link standalone" data-ai-go="/inbox/activity">See all</button></h3>${
        recent.length
          ? `<ol class="ai-feed">${recent.map(line).join("")}</ol>`
          : `<p class="ai-hint">Nothing handled yet.</p>`
      }</section>
    </div>
  </aside>`;
}
export function overview() {
  return `<div class="ai-ov ${S.ovSel ? "has-panel" : ""}">
    <div class="ai-ov__main"><div class="ai-page">
      ${escBand()}
      <section class="ai-agents" aria-label="Agents">${Object.keys(AG).map(agentCard).join("")}</section>
    </div></div>
    ${S.ovSel ? agentPanel(S.ovSel) : ""}
  </div>`;
}

// ---------- the agent's feed
const FLABEL = { prof: ["Profile", "All profiles"], kind: ["Type", "All types"] };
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
export const filterOptions = (f) => FOPTS[f]();
function multiSelect(f) {
  const opts = FOPTS[f](),
    sel = S.f[f],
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
          <span class="ap-select-option-badge">${countBy((x) => x[f] === o.v)}</span>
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
function filterBar(q) {
  const n = q.filter((x) => S.sel.has(x.id)).length,
    all = q.length && n === q.length;
  const cur = Math.max(
    0,
    q.findIndex((x) => x.id === S.cur),
  );
  const left = n
    ? `<span class="ai-bar__count">${n} selected</span>${BULK[bulkSet(S.agSel)].map(([k, icn, l, prim]) => `<button type="button" class="ap-button ${prim ? "primary blue" : "stroked grey"}" data-ai-bulk="${k}"><i class="ap-icon-${icn}"></i>${l}</button>`).join("")}<button type="button" class="ap-link standalone" data-ai-selnone>Clear</button>`
    : `${["prof", "kind"].map(multiSelect).join("")}${postFilter()}${S.wa ? `<button type="button" class="ap-filter-chip" aria-pressed="true" data-ai-waclear aria-label="Remove filter Accepted by you">Accepted by you<i class="ap-icon-close" aria-hidden="true"></i></button>` : ""}${isUnfiltered() ? "" : `<button type="button" class="ap-link standalone" data-ai-clear>Clear filters</button>`}`;
  return `<div class="ai-bar ai-bar--sticky">
    <label class="ap-checkbox-container" data-tooltip="Select all"><input type="checkbox" data-ai-selall ${all ? "checked" : ""} ${q.length ? "" : "disabled"} aria-label="Select all ${q.length} items"><i></i></label>
    ${left}<span class="ai-bar__end">${S.view === "stack" ? queuePos(q.length, cur) : ""}${viewTabs()}</span>
  </div>`;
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
      `${a.name} is off`,
      "It doesn't read new items. They stay in your regular inbox. Turn it on with the toggle next to its name.",
    );
  if (!isUnfiltered())
    return empty(
      "All caught up",
      "Nothing to review with these filters.",
      `<button type="button" class="ap-button stroked grey" data-ai-clear>Clear filters</button>`,
    );
  if (autoReady(k)) {
    const st = agStats(k);
    return empty(
      "All caught up",
      `You approved ${st.rate}% of ${a.name}'s suggestions as is. Let it handle the next ones on its own.`,
      `<button type="button" class="ap-button primary orange" data-ai-setmode="${k}:auto" data-ai-undoable>Turn on Auto</button><button type="button" class="ap-link standalone" data-ai-wa="${k}">See what it would have done</button>`,
    );
  }
  return empty(
    "All caught up",
    S.mode[k] === "auto"
      ? `${a.name} handles new items on its own. What it isn't sure about lands here.`
      : "New items land here as they come in.",
  );
}
// The DS infobox; `close` is the autohide key of a dismissible one.
const note = (variant, icon, html, actions, close) =>
  `<div class="ap-infobox ${variant}" role="note"><i class="ap-icon-${icon}" aria-hidden="true"></i><div class="ap-infobox-content"><div class="ap-infobox-texts"><span class="ap-infobox-message">${html}</span></div>${actions}</div>${
    close
      ? `<button type="button" class="ap-infobox-close" data-ai-autohide="${close}" aria-label="Dismiss"><i class="ap-icon-close" aria-hidden="true"></i></button>`
      : ""
  }</div>`;
function agentHead(k) {
  const a = AG[k],
    st = agStats(k),
    m = S.mode[k];
  return `<section class="ai-head" aria-label="${a.name}">
    <div class="ai-head__title">${agAvatar(k, 40)}<h1>${a.name}</h1>${modePill(k)}${toggle(k)}<button type="button" class="ap-icon-button transparent" data-ai-go="/inbox/permissions/${k}" aria-label="${a.name} permissions" data-tooltip="Permissions"><i class="ap-icon-cog"></i></button></div>
    <p>${esc(a.role)}</p>
    <dl class="ai-stats ${m === "off" ? "is-off" : ""}">${stat("To review", m === "off" ? "–" : st.todo)}${stat("Accepted as is", st.rate + "%")}${stat("Handled since Sunday", st.handled)}${stat("Refused by you", st.refused)}</dl>
  </section>`;
}
export function agentPage() {
  const k = S.agSel,
    a = AG[k],
    st = agStats(k),
    m = S.mode[k];
  const top = agentHead(k);
  const q = queue();
  const nEsc = escOpen().filter((e) => e.ag === k).length;
  const escNote = nEsc
    ? note(
        "warning",
        "flag",
        `<b>${nEsc} item${nEsc > 1 ? "s" : ""} escalated by ${a.name}.</b> ${nEsc > 1 ? "They're" : "It's"} with a person, not in this feed.`,
        `<button type="button" class="ap-link standalone" data-ai-go="/inbox/escalations">See escalations</button>`,
      )
    : "";
  const nudge =
    q.length && autoReady(k) && !S.autoHide.has(k)
      ? note(
          "info",
          "sparkles",
          `<b>${a.name} is ready for Auto.</b> You approved ${st.rate}% of its suggestions as is (${st.acc} of ${st.rev}).`,
          `<button type="button" class="ap-button stroked grey" data-ai-setmode="${k}:auto" data-ai-undoable>Turn on Auto</button>`,
          k,
        )
      : q.length && m === "auto" && !S.autoHide.has(k + ":auto")
        ? note(
            "success",
            "rounded-check",
            `<b>${a.name} is in Auto.</b> Only the items it couldn't handle on its own land here.`,
            `<button type="button" class="ap-link standalone" data-ai-tolog>See what it handled</button>`,
            k + ":auto",
          )
        : "";
  const postNote = S.post
    ? note(
        "info",
        "post",
        `Items from the post published <b>${POSTS[S.post].date}</b>`,
        `<button type="button" class="ap-link standalone" data-ai-postclear>Clear</button>`,
      )
    : "";
  let feed;
  if (m === "off") feed = emptyQueue(k);
  else {
    const cur = q.find((x) => x.id === S.cur) || q[0];
    if (cur) S.cur = cur.id;
    const list = !q.length
      ? emptyQueue(k)
      : S.view === "stack"
        ? stack(card(cur), q.length - 1) + stackFoot(q.length, "data-ai-skip")
        : `<div class="ai-list">${q.map((x) => card(x)).join("")}</div>`;
    feed = `${filterBar(q)}${S.bulkRf ? bulkPanel() : ""}<section class="ai-feed" aria-label="To review">${escNote}${nudge}${postNote}${list}</section>`;
  }
  return `<div class="ai-page">${top}${feed}
    <section class="ai-section" aria-label="Activity" id="ai-log"><header class="ai-section__head"><h2>Activity</h2><p>Everything ${a.name} did, on its own or with you</p></header>${logTable(logRows())}</section>
  </div>`;
}

// ---------- Permissions: one column. The agents, each opening in place
// (/inbox/permissions/:key), then the red lines. Each setting has one control,
// each fact shows once; sections inside a card are split by hairlines, never
// nested cards.
const MODEN = (m) => Object.values(S.mode).filter((v) => v === m).length;
const block = (title, hint, body) =>
  `<div class="ai-block"><header><h4>${title}</h4>${hint ? `<p>${hint}</p>` : ""}</header>${body}</div>`;
function permRow(k) {
  const a = AG[k],
    open = k === S.permOpen;
  return `<div class="ai-perm ${open ? "is-open" : ""}" id="perm-${k}">
    <button type="button" class="ai-perm__head" data-ai-go="/inbox/permissions${open ? "" : "/" + k}" aria-expanded="${open}" aria-controls="perm-${k}-body">
      ${agAvatar(k)}<span class="ai-perm__name"><b>${a.name}</b><span>${esc(a.role)}</span></span>${modePill(k)}<i class="ap-icon-chevron-down ai-perm__chev" aria-hidden="true"></i>
    </button>
    ${open ? `<div class="ai-perm__body" id="perm-${k}-body">${agentConfig(k)}</div>` : ""}
  </div>`;
}
export function permsPage() {
  return `<div class="ai-page ai-page--narrow">
    <p class="ai-lede">What your agents may do without asking you first. <b>${MODEN("auto")}</b> in Auto · <b>${MODEN("suggest")}</b> in Suggest · <b>${MODEN("off")}</b> off.</p>
    <section class="ai-panelcard ai-perms" aria-label="Agents"><header><h3>Agents</h3><p>Open one to set how much it does on its own</p></header><div>${Object.keys(AG).map(permRow).join("")}</div></section>
    <section class="ai-panelcard" id="red-lines" aria-label="Red lines"><header><h3>Red lines</h3><p>These always go to a person, whatever each agent's autonomy</p></header>${escConfig()}</section>
  </div>`;
}

// ---------- an agent's configuration (inside its open row)
function agentConfig(k) {
  const a = AG[k],
    st = agStats(k),
    m = S.mode[k];
  const g = S.gEdit[k] ?? S.guide[k],
    dirty = g !== S.guide[k];
  const rec = m === "suggest" && st.ready;
  const learned = S.log.filter((e) => e.ag === k && e.why && e.act !== "resolved").sort((x, y) => y.t - x.t);
  const radio = (v) => `<label class="ap-radio-card card ai-radio">
      <input type="radio" name="ai-mode-${k}" value="${v}" ${m === v ? "checked" : ""} data-ai-modeset="${k}:${v}">
      <span class="ai-radio__text"><span class="ai-radio__title">${MODES[v][0]}${v === "auto" && rec ? `<span class="ap-status blue">Recommended</span>` : ""}</span>
        <span>${MODES[v][1]}</span>
        ${v === "auto" && rec ? `<span class="ai-radio__why">You approved ${st.rate}% of its suggestions as is (${st.acc} of ${st.rev}).</span><button type="button" class="ap-link standalone" data-ai-wa="${k}">See what it would have done</button>` : ""}
      </span></label>`;
  return `
    ${block("Autonomy", "", `<div class="ai-radios ai-radios--3" role="radiogroup" aria-label="${a.name} autonomy">${radio("off")}${radio("suggest")}${radio("auto")}</div>`)}
    ${block(
      "Guidelines",
      `${a.name} follows these on every item`,
      `<div class="ap-textarea-field"><textarea rows="3" data-ai-guide="${k}" aria-label="${a.name} guidelines">${esc(g)}</textarea></div>
      <div class="ai-config__foot"><span class="ai-hint">Brief it like a teammate: what to say, what never to say, when to leave it to you.</span>${dirty ? `<button type="button" class="ap-button ghost grey" data-ai-gcancel="${k}">Cancel</button>` : ""}<button type="button" class="ap-button primary blue" data-ai-gsave="${k}" ${dirty ? "" : "disabled"}>Save guidelines</button></div>`,
    )}
    ${
      learned.length
        ? block(
            "From your feedback",
            "Reasons you gave when you refused a suggestion",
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
    ${block("Sources", `What ${a.name} reads to answer`, `<div class="ai-srcs">${a.sources.map((x) => `<span class="ap-status grey">${esc(x)}</span>`).join("")}<button type="button" class="ap-button ghost grey" data-ai-addsrc><i class="ap-icon-plus"></i>Add source</button></div>`)}
    <div class="ai-block ai-block--foot"><button type="button" class="ap-link standalone" data-ai-go="/inbox/agents/${k}">Open ${a.name}'s feed</button></div>`;
}

// ---------- Escalations' rules (the red lines)
function escConfig() {
  const C = S.escCfg;
  return `
    ${block(
      "Who gets them",
      "One person for every case. They can assign each item to someone else.",
      `<div class="ai-radios ai-radios--3">${Object.entries(TEAM)
        .map(
          ([k, mb]) =>
            `<label class="ap-radio-card card ai-radio"><input type="radio" name="ai-escown" data-ai-escown="${k}" ${C.owner === k ? "checked" : ""}><span class="ai-radio__who">${teamAvatar(k)}<span><b>${mb.n}</b><span>${mb.r}</span></span></span></label>`,
        )
        .join("")}</div>`,
    )}
    ${block("Notify them by", "", `<div class="ai-checks"><label class="ap-checkbox-container"><input type="checkbox" data-ai-escnt="email" ${C.email ? "checked" : ""}><i></i><span>Email</span></label><label class="ap-checkbox-container"><input type="checkbox" data-ai-escnt="slack" ${C.slack ? "checked" : ""}><i></i><span>Slack · #customer-care</span></label></div>`)}
    ${block(
      "When to escalate",
      "What makes an agent stop and send an item to a person",
      `<div class="ai-rows">${Object.entries(ECASE)
        .map(
          ([k, c]) =>
            `<div class="ai-row ${C.on[k] ? "" : "is-off"}"><span class="ai-case" aria-hidden="true"><i class="ap-icon-${c.i}"></i></span><div><b>${c.l}</b><span>${c.d}</span>${k === "crisis" ? `<span class="ai-threshold">From <span class="ap-input-group"><input type="number" min="3" max="99" data-ai-escspike value="${C.spike}" aria-label="Number of negative comments"></span> negative comments in 1 h</span>` : ""}</div><label class="ap-toggle-container"><input type="checkbox" role="switch" data-ai-esccase="${k}" ${C.on[k] ? "checked" : ""} aria-label="${c.l}"><i></i></label></div>`,
        )
        .join("")}</div>`,
    )}`;
}
export function escPage() {
  const o = escOpen(),
    done = S.log.filter((e) => e.act === "resolved").length;
  const owner = S.escCfg.owner === "me" ? "you get" : `${TEAM[S.escCfg.owner].n} gets`;
  const who = S.escCfg.owner === "me" ? "You get" : `${TEAM[S.escCfg.owner].n} gets`;
  // Why the agents stopped: one row per case that has items, most first.
  const why = Object.entries(o.reduce((m, e) => ((m[e.c] = (m[e.c] || 0) + 1), m), {})).sort((x, y) => y[1] - x[1]);
  const head = `<section class="ai-eshead" aria-label="Escalations">
    <div class="ai-eshead__main">
      <div class="ai-eshead__count">
        <p class="ai-eshead__n"><b>${o.length}</b><span>${o.length === 1 ? "item waits" : "items wait"} for a person</span></p>
        <p>Your agents stopped on these and never act on them alone.</p>
        ${o.length ? `<p class="ai-eshead__old">The oldest came in ${ago(o[0].at)}. ${who} notified.</p>` : ""}
      </div>
      ${
        why.length
          ? `<div class="ai-eshead__why"><h2>Why they stopped</h2><ul>${why
              .map(
                ([c, n]) =>
                  `<li><span class="ai-case" aria-hidden="true"><i class="ap-icon-${ECASE[c].i}"></i></span><span>${ECASE[c].l}</span><b>${n}</b></li>`,
              )
              .join("")}</ul></div>`
          : ""
      }
    </div>
    <div class="ai-eshead__foot">
      <dl class="ai-eshead__stats">${stat("Resolved this week", done)}${stat("Median time to resolve", "3 h")}</dl>
      <button type="button" class="ap-button stroked grey" data-ai-redlines><i class="ap-icon-cog" aria-hidden="true"></i><span>When to escalate</span></button>
    </div>
  </section>`;
  const cur = o.find((e) => e.id === S.escCur) || o[0];
  if (cur) S.escCur = cur.id;
  const none = empty(
    "Nothing to handle",
    `When an agent stops on something risky, it lands here and ${owner} notified.`,
  );
  const list = !o.length
    ? none
    : S.view === "stack"
      ? stack(escCard(cur), o.length - 1) + stackFoot(o.length, "data-ai-escskip")
      : `<div class="ai-list">${o.map(escCard).join("")}</div>`;
  return `<div class="ai-page">${head}
    <div class="ai-bar ai-bar--sticky ai-bar--esc"><h2>To handle</h2>${S.view === "stack" ? queuePos(o.length, Math.max(0, o.indexOf(cur))) : ""}<span class="ai-bar__end">${viewTabs()}</span></div>
    <section class="ai-feed" aria-label="To handle">${list}</section>
    <section class="ai-section" aria-label="Activity" id="ai-log"><header class="ai-section__head"><h2>Activity</h2><p>Escalations resolved by your team</p></header>${logTable(logRows())}</section>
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
function did(e) {
  const n = NOUN[e.kind];
  if (e.act === "like") return `Liked ${e.a}'s ${n}`;
  if (e.act === "likerep") return `Liked and replied to ${e.a}'s ${n}`;
  if (e.act === "hide") return `Hid a ${n} from ${e.a}`;
  if (e.act === "delete") return `Deleted a ${n} from ${e.a}`;
  return e.kind === "dm" ? `Answered ${e.a}'s message` : `Replied to ${e.a}'s ${n}`;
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
    ? `<span class="ap-status grey">Undone</span>`
    : REVERSIBLE.has(e.act)
      ? `<button type="button" class="ap-button stroked grey" data-ai-undo="${e.lid}"><i class="ap-icon-rotate-left" aria-hidden="true"></i><span>Undo</span></button>`
      : `<span class="ai-act__final" data-tooltip="${FINAL[e.act]}">Final</span>`;
const prof = (e) => `<i class="ap-icon-${NETI[e.net]}" aria-hidden="true"></i>${esc(PROF[e.prof].label)}`;

function actRow(e) {
  const on = S.actSel === e.lid;
  return `<div class="ai-act__row ${on ? "is-current" : ""} ${e.undone ? "is-undone" : ""}" data-ai-actsel="${e.lid}" role="button" tabindex="0" aria-pressed="${on}">
    <span class="ai-act__time">${hhmm(e.t)}</span>${agAvatar(e.ag)}
    <span class="ai-act__what"><b>${esc(did(e))}</b><span>${by(e)} · ${AG[e.ag].name} · ${NETN[e.net]}</span></span>
    <span class="ai-act__end">${trailing(e)}</span>
  </div>`;
}

function actDetail(e) {
  const a = AG[e.ag];
  const outcome = e.out
    ? `<div class="ai-bubble ai-act__sent" style="--c: ${a.color}"><span class="ai-bubble__text">${esc(e.out)}</span></div>`
    : `<p class="ai-act__note">${{ like: "Liked it.", hide: "Hidden from the public. The author still sees it.", delete: `Deleted from ${NETN[e.net]}.` }[e.act]}</p>`;
  const why =
    e.by === "auto"
      ? `<p>${a.name} is in Auto: it acts on these without asking you.</p><button type="button" class="ap-link standalone" data-ai-go="/inbox/permissions/${e.ag}">${a.name} permissions</button>`
      : `<p>${e.act === "edit" ? "You edited its suggestion, then approved it." : "You approved its suggestion as is."}</p>`;
  const back = e.undone
    ? `<p>Undone. ${e.id ? "The item is back in its agent's queue." : ""}</p>`
    : REVERSIBLE.has(e.act)
      ? `<div class="ai-act__back"><p>${e.act === "like" ? "Removes the like." : "Shows the comment again."}</p><button type="button" class="ap-button primary blue" data-ai-undo="${e.lid}"><i class="ap-icon-rotate-left" aria-hidden="true"></i><span>Undo</span></button></div>`
      : `<p>${FINAL[e.act]}</p>`;
  return `<aside class="ai-act__detail" aria-label="What ${a.name} did">
    <header class="ai-act__dhead">${agAvatar(e.ag, 40)}<div><h2>${esc(did(e))}</h2><span>${prof(e)}</span></div>
      <button type="button" class="ap-icon-button transparent" data-ai-actclose aria-label="Close" data-tooltip="Close"><i class="ap-icon-close"></i></button></header>
    <dl class="ai-act__props">
      <dt>When</dt><dd>${day(e.t)} ${hhmm(e.t)} <span>· ${ago(e.t)}</span></dd>
      <dt>Agent</dt><dd>${a.name} ${modePill(e.ag)}</dd>
      <dt>Done</dt><dd>${by(e)}</dd>
    </dl>
    <section><h3>What happened</h3>
      <div class="ai-act__msg">${avatar(e.a, e.net)}<div><b>${esc(e.a)}</b><span>${KIND[e.kind]}</span><p>“${esc(e.txt)}”</p></div></div>
      ${outcome}
    </section>
    <section><h3>Why it could</h3>${why}</section>
    <section><h3>Taking it back</h3>${back}</section>
  </aside>`;
}

export function activityPage() {
  const rows = activityRows();
  const cur = S.actSel && actionsById(S.actSel);
  const tab = (f, label) =>
    `<button type="button" role="tab" class="ap-tabs-tab ${S.actF === f ? "active" : ""}" aria-selected="${S.actF === f}" data-ai-actf="${f}">${label}<span class="ap-counter normal ${S.actF === f ? "blue" : "grey"}">${actCount(f)}</span></button>`;
  const groups = [];
  for (const e of rows) {
    const d = day(e.t);
    if (groups.at(-1)?.d !== d) groups.push({ d, rows: [] });
    groups.at(-1).rows.push(e);
  }
  const list = groups.length
    ? groups
        .map(
          (g) =>
            `<section class="ai-act__day" aria-label="${g.d}"><h2>${g.d}<span class="ap-counter normal grey">${g.rows.length}</span></h2>${g.rows.map(actRow).join("")}</section>`,
        )
        .join("")
    : empty(
        "No activity here",
        S.actQ ? "Nothing matches your search." : "Your agents haven't done anything of this kind yet.",
      );
  return `<div class="ai-act ${cur ? "has-detail" : ""}">
    <div class="ai-act__list">
      <div class="ai-act__bar">
        <div class="ap-tabs ai-tabs"><div class="ap-tabs-nav" role="tablist">${tab("all", "All")}${tab("auto", "On its own")}${tab("you", "You approved")}${tab("undone", "Undone")}</div></div>
        <div class="ap-input-group ai-act__search"><i class="ap-icon-search" aria-hidden="true"></i><input type="text" data-ai-actq placeholder="Search activity" value="${esc(S.actQ)}" aria-label="Search activity"></div>
      </div>
      ${list}
    </div>
    ${cur ? actDetail(cur) : ""}
  </div>`;
}
const actionsById = (lid) => S.log.find((e) => e.lid === lid);
