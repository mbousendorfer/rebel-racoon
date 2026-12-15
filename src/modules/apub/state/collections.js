// APub (flag aPub) — what Publishing keeps beside the posts: calendar notes,
// Drafts categories, Library folders and assets, queues. The posts themselves
// live in src/schedule-store.js (the one stock shared with the chats).
//
// Owners after the foundation: the notes are complete here, the Calendar (P3a)
// reads and writes them through this API without editing the file; categories,
// folders, assets and queues may grow in P3b, which owns Drafts and Library.
// In memory; a reload re-seeds. A first-time user starts with none.

import { APUB_ASSETS, APUB_CATEGORIES, APUB_FOLDERS, APUB_NOTES, APUB_QUEUES } from "../../../mocks.js?v=3420";
import { isNewUser } from "../../../user-mode.js?v=3420";
import { createNotifier } from "../../../store-utils.js?v=3420";
import { newId } from "../../../utils.js?v=3420";

const seed = (list) => (isNewUser() ? [] : list.map((x) => ({ ...x })));
const data = {
  notes: seed(APUB_NOTES),
  categories: seed(APUB_CATEGORIES),
  folders: seed(APUB_FOLDERS),
  assets: seed(APUB_ASSETS),
  queues: seed(APUB_QUEUES),
};
const notifier = createNotifier("apub-collections");
export const subscribe = notifier.subscribe;

// The same four verbs for each collection. `kind`: notes · categories · folders ·
// assets · queues.
//   note     { id, title, body, color (one of prod's ten), start, end, profileIds }
//   category { id, name }
//   folder   { id, name, parentId } — four levels at most
//   asset    { id, name, kind: image|video, folderId, labels, createdBy, createdAt,
//              deletedAt (the Recycle bin), durationSec?, thumb? (a still, a video's
//              poster) + w, h, url? (an upload's object URL) }
//   queue    { id, name, color (a hex: one of prod's eight, or a custom one),
//              profileIds, slots [{ dow (Monday = 0), time }], paused,
//              position (top|bottom), skipIfPublishedDays (1–7, 14 or 31) }
export const list = (kind) => data[kind].slice();
export const get = (kind, id) => data[kind].find((x) => x.id === id) || null;

const PREFIX = { notes: "note", categories: "cat", folders: "fold", assets: "asset", queues: "queue" };
export function add(kind, fields) {
  const item = { id: newId(PREFIX[kind]), ...fields };
  data[kind] = data[kind].concat(item);
  notifier.notify(kind);
  return item;
}

export function update(kind, id, patch) {
  const i = data[kind].findIndex((x) => x.id === id);
  if (i < 0) return null;
  data[kind][i] = { ...data[kind][i], ...patch };
  notifier.notify(kind);
  return data[kind][i];
}

export function remove(kind, id) {
  const before = data[kind].length;
  data[kind] = data[kind].filter((x) => x.id !== id);
  if (data[kind].length !== before) notifier.notify(kind);
}

// Notes on a period [from, to): those that overlap it.
export const notesBetween = (from, to) => data.notes.filter((n) => n.start < to && n.end >= from);
