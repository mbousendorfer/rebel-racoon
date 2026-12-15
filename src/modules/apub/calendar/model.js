// APub Calendar — what the Calendar shows: its URL state, its filters, the posts
// they keep, and the agents' marks read from the proposals (read only: the
// agents own the gestures, ../hooks.js).
//
// In the URL (/calendar?…, written with setHashQuery like the Topic Feed):
//   view    list · week (default) · month · grid
//   date    the day the period is anchored on, YYYY-MM-DD (today by default)
//   status, assignee, label, format, media, creator, content   filters, comma lists
//   profiles  comma list of profile ids; absent = all; "none" = no profile
//   day     the day panel; post  the post panel (panel.js)
// In memory (`ui`, lost on reload like every APub store): the search text, the
// display options, the saved views, the open menu, the List's selection.
// `ui.agents`: the handler's ctx.agents (screen.js). False under FS
// chatFirstPosts without aPub: every agent's mark below reads nothing (no ghost,
// no « Moved by », no send window, no « On hold »), nor do the brakes and the
// Guardian's fix in the post panel.

import { getPath } from "../../../router.js?v=3417";
import { parseHashParams, setHashQuery } from "../../../url-state.js?v=3417";
import { fold } from "../../../utils.js?v=3417";
import { getPosts, getPost } from "../../../schedule-store.js?v=3417";
import { getConnectedProfiles } from "../../../social-profiles.js?v=3417";
import { MEMBERS, CURRENT_USER } from "../../../org.js?v=3417";
import { getProposals } from "../state/proposals.js?v=3417";
import { stillMoved, sendWindow } from "../agents/needs-you.js?v=3417";
import { holdReason as agentHold } from "../agents/state.js?v=3417";
import * as D from "./dates.js?v=3417";

export const ui = {
  agents: true,
  search: "",
  filtersOpen: false,
  pop: null,
  selected: new Set(),
  display: { compact: false, preview: true, group: false, notes: true, weekends: true },
  // ponytail: saved views live in memory, two seeded; a store when they must survive a reload.
  savedViews: [
    { id: "sv-approve", name: "Waiting for approval", query: { view: "list", status: "unapproved" } },
    { id: "sv-launch", name: "Launch posts", query: { view: "month", label: "Launch" } },
  ],
  savedId: null,
};

export const VIEWS = [
  ["list", "List"],
  ["week", "Week"],
  ["month", "Month"],
  ["grid", "Grid"],
];

// Prod's names: the filter's, then the List's (pending = Publishing).
export const STATUS_LABEL = {
  scheduled: "Scheduled",
  queued: "Queued",
  pending: "Publishing",
  published: "Published",
  unapproved: "To approve",
  failed: "Failed",
  rejected: "Rejected",
  draft: "Draft",
};
export const statusKey = (p) => (p.approvalRejected ? "rejected" : p.status);

const mediaKind = (p) =>
  p.media?.some((m) => m.kind === "video")
    ? "video"
    : p.media?.some((m) => m.kind === "document")
      ? "document"
      : p.media?.length
        ? "image"
        : /https?:\/\//.test(p.text || "")
          ? "link"
          : "text";

const members = () => MEMBERS.map((m) => [m.id, m.id === CURRENT_USER.id ? `Me (${m.name})` : m.name]);
const labelsInUse = () => [...new Set(getPosts().flatMap((p) => p.labels || []))].sort();

// Prod's filters, in prod's order (Profiles is its own control here).
export const FILTERS = [
  {
    key: "status",
    label: "Post status",
    all: "All statuses",
    options: () => Object.entries(STATUS_LABEL),
    test: (p, v) => v.includes(statusKey(p)),
  },
  {
    key: "assignee",
    label: "Assigned to",
    all: "All assignees",
    options: () => [["anyone", "Assigned to anyone"], ...members()],
    test: (p, v) => v.some((x) => (x === "anyone" ? p.assigneeIds?.length : p.assigneeIds?.includes(x))),
  },
  {
    key: "label",
    label: "Labels",
    all: "All labels",
    options: () => [["none", "No label"], ...labelsInUse().map((l) => [l, l])],
    test: (p, v) => v.some((x) => (x === "none" ? !p.labels?.length : p.labels?.includes(x))),
  },
  {
    key: "format",
    label: "Post type",
    all: "All post types",
    options: () => [
      ["feed", "Post"],
      ["story", "Story"],
      ["reel", "Reel"],
    ],
    test: (p, v) => v.includes(p.format || "feed"),
  },
  {
    key: "media",
    label: "Media",
    all: "All media",
    options: () => [
      ["text", "Text"],
      ["link", "Link"],
      ["video", "Video"],
      ["image", "Image(s)"],
      ["document", "Document"],
    ],
    test: (p, v) => v.includes(mediaKind(p)),
  },
  {
    key: "creator",
    label: "Created by",
    all: "Anyone",
    options: members,
    test: (p, v) => v.includes(p.createdBy),
  },
  {
    key: "content",
    label: "Content type",
    all: "All content types",
    options: () => [
      ["organic", "Organic content"],
      ["paid", "Paid content"],
    ],
    test: (p, v) => v.includes(p.paid ? "paid" : "organic"),
  },
];

const list = (q, key) => (q.get(key) ? q.get(key).split(",").filter(Boolean) : []);

export function readQuery() {
  const q = parseHashParams();
  const view = VIEWS.some(([id]) => id === q.get("view")) ? q.get("view") : "week";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(q.get("date") || "") ? q.get("date") : D.todayKey();
  const filters = Object.fromEntries(FILTERS.map((f) => [f.key, list(q, f.key)]));
  const raw = q.get("profiles");
  const profiles = raw == null ? null : raw === "none" ? [] : raw.split(",");
  return { view, date, filters, profiles, day: q.get("day"), post: q.get("post") };
}

// Merge `patch` into the hash query; null or "" removes a key.
export function writeQuery(patch, path = getPath()) {
  const q = parseHashParams();
  for (const [k, v] of Object.entries(patch)) {
    if (v == null || v === "" || (Array.isArray(v) && !v.length)) q.delete(k);
    else q.set(k, [v].flat().join(","));
  }
  setHashQuery(path, q);
}

export const activeFilterCount = (q) => FILTERS.filter((f) => q.filters[f.key].length).length;
export const hasFilters = (q) => activeFilterCount(q) > 0 || !!ui.search.trim();
export const profileIds = () => getConnectedProfiles().map((p) => p.id);
export const profileOn = (q, id) => !q.profiles || q.profiles.includes(id);

// The period a view shows, as day keys: a week (weekends optional), a month as
// whole weeks, the List's month. The Grid has no period.
export function period(q) {
  if (q.view === "week") {
    const days = D.range(D.weekStart(q.date), 7);
    return ui.display.weekends ? days : days.filter((k) => !D.isWeekend(k));
  }
  if (q.view === "month") {
    const days = D.monthGrid(q.date);
    return ui.display.weekends ? days : days.filter((k) => !D.isWeekend(k));
  }
  return D.monthDays(q.date);
}
export const bounds = (days) => [D.whenOf(days[0]), D.whenOf(D.addDays(days.at(-1), 1))];

const matches = (q, p) => {
  if (!profileOn(q, p.profileId)) return false;
  if (ui.search.trim() && !fold(p.text || "").includes(fold(ui.search.trim()))) return false;
  return FILTERS.every((f) => !q.filters[f.key].length || f.test(p, q.filters[f.key]));
};

// The posts a view shows. The List adds the undated posts of the picked statuses
// (drafts, and a post sent for review from a chat, To approve without a date).
// Without the agents (FS chatFirstPosts), a post without a date is a draft and
// stays in its chat (Matt, 2026-12-15: « no date, c'est des drafts », « pas de
// Drafts »): the Calendar shows only dated posts.
export function postsFor(q, days) {
  const [from, to] = bounds(days);
  const dated = getPosts({ from, to }).filter((p) => matches(q, p));
  if (!ui.agents || q.view !== "list" || !q.filters.status.length) return dated;
  return dated.concat(getPosts().filter((p) => p.when == null && matches(q, p)));
}

export const gridPosts = (q) =>
  getPosts()
    .filter((p) => p.network === "instagram" && p.when != null && p.status !== "draft" && matches(q, p))
    .sort((a, b) => b.when - a.when);

export const assignedToMe = () =>
  getPosts().filter((p) => p.assigneeIds?.includes(CURRENT_USER.id) && p.status !== "published").length;

// ── The agents' marks (read only) ─────────────────────────────────────────
// A ghost: a pending Draft-level proposal on a slot — a written post, a post of
// the week's plan (To approve), or a better slot for a post (Guardian). Hidden by
// any filter but Profiles and the search, except the plan under To approve.
export function ghostsIn(q, from, to) {
  if (!ui.agents) return [];
  const search = fold(ui.search.trim());
  const others = activeFilterCount(q) - (q.filters.status.length ? 1 : 0);
  return getProposals({ from, to, status: "pending" }).filter((x) => {
    if (x.level !== "draft" || !(x.post || x.sourcePostId)) return false;
    if (!profileOn(q, x.slot.profileId)) return false;
    if (search && !fold(ghostText(x)).includes(search)) return false;
    if (others) return false;
    return !q.filters.status.length || (x.planId && q.filters.status.includes("unapproved"));
  });
}
export const ghostText = (x) => x.post?.text || getPost(x.sourcePostId)?.text || "";
export const ghostNetwork = (x) => x.post?.network || getPost(x.sourcePostId)?.network;

// A post an agent moved alone: its done proposal, by post id.
export function movesByPost() {
  if (!ui.agents) return new Map();
  return new Map(
    getProposals({ status: "done" })
      .filter((x) => x.sourcePostId && ["best-slot", "clear-clash"].includes(x.action) && stillMoved(x))
      .map((x) => [x.sourcePostId, x]),
  );
}
export const movedFrom = (x) => x.history.find((h) => h.from != null)?.from ?? null;

// The send window (agents/needs-you.js, one reading for both) and the « On hold »
// reason (agents/state.js).
export const windowsByPost = (now) => (ui.agents ? sendWindow(now) : new Map());
export const holdReason = (p) => (ui.agents ? agentHold(p) : null);
