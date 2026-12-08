// Agentic Inbox (flag agenticInbox) — the route handlers and every interaction.
//
// One delegated listener per event type on the document while a page is
// mounted: the side panel and the Why popover live on <body> (a fixed element
// inside a transformed host would be positioned against it), so the page root
// alone wouldn't see their clicks. Teardown removes all of it.

import { navigate, getPath } from "../../router.js?v=3136";
import { isFlagOn } from "../../feature-flags.js?v=3136";
import { setTopbarActions } from "../../components/topbar.js?v=3136";
import { renderSidebar } from "../../components/sidebar.js?v=3136";
import { reviewCount } from "../../components/sidebar/new-nav.js?v=3136";
import { showToast } from "../../components/toast.js?v=3136";
import { renderPlaceholder } from "../../screens/placeholder.js?v=3136";
import { INBOX_ESCALATION_CASES as ECASE } from "../../mocks.js?v=3136";
import {
  AG,
  S,
  agOf,
  activityRows,
  agStats,
  commit,
  escalations,
  escOpen,
  items,
  nextLid,
  queue,
  resetView,
  subscribe,
} from "./state.js?v=3136";
import { DONE, MODES, NETN, panel, whyPopover } from "./ui.js?v=3136";
import {
  actDetail,
  actionsById,
  activityDrawer,
  activityPage,
  agentPage,
  agentPanel,
  escPage,
  filterOptions,
  filterSet,
  overview,
  permsPage,
} from "./pages.js?v=3136";

let target = null;
let pageKey = "";
let panelEl = null;
let scrimEl = null;
let whyEl = null;
let unsubscribe = null;
const listeners = [];
// What a click asks of the page it navigates to, applied after resetView():
// Activity filtered to one agent (and one of its tabs).
let pending = null;

// /inbox/agents, /inbox/review[/:key], /inbox/activity, /inbox/escalations,
// /inbox/permissions[/:key]. Flag OFF: the two pages the new nav names stay
// placeholders, the others go to the first. « legacy » is the old feed URL,
// /inbox/agents/:key, kept as a redirect to To review.
export function renderAgenticInbox(page) {
  return (params, el) => {
    if (!isFlagOn("agenticInbox")) {
      const path = getPath();
      if (page === "overview" || page === "esc") renderPlaceholder(path)(params, el);
      else navigate("/inbox/agents");
      return;
    }
    // A redirect replaces the history entry: Back must not land on it again.
    const redirect = (to) => location.replace("#" + to);
    if (page === "legacy") return redirect(`/inbox/review/${params.key}`);
    // To review with no agent: the first with something waiting, else the first.
    if (page === "agent" && !params.key) {
      const ks = Object.keys(AG);
      return redirect(`/inbox/review/${ks.find((k) => agStats(k).todo && S.mode[k] !== "off") || ks[0]}`);
    }
    if (params.key && !AG[params.key] && !(page === "perms" && params.key === "red-lines")) {
      navigate(page === "perms" ? "/inbox/permissions" : page === "agent" ? "/inbox/review" : "/inbox/agents");
      return;
    }
    const key = page + ":" + (params.key || "");
    if (key !== pageKey) resetView();
    const ask = pending;
    pending = null;
    if (ask?.ag) {
      S.af.ag = new Set([ask.ag]);
      S.actF = ask.actF;
    }
    pageKey = key;
    S.page = page;
    if (AG[params.key]) S.agSel = params.key;
    // Permissions: one tab per agent, then Red lines; the URL names it.
    if (page === "perms") S.permTab = params.key || Object.keys(AG)[0];
    target = el;
    topbar(page);
    mount();
    paint();
    return teardown;
  };
}

function topbar(page) {
  const path = getPath();
  const title =
    { agent: "To review", esc: "Escalations", activity: "Activity", perms: "Permissions" }[page] || "Agents";
  setTopbarActions(path, "", { left: `<h1 class="app-topbar__title">${title}</h1>` });
}

function mount() {
  teardown();
  whyEl = Object.assign(document.createElement("div"), { className: "ai-whypop", hidden: true, role: "dialog" });
  scrimEl = Object.assign(document.createElement("div"), { className: "ai-scrim" });
  panelEl = Object.assign(document.createElement("aside"), { className: "ai-panel", role: "dialog" });
  panelEl.setAttribute("aria-label", "Item");
  panelEl.setAttribute("aria-hidden", "true");
  document.body.append(whyEl, scrimEl, panelEl);
  on("click", onClick);
  on("change", onChange);
  on("input", onInput);
  on("keydown", onKey);
  on("toggle", onToggle, true);
  on("scroll", () => S.why && placeWhy(), { passive: true, capture: true });
  unsubscribe = subscribe(paint);
}
function on(type, fn, opts) {
  document.addEventListener(type, fn, opts);
  listeners.push([type, fn, opts]);
}
function teardown() {
  for (const [type, fn, opts] of listeners.splice(0)) document.removeEventListener(type, fn, opts);
  unsubscribe?.();
  unsubscribe = null;
  for (const el of [whyEl, scrimEl, panelEl]) el?.remove();
  whyEl = scrimEl = panelEl = null;
}

// ---------- paint
let navCount = -1;
// One-shot: the next paint shows a new card on top of the stack (handled or
// skipped), so its content comes in. Any other repaint leaves it still.
let arrive = false;
function paint() {
  if (!target || !target.isConnected) return;
  // The nav's To review counter follows the queue.
  if (navCount !== (navCount = reviewCount())) renderSidebar();
  target.innerHTML =
    { agent: agentPage, esc: escPage, activity: activityPage, perms: permsPage }[S.page]?.() ?? overview();
  target.querySelectorAll("textarea.ai-bubble--edit").forEach(fit);
  const tab = target.querySelector(".ai-perms__tabs .active");
  if (tab) tab.parentElement.parentElement.scrollLeft = tab.offsetLeft - 16;
  lockStack();
  if (arrive) target.querySelector(".ai-stack > .ai-card")?.classList.add("is-arriving");
  arrive = false;
  drawPanel();
  placeWhy();
}
const fit = (ta) => {
  ta.style.height = "auto";
  ta.style.height = ta.scrollHeight + 2 + "px";
};
// The stack keeps the height of the tallest card shown so far, so the actions
// don't jump from one item to the next.
// ponytail: grows as you browse; v21o measured the whole queue offscreen first.
let stackH = { key: "", h: 0 };
function lockStack() {
  const cur = target.querySelector(".ai-stack > .ai-card");
  if (!cur) return;
  const key = S.page + S.agSel + ":" + cur.offsetWidth;
  if (stackH.key !== key) stackH = { key, h: 0 };
  stackH.h = Math.max(stackH.h, cur.offsetHeight);
  cur.style.minHeight = stackH.h + "px";
}

// One side panel for the whole Inbox, on <body> over a scrim: the item (To review,
// Escalations), the activity log (« See activity »), the agent (Agents), the action
// (Activity). Its content stays while it slides out.
function drawPanel() {
  const x = S.panel && items.find((i) => i.id === S.panel);
  const log = !x && S.actLog;
  const ag = !x && !log && S.page === "overview" && S.ovSel;
  const act = !x && !log && !ag && S.page === "activity" && S.actSel && actionsById(S.actSel);
  const html = x ? panel(x) : log ? activityDrawer(log) : ag ? agentPanel(ag) : act ? actDetail(act) : "";
  panelEl.classList.toggle("is-open", !!html);
  scrimEl.classList.toggle("is-open", !!html);
  panelEl.setAttribute("aria-hidden", html ? "false" : "true");
  if (html) {
    panelEl.innerHTML = html;
    panelEl.setAttribute("aria-label", x ? "Item" : log ? "Activity" : ag ? "Agent" : "Action");
    panelEl.querySelectorAll("textarea.ai-bubble--edit").forEach(fit);
  }
}
function closeActLog() {
  const scope = S.actLog;
  S.actLog = null;
  commit();
  target.querySelector(`[data-ai-actlog="${scope}"]`)?.focus();
}
const focusClose = () => panelEl.querySelector("[data-ai-pclose], [data-ai-ovclose], [data-ai-actclose]")?.focus();
function placeWhy() {
  const x = S.why && items.find((i) => i.id === S.why);
  const btn = x && [...document.querySelectorAll(`[data-ai-why="${S.why}"]`)].filter((b) => b.offsetParent).pop();
  if (!x || !btn) {
    whyEl.hidden = true;
    S.why = null;
    return;
  }
  whyEl.innerHTML = whyPopover(x);
  whyEl.hidden = false;
  const r = btn.getBoundingClientRect(),
    w = whyEl.offsetWidth,
    h = whyEl.offsetHeight;
  let top = r.bottom + 8;
  if (top + h > innerHeight - 16) top = Math.max(16, r.top - h - 8);
  whyEl.style.left = Math.min(Math.max(16, r.left), innerWidth - w - 16) + "px";
  whyEl.style.top = top + "px";
}

// ---------- actions
const toast = (msg, undo) => showToast(msg, undo ? { action: { label: "Undo", onClick: undo } } : {});
const go = (path) => navigate(path);

function act(id, kind, why) {
  const x = items.find((i) => i.id === id);
  if (!x) return;
  const q = queue(),
    i = q.findIndex((y) => y.id === id),
    nxt = q[i + 1] || q[i - 1];
  const done = () => {
    x.status = "done";
    const e = {
      lid: nextLid(),
      ag: agOf(x),
      prof: x.prof,
      net: x.net,
      kind: x.k,
      a: x.a,
      txt: x.t,
      act: kind,
      by: "you",
      t: Date.now(),
      id,
      why,
      out: SENDS.has(kind) ? x.d : null,
      post: x.post || null,
    };
    S.log.push(e);
    S.flash = e.lid;
    S.menu = null;
    if (S.cur === id) S.cur = nxt ? nxt.id : null;
    if (S.panel === id) S.panel = nxt ? nxt.id : null;
    commit();
    toast(why ? `${DONE[kind]} · ${AG[agOf(x)].name} learns from it` : `${DONE[kind]} · ${x.a}`, () => undo(e.lid));
  };
  leave(document.getElementById("ai-it-" + id), kind === "refuse" || kind === "keep", done);
}
// A handled card leaves: in the stack it slides out (left = refused, right =
// done), in the list it folds away. Then the state moves.
function leave(el, left, then) {
  if (!el || el.closest(".ai-panel")) return then();
  el.classList.add(S.view === "stack" ? (left ? "is-leaving-left" : "is-leaving-right") : "is-folding");
  if (el.parentElement.matches(".ai-stack")) el.parentElement.classList.add("is-advancing");
  arrive = true;
  setTimeout(then, 220);
}
const SENDS = new Set(["reply", "likerep", "edit"]);
// The one way back: the row stays in the log, marked undone (Activity's Undone
// tab), and a live item goes back to its agent's queue.
function revert(e) {
  e.undone = true;
  const x = e.id && items.find((i) => i.id === e.id);
  if (x) x.status = "pending";
  return x;
}
function undo(lid) {
  const e = S.log.find((l) => l.lid === lid);
  if (!e || e.undone) return;
  const x = revert(e);
  if (x && S.page === "agent") S.cur = x.id;
  S.flash = null;
  commit();
  toast(x ? `Back in your queue · ${x.a}` : `Undone · ${UNDONE[e.act]}`);
}
const UNDONE = { like: "like removed", hide: "comment visible again" };
function bulkAct(kind, why) {
  const ids = queue()
    .filter((x) => S.sel.has(x.id))
    .map((x) => x.id);
  const ok = ids.filter((id) => {
    const x = items.find((i) => i.id === id);
    return !(["reply", "likerep"].includes(kind) && !String(S.ed[id] ?? x.d ?? "").trim());
  });
  const skipped = ids.length - ok.length;
  const lids = ok.map((id) => {
    const x = items.find((i) => i.id === id);
    x.status = "done";
    const e = {
      lid: nextLid(),
      ag: agOf(x),
      prof: x.prof,
      net: x.net,
      kind: x.k,
      a: x.a,
      txt: x.t,
      act: kind,
      by: "you",
      t: Date.now(),
      id,
      why,
      out: SENDS.has(kind) ? x.d : null,
      post: x.post || null,
    };
    S.log.push(e);
    return e.lid;
  });
  S.flash = lids[lids.length - 1];
  S.sel.clear();
  S.bulkRf = null;
  S.cur = null;
  commit();
  toast(
    `${DONE[kind]} · ${ok.length} item${ok.length > 1 ? "s" : ""}${skipped ? ` · ${skipped} left (no reply drafted)` : ""}`,
    () => {
      for (const lid of lids) revert(S.log.find((l) => l.lid === lid));
      commit();
    },
  );
}
function setMode(k, v, undoable) {
  if (S.mode[k] === v) return;
  const prev = S.mode[k];
  S.mode[k] = v;
  // Turned off, it remembers the mode it was in.
  if (v === "off") S.paused[k] = prev;
  else delete S.paused[k];
  S.cur = null;
  commit();
  toast(
    `${AG[k].name} is ${v === "off" ? "off" : "now in " + MODES[v][0]}`,
    undoable
      ? () => {
          S.mode[k] = prev;
          commit();
        }
      : null,
  );
}
function startEdit(id) {
  const x = items.find((i) => i.id === id);
  S.editing = id;
  S.ed[id] = x.d || "";
  S.refusing = null;
  commit();
  const ta = (S.panel === id ? panelEl : target).querySelector(`[data-ai-draft="${id}"]`);
  ta?.focus();
  ta?.setSelectionRange(ta.value.length, ta.value.length);
}
const clearFilters = () =>
  Object.assign(S, {
    f: { prof: new Set(), kind: new Set() },
    af: { ag: new Set(), prof: new Set(), act: new Set(), kind: new Set() },
    actQ: "",
    post: null,
    wa: null,
    openSel: null,
    logN: 12,
    flash: null,
    cur: null,
  });

function onClick(ev) {
  const t = ev.target;
  // Outside clicks close what floats.
  if (!t.closest(".ai-msel")) document.querySelectorAll(".ai-msel[open]").forEach((o) => (o.open = false));
  if (S.pvOpen && !t.closest(".ai-postfilter")) {
    S.pvOpen = false;
    commit();
  }
  if (S.why && !t.closest(".ai-whypop") && !t.closest(`[data-ai-why="${S.why}"]`)) {
    S.why = null;
    commit();
  }
  if (S.menu && !t.closest(".ai-overflow")) {
    S.menu = null;
    commit();
  }
  if (S.agPick && !t.closest(".ai-brief__pick")) {
    S.agPick = false;
    commit();
  }
  if (!t.closest(".ai-page, .ai-ovpanel, .ai-act, .ai-panel, .ai-whypop, .ai-scrim")) return;
  if (t.closest(".ai-scrim")) {
    if (S.panel) {
      S.panel = null;
      S.refusing = null;
      return commit();
    }
    if (S.actLog) return closeActLog();
    if (S.ovSel) return closeOverviewPanel();
    if (S.actSel) return closeActivityPanel();
    return;
  }

  const bub = t.closest("[data-ai-bubedit]");
  if (bub && !t.closest("button") && !getSelection().toString()) return startEdit(bub.dataset.aiBubedit);
  const ebub = t.closest("[data-ai-escbub]");
  if (ebub && !t.closest("button") && !getSelection().toString()) {
    S.escEd = ebub.dataset.aiEscbub;
    commit();
    target.querySelector(`[data-ai-escdraft="${S.escEd}"]`)?.focus();
    return;
  }
  // A control inside a clickable card acts on its own; the card doesn't open.
  if (t.closest("[data-ai-stay]") && !t.closest("button")) return;
  const b = t.closest("button, [data-ai-go], [data-ai-actsel]");
  if (!b) return;
  const d = b.dataset;
  // Autonomy's segmented control (Permissions): a segment is a button.
  if (d.aiModeset) {
    const [k, v] = d.aiModeset.split(":");
    return setMode(k, v, true);
  }

  if (d.aiGo) return go(d.aiGo);
  if (d.aiActsel) {
    S.actSel = S.actSel === +d.aiActsel ? null : +d.aiActsel;
    commit();
    return S.actSel && focusClose();
  }
  if (d.aiActf) {
    S.actF = d.aiActf;
    return commit();
  }
  if (d.aiActstep) {
    const rows = activityRows(),
      next = rows[rows.findIndex((r) => r.lid === S.actSel) + +d.aiActstep];
    if (!next) return;
    S.actSel = next.lid;
    commit();
    panelEl.querySelector(`[data-ai-actstep="${d.aiActstep}"]:not(:disabled)`)?.focus();
    return target.querySelector(`[data-ai-actsel="${next.lid}"]`)?.scrollIntoView({ block: "nearest" });
  }
  if (d.aiActclose !== undefined) return closeActivityPanel();
  if (d.aiView) {
    S.view = d.aiView;
    S.flash = null;
    return commit();
  }
  if (d.aiSkip) {
    const q = queue();
    if (q.length < 2) return;
    const i = q.findIndex((x) => x.id === S.cur);
    S.cur = q[(i + +d.aiSkip + q.length) % q.length].id;
    S.refusing = null;
    arrive = true;
    return commit();
  }
  if (d.aiEscskip) {
    const o = escOpen();
    if (o.length < 2) return;
    const i = Math.max(
      0,
      o.findIndex((e) => e.id === S.escCur),
    );
    S.escCur = o[(i + +d.aiEscskip + o.length) % o.length].id;
    S.escEd = null;
    arrive = true;
    return commit();
  }
  if (d.aiOvsel) {
    S.ovSel = S.ovSel === d.aiOvsel ? null : d.aiOvsel;
    commit();
    return S.ovSel ? focusClose() : target.querySelector(`[data-ai-ovsel="${d.aiOvsel}"]`)?.focus();
  }
  if (d.aiOvclose !== undefined) return closeOverviewPanel();
  if (d.aiLogmore !== undefined) {
    S.logN += 12;
    S.flash = null;
    return commit();
  }
  if (d.aiUndo) return undo(+d.aiUndo);
  if (d.aiAutohide) {
    S.autoHide.add(d.aiAutohide);
    return commit();
  }
  if (d.aiSetmode) {
    const [k, v] = d.aiSetmode.split(":");
    const fromCard = !!b.closest(".ai-agent");
    setMode(k, v, d.aiUndoable !== undefined);
    // The card's strip goes away with the switch: keep focus on the card.
    if (fromCard) target.querySelector(`[data-ai-ovsel="${k}"]`)?.focus();
    return;
  }
  // « See X's activity » and its two readings: Inbox › Activity, filtered to that
  // agent (and to « On its own » / « You approved »), through `pending`.
  if (d.aiAgact) {
    const [ag, actF = "all"] = d.aiAgact.split(":");
    pending = { ag, actF };
    return go("/inbox/activity");
  }
  if (d.aiClear !== undefined) {
    clearFilters();
    return commit();
  }
  if (d.aiPv !== undefined) {
    S.pvOpen = !S.pvOpen;
    commit();
    return target.querySelector("[data-ai-pvq]")?.focus();
  }
  if (d.aiPostsel) {
    S.post = S.post === d.aiPostsel ? null : d.aiPostsel;
    S.pvOpen = false;
    S.cur = null;
    S.logN = 12;
    return commit();
  }
  if (d.aiPostclear !== undefined) {
    S.post = null;
    S.cur = null;
    return commit();
  }
  if (d.aiSelnone !== undefined) {
    S.sel.clear();
    S.bulkRf = null;
    return commit();
  }
  if (d.aiBulk) {
    if (["refuse", "keep"].includes(d.aiBulk)) {
      S.bulkRf = d.aiBulk;
      S.rr = "";
      return commit();
    }
    return bulkAct(d.aiBulk);
  }
  if (d.aiBcancel !== undefined) {
    S.bulkRf = null;
    return commit();
  }
  if (d.aiMenu) {
    S.menu = S.menu === d.aiMenu ? null : d.aiMenu;
    return commit();
  }
  // The brief's « who needs you first »: that item to the front, filters off.
  if (d.aiJump) {
    S.f = { prof: new Set(), kind: new Set() };
    S.post = null;
    S.view = "stack";
    S.cur = d.aiJump;
    commit();
    return document.getElementById("ai-it-" + d.aiJump)?.scrollIntoView({ block: "nearest" });
  }
  if ("aiAgpick" in d) {
    S.agPick = !S.agPick;
    return commit();
  }
  if (d.aiAgset) {
    S.menu = null;
    S.why = null;
    return go(`/inbox/permissions/${d.aiAgset}`);
  }
  if (d.aiWhy) {
    S.why = S.why === d.aiWhy ? null : d.aiWhy;
    return commit();
  }
  if (d.aiWhyclose !== undefined) {
    const id = S.why;
    S.why = null;
    commit();
    return document.querySelector(`[data-ai-why="${id}"]`)?.focus();
  }
  if (d.aiEdit) return startEdit(d.aiEdit);
  if (d.aiEcancel) {
    S.editing = null;
    delete S.ed[d.aiEcancel];
    return commit();
  }
  if (d.aiActlog) {
    S.panel = null;
    S.actLog = d.aiActlog;
    commit();
    return panelEl.querySelector("[data-ai-logclose]")?.focus();
  }
  if (d.aiLogclose !== undefined) return closeActLog();
  if (d.aiPanel) {
    S.actLog = null;
    S.pmore = false;
    S.panel = d.aiPanel;
    S.menu = null;
    commit();
    return panelEl.querySelector("[data-ai-pclose]")?.focus();
  }
  if (d.aiPclose !== undefined) {
    const back = S.panel;
    S.panel = null;
    S.refusing = null;
    commit();
    return target.querySelector(`[data-ai-panel="${back}"]`)?.focus();
  }
  if (d.aiPmore !== undefined) {
    S.pmore = !S.pmore;
    return commit();
  }
  if (d.aiPnav) {
    const q = queue(),
      i = q.findIndex((y) => y.id === S.panel);
    if (q.length) {
      S.panel = q[(i + +d.aiPnav + q.length) % q.length].id;
      S.refusing = null;
      commit();
    }
    return;
  }
  if (d.aiExt) return toast(`Opens ${d.aiExt} (not in this prototype)`);
  if (d.aiAddsrc !== undefined) return toast("Adding a source isn't in this prototype");
  if (d.aiGsave) {
    const k = d.aiGsave;
    S.guide[k] = S.gEdit[k];
    delete S.gEdit[k];
    commit();
    return toast(`${AG[k].name} uses your new guidelines from now on`);
  }
  if (d.aiGcancel) {
    delete S.gEdit[d.aiGcancel];
    return commit();
  }
  if (d.aiGadd) {
    const e = S.log.find((l) => l.lid === +d.aiGadd),
      k = e.ag,
      cur = S.gEdit[k] ?? S.guide[k];
    S.gEdit[k] =
      cur.replace(/\s*$/, "") +
      "\n" +
      e.why.replace(/^(.)/, (c) => c.toUpperCase()) +
      (/[.!?]$/.test(e.why) ? "" : ".");
    commit();
    const ta = target.querySelector(`[data-ai-guide="${k}"]`);
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
    return ta.scrollIntoView({ block: "center" });
  }
  if (d.aiRcancel !== undefined) {
    S.refusing = null;
    return commit();
  }
  if (d.aiRsend) {
    const [id, k] = d.aiRsend.split(":"),
      why = S.rr.trim();
    if (id === "bulk") {
      S.bulkRf = null;
      return bulkAct(k, why);
    }
    S.refusing = null;
    return act(id, k, why);
  }
  if (d.aiDo) {
    const [id, k] = d.aiDo.split(":");
    if (k === "refuse" || k === "keep") {
      S.refusing = id;
      S.rr = "";
      commit();
      return document.querySelector(`[data-ai-rwhy="${id}"]`)?.focus();
    }
    if (["reply", "likerep", "edit"].includes(k) && S.ed[id] !== undefined) items.find((i) => i.id === id).d = S.ed[id];
    if (S.editing === id) S.editing = null;
    return act(id, k);
  }
  if (d.aiEscedit) {
    S.escEd = d.aiEscedit;
    commit();
    return target.querySelector(`[data-ai-escdraft="${d.aiEscedit}"]`)?.focus();
  }
  if (d.aiEscsend) {
    const e = escalations.find((x) => x.id === d.aiEscsend),
      tx = (S.ed2[e.id] ?? e.d ?? "").trim();
    if (!tx) return;
    e.msgs.push({ t: tx, at: Date.now() });
    delete S.ed2[e.id];
    S.escEd = null;
    commit();
    return toast(`Reply sent to ${e.a}. Mark it as resolved once it's settled`);
  }
  if (d.aiEscres) {
    const e = escalations.find((x) => x.id === d.aiEscres);
    return leave(document.getElementById("ai-esc-" + e.id), false, () => {
      e.st = "done";
      const l = {
        lid: nextLid(),
        ag: e.ag,
        prof: { IG: "ig", FB: "fb", TT: "tt", LI: "li" }[e.net],
        net: e.net,
        kind: e.k,
        a: e.a || `Your ${NETN[e.net]} post`,
        txt: e.t || e.why,
        act: "resolved",
        by: "you",
        t: Date.now(),
        why: ECASE[e.c].l,
        post: e.post || null,
      };
      S.log.push(l);
      S.flash = l.lid;
      commit();
      toast(`${ECASE[e.c].l} resolved`, () => {
        e.st = "open";
        S.log = S.log.filter((x) => x.lid !== l.lid);
        commit();
      });
    });
  }
}

function onChange(ev) {
  const t = ev.target,
    d = t.dataset;
  if (!t.closest(".ai-page, .ai-act, .ai-ovpanel, .ai-panel")) return;
  if (d.aiModeset) {
    const [k, v] = d.aiModeset.split(":");
    // Off is one of the three options (Permissions › Autonomy, the only place
    // to turn an agent off): it keeps the mode to come back to.
    return setMode(k, v, true);
  }
  if (d.aiSel) {
    t.checked ? S.sel.add(d.aiSel) : S.sel.delete(d.aiSel);
    return commit();
  }
  if (d.aiSelall !== undefined) {
    S.sel = t.checked ? new Set(queue().map((x) => x.id)) : new Set();
    return commit();
  }
  if (d.aiPvrev !== undefined) {
    S.pvRev = t.checked;
    return commit();
  }
  if (d.aiFopt) {
    const [f, v] = d.aiFopt.split(":");
    t.checked ? filterSet()[f].add(v) : filterSet()[f].delete(v);
    S.openSel = f;
    S.cur = null;
    S.logN = 12;
    return commit();
  }
  if (d.aiFall) {
    const f = d.aiFall;
    filterSet()[f] = t.checked ? new Set(filterOptions(f).map((o) => o.v)) : new Set();
    S.openSel = f;
    S.cur = null;
    return commit();
  }
  if (d.aiEsccase) {
    const k = d.aiEsccase;
    S.escCfg.on[k] = t.checked;
    commit();
    return toast(t.checked ? `${ECASE[k].l} escalates again` : `${ECASE[k].l} won't escalate anymore`);
  }
  if (d.aiEscnt) {
    S.escCfg[d.aiEscnt] = t.checked;
    return;
  }
  if (d.aiEscown) {
    S.escCfg.owner = d.aiEscown;
    return commit();
  }
}

function onInput(ev) {
  const t = ev.target,
    d = t.dataset;
  if (d.aiActq !== undefined) {
    S.actQ = t.value;
    const pos = t.selectionStart;
    commit();
    const n = target.querySelector("[data-ai-actq]");
    n.focus();
    return n.setSelectionRange(pos, pos);
  }
  if (d.aiPvq !== undefined) {
    S.pvQ = t.value;
    const pos = t.selectionStart;
    commit();
    const n = target.querySelector("[data-ai-pvq]");
    n.focus();
    return n.setSelectionRange(pos, pos);
  }
  if (d.aiGuide) {
    const k = d.aiGuide;
    S.gEdit[k] = t.value;
    target.querySelector(`[data-ai-gsave="${k}"]`).disabled = t.value === S.guide[k];
    return;
  }
  if (d.aiRwhy) {
    S.rr = t.value;
    t.closest(".ai-refuse").querySelector("[data-ai-rsend]").disabled = !t.value.trim();
    return;
  }
  if (d.aiEscdraft) {
    S.ed2[d.aiEscdraft] = t.value;
    fit(t);
    target.querySelector(`[data-ai-escsend="${d.aiEscdraft}"]`).disabled = !t.value.trim();
    return;
  }
  if (d.aiEscspike !== undefined) {
    S.escCfg.spike = +t.value || 10;
    return;
  }
  if (d.aiDraft) {
    S.ed[d.aiDraft] = t.value;
    fit(t);
    document.querySelectorAll(`textarea[data-ai-draft="${d.aiDraft}"]`).forEach((o) => {
      if (o !== t) {
        o.value = t.value;
        fit(o);
      }
    });
    document.querySelectorAll(`[data-ai-acc="${d.aiDraft}"]`).forEach((btn) => (btn.disabled = !t.value.trim()));
  }
}

function closeOverviewPanel() {
  const k = S.ovSel;
  S.ovSel = null;
  commit();
  target.querySelector(`[data-ai-ovsel="${k}"]`)?.focus();
}
function closeActivityPanel() {
  const lid = S.actSel;
  S.actSel = null;
  commit();
  target.querySelector(`[data-ai-actsel="${lid}"]`)?.focus();
}

function onToggle(ev) {
  const dt = ev.target;
  if (!dt.matches?.(".ai-msel")) return;
  if (dt.open) {
    S.openSel = dt.dataset.aiMsel;
    document.querySelectorAll(".ai-msel[open]").forEach((o) => {
      if (o !== dt) o.open = false;
    });
  } else if (S.openSel === dt.dataset.aiMsel) S.openSel = null;
}

// To review, one at a time: J passes the card, K brings the last one back, A
// takes its first decision. Never while typing, with a modifier, or while a
// panel, popover, menu, edit or refusal is open.
function reviewKey(ev) {
  const k = ev.key.toLowerCase();
  if (!["j", "k", "a"].includes(k) || S.page !== "agent" || S.view !== "stack") return false;
  if (ev.metaKey || ev.ctrlKey || ev.altKey || ev.defaultPrevented) return false;
  if (ev.target.closest?.("input, textarea, select, [contenteditable='true'], details[open]")) return false;
  if (S.panel || S.actLog || S.why || S.menu || S.agPick || S.pvOpen || S.refusing || S.editing || S.bulkRf)
    return false;
  const btn =
    k === "a"
      ? target.querySelector(".ai-stack .ai-card__tray .ap-button.primary:not(:disabled)")
      : target.querySelector(`.ai-review__nav [data-ai-skip="${k === "j" ? 1 : -1}"]:not(:disabled)`);
  if (!btn) return false;
  ev.preventDefault();
  btn.click();
  return true;
}
function onKey(ev) {
  if ((ev.key === "Enter" || ev.key === " ") && ev.target.matches?.(".ai-agent[data-ai-go]")) {
    ev.preventDefault();
    return go(ev.target.dataset.aiGo);
  }
  if ((ev.key === "Enter" || ev.key === " ") && ev.target.matches?.("[data-ai-actsel]")) {
    ev.preventDefault();
    return ev.target.click();
  }
  if (reviewKey(ev)) return;
  if (ev.key !== "Escape") return;
  if (S.why) {
    const id = S.why;
    S.why = null;
    commit();
    return document.querySelector(`[data-ai-why="${id}"]`)?.focus();
  }
  if (S.panel) {
    S.panel = null;
    S.refusing = null;
    return commit();
  }
  if (S.actLog) return closeActLog();
  if (S.ovSel && S.page === "overview") return closeOverviewPanel();
  if (S.actSel && S.page === "activity") return closeActivityPanel();
  if (S.pvOpen || S.menu || S.agPick) {
    S.pvOpen = false;
    S.menu = null;
    S.agPick = false;
    return commit();
  }
  document.querySelectorAll(".ai-msel[open]").forEach((o) => (o.open = false));
}
