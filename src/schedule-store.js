// schedule-store — the publishing store: every post the calendar knows.
//
// Flag OFF: the upcoming queue of the Schedule modal, seeded with the ten
// summary entries of mocks.scheduledQueue ({ id, network, text, when }), exactly
// as before. Flag aPub: the same module holds the full posts of Publishing
// (mocks.APUB_POSTS, none for a first-time user), and the queue reads are a
// projection of them. It stands in for the publishing API of prod.
//
// A post (flag aPub; docs/reference/FEATURES.md §22):
//   id, groupId (a group = one post per profile), profileId, network, playbookId,
//   status  draft · scheduled · queued · unapproved · pending · published · failed
//           (Rejected = unapproved + approvalRejected: true; To approve = unapproved),
//   when    epoch ms, null for a draft without a date,
//   text (string), media [{ id, kind: image|video|document, name }], format
//   (feed · story · reel), labels [], categoryId (a Drafts category), queueId,
//   assigneeIds [], createdBy (a member id), origin ({ kind: "chat", sessionId,
//   postId } · { kind: "clips", videoId, postId } · { kind: "agent", agent,
//   proposalId } · { kind: "manual" }),
//   failure ({ message, at } on a failed post), metrics ({ impressions,
//   engagement, clicks } on a published post), paid (true: boosted, « Paid content »),
//   history [{ at, kind, by, from?, to? }].
//
// Queue reads (the Schedule modal, schedule-engine, chat-refs): what goes out,
// i.e. a dated post that is scheduled, queued, to approve or publishing — never a
// draft, a rejected, a published or a failed post, nor a post of a paused queue.
// Their signatures don't move.

import { scheduledQueue as SEED, APUB_POSTS, CHAT_FIRST_POSTS } from "./mocks.js?v=3418";
import { createNotifier } from "./store-utils.js?v=3418";
import { isFlagOn } from "./feature-flags.js?v=3418";
import { isNewUser } from "./user-mode.js?v=3418";
import { newId } from "./utils.js?v=3418";
import { profileForNetwork } from "./social-profiles.js?v=3418";
import { get as getCollection } from "./modules/apub/state/collections.js?v=3418";

const clone = (p) => ({ ...p, history: [...(p.history || [])] });
// The seeds name a network, not an account: the one the chat would post with
// (apub-bridge does the same), so the Calendar shows an account and Profiles filters it.
const withProfile = (p) => ({ ...p, profileId: p.profileId ?? profileForNetwork(p.network)?.id ?? null });
// FS chatFirstPosts (APub OFF): the same ten entries, as full scheduled posts
// (toPost), so its Publishing reads them like the posts a chat sends, plus the
// posts that already left a seeded chat (mocks/chat-first.js). A first-time
// user starts with an empty stock, as under aPub (Matt, 2026-12-15).
let posts = isFlagOn("aPub")
  ? isNewUser()
    ? []
    : APUB_POSTS.map(clone)
  : isFlagOn("chatFirstPosts")
    ? isNewUser()
      ? []
      : [...SEED.map(toPost), ...CHAT_FIRST_POSTS.map(clone)].map(withProfile)
    : SEED.slice();
const notifier = createNotifier("schedule-store");

export const subscribe = notifier.subscribe;

function notify() {
  notifier.notify(posts);
}

const GOING_OUT = new Set(["scheduled", "queued", "unapproved", "pending"]);
// A legacy entry has no status: it is scheduled.
const goesOut = (p) =>
  p.when != null &&
  GOING_OUT.has(p.status ?? "scheduled") &&
  !p.approvalRejected &&
  !(p.queueId && getCollection("queues", p.queueId)?.paused);
const byWhen = (a, b) => (a.when ?? Infinity) - (b.when ?? Infinity);

export function getQueue() {
  return posts.filter(goesOut).sort(byWhen);
}

// Key used to bucket a timestamp into its local-time day. Stable string
// so it can be a Map key and compared directly.
export function dayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function getQueueOn(dateOrTs) {
  const key = dayKey(typeof dateOrTs === "number" ? dateOrTs : dateOrTs.getTime());
  return getQueue().filter((entry) => dayKey(entry.when) === key);
}

export function busyCountsByDay() {
  const counts = new Map();
  for (const entry of getQueue()) {
    const key = dayKey(entry.when);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}

// One post or many; a caller's id is kept. A summary entry ({ id, network, text,
// when }) becomes a scheduled post made by hand.
export function addToQueue(entries) {
  const list = [entries].flat().filter(Boolean);
  if (list.length === 0) return;
  posts = posts.concat(list.map(toPost));
  notify();
}

function toPost(p) {
  return {
    groupId: p.id,
    profileId: null,
    playbookId: null,
    status: "scheduled",
    media: [],
    format: "feed",
    labels: [],
    categoryId: null,
    queueId: null,
    assigneeIds: [],
    createdBy: null,
    origin: { kind: "manual" },
    failure: null,
    ...p,
    history: [...(p.history || [])],
  };
}

// ── Reads (flag aPub) ─────────────────────────────────────────────────────
// One filter for every read: a period [from, to) in epoch ms (a post with no
// date matches no period), a status or a list of them, and any of profileId,
// network, playbookId, groupId, categoryId, queueId. Sorted by date, undated last.
export function getPosts({ from, to, status, ...fields } = {}) {
  const statuses = status && new Set([status].flat());
  return posts
    .filter(
      (p) =>
        (from == null || (p.when != null && p.when >= from)) &&
        (to == null || (p.when != null && p.when < to)) &&
        (!statuses || statuses.has(p.status)) &&
        Object.entries(fields).every(([k, v]) => v == null || p[k] === v),
    )
    .sort(byWhen);
}

export function getPost(id) {
  return posts.find((p) => p.id === id) || null;
}

// ── Writes (flag aPub) ────────────────────────────────────────────────────
// Each one logs itself in the post's history; `by` is a member id or an agent
// id ("guardian"). They return the new post, or null when refused.
function write(id, patch, entry) {
  const i = posts.findIndex((p) => p.id === id);
  if (i < 0) return null;
  const at = Date.now();
  posts[i] = { ...posts[i], ...patch, history: [...posts[i].history, { at, ...entry }] };
  notify();
  return posts[i];
}

export function updatePost(id, patch, by = "u-me") {
  return write(id, patch, { kind: "edited", by });
}

// A published post doesn't move.
export function movePost(id, when, by = "u-me") {
  const p = getPost(id);
  if (!p || p.status === "published") return null;
  return write(id, { when }, { kind: "moved", by, from: p.when, to: when });
}

// `extra`: approvalRejected, failure… (Rejected = setPostStatus(id, "unapproved", { approvalRejected: true })).
export function setPostStatus(id, status, extra = {}, by = "u-me") {
  const p = getPost(id);
  if (!p) return null;
  return write(id, { approvalRejected: false, ...extra, status }, { kind: "status", by, from: p.status, to: status });
}

export function setLabels(id, labels, by = "u-me") {
  return write(id, { labels: [...labels] }, { kind: "labels", by });
}

// A copy in its own group, a draft unless `patch` says otherwise.
export function duplicatePost(id, patch = {}, by = "u-me") {
  const p = getPost(id);
  if (!p) return null;
  const nid = newId("post");
  const copy = toPost({
    ...p,
    id: nid,
    groupId: nid,
    status: "draft",
    when: null,
    failure: null,
    metrics: null,
    approvalRejected: false,
    origin: { kind: "manual" },
    history: [{ at: Date.now(), kind: "duplicated", by, from: id }],
    ...patch,
  });
  posts = posts.concat(copy);
  notify();
  return copy;
}

export function deletePosts(ids) {
  const gone = new Set([ids].flat());
  const before = posts.length;
  posts = posts.filter((p) => !gone.has(p.id));
  if (posts.length !== before) notify();
}
