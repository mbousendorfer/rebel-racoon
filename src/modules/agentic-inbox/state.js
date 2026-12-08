// Agentic Inbox (flag agenticInbox) — the state, ported from Audrey's v21o.
//
// One module-level state: the data (items, the activity log, escalations, each
// agent's mode and guidelines) and the view's own UI state (filters, selection,
// stack cursor, open panel). In memory only: a reload re-seeds from the mocks,
// like every flag toggle. `commit()` repaints the screen.

import {
  INBOX_AGENTS,
  INBOX_AGENT_DAILY,
  INBOX_AGENT_MODES,
  INBOX_AGENT_PAST,
  INBOX_ESCALATIONS,
  INBOX_ESCALATION_CASES,
  INBOX_HISTORY,
  INBOX_INTENTS,
  INBOX_ITEMS,
  INBOX_RESOLVED,
  INBOX_SENT,
} from "../../mocks.js?v=3071";
import { createNotifier } from "../../store-utils.js?v=3071";

export const AG = INBOX_AGENTS;
export const MIN = 60000;
const NOW = Date.now();
const NETP = { IG: "ig", FB: "fb", TT: "tt", LI: "li" };
const HPOST = { IG: "p1", FB: "p2", TT: "p6", LI: "p8" };

// The rule for « ready for Auto »: at least 10 reviews, 80% accepted as is.
const AUTO_MIN = 10;
export const AUTO_RATE = 80;

export const items = INBOX_ITEMS.map((o, i) => ({
  ...o,
  id: "i" + (i + 1),
  status: ["Claire Dumas", "Mark Ellison"].includes(o.a) ? "escalated" : "pending",
  at: NOW - o.ago * MIN,
  prof: NETP[o.net],
  f: o.f || 120 + (((i + 1) * 337) % 3000),
}));

export const escalations = INBOX_ESCALATIONS.map((o, i) => ({
  ...o,
  id: "e" + (i + 1),
  at: NOW - o.ago * MIN,
  st: "open",
  msgs: [],
}));

let lid = 0;
export const nextLid = () => ++lid;

export const S = {
  // data
  mode: { ...INBOX_AGENT_MODES },
  paused: {},
  guide: Object.fromEntries(Object.entries(AG).map(([k, a]) => [k, a.guide])),
  log: [
    ...INBOX_HISTORY.map(([ag, net, kind, a, txt, act, by, ago, why]) => ({
      lid: nextLid(),
      ag,
      prof: NETP[net],
      net,
      kind,
      a,
      txt,
      act,
      by,
      why,
      out: INBOX_SENT[a] || null,
      post: kind === "comment" ? HPOST[net] : null,
      t: NOW - ago * MIN,
    })),
    ...INBOX_RESOLVED.map(([ag, net, kind, a, txt, why, ago]) => ({
      lid: nextLid(),
      ag,
      prof: NETP[net],
      net,
      kind,
      a,
      txt,
      act: "resolved",
      by: "you",
      why,
      post: null,
      t: NOW - ago * MIN,
    })),
  ],
  escCfg: {
    on: Object.fromEntries(Object.keys(INBOX_ESCALATION_CASES).map((c) => [c, true])),
    owner: "sarah",
    email: true,
    slack: true,
    spike: 10,
  },
  // the page and its UI state (reset by resetView on every page change)
  page: "overview",
  agSel: "lead",
  view: "stack",
  autoHide: new Set(),
};

export function resetView() {
  Object.assign(S, {
    f: { prof: new Set(), kind: new Set() },
    post: null,
    wa: null,
    sel: new Set(),
    bulkRf: null,
    refusing: null,
    rr: "",
    cur: null,
    escCur: null,
    editing: null,
    ed: {},
    escEd: null,
    ed2: {},
    gEdit: {},
    logN: 12,
    ovSel: null,
    ovMore: false,
    flash: null,
    menu: null,
    pvOpen: false,
    pvQ: "",
    pvRev: false,
    panel: null,
    pmore: false,
    why: null,
    actSel: null,
    actQ: "",
    actF: "all",
    af: { ag: new Set(), prof: new Set(), act: new Set(), kind: new Set() },
  });
}
resetView();

const notifier = createNotifier("agentic-inbox");
export const subscribe = notifier.subscribe;
export const commit = () => notifier.notify(S);

// ---------- reads
export const agOf = (x) => INBOX_INTENTS[x.th].ag;
export const on = (k) => S.mode[k] !== "off";
const asF = (x) => ({ ag: agOf(x), prof: x.prof, kind: x.k, post: x.post });
// An agent's page shows its own log; Escalations shows every agent.
const agSet = () => (S.page === "agent" ? new Set([S.agSel]) : new Set());
const match = (o) => {
  const ag = agSet();
  return (
    (!ag.size || ag.has(o.ag)) &&
    ["prof", "kind"].every((k) => !S.f[k].size || S.f[k].has(o[k])) &&
    (!S.post || o.post === S.post)
  );
};
export const allPending = () => items.filter((x) => x.status === "pending" && on(agOf(x)));
export const queue = () =>
  allPending()
    .filter((x) => match(asF(x)))
    .sort((a, b) => b.at - a.at);
const pendingOf = (k) => items.filter((x) => x.status === "pending" && agOf(x) === k);
export const countBy = (f) => pendingOf(S.agSel).filter((x) => f(asF(x))).length;
export const logRows = () =>
  S.log
    .filter(
      (e) =>
        match({ ag: e.ag, prof: e.prof, kind: e.kind, post: e.post }) &&
        (S.page !== "esc" || e.act === "resolved") &&
        (!S.wa || (e.ag === S.wa && e.by === "you" && !["refuse", "keep"].includes(e.act))),
    )
    .sort((a, b) => b.t - a.t);
export const isUnfiltered = () => !S.f.prof.size && !S.f.kind.size && !S.post && !S.wa;
export const escOpen = () => escalations.filter((e) => e.st !== "done" && S.escCfg.on[e.c]).sort((a, b) => a.at - b.at);

export function agStats(k) {
  const mine = S.log.filter((e) => e.ag === k && e.act !== "resolved" && !e.undone);
  const you = mine.filter((e) => e.by === "you");
  const accN = you.filter((e) => !["refuse", "keep", "edit"].includes(e.act)).length;
  const rev = INBOX_AGENT_PAST[k][0] + you.length;
  const acc = INBOX_AGENT_PAST[k][1] + accN;
  const rate = rev ? Math.round((acc / rev) * 100) : 0;
  return {
    todo: pendingOf(k).length,
    handled: mine.length,
    refused: you.filter((e) => ["refuse", "keep"].includes(e.act)).length,
    rev,
    acc,
    rate,
    ready: rev >= AUTO_MIN && rate >= AUTO_RATE,
  };
}
// The profiles an agent works on: wherever it has an item or a log entry.
export const agProfiles = (k) => [
  ...new Set([
    ...items.filter((x) => agOf(x) === k).map((x) => x.prof),
    ...S.log.filter((e) => e.ag === k).map((e) => e.prof),
  ]),
];
// Items handled per day over 14 days, oldest first: the mock's past plus the live log.
export const agDaily = (k) =>
  INBOX_AGENT_DAILY[k]
    .map(
      (n, d) =>
        n +
        S.log.filter((e) => e.ag === k && !e.undone && Math.max(0, Math.floor((NOW - e.t) / (1440 * MIN))) === d)
          .length,
    )
    .reverse();
export const autoReady = (k) => S.mode[k] === "suggest" && !S.paused[k] && agStats(k).ready;

// ---------- Activity (/inbox/activity): what the agents did, on their own or
// approved by you. A refused or kept suggestion did nothing, a resolved
// escalation is your act: neither is listed.
const DID = new Set(["reply", "edit", "like", "likerep", "hide", "delete"]);
// What can be taken back once done: a like and a hide (the inbox's reaction and
// visibility). A sent reply, a message or a deleted comment can't.
export const REVERSIBLE = new Set(["like", "hide"]);
export const actions = () => S.log.filter((e) => DID.has(e.act)).sort((a, b) => b.t - a.t);
export const actCount = (f) => actions().filter((e) => actMatch(e, f)).length;
const actMatch = (e, f) =>
  f === "all" || (f === "undone" ? e.undone : !e.undone && (f === "auto" ? e.by === "auto" : e.by === "you"));
// The four filters of Activity (agent, profile, action, type) on top of its tab.
// A spike is a burst of comments and an edited reply is a reply: each filters as one.
const fv = (e, k) =>
  k === "kind" && e.kind === "spike" ? "comment" : k === "act" && e.act === "edit" ? "reply" : e[k];
const afMatch = (e, skip) => Object.entries(S.af).every(([k, set]) => k === skip || !set.size || set.has(fv(e, k)));
const searchHit = (e, q) => !q || [e.a, e.txt, e.out, AG[e.ag].name].some((v) => v && v.toLowerCase().includes(q));
export function activityRows() {
  const q = S.actQ.trim().toLowerCase();
  return actions().filter((e) => actMatch(e, S.actF) && afMatch(e) && searchHit(e, q));
}
// An option's count: what that value would show, the other filters and the tab kept.
export const afCount = (f, v) => {
  const q = S.actQ.trim().toLowerCase();
  return actions().filter((e) => actMatch(e, S.actF) && afMatch(e, f) && searchHit(e, q) && fv(e, f) === v).length;
};
export const afActive = () => Object.values(S.af).some((x) => x.size) || !!S.actQ.trim();
