// APub (flag aPub) — what waits on you in Publishing, for the nav's Up next
// counter and Up next's Needs you. No DOM and no UI import, so new-nav.js can read
// it without a cycle. Owned by the agents (P3c), who sort it by urgency.

import { getProposals } from "../state/proposals.js?v=3302";
import { getPost } from "../../../schedule-store.js?v=3302";
import { actionOf, GUARDRAILS } from "./catalog.js?v=3302";
import { isLetGo, holdReason } from "./state.js?v=3302";

// Open = pending, or snoozed past its time.
export const isOpen = (p, now = Date.now()) =>
  p.status === "pending" || (p.status === "snoozed" && p.snoozedUntil != null && p.snoozedUntil <= now);

// The proposals that wait on a decision (a fix, a better slot, a rule, the plan:
// one entry per plan), and the posts an agent scheduled on Act that go out in
// the send window (as the proposal that wrote them). Most urgent first: what
// goes out in the next 10 minutes, a failed post, a decision dated by its slot
// (the plan by its first post), then the rest, oldest first.
export function needsYou(now = Date.now()) {
  const plans = new Set();
  const decisions = getProposals()
    .filter((p) => isOpen(p, now) && actionOf(p.action)?.needsYou)
    .filter((p) => !p.planId || (!plans.has(p.planId) && plans.add(p.planId)));
  const inWindow = [...sendWindow(now).values()];
  const rank = (p) => (p.action === "fix-failed" ? 0 : p.slot?.when != null ? 1 : 2);
  const dated = (p) =>
    p.planId
      ? Math.min(...getProposals({ planId: p.planId, status: p.status }).map((x) => x.slot?.when ?? Infinity))
      : (p.slot?.when ?? Infinity);
  decisions.sort((a, b) => rank(a) - rank(b) || dated(a) - dated(b) || a.createdAt - b.createdAt);
  return [...inWindow, ...decisions];
}

// The send window, by post id: a post an agent scheduled on Act that goes out in
// the next minutes, as the proposal that wrote it. Not a post you let go out, nor
// one on hold (it isn't going out). The Calendar's window mark reads it too.
export function sendWindow(now = Date.now()) {
  const ms = GUARDRAILS.sendWindowMinutes * 60000;
  const out = new Map();
  for (const x of getProposals({ status: "done" })) {
    const p = x.level === "act" && x.postId && getPost(x.postId);
    if (p && p.status === "scheduled" && p.when > now && p.when - now <= ms && !isLetGo(p.id) && !holdReason(p))
      out.set(p.id, x);
  }
  return out;
}

// A move stays the agent's until someone moves the post again: then neither its
// « Moved by » mark nor its Undo would be true.
export function stillMoved(x) {
  const p = getPost(x.postId || x.sourcePostId);
  return !!p && [...p.history].reverse().find((h) => h.kind === "moved")?.by === x.agent;
}

export const needsYouCount = () => needsYou().length;

// Up next's two lanes: written on a slot (Draft) and to write (Suggest).
export function lanes(now = Date.now()) {
  const open = getProposals().filter((p) => isOpen(p, now) && !actionOf(p.action)?.needsYou);
  return {
    ready: open.filter((p) => p.level === "draft"),
    toWrite: open.filter((p) => p.level === "suggest"),
  };
}
