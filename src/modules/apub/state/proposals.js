// APub (flag aPub) — the proposals of the five publishing agents: the shared
// contract between the Calendar (P3a reads them to paint ghosts and marks) and the
// agents (P3c produces them and wires the gestures). Neither edits this file.
//
// A proposal:
//   id, agent (planner · trends · curator · recycler · guardian), action (an id of
//   agents/catalog.js ACTIONS), playbookId (the feed's Playbook for a Topic, else
//   the Playbook of sourcePostId — never « the profile's Playbook »),
//   topicId?, sourcePostId? (the post it republishes, fixes or moves),
//   sourceAssetId?, sourceNoteId?, planId? + planVersion? (the Planner's plan:
//   `plan-<Monday dayKey>`, one proposal per post of the plan),
//   postId? (the post it wrote, once approved or done),
//   slot ({ when, profileId } · null: a post to write has none),
//   post ({ network, text (null = to write), format, media, labels } · null),
//   angle? (Curator), rule? ({ network, text }: a voice rule, Trends),
//   previous? ({ text, when? }: what a rewrite replaced, for the diff of Ask for
//   changes and of the plan's next version; null when nothing changed),
//   why [{ value, label }] (proof, a figure and what it counts), confidence (0–1),
//   level (suggest · draft · act), status (pending · approved · dismissed ·
//   snoozed · done · undone), createdAt, goodUntil?, snoozedUntil?,
//   dismissReason?, history [{ at, kind, by, note?, from?, to? }].
//
// History kinds: proposed · approved · dismissed · snoozed · done · undone ·
// reopened (you undid your approval from its toast: pending again) (the
// transitions below), and through updateProposal: edited (you changed the text,
// or asked for changes) · written (an agent wrote a post to write: Suggest →
// Draft) · held (Pause all or the alert kept an Act at Draft) · level (you
// switched the action to Act and the agent took it) · changes-requested (you
// asked Planner for a new version of its plan). The Activity reads them.
//
// This module only keeps the facts and their transitions. What a gesture does
// elsewhere (write the post in schedule-store, call markUsed on a Topic, log the
// Activity) is the agents' module's job: approve() here does not publish anything.
// In memory; a reload re-seeds. A first-time user starts with none.

import { APUB_PROPOSALS } from "../../../mocks.js?v=3302";
import { isNewUser } from "../../../user-mode.js?v=3302";
import { createNotifier } from "../../../store-utils.js?v=3302";
import { newId } from "../../../utils.js?v=3302";

let proposals = isNewUser() ? [] : APUB_PROPOSALS.map((p) => ({ ...p, history: [...p.history] }));
const notifier = createNotifier("apub-proposals");
export const subscribe = notifier.subscribe;
const notify = () => notifier.notify(proposals);

// One filter for every read: a period [from, to) on the slot (a proposal with no
// slot matches no period), a status or a list, and any of agent, action,
// playbookId, planId, topicId, sourcePostId. Oldest first.
export function getProposals({ from, to, status, ...fields } = {}) {
  const statuses = status && new Set([status].flat());
  return proposals
    .filter(
      (p) =>
        (from == null || (p.slot?.when != null && p.slot.when >= from)) &&
        (to == null || (p.slot?.when != null && p.slot.when < to)) &&
        (!statuses || statuses.has(p.status)) &&
        Object.entries(fields).every(([k, v]) => v == null || p[k] === v),
    )
    .sort((a, b) => a.createdAt - b.createdAt);
}

export function getProposal(id) {
  return proposals.find((p) => p.id === id) || null;
}

// What an agent proposes: any field of the shape; pending, logged « proposed ».
export function addProposal(fields) {
  const at = Date.now();
  const p = {
    id: newId("prop"),
    slot: null,
    post: null,
    why: [],
    confidence: 0.5,
    level: "suggest",
    status: "pending",
    createdAt: at,
    ...fields,
    history: [{ at, kind: "proposed", by: fields.agent }],
  };
  proposals = proposals.concat(p);
  notify();
  return p;
}

// Rewrite it in place (Ask for changes, an angle, a plan's v2). `by` logs who.
export function updateProposal(id, patch, by = "u-me", kind = "edited") {
  return write(id, patch, { kind, by });
}

function write(id, patch, entry) {
  const i = proposals.findIndex((p) => p.id === id);
  if (i < 0) return null;
  proposals[i] = { ...proposals[i], ...patch, history: [...proposals[i].history, { at: Date.now(), ...entry }] };
  notify();
  return proposals[i];
}

// The transitions. `postId`: the post a gesture wrote, kept on the proposal.
export const approve = (id, { by = "u-me", postId = null, note } = {}) =>
  write(id, { status: "approved", postId }, { kind: "approved", by, note });
export const markDone = (id, { by, postId = null, note } = {}) =>
  write(id, { status: "done", postId }, { kind: "done", by, note });
// Off-brand · Not timely · Already covered: an answer to the proposal, never to its Topic.
export const dismiss = (id, reason, by = "u-me") =>
  write(id, { status: "dismissed", dismissReason: reason }, { kind: "dismissed", by, note: reason });
// Not now: back at `until` (tomorrow 08:00). Past `snoozedUntil` it is open again:
// the agents' module reads it so, nothing here flips it back.
export const snooze = (id, until, by = "u-me") =>
  write(id, { status: "snoozed", snoozedUntil: until }, { kind: "snoozed", by, to: until });
export const undo = (id, { by = "u-me", note } = {}) => write(id, { status: "undone" }, { kind: "undone", by, note });
// Your approval, undone from its toast: the proposal is open again, where it was.
export const reopen = (id, { by = "u-me", note } = {}) =>
  write(id, { status: "pending", postId: null }, { kind: "reopened", by, note });
