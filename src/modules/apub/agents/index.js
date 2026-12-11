// APub (flag aPub) — the agents' surfaces: Up next (/publishing, ?needs=1 full
// screen), the week's plan (/publishing/plan/:week), the agents
// (/publishing/agents[/:agent]), the Activity (/publishing/activity), and the
// proposal panel (?proposal=<id>) over any APub surface. Owned by P3c.
//
// The handler contract is in ../screen.js. Pages are in pages.js, what a gesture
// does to the stores in actions.js, the agents' own state in state.js (screen.js
// repaints on it; this file only forces the panel, whose key ignores it). Keys on Up
// next: J next, K previous, A the visible answer; ⇧N plays the next event of the
// demo clock on any APub surface; Escape closes the panel.

import { navigate } from "../../../router.js?v=3296";
import { setHashQuery } from "../../../url-state.js?v=3296";
import { renderSidebar } from "../../../components/sidebar.js?v=3296";
import { showToast } from "../../../components/toast.js?v=3296";
import { getProposal, getProposals, updateProposal } from "../state/proposals.js?v=3296";
import { agentOf } from "./catalog.js?v=3296";
import { needsYou } from "./needs-you.js?v=3296";
import { subscribe as subscribeState, setLevel, setPaused, setAlert, presetLevels } from "./state.js?v=3296";
import * as A from "./actions.js?v=3296";
import * as P from "./pages.js?v=3296";

const MINE = new Set(["upnext", "plan", "agents", "activity"]);
const ui = {
  see: false,
  needs: 0,
  why: false,
  others: false,
  full: false,
  unticked: new Set(),
  changes: false,
  panel: { id: null, article: false, message: "", dismissing: null, draft: null },
};
let last = null; // { target, ctx }
let offState = null;

export function render(target, ctx) {
  last = { target, ctx };
  ui.full = ctx.query.get("needs") === "1";
  const page = {
    upnext: () => P.upNext(ui),
    plan: () => P.plan(ctx.params.week, ui),
    agents: () => P.agents(ctx.params.agent),
    activity: () => P.activity(ctx.query.get("filter") || "all", ctx.query.get("agent")),
  }[ctx.surface];
  if (page) target.innerHTML = page();
}

function repaint() {
  if (!last) return;
  if (MINE.has(last.ctx.surface) && last.target.isConnected) render(last.target, last.ctx);
  overlay(last.ctx, true);
  renderSidebar();
}

// ── The panel, on <body> ─────────────────────────────────────────────────────
let panelKey = "";
export function overlay(ctx, force = false) {
  last = { ...(last || {}), ctx };
  A.startClock();
  offState ||= subscribeState(() => last && overlay(last.ctx, true));
  const id = ctx.query.get("proposal");
  if (!id || !getProposal(id)) return removePanel();
  if (ui.panel.id !== id) ui.panel = { id, article: false, message: "", dismissing: null, draft: null };
  const x = getProposal(id);
  const key = JSON.stringify([x.history.length, x.status, x.level, { ...ui.panel, draft: null }]);
  // A repaint while you type keeps what you typed.
  const typing =
    document.activeElement?.closest?.(".apub-ag-panel") && /INPUT|TEXTAREA/.test(document.activeElement.tagName);
  if (document.querySelector(".apub-ag-panel") && key === panelKey && (typing || !force)) return;
  panelKey = key;
  let scrim = document.querySelector(".apub-ag-scrim");
  let el = document.querySelector(".apub-ag-panel");
  if (!el) {
    scrim = document.createElement("div");
    scrim.className = "apub-ag-scrim";
    scrim.dataset.apubAgClose = "";
    el = document.createElement("aside");
    el.className = "apub-ag-panel";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "Proposed post");
    document.body.append(scrim, el);
  }
  el.innerHTML = P.panel(id, ui.panel);
}

function removePanel() {
  ui.panel.draft = null;
  document.querySelector(".apub-ag-panel")?.remove();
  document.querySelector(".apub-ag-scrim")?.remove();
  panelKey = "";
}

export function unmount() {
  removePanel();
  A.stopClock();
  offState?.();
  offState = null;
}

const query = (patch) => {
  const q = new URLSearchParams(last.ctx.query);
  for (const [k, v] of Object.entries(patch)) v == null ? q.delete(k) : q.set(k, v);
  setHashQuery(last.ctx.path, Object.fromEntries(q));
};
const openPanel = (id) => query({ proposal: id });
const closePanel = () => query({ proposal: null });

// ── Events ───────────────────────────────────────────────────────────────────
const CLICKS = {
  apubAgClose: () => closePanel(),
  apubAgOpen: (v) => openPanel(v),
  apubAgSee: () => ((ui.see = !ui.see), repaint()),
  apubAgWhy: () => ((ui.why = !ui.why), repaint()),
  apubAgOthers: () => ((ui.others = !ui.others), repaint()),
  apubAgStep: (v) => step(Number(v)),
  apubAgApprove: (v) => {
    const x = getProposal(v);
    A.approveProposal(v);
    afterDecision(x);
  },
  apubAgDraft: (v) => (A.approveProposal(v, { draft: true }), closePanel()),
  apubAgWrite: (v) => {
    A.writeIt(v);
    showToast("Written: it's in Ready to schedule");
  },
  apubAgChat: (v) => A.writeInChat(v),
  apubAgSnooze: (v) => (A.snoozeProposal(v), closePanel()),
  apubAgDismissask: (v) => ((ui.panel.dismissing = v), repaint()),
  apubAgDismiss: (v, el) => {
    A.dismissProposal(v, el.dataset.reason);
    if (ui.panel.id === v) closePanel();
    ui.others = false;
  },
  apubAgLetgo: (v) => {
    A.letItGo(v);
    ui.others = false;
  },
  apubAgStop: (v, el) => {
    A.stopPost(v, el.dataset.reason);
    ui.others = false;
  },
  apubAgPlan: (v) => navigate(`/publishing/plan/${v}`),
  apubAgNewplan: (v) => {
    const n = A.newPlan(new Date(`${v}T00:00`).getTime());
    showToast(n ? `Planner wrote a plan of ${n} posts` : "Planner found no empty day to fill");
  },
  apubAgChanges: () => ((ui.changes = !ui.changes), repaint()),
  apubAgPlanchange: (v, el) => {
    ui.changes = false;
    A.requestPlanChanges(el.dataset.plan, v);
    showToast("Planner wrote a new version");
  },
  apubAgReject: (v) => A.rejectPlan(v, "Plan rejected"),
  apubAgApproveplan: (v) => {
    const ticked = new Set(
      A.planItems(v)
        .filter((x) => x.status === "pending" && !ui.unticked.has(x.id))
        .map((x) => x.id),
    );
    A.approvePlan(v, ticked);
  },
  apubAgPreset: (v) => {
    let n = 0;
    for (const [id, level] of Object.entries(presetLevels(v))) {
      setLevel(id, level);
      if (level === "act") n += A.resolveToAct(id);
    }
    if (n) showToast(`${n} proposals left Up next. Your agents handle them now.`);
  },
  apubAgLevel: (v, el) => {
    setLevel(v, el.dataset.level);
    if (el.dataset.level !== "act") return;
    const n = A.resolveToAct(v);
    const name = agentOf(getProposals({ action: v })[0]?.agent)?.name || "The agent";
    if (n) showToast(`${n} proposals left Up next. ${name} handles them now.`);
  },
  apubAgPause: () => setPaused(true),
  apubAgResume: () => setPaused(false),
  apubAgAlertClear: () => setAlert(null),
  apubAgUndo: (v) => A.undoDone(v),
  apubAgFilter: (v) => query({ filter: v === "all" ? null : v }),
  apubAgAgentfilter: (v) => query({ agent: v || null }),
  apubAgArticle: () => ((ui.panel.article = !ui.panel.article), repaint()),
  apubAgAngle: (v, el) => {
    ui.panel.message = A.rewrite(el.dataset.id, v).message;
    ui.panel.draft = null;
    repaint();
  },
  apubAgAsk: (v) => {
    const input = document.querySelector("[data-apub-ag-askinput]");
    ui.panel.message = A.rewrite(v, input?.value || "").message;
    ui.panel.draft = null;
    repaint();
  },
};

export function onClick(e) {
  const el = e.target.closest?.(
    Object.keys(CLICKS)
      .map((k) => `[data-${dash(k)}]`)
      .join(","),
  );
  if (!el) return;
  const k = Object.keys(CLICKS).find((key) => key in el.dataset);
  // A whole card opens the panel; a button inside it does its own thing.
  if (k === "apubAgOpen" && el.tagName === "ARTICLE" && e.target.closest("button, a")) return;
  e.preventDefault();
  flushEdit();
  CLICKS[k](el.dataset[k], el);
}
const dash = (k) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

export function onChange(e) {
  const tick = e.target.closest?.("[data-apub-ag-tick]");
  if (tick) {
    const id = tick.dataset.apubAgTick;
    tick.checked ? ui.unticked.delete(id) : ui.unticked.add(id);
    return repaint();
  }
}

// What you typed is saved when you act, never on blur: a write on blur repaints the
// panel between mousedown and click, and the click is lost.
function flushEdit() {
  const x = ui.panel.id && getProposal(ui.panel.id);
  const t = ui.panel.draft;
  if (x?.post && t?.trim() && t !== x.post.text)
    updateProposal(x.id, { post: { ...x.post, text: t } }, "u-me", "edited");
}

export function onInput(e) {
  if (e.target.closest?.("[data-apub-ag-text]")) ui.panel.draft = e.target.value;
}

function step(d) {
  const n = needsYou().length;
  ui.needs = n ? (Math.min(ui.needs, n - 1) + d + n) % n : 0;
  ui.why = ui.others = false;
  repaint();
}

// After a decision on the Needs you card, the next one takes its place.
function afterDecision(x) {
  ui.why = ui.others = false;
  if (ui.panel.id === x?.id) closePanel();
}

export function onKeydown(e) {
  const typing = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable;
  if (e.key === "Escape" && document.querySelector(".apub-ag-panel")) return (flushEdit(), closePanel());
  if (e.key === "Enter" && e.target.matches?.("[data-apub-ag-askinput]")) {
    e.preventDefault();
    flushEdit();
    return CLICKS.apubAgAsk(ui.panel.id);
  }
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.shiftKey && e.key.toLowerCase() === "n") return A.fireNext();
  if (e.shiftKey || !last || last.ctx.surface !== "upnext" || document.querySelector(".apub-ag-panel")) return;
  const key = e.key.toLowerCase();
  if (key === "j") step(1);
  else if (key === "k") step(-1);
  else if (key === "a") {
    const btn = document.querySelector(".apub-ag__decision .ap-button.primary");
    btn?.click();
  }
}

// A click on an agentic slot of the Calendar (../hooks.js).
export function onHook(e, el) {
  e.preventDefault();
  const gesture = e.target.closest("[data-apub-hook]")?.dataset.apubHook;
  const d = el.dataset;
  if (d.apubMoved != null) return gesture === "undo" ? A.undoDone(d.apubMoved) : openPanel(d.apubMoved);
  if (d.apubWindow != null) {
    if (gesture === "stop") return A.stopPost(d.apubWindow, e.target.closest("[data-reason]")?.dataset.reason);
    const x = getProposals({ postId: d.apubWindow, status: "done" })[0];
    return x ? openPanel(x.id) : navigate("/publishing?needs=1");
  }
  if (d.apubProposal != null) {
    if (d.apubPlan) return navigate(`/publishing/plan/${d.apubPlan.replace("plan-", "")}`);
    return openPanel(d.apubProposal);
  }
}
