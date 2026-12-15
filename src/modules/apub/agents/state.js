// APub (flag aPub) — the agents' own state: the level of each action, Pause all
// publishing, the critical alert that suspends what they'd do alone, and the
// posts you let go out of the send window. No DOM and no UI import (needs-you.js
// reads it, and new-nav.js reads needs-you.js). In memory, like the proposals: a
// reload re-seeds, with every action at its catalogue level.
//
// screen.js repaints every APub surface on a change here, like on the stores.

import { ACTIONS, PRESETS, actionOf } from "./catalog.js?v=3426";
import { get as getCollection } from "../state/collections.js?v=3426";
import { createNotifier } from "../../../store-utils.js?v=3426";

const S = {
  levels: Object.fromEntries(ACTIONS.filter((a) => !a.locked).map((a) => [a.id, a.level])),
  paused: null, // { at, by }
  alert: null, // { at, text }: a critical alert in the Inbox, scripted
  letGo: new Set(), // post ids let out of the send window
  off: new Set(), // agent ids turned off
  scope: {}, // agentId: Set of Playbook ids it works on; absent = every Playbook
};
const notifier = createNotifier("apub-agents");
export const subscribe = notifier.subscribe;
const notify = () => notifier.notify(S);

export const getLevels = () => ({ ...S.levels });
export const getLevel = (actionId) => (actionOf(actionId)?.locked ? "suggest" : S.levels[actionId]);
export function setLevel(actionId, level) {
  if (actionOf(actionId)?.locked) return;
  S.levels[actionId] = level;
  notify();
}

// The preset the levels match, or "custom". « Always you » actions don't count.
export function currentPreset() {
  return (
    Object.keys(PRESETS).find((k) => ACTIONS.every((a) => a.locked || S.levels[a.id] === PRESETS[k][a.risk])) ||
    "custom"
  );
}
export const presetLevels = (preset) =>
  Object.fromEntries(ACTIONS.filter((a) => !a.locked).map((a) => [a.id, PRESETS[preset][a.risk]]));

// Pause all publishing: nothing an agent does alone goes out; nothing resumes on its own.
export const isPaused = () => !!S.paused;
export function setPaused(on, by = "u-me") {
  S.paused = on ? { at: Date.now(), by } : null;
  notify();
}

export const getAlert = () => S.alert;
export function setAlert(text) {
  S.alert = text ? { at: Date.now(), text } : null;
  notify();
}
// The agents may publish alone: no pause, no open critical alert.
export const mayPublishAlone = () => !S.paused && !S.alert;

// Why a post won't go out at its time, or null. One answer for the Calendar's
// « On hold » mark, the count on the brakes, the send window and the demo clock:
// Pause all holds every post; the critical alert holds what an agent scheduled
// alone; a paused queue holds its own posts.
export function holdReason(p) {
  if (!p || p.when == null || !["scheduled", "queued"].includes(p.status)) return null;
  if (S.paused) return "you paused all publishing";
  if (S.alert && p.origin?.kind === "agent") return "a critical alert is open in the Inbox";
  const q = p.status === "queued" && p.queueId && getCollection("queues", p.queueId);
  return q?.paused ? `${q.name} is paused` : null;
}

// An agent turned off proposes nothing new and does nothing alone. It keeps its
// levels and resumes in them when it's turned back on; what it already proposed
// stays open, and what it scheduled alone stays in the calendar.
export const isOn = (agentId) => !S.off.has(agentId);
export function setOn(agentId, on) {
  on ? S.off.delete(agentId) : S.off.add(agentId);
  notify();
}

// The Playbooks an agent works on: null = every Playbook, today's and tomorrow's.
export const getScope = (agentId) => (S.scope[agentId] ? new Set(S.scope[agentId]) : null);
export function setScope(agentId, ids) {
  ids ? (S.scope[agentId] = new Set(ids)) : delete S.scope[agentId];
  notify();
}
// The engine's gate: may this agent propose, or act, on this Playbook?
export const works = (agentId, playbookId) => isOn(agentId) && (!S.scope[agentId] || S.scope[agentId].has(playbookId));

export const isLetGo = (postId) => S.letGo.has(postId);
export function letGo(postId) {
  S.letGo.add(postId);
  notify();
}
