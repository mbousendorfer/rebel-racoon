// Agentic Inbox — the shared pieces: avatars, the item card, the escalation
// card, the refusal panel, the activity log, the Why popover and the side panel.
// Plain strings escaped with esc(); every hook is a data-ai-* attribute that
// screen.js handles by delegation.

import { escapeHtml as esc } from "../../utils.js?v=3224";
import {
  INBOX_ESCALATION_CASES as ECASE,
  INBOX_INTENTS as TH,
  INBOX_POSTS as POSTS,
  INBOX_PROFILES as PROF,
  INBOX_SOURCE_PAGES as PAGE,
  INBOX_TEAM as TEAM,
} from "../../mocks.js?v=3224";
import { AG, MIN, S, agOf, items, queue } from "./state.js?v=3224";
import { renderAvatar } from "../../social-profiles.js?v=3224";
import { renderEmptyState } from "../../components/empty-state.js?v=3224";

export { esc };
export const ME = TEAM.me.i;
export const NETI = {
  IG: "instagram-official",
  FB: "facebook-official",
  TT: "tiktok-official",
  LI: "linkedin-official",
};
export const NETN = { IG: "Instagram", FB: "Facebook", TT: "TikTok", LI: "LinkedIn" };
export const KIND = {
  comment: "Comment",
  reply: "Reply",
  dm: "Direct message",
  mention: "Mention",
  review: "Review",
  spike: "Comments",
};
export const DONE = {
  edit: "Edited and sent",
  reply: "Replied",
  like: "Liked",
  likerep: "Liked and replied",
  hide: "Hidden",
  delete: "Deleted",
  keep: "Kept visible",
  refuse: "Suggestion refused",
  resolved: "Escalation resolved",
};
const DONEC = {
  edit: "green",
  reply: "green",
  like: "green",
  likerep: "green",
  hide: "grey",
  delete: "red",
  keep: "blue",
  refuse: "grey",
  resolved: "green",
};
export const MODES = {
  off: ["Off", "It doesn't read new items. They stay in your inbox, and you answer them."],
  suggest: ["Suggest", "It drafts an answer to every new item. Nothing goes out until you send it."],
  auto: ["Auto", "It answers what it's sure about on its own, and sends you the rest."],
};
export const TYI = {
  comment: ["single-chat-bubble", "Comment"],
  reply: ["double-chat-bubbles", "Reply"],
  dm: ["envelope", "Direct message"],
  mention: ["at", "Mention"],
  review: ["star", "Review"],
};
// The link names what the panel's head says (KIND).
const VIEWL = Object.fromEntries(Object.entries(KIND).map(([k, v]) => [k, `View ${v.toLowerCase()}`]));
const PTITLE = { comment: "Post", reply: "Post", dm: "Conversation", review: "Review", mention: "Mention" };

// ---------- small bits
export const rel = (t) => {
  const m = Math.round((Date.now() - t) / MIN);
  return m < 1 ? "now" : m < 60 ? m + " min" : m < 1440 ? Math.round(m / 60) + " h" : Math.round(m / 1440) + " d";
};
export const ago = (t) => (rel(t) === "now" ? "just now" : rel(t) + " ago");
export const kf = (v) => (v >= 1000 ? (v / 1000).toFixed(1).replace(".0", "") + "K" : v);
const initials = (name) =>
  String(name)
    .replace(/[^\p{L}\s]/gu, " ")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase() || "?";
// One avatar, the DS's: a person (initials, the network badge), you, a teammate,
// or an agent (its icon on its tint). renderAvatar escapes the initials.
export const avatar = (name, net, size = 24) =>
  renderAvatar({ initials: initials(name), network: net && NETN[net].toLowerCase(), size });
export const brandAvatar = (net, size = 24) => avatar("H", net, size);
export const meAvatar = (size = 32) => renderAvatar({ initials: ME, size });
export const teamAvatar = (k, size = 32) => renderAvatar({ initials: TEAM[k].i, size });
export const agAvatar = (k, size = 32) =>
  `<span class="ap-avatar size-${size} ai-agav" style="--c: ${AG[k].color}" title="${AG[k].name}" aria-hidden="true"><i class="${AG[k].icon}"></i></span>`;
// Who acted, said the same way everywhere: the agent on its own, or you.
export const byWho = (e) =>
  e.by === "auto"
    ? `<span class="ai-act__by"><i class="ap-icon-sparkles" aria-hidden="true"></i>On its own</span>`
    : `<span class="ai-act__by">${meAvatar(24)}${e.act === "edit" ? "You, edited" : "You"}</span>`;
// What was done to an item, or Undone.
export const doneStatus = (e) =>
  e.undone
    ? `<span class="ap-status grey">Undone</span>`
    : `<span class="ap-status ${DONEC[e.act]}">${DONE[e.act]}</span>`;
const agBadge = (k) =>
  `<span class="ai-agb" style="--c: ${AG[k].color}"><i class="${AG[k].icon}" aria-hidden="true"></i>${AG[k].name}${S.mode[k] === "auto" ? `<span class="ai-agb__auto">Auto</span>` : ""}</span>`;
export const art = (pid) => {
  const p = POSTS[pid];
  return `<svg viewBox="0 0 80 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="ai-g${pid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.c1}"/><stop offset="1" stop-color="${p.c2}"/></linearGradient></defs><rect width="80" height="100" fill="url(#ai-g${pid})"/><rect x="26" y="38" width="28" height="38" rx="5" fill="${p.jar}" opacity=".92"/><rect x="29" y="32" width="22" height="7" rx="2" fill="${p.jar}" opacity=".7"/></svg>`;
};
const stars = (n) =>
  `<span class="ai-stars" aria-label="${n} stars out of 5">${"★".repeat(n)}<span>${"★".repeat(5 - n)}</span></span>`;
export const modePill = (k) => {
  const m = S.mode[k];
  return `<span class="ap-status ${m === "auto" ? "green" : "grey"}">${MODES[m][0]}</span>`;
};
// The repo's empty state, its icon saying the state: rounded-check (caught up),
// pause (off), filter (nothing matches), history (nothing done yet).
export const empty = (icon, title, body, actions = "") =>
  renderEmptyState({
    icon: `ap-icon-${icon}`,
    title,
    body,
    actionHtml: actions ? `<div class="ai-empty__actions">${actions}</div>` : "",
    wrapperClass: "session__empty ai-empty",
  });

// ---------- the suggestion side of a card
function parts(x) {
  const t = TH[x.th],
    aid = t.ag,
    a = AG[aid],
    reply = t.act === "reply",
    like = t.act === "like";
  const blank = (reply || like) && !String(x.d || "").trim();
  const editing = S.editing === x.id || blank;
  const draft = editing ? (S.ed[x.id] ?? x.d ?? "") : (x.d ?? "");
  const who = editing ? meAvatar() : agAvatar(aid);
  let bub, acts;
  if (reply || like) {
    if (editing) {
      bub = `<textarea class="ai-bubble ai-bubble--edit" rows="2" data-ai-draft="${x.id}" aria-label="Your reply" placeholder="${blank ? `${a.name} has no suggestion for this one. Write your reply…` : "Write your reply…"}">${esc(draft)}</textarea>`;
      acts = [
        `<button type="button" class="ap-button primary blue" data-ai-do="${x.id}:${blank ? "reply" : "edit"}" data-ai-acc="${x.id}" ${String(draft).trim() ? "" : "disabled"}><i class="ap-icon-paper-plane"></i>Send</button>`,
        blank ? "" : `<button type="button" class="ap-button ghost grey" data-ai-ecancel="${x.id}">Cancel</button>`,
      ];
    } else {
      bub = `<div class="ai-bubble" style="--c: ${a.color}" data-ai-bubedit="${x.id}" title="Click to edit"><span class="ai-bubble__text">${esc(draft)}</span><button type="button" class="ap-icon-button transparent" data-ai-edit="${x.id}" aria-label="Edit the suggestion" data-tooltip="Edit"><i class="ap-icon-pen"></i></button></div>`;
      acts = [
        `<button type="button" class="ap-button primary blue" data-ai-do="${x.id}:${like ? "likerep" : "reply"}"><i class="ap-icon-check"></i>${like ? "Approve" : "Approve and send"}</button>`,
        `<button type="button" class="ap-button stroked grey" data-ai-do="${x.id}:refuse"><i class="ap-icon-close"></i>Refuse</button>`,
        like
          ? `<button type="button" class="ap-button ghost grey" data-ai-do="${x.id}:like"><i class="ap-icon-heart"></i>Like only</button>`
          : "",
      ];
    }
  } else {
    const alt = t.act === "hide" ? "delete" : "hide",
      ic = t.act === "hide" ? "eye-off" : "trash";
    bub = `<div class="ai-bubble ai-bubble--action" style="--c: ${a.color}"><i class="ap-icon-${ic}" aria-hidden="true"></i><span class="ai-bubble__text">${t.act === "hide" ? "Hide" : "Delete"} this ${x.k === "dm" ? "message" : "comment"} · ${t.tag}</span></div>`;
    acts = [
      `<button type="button" class="ap-button primary blue" data-ai-do="${x.id}:${t.act}"><i class="ap-icon-${ic}"></i>${t.act === "hide" ? "Hide" : "Delete"}</button>`,
      `<button type="button" class="ap-button stroked grey" data-ai-do="${x.id}:${alt}"><i class="ap-icon-${alt === "hide" ? "eye-off" : "trash"}"></i>${alt === "hide" ? "Hide" : "Delete"}</button>`,
      `<button type="button" class="ap-button stroked grey" data-ai-do="${x.id}:keep"><i class="ap-icon-eye-on"></i>Keep visible</button>`,
    ];
  }
  // Why, said under the answer rather than behind an icon: the agent's one-line
  // reason, « Check before sending » when it isn't sure; Sources opens the popover.
  const why = `<p class="ai-rwhy ${x.warn ? "is-warn" : ""}"><i class="ap-icon-${x.warn ? "warning" : "info"}" aria-hidden="true"></i><span>${x.warn ? "<b>Check before sending.</b> " : ""}${esc(x.why)}</span><button type="button" class="ap-link standalone" data-ai-why="${x.id}" aria-haspopup="dialog" aria-expanded="${S.why === x.id}" aria-label="Sources for this suggestion">Sources</button></p>`;
  // The decision first in the review card; a panel footer keeps the DS order, the primary last on the right.
  return {
    sug: `<div class="ai-reply">${bub}${who}</div>${why}`,
    acts: acts.join(""),
    actsEnd: [...acts].reverse().join(""),
    like,
  };
}

function refusePanel(x, set) {
  const a = AG[agOf(x)],
    keep = set === "mod";
  return `<div class="ai-refuse" role="group" aria-label="Why refuse">
    <div class="ai-refuse__head"><b>${keep ? "Why keep it visible?" : "Why refuse this suggestion?"}</b><span>${a.name} learns from it</span></div>
    <div class="ap-textarea-field"><textarea rows="2" data-ai-rwhy="${x.id}" aria-label="Your feedback" placeholder="${keep ? `Tell ${a.name} why it should stay visible` : `Tell ${a.name} what was wrong. Ex: we never share prices in public`}">${esc(S.rr)}</textarea></div>
    <div class="ai-refuse__foot"><span>Saved in the activity log</span><button type="button" class="ap-button ghost grey" data-ai-rcancel>Cancel</button><button type="button" class="ap-button primary blue" data-ai-rsend="${x.id}:${keep ? "keep" : "refuse"}" ${S.rr.trim() ? "" : "disabled"}>${keep ? "Keep visible" : "Refuse suggestion"}</button></div>
  </div>`;
}
const refuseSet = (x) => (agOf(x) === "moderation" ? "mod" : TH[x.th].act === "like" ? "like" : "reply");

// ---------- the item card: one reading column, their message, the answer under it, why
export function card(x, { overview = false } = {}) {
  const aid = agOf(x),
    a = AG[aid],
    pt = parts(x),
    ty = TYI[x.k];
  const selectable = S.page === "agent";
  const lead = selectable
    ? `<span class="ai-card__pick"><label class="ap-checkbox-container" data-tooltip="Select"><input type="checkbox" data-ai-sel="${x.id}" ${S.sel.has(x.id) ? "checked" : ""} aria-label="Select ${esc(x.a)}"><i></i></label>${avatar(x.a, x.net, 32)}</span>`
    : `<span class="ai-card__pick">${avatar(x.a, x.net, 32)}</span>`;
  const menu =
    S.menu === x.id
      ? `<div class="ap-action-dropdown ai-menu" role="menu"><button type="button" class="ap-action-dropdown-item" role="menuitem" data-ai-agset="${aid}"><i class="ap-icon-cog"></i><span class="ap-action-dropdown-item-label">Go to ${a.name} configuration</span></button></div>`
      : "";
  return `<article class="ai-card ${S.sel.has(x.id) ? "is-selected" : ""} ${S.sel.size ? "is-picking" : ""}" id="ai-it-${x.id}">
    <header class="ai-card__head">${lead}
      <div class="ai-card__who"><b>${esc(x.a)}</b><span class="ai-meta"><span><i class="ap-icon-${ty[0]}" aria-hidden="true"></i>${ty[1]}</span><span>${kf(x.f)} followers</span><span>${ago(x.at)}</span></span></div>
      ${overview ? agBadge(aid) : ""}
      <div class="ai-overflow"><button type="button" class="ap-icon-button transparent" data-ai-menu="${x.id}" aria-haspopup="menu" aria-expanded="${S.menu === x.id}" aria-label="More actions"><i class="ap-icon-more"></i></button>${menu}</div>
    </header>
    <div class="ai-rthread">
      <div class="ai-rthread__in">
        ${x.par ? `<div class="ai-parent"><span>Reply to</span><b>${esc(x.par.a)}</b><span>“${esc(x.par.t)}”</span></div>` : ""}
        ${x.stars ? stars(x.stars) : ""}
        <p class="ai-msg">${esc(x.t)}</p>
      </div>
      <div class="ai-rthread__out">${pt.sug}</div>
    </div>
    <footer class="ai-card__tray">${S.refusing === x.id ? refusePanel(x, refuseSet(x)) : `${pt.acts}<button type="button" class="ap-link standalone ai-card__open" data-ai-panel="${x.id}" aria-haspopup="dialog">${VIEWL[x.k]}<i class="ap-icon-arrow-right"></i></button>`}</footer>
  </article>`;
}

// ---------- the escalation card: the item card, with why it was escalated on top
export function escCard(e) {
  const c = ECASE[e.c],
    spike = e.k === "spike",
    a = AG[e.ag];
  const who = spike ? `Your ${NETN[e.net]} post` : esc(e.a);
  const av = spike ? `<span class="ai-thumb">${art(e.post)}</span>` : avatar(e.a, e.net);
  const meta = spike
    ? `<span><i class="ap-icon-single-chat-bubble" aria-hidden="true"></i>${e.n} comments</span><span>“${esc(POSTS[e.post].cap)}”</span>`
    : `<span><i class="ap-icon-${TYI[e.k][0]}" aria-hidden="true"></i>${TYI[e.k][1]}</span><span>${kf(e.f)} followers</span><span>${ago(e.at)}</span>`;
  const inn = spike
    ? `<div class="ai-samples">${e.samples.map(([n, tx]) => `<div>${avatar(n, e.net)}<b>${esc(n)}</b><span>${esc(tx)}</span></div>`).join("")}<button type="button" class="ap-link standalone" data-ai-ext="the ${e.n} comments">See all ${e.n} comments</button></div>`
    : `${e.stars ? stars(e.stars) : ""}<p class="ai-msg">${esc(e.t)}</p>`;
  const editing = !spike && !e.msgs.length && (S.escEd === e.id || !e.d);
  const draft = S.ed2[e.id] ?? e.d ?? "";
  let out = "";
  if (e.msgs.length)
    out =
      e.msgs
        .map(
          (m) =>
            `<div class="ai-reply"><div class="ai-bubble ai-bubble--sent"><span class="ai-bubble__text">${esc(m.t)}</span></div>${meAvatar()}</div>`,
        )
        .join("") + `<span class="ai-sent">Sent ${ago(e.msgs[e.msgs.length - 1].at)}</span>`;
  else if (editing)
    out = `<div class="ai-reply"><textarea class="ai-bubble ai-bubble--edit" rows="2" data-ai-escdraft="${e.id}" aria-label="Your reply" placeholder="${a.name} didn't write a reply for this one. Write yours…">${esc(draft)}</textarea>${meAvatar()}</div>`;
  else if (!spike)
    out = `<div class="ai-reply"><div class="ai-bubble" style="--c: ${a.color}" data-ai-escbub="${e.id}" title="Click to edit"><span class="ai-bubble__text">${esc(draft)}</span><button type="button" class="ap-icon-button transparent" data-ai-escedit="${e.id}" aria-label="Edit the reply" data-tooltip="Edit"><i class="ap-icon-pen"></i></button></div>${agAvatar(e.ag)}</div>`;
  const canSend = !spike && !e.msgs.length;
  // The review card's order: the decision first, the other way out after it, the post on the right.
  const acts = `${canSend ? `<button type="button" class="ap-button primary blue" data-ai-escsend="${e.id}" ${draft.trim() ? "" : "disabled"}><i class="ap-icon-paper-plane"></i>Send reply</button>` : ""}<button type="button" class="ap-button ${canSend ? "stroked grey" : "primary blue"}" data-ai-escres="${e.id}"><i class="ap-icon-check"></i>Mark as resolved</button>${spike ? `<button type="button" class="ap-link standalone ai-card__open" data-ai-ext="the post">Open post<i class="ap-icon-external-link"></i></button>` : ""}`;
  return `<article class="ai-card" id="ai-esc-${e.id}">
    <div class="ai-esc-why"><span class="ai-case" aria-hidden="true"><i class="ap-icon-${c.i}"></i></span><div><b>Escalated · ${c.l}</b><span>${esc(e.why)} ${esc(e.did)}</span></div>${agBadge(e.ag)}</div>
    <header class="ai-card__head"><span class="ai-card__pick">${av}</span><div class="ai-card__who"><b>${who}</b><span class="ai-meta">${meta}</span></div></header>
    <div class="ai-rthread"><div class="ai-rthread__in">${inn}</div>${spike ? "" : `<div class="ai-rthread__out">${out}</div>`}</div>
    <footer class="ai-card__tray">${acts}</footer>
  </article>`;
}

// ---------- stack (one card, two ghost layers) or list
export function stack(cardHtml, rest) {
  return `<div class="ai-stack">${[1, 2]
    .slice(0, Math.min(2, rest))
    .map((k) => `<span class="ai-stack__layer l${k}" aria-hidden="true"></span>`)
    .join("")}${cardHtml}</div>`;
}
// Stack │ List: two icon buttons, the current one pressed. The count is said
// once, by the queue's own « 1 of N ».
export const viewTabs = () =>
  `<span class="ai-viewsw" role="group" aria-label="View">${[
    ["stack", "view-cards", "One at a time"],
    ["list", "view-list", "List"],
  ]
    .map(
      ([v, i, l]) =>
        `<button type="button" class="ap-icon-button ${S.view === v ? "stroked blue" : "transparent"}" aria-pressed="${S.view === v}" data-ai-view="${v}" aria-label="${l}" data-tooltip="${l}"><i class="ap-icon-${i}"></i></button>`,
    )
    .join("")}</span>`;
// The one pager: « 1 of 6 », previous, next. In the queue's bar and the item panel.
const stackNav = (n, i, attr) =>
  n
    ? `<span class="ai-snav"><span><b>${i + 1}</b> of ${n}</span><button type="button" class="ap-icon-button transparent" ${attr}="-1" aria-label="Previous" ${n < 2 ? "disabled" : ""}><i class="ap-icon-chevron-left"></i></button><button type="button" class="ap-icon-button transparent" ${attr}="1" aria-label="Next" ${n < 2 ? "disabled" : ""}><i class="ap-icon-chevron-right"></i></button></span>`
    : "";

// ---------- Why popover: reasoning, the guideline followed, the pages read
function reasoning(x) {
  const aid = agOf(x),
    g = S.guide[aid].match(/[^.]+\./g)?.map((z) => z.trim()) || [S.guide[aid]];
  const w = x.why.toLowerCase(),
    t = x.t.toLowerCase();
  let gi = 0,
    pages = [],
    miss = null;
  if (aid === "lead") {
    gi = x.dm ? 1 : 0;
    pages = [PAGE.shop(x.dm ? x.dm.split(" · ")[0] : "Product catalog")];
    if (/discovery/.test(t + (x.dm || ""))) {
      gi = 2;
      pages.push(PAGE.bf);
    }
    if (/gift box/.test(t)) pages.push(PAGE.gift);
    if (/ship|canada/.test(t)) pages.push(PAGE.ship);
  } else if (aid === "support") {
    if (/health|charged|refund/.test(w + t)) {
      gi = 2;
      pages = /charged|refund/.test(t) ? [PAGE.returns, PAGE.hist("Sarah promised an email 2 days ago")] : [];
      miss = /health/.test(w) ? "Nothing in your sources covers skin reactions. Left for you to answer." : null;
    } else if (/negative review/.test(w)) {
      gi = 1;
      pages = [PAGE.faq];
    } else if (/pets/.test(w)) {
      pages = [PAGE.faq];
      miss = "No page says if the Linen Mist is safe for pets. Add it to your FAQ to get a full answer next time.";
    } else pages = [/ship/.test(w + t) ? PAGE.ship : PAGE.faq];
  } else if (aid === "partnerships") {
    gi = /pricing|price/.test(t) ? 2 : 0;
    pages = [x.k === "mention" ? PAGE.creator : PAGE.whole];
  } else if (aid === "engagement") {
    gi = x.d ? 1 : 0;
    pages = [PAGE.voice];
  } else {
    pages = [PAGE.rules];
    if (/real comment last week/.test(w))
      pages.push(PAGE.hist("Left a real comment on your Amber Night post last week"));
  }
  return { g: g[gi] || g[0], pages, miss };
}
export function whyPopover(x) {
  const aid = agOf(x),
    r = reasoning(x),
    act = TH[x.th].act;
  return `<div class="ai-whypop__head"><b>Why this ${act === "reply" || act === "like" ? "reply" : "action"}</b><button type="button" class="ap-icon-button transparent" data-ai-whyclose aria-label="Close"><i class="ap-icon-close"></i></button></div>
    <div class="ai-whypop__body">
      <section><h4>Reasoning</h4><p>${esc(x.why)}</p></section>
      <section><h4>Sources used</h4><ul class="ai-sources">
        <li><i class="ap-icon-bookmark" aria-hidden="true"></i><span><span class="ai-sources__k">Guideline followed</span><q>${esc(r.g)}</q></span><button type="button" class="ap-link standalone" data-ai-agset="${aid}">Edit</button></li>
        ${r.pages.map((pg) => `<li><i class="ap-icon-${pg.i}" aria-hidden="true"></i><span><span>${esc(pg.t)} <span class="ai-sources__k">· ${esc(pg.u)}</span></span><span class="ai-sources__ex">${esc(pg.ex)}</span></span><button type="button" class="ap-icon-button transparent" data-ai-ext="${esc(pg.u)}" aria-label="Open ${esc(pg.t)}"><i class="ap-icon-external-link"></i></button></li>`).join("")}
        ${r.pages.length ? "" : `<li><i class="ap-icon-web" aria-hidden="true"></i><span>No page consulted</span></li>`}
      </ul></section>
      ${r.miss ? `<p class="ai-whypop__warn"><i class="ap-icon-warning" aria-hidden="true"></i><span>${esc(r.miss)}</span></p>` : ""}
    </div>`;
}

// ---------- side panel: the item first (message, then the agent's suggestion),
// then what came before it, then the rest of the post. Three levels, shared with
// Activity's detail: the head names the person, the state, kind · profile · when;
// on white, what you decide on (their message as a bubble, the suggestion under
// it); then, in a grey-05 zone to the footer, the context in titled sections
// (the post as one row, the other comments as rows split by hairlines).
const viewOn = (net, what = "") =>
  `<button type="button" class="ap-icon-button transparent" data-ai-ext="${NETN[net]}" aria-label="View${what} on ${NETN[net]}" data-tooltip="View on ${NETN[net]}"><i class="ap-icon-external-link"></i></button>`;
// The post an item sits on, as one row: its thumb, who and when, the caption, the
// counts, and a quiet link out (the item above carries the loud one). Both panels.
export const postRow = (pid) => {
  const p = POSTS[pid];
  return `<div class="ai-postrow"><span class="ai-thumb">${art(pid)}</span><div class="ai-postrow__main"><span class="ai-postrow__by"><b>Halden &amp; Co</b><span>${NETN[p.net]} · ${p.date}</span></span><p>${esc(p.cap)}</p><span class="ai-postrow__stat">${kf(p.likes)} likes · ${p.comments} comments</span></div><button type="button" class="ap-icon-button transparent" data-ai-ext="${NETN[p.net]}" aria-label="View the post on ${NETN[p.net]}" data-tooltip="View on ${NETN[p.net]}"><i class="ap-icon-external-link"></i></button></div>`;
};
const fdate = (t) =>
  new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const SENT = { positive: "Positive", negative: "Negative", neutral: "Neutral" };
const sentiOf = (th, txt, st) =>
  th === "positive"
    ? "positive"
    : th === "insult" || (st && st <= 2) || /disappoint|garbage|crap|worst|scam/i.test(txt || "")
      ? "negative"
      : "neutral";
const statusPill = (i) => {
  if (i.status === "pending") return `<span class="ap-status blue">To review</span>`;
  const e = S.log.find((l) => l.id === i.id);
  return e ? doneStatus(e) : "";
};
// One message, as Activity shows it: the avatar, who and what, the words in a bubble.
// lead: inside the bubble, above the words (the stars); child: a step in under its parent.
// The caption of the message: when, and how it reads (neutral says nothing, so it isn't shown).
const when = (t, senti) =>
  fdate(t) +
  (senti && senti !== "neutral"
    ? ` · <i class="ap-icon-sentiment-${senti}" aria-hidden="true"></i>${SENT[senti]}`
    : "");
const msg = (o) =>
  `<div class="ai-thread__msg ${o.child ? "is-child" : ""}">${avatar(o.a, o.net, 32)}<div class="ai-thread__body"><span class="ai-thread__who"><b>${esc(o.a)}</b>${o.who}</span><p class="ai-thread__bubble">${o.lead || ""}${esc(o.txt)}</p></div></div>`;
// A row of the post's other comments: the text leads, the state sits beside the
// name, and what was done follows (our reply under it, or why it was hidden).
// Where to see it is a quiet icon (the post above carries the link); one to
// review opens in this panel. Neutral sentiment says nothing, so it isn't shown.
function otherRow(o) {
  const e = o.log;
  const meta = [
    fdate(o.t),
    ...(o.senti !== "neutral"
      ? [`<i class="ap-icon-sentiment-${o.senti}" aria-hidden="true"></i>${SENT[o.senti]}`]
      : []),
  ];
  const sent =
    e && e.out && !e.undone && /reply|edit|likerep/.test(e.act)
      ? `<div class="ai-orow__reply">${brandAvatar(o.net, 24)}<div><span class="ai-orow__by"><b>Halden &amp; Co</b>${byWho(e)}</span><p>${esc(e.out)}</p></div></div>`
      : "";
  const hid =
    e && !e.undone && (e.act === "hide" || e.act === "delete") && e.why
      ? `<p class="ai-orow__note"><i class="ap-icon-${e.act === "hide" ? "eye-off" : "trash"}" aria-hidden="true"></i>${esc(e.why)}</p>`
      : "";
  return `<li class="ai-orow">
    ${avatar(o.a, o.net, 32)}
    <div class="ai-orow__main">
      <div class="ai-orow__head"><div class="ai-card__who"><b>${esc(o.a)}</b><span class="ai-meta">${meta.map((m) => `<span>${m}</span>`).join("")}</span></div>${o.pill || ""}<button type="button" class="ap-icon-button transparent" data-ai-ext="${NETN[o.net]}" aria-label="View ${esc(o.a)}'s comment on ${NETN[o.net]}" title="View on ${NETN[o.net]}"><i class="ap-icon-external-link"></i></button></div>
      <p class="ai-orow__txt">${esc(o.txt)}</p>
      ${hid}${sent}
      ${o.id ? `<button type="button" class="ap-link standalone" data-ai-panel="${o.id}">Review it<i class="ap-icon-arrow-right"></i></button>` : ""}
    </div>
  </li>`;
}
const thread = (th) =>
  th
    .map((m) =>
      m.photo
        ? `<div class="ai-dm ai-dm--photo"><i class="ap-icon-image" aria-hidden="true"></i>${esc(m.photo)}</div>`
        : `<div class="ai-dm ${m.w === "us" ? "ai-dm--us" : ""}">${m.by ? `<small>${esc(m.by)}</small>` : ""}${esc(m.t)}</div>`,
    )
    .join("");

export function panel(x) {
  const pend = x.status === "pending",
    pt = parts(x);
  const sug = pend ? `<div class="ai-panel__sug">${pt.sug}</div>` : "";
  const senti = sentiOf(x.th, x.t, x.stars);
  let before = "",
    item,
    after = "";
  if (x.k === "comment" || x.k === "reply") {
    const po = POSTS[x.post];
    const others = [
      ...items
        .filter((i) => i.id !== x.id && i.post === x.post && (i.k === "comment" || i.k === "reply"))
        .map((i) => ({
          a: i.a,
          net: i.net,
          txt: i.t,
          t: i.at,
          senti: sentiOf(i.th, i.t, i.stars),
          pill: statusPill(i),
          id: i.status === "pending" ? i.id : null,
          log: S.log.find((l) => l.id === i.id),
        })),
      ...S.log
        .filter((e) => e.post === x.post && !e.id)
        .map((e) => ({
          a: e.a,
          net: e.net,
          txt: e.txt,
          t: e.t,
          senti: e.act === "like" || e.act === "likerep" ? "positive" : sentiOf("", e.txt),
          pill: doneStatus(e),
          log: e,
        })),
    ].sort((a, b) => b.t - a.t);
    const shown = S.pmore ? others : others.slice(0, 3);
    // The comment it answers reads right before it; the item sits a step in under it.
    before = x.par
      ? msg({ a: x.par.a, net: x.net, txt: x.par.t, who: `${KIND.comment} · ${fdate(x.at - 3 * 3600000)}` })
      : "";
    item = msg({ a: x.a, net: x.net, txt: x.t, who: when(x.at, senti), child: !!x.par });
    after = `<section aria-label="${PTITLE[x.k]}"><h3>${PTITLE[x.k]}</h3>${postRow(x.post)}</section>
      ${
        others.length
          ? `<section class="ai-panel__more" aria-label="Comments"><h3>Latest comments</h3>
        <ul class="ai-orows">${shown.map(otherRow).join("")}</ul>
        ${others.length > 3 ? `<button type="button" class="ap-link standalone" data-ai-pmore>${S.pmore ? "Show less" : `Show ${others.length - 3} more`}<i class="ap-icon-chevron-${S.pmore ? "up" : "down"}"></i></button>` : ""}
      </section>`
          : ""
      }`;
  } else if (x.k === "dm") {
    const th = x.thread || [];
    // A conversation reads in order: what was said before, then the message to answer.
    before = th.length ? `<div class="ai-thread">${thread(th)}</div>` : "";
    item = msg({
      a: x.a,
      net: x.net,
      txt: x.t,
      who: `${kf(x.f)} followers · ${th.length + 1} message${th.length ? "s" : ""} · ${fdate(x.at)}`,
    });
  } else {
    const where = x.k === "mention" ? `${x.where === "story" ? "Story" : "Post"} mention · ` : "";
    item = msg({
      a: x.a,
      net: x.net,
      txt: x.t,
      who: where + when(x.at, senti),
      lead: x.stars ? stars(x.stars) + "<br>" : "",
    });
  }
  // The head: who and the state, then kind · profile. When and how it reads sit on the message.
  const meta = [
    `<i class="ap-icon-${(TYI[x.k] || TYI.comment)[0]}" aria-hidden="true"></i>${KIND[x.k]}`,
    `<i class="ap-icon-${NETI[x.net]}" aria-hidden="true"></i>${esc(PROF[x.prof].label.split(" · ")[1] || PROF[x.prof].label)}`,
  ];
  const q = queue(),
    qi = q.findIndex((i) => i.id === x.id);
  const nav = qi >= 0 && q.length > 1 ? stackNav(q.length, qi, "data-ai-pnav") : "";
  const foot = pend
    ? S.refusing === x.id
      ? refusePanel(x, refuseSet(x))
      : `<div class="ai-panel__acts">${pt.actsEnd}</div>`
    : `<span class="ai-panel__done">Already handled.</span>`;
  return `<header class="ai-panel__head">${avatar(x.a, x.net, 40)}<div><div class="ai-panel__title"><h2>${esc(x.a)}</h2>${statusPill(x)}</div><span class="ai-meta">${meta.map((m) => `<span>${m}</span>`).join("")}</span></div>${nav}${viewOn(x.net, ` this ${KIND[x.k].toLowerCase()}`)}<button type="button" class="ap-icon-button transparent" data-ai-pclose aria-label="Close"><i class="ap-icon-close"></i></button></header>
    <div class="ai-panel__body">
      <section class="ai-panel__item" aria-label="${KIND[x.k]}">${before}${item}${sug}</section>
      ${after ? `<div class="ai-ctx">${after}</div>` : ""}
    </div>
    <footer class="ai-panel__foot">${foot}</footer>`;
}
