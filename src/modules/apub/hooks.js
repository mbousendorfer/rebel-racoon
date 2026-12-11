// APub (flag aPub) — the agentic slots of the Calendar: which data-apub-*
// attribute marks each one and what it carries. The Calendar (P3a) renders them
// from state/proposals.js and schedule-store; the agents (P3c) wire their
// gestures. screen.js hands every click on one of them, on any APub surface, to
// agents/index.js onHook(e, el, ctx). Neither session edits this file without
// saying so in its report.
export const HOOKS = Object.freeze({
  // A pending Draft-level proposal on its slot (the ghost), or a post of the
  // week's plan shown To approve. Value: the proposal id. A plan post also
  // carries data-apub-plan="<planId>".
  proposal: "data-apub-proposal",
  plan: "data-apub-plan",
  // « Moved by Guardian from 12:00 · Undo », on the moved post. Value: the done
  // proposal's id; data-apub-from="<epoch ms>", the time it left.
  moved: "data-apub-moved",
  // The send window: a post an agent scheduled on Act, in its last 10 minutes.
  // Value: the post id; data-apub-until="<epoch ms>", its `when`.
  window: "data-apub-window",
  // The Now line. Value: the epoch ms it was painted at. A marker only, not
  // handed to the agents: the brakes (Pause all, the alert) are said once above
  // the Calendar with their own button, and each held post says « On hold ».
  now: "data-apub-now",
  // A gesture inside one of the above: undo · stop. Stop is a menu of reasons:
  // each item carries data-reason (Wrong time · Wrong words · Not now). The
  // agents read it from e.target.closest("[data-apub-hook]").
  gesture: "data-apub-hook",
});

// The elements a click is handed to the agents for.
export const HOOK_SELECTOR = ["proposal", "moved", "window"].map((k) => `[${HOOKS[k]}]`).join(", ");
