// APub (flag aPub) — the agents' own state: the level of each action, Pause all
// publishing, the critical alert that suspends what they'd do alone, and the
// posts you let go out of the send window. No DOM and no UI import (needs-you.js
// reads it, and new-nav.js reads needs-you.js). In memory, like the proposals: a
// reload re-seeds, with every action at its catalogue level.
//
// screen.js repaints on the four stores only, so a change here notifies its own
// subscribers (agents/index.js re-renders the page and the panel).

import { ACTIONS, PRESETS, actionOf } from "./catalog.js?v=3282";
import { createNotifier } from "../../../store-utils.js?v=3282";

const S = {
  levels: Object.fromEntries(ACTIONS.filter((a) => !a.locked).map((a) => [a.id, a.level])),
  paused: null, // { at, by }
  alert: null, // { at, text }: a critical alert in the Inbox, scripted
  letGo: new Set(), // post ids let out of the send window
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

export const isLetGo = (postId) => S.letGo.has(postId);
export function letGo(postId) {
  S.letGo.add(postId);
  notify();
}
