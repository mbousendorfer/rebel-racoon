// APub (flag aPub) — what a gesture does to the stores: the human's (approve,
// write it, ask for changes, Not now, Dismiss, the plan, Stop, Undo) and the
// agents' own (Act). Also the world the engine reads, and the demo clock.
//
// The closed rules, all in this file:
// - only approveProposal / approvePlan (a human) call markUsed. An agent acting
//   alone never touches a Topic: the proposal that cites it is what keeps it;
// - nothing an agent does alone goes out while publishing is paused or a critical
//   alert is open (state.mayPublishAlone);
// - a voice rule is never written: approving opens the network's voice in the
//   Playbook, where you add it.

import {
  getPosts,
  getPost,
  addToQueue,
  updatePost,
  movePost,
  setPostStatus,
  deletePosts,
  dayKey,
} from "../../../schedule-store.js?v=3425";
import {
  getTopicsForFeed,
  getTopicById,
  markUsed,
  triageSnapshot,
  restoreTriage,
} from "../../../topics-store.js?v=3425";
import { getFeedForPlaybook } from "../../../topic-feeds-store.js?v=3425";
import { getContexts } from "../../../contexts-store.js?v=3425";
import { getPreset } from "../../../schedule-presets-store.js?v=3425";
import { PER_NETWORK_OPTIMAL, FALLBACK_OPTIMAL, CADENCES } from "../../../schedule-engine.js?v=3425";
import { networkLabel } from "../../../social-profiles.js?v=3425";
import { newId, formatDayLabel, formatTimeOfDay } from "../../../utils.js?v=3425";
import { navigate } from "../../../router.js?v=3425";
import { showToast } from "../../../components/toast.js?v=3425";
import { useTopicInChat } from "../../../topic-flow.js?v=3425";
import {
  getProposals,
  getProposal,
  addProposal,
  updateProposal,
  approve,
  markDone,
  dismiss,
  snooze,
  undo,
  reopen,
} from "../state/proposals.js?v=3425";
import { list } from "../state/collections.js?v=3425";
import { agentOf, GUARDRAILS } from "./catalog.js?v=3425";
import * as E from "./engine.js?v=3425";
import { getLevels, mayPublishAlone, setAlert, letGo, holdReason, works } from "./state.js?v=3425";
import { stillMoved } from "./needs-you.js?v=3425";

// What the Topic's history says when you approve a post made from it here
// (markUsed's default note is the chat's « Used in a chat as a source. »).
const USED_IN_PUBLISHING = "Used in Publishing, in a post you approved.";
const MIN = 60000;
const H = 60 * MIN;

// ── The world the engine reads ──────────────────────────────────────────────
function cadenceDays(playbookId) {
  const c = CADENCES.find((x) => x.id === getPreset(playbookId)?.cadence);
  return c?.days || [0, 1, 2, 3, 4, 5, 6];
}
export function world(now = Date.now()) {
  const pbs = getContexts();
  return {
    now,
    topics: pbs.flatMap((c) => {
      const feed = getFeedForPlaybook(c.id);
      return feed
        ? getTopicsForFeed(feed.id)
            .filter((t) => t.status !== "ignored")
            .map((t) => ({
              ...t,
              playbookId: c.id,
              trending: !!t.isTrending,
              toReview: t.status === "new" && t.kind === "ready",
            }))
        : [];
    }),
    posts: getPosts(),
    proposals: getProposals(),
    notes: list("notes"),
    assets: list("assets"),
    levels: getLevels(),
    optimal: { ...PER_NETWORK_OPTIMAL, fallback: FALLBACK_OPTIMAL },
    cadence: Object.fromEntries(pbs.map((c) => [c.id, cadenceDays(c.id)])),
  };
}

// ── What a proposal does once someone says yes ─────────────────────────────
const MOVES = new Set(["best-slot", "clear-clash"]);
const publishes = (x) => !MOVES.has(x.action) && x.action !== "voice-rule";
export const isMove = (x) => MOVES.has(x.action);

function writePost(x, by, { draft = false } = {}) {
  const id = newId("apost");
  addToQueue({
    id,
    groupId: id,
    profileId: x.slot?.profileId || null,
    network: x.post.network,
    playbookId: x.playbookId,
    status: draft || !x.slot ? "draft" : "scheduled",
    when: draft ? null : (x.slot?.when ?? null),
    text: x.post.text,
    media: x.post.media || [],
    format: x.post.format || "feed",
    labels: x.post.labels || [],
    createdBy: by,
    origin: { kind: "agent", agent: x.agent, proposalId: x.id },
    history: [{ at: Date.now(), kind: "created", by }],
  });
  return id;
}

function apply(x, by, opts) {
  if (x.action === "voice-rule") return null;
  if (isMove(x)) {
    movePost(x.sourcePostId, x.slot.when, by);
    return x.sourcePostId;
  }
  if (x.action === "fix-failed") {
    updatePost(x.sourcePostId, { text: x.post.text, media: x.post.media }, by);
    setPostStatus(x.sourcePostId, "scheduled", { failure: null, when: Date.now() + 5 * MIN }, by);
    return x.sourcePostId;
  }
  return writePost(x, by, opts);
}

// A post to write, written: Curator's text, on the Playbook's best slot. It
// moves to Ready to schedule (Draft level), rewritten in place.
// « Write it in a chat »: a proposal that cites a Topic goes through the Topic's
// own door (Use in chat: the Topic is marked Used, a chat opens on its Playbook,
// topic-flow's handoff). The proposal is settled as yours, so it leaves Needs you.
export function writeInChat(id) {
  const x = getProposal(id);
  if (!x?.topicId || x.planId || !E.isOpen(x, Date.now())) return; // a plan is decided whole
  approve(id, { note: "Taken to a chat" });
  useTopicInChat(x.topicId);
}

export function writeIt(id, by = "u-me") {
  const x = getProposal(id);
  const t = x?.topicId && getTopicById(x.topicId);
  if (!x || !t) return null;
  const w = world();
  const profile =
    E.profilesOf(w, x.playbookId).find((p) => p.network === x.post.network) || E.profilesOf(w, x.playbookId)[0];
  const when = profile && E.slotFor(w, profile);
  return updateProposal(
    id,
    {
      level: "draft",
      post: { ...x.post, network: profile?.network || x.post.network, text: E.topicPost(t) },
      slot: when ? { when, profileId: profile.profileId } : null,
    },
    by,
    "written",
  );
}

// You approve: the post is written (scheduled on its slot, or saved as a draft),
// the Topic it came from is marked Used, the proposal logs who. A Schedule, a
// Retry or a Move offers Undo in its toast, which puts back all three.
export function approveProposal(id, { draft = false } = {}) {
  const x = getProposal(id);
  if (!x || !E.isOpen(x, Date.now())) return null;
  if (x.post && x.post.text == null) return null;
  const topicBefore = x.topicId ? triageSnapshot(x.topicId) : null;
  const srcBefore = x.sourcePostId ? { ...getPost(x.sourcePostId) } : null;
  const postId = apply(x, "u-me", { draft });
  approve(id, { postId, note: draft ? "Saved as a draft" : undefined });
  if (x.topicId) markUsed(x.topicId, USED_IN_PUBLISHING);
  if (x.action === "voice-rule") {
    navigate(`/playbook/${x.playbookId}?tab=voice&voice=${x.rule.network}`);
    return null;
  }
  // Where it landed, and the way there: the same « View in Calendar » as a chat's Schedule.
  const when = getPost(postId)?.when;
  const undoIt = () => {
    if (!getProposal(id) || getProposal(id).status !== "approved") return;
    if (isMove(x)) movePost(x.sourcePostId, srcBefore.when, "u-me");
    else if (x.action === "fix-failed") {
      updatePost(x.sourcePostId, { text: srcBefore.text, media: srcBefore.media }, "u-me");
      setPostStatus(x.sourcePostId, srcBefore.status, { failure: srcBefore.failure, when: srcBefore.when }, "u-me");
    } else deletePosts(postId);
    reopen(id, { note: "You undid it" });
    if (x.topicId) restoreTriage(x.topicId, topicBefore);
    showToast("Undone. It's back in Up next.");
  };
  showToast(
    draft
      ? "Saved in Drafts"
      : isMove(x)
        ? `Moved to ${formatDayLabel(when)} at ${formatTimeOfDay(when)}`
        : x.action === "fix-failed"
          ? "Fixed: it retries in 5 minutes"
          : `Scheduled for ${formatDayLabel(when)} at ${formatTimeOfDay(when)}`,
    {
      action: draft
        ? { label: "View in Drafts", onClick: () => navigate("/drafts") }
        : [
            { label: "Undo", onClick: undoIt },
            when != null && { label: "View in Calendar", onClick: () => navigate(`/calendar?date=${dayKey(when)}`) },
          ].filter(Boolean),
    },
  );
  return postId;
}

// An agent acts alone (Act): writes, moves or fixes, logged as done. Never a
// Topic. Paused or under a critical alert, what would go out waits for you.
function actAlone(id, note) {
  let x = getProposal(id);
  if (!x) return null;
  if (publishes(x) && !mayPublishAlone()) {
    updateProposal(id, { level: "draft" }, x.agent, "held");
    return null;
  }
  if (x.post && x.post.text == null) x = writeIt(id, x.agent);
  if (!x || (publishes(x) && x.action !== "fix-failed" && !x.slot)) return null;
  // Resolved by a switch to Act: it is the agent's, on Act, from now on.
  if (x.level !== "act") x = updateProposal(id, { level: "act" }, x.agent, "level");
  const postId = apply(x, x.agent);
  return markDone(id, { by: x.agent, postId, note });
}

// Switching an action to Act resolves what it had waiting, with the reason.
export function resolveToAct(actionId) {
  // An agent that is off, or not on that Playbook, acts on nothing: its level waits for it.
  const open = getProposals({ action: actionId }).filter(
    (x) => E.isOpen(x, Date.now()) && works(x.agent, x.playbookId),
  );
  const done = open.map((x) => actAlone(x.id, "You switched this action to Act")).filter(Boolean);
  return done.length;
}

export const snoozeProposal = (id) => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(8, 0, 0, 0);
  snooze(id, d.getTime());
  showToast("Back tomorrow at 8am");
};
export const dismissProposal = (id, reason) => dismiss(id, reason);

// ── Ask for changes: rewritten in place, or an honest no ───────────────────
const sentences = (t) => t.match(/[^.!?]+[.!?]+/g)?.map((s) => s.trim()) || [t];
export const ANGLES = Object.freeze([
  { id: "shorter", label: "Shorter", run: (t) => sentences(t.replace(/\n+/g, " ")).slice(0, 2).join(" ") },
  {
    id: "direct",
    label: "More direct",
    run: (t) => sentences(t.replace(/^.*?:\s*/s, "").replace(/\n+/g, " "))[0].replace(/^./, (c) => c.toUpperCase()),
  },
  {
    id: "customer",
    label: "Customer angle",
    run: (t) => `What our customers keep telling us: ${t.charAt(0).toLowerCase()}${t.slice(1)}`,
  },
  {
    id: "question",
    label: "End on a question",
    run: (t) => `${t.replace(/\s*[.!]?$/, ".")} What would you cut first?`,
  },
]);
const RULE_TEXT = {
  shorter: (n) => `Keep ${n} posts to two sentences.`,
  direct: (n) => `Open ${n} posts with the point, no lead-in.`,
  customer: (n) => `Bring the customer into ${n} posts.`,
  question: (n) => `End ${n} posts on a question.`,
};
const choices = new Map();

export function rewrite(id, ask) {
  const x = getProposal(id);
  if (!x?.post) return { ok: false, message: "There is no post to change here." };
  if (x.post.text == null) return { ok: false, message: "I haven't written it yet. Ask me to write it first." };
  const a = ANGLES.find((g) => g.id === ask) || matchAsk(ask, x);
  if (!a?.run) return { ok: false, message: a?.message || NO };
  const text = a.run(x.post.text);
  if (text === x.post.text) return { ok: false, message: `It already reads that way. ${NOTHING}` };
  updateProposal(id, { post: { ...x.post, text }, previous: { text: x.post.text } }, "u-me", "edited");
  if (a.id) noteChoice(x, a.id);
  return { ok: true, message: `Done: ${a.label.toLowerCase()}.` };
}
const NOTHING = "Nothing changed in the draft.";
const NO = `I can't do that from here. ${NOTHING} Try one of the angles, or edit the text yourself.`;
function matchAsk(ask = "", x) {
  const s = ask.toLowerCase();
  const angle = [
    [/short|brief|concise/, "shorter"],
    [/direct|punch|to the point/, "direct"],
    [/customer|client/, "customer"],
    [/question/, "question"],
  ].find(([re]) => re.test(s));
  if (angle) return ANGLES.find((g) => g.id === angle[1]);
  if (/number|figure|stat|data|metric/.test(s)) {
    const fig = x.why.find((w) => /\d/.test(w.value));
    return fig
      ? { label: "With a figure", run: (t) => `${t.replace(/\s*$/, "")} (${fig.value} ${fig.label}.)` }
      : { message: `I have no figure to cite for this one. ${NOTHING}` };
  }
  if (/emoji/.test(s)) return { message: `Your voice doesn't use emoji, so I won't add them. ${NOTHING}` };
  return null;
}

// The same angle twice on one network → a rule, proposed, never written.
function noteChoice(x, angle) {
  const key = `${x.playbookId}|${x.post.network}|${angle}`;
  choices.set(key, (choices.get(key) || 0) + 1);
  // Trends proposes the rule: not when it's off, or kept off this Playbook.
  if (choices.get(key) !== 2 || !works("trends", x.playbookId)) return;
  const exists = getProposals({ action: "voice-rule", playbookId: x.playbookId }).some(
    (r) => r.rule?.network === x.post.network && E.isOpen(r, Date.now()),
  );
  if (exists) return;
  addProposal({
    agent: "trends",
    action: "voice-rule",
    playbookId: x.playbookId,
    level: "suggest",
    rule: { network: x.post.network, text: RULE_TEXT[angle](networkLabel(x.post.network)) },
    why: [
      {
        value: "2",
        label: `times you chose ${ANGLES.find((g) => g.id === angle).label} on a ${networkLabel(x.post.network)} post`,
      },
    ],
    confidence: 0.66,
  });
  showToast("Same choice twice: I proposed it for your voice, in Needs you");
}

// ── The plan ────────────────────────────────────────────────────────────────
export const planItems = (planId) => {
  const all = getProposals({ planId });
  const v = Math.max(0, ...all.map((x) => x.planVersion || 0));
  return all.filter((x) => x.planVersion === v).sort((a, b) => (a.slot?.when ?? 0) - (b.slot?.when ?? 0));
};

export function approvePlan(planId, ticked) {
  for (const x of planItems(planId).filter((p) => p.status === "pending")) {
    if (ticked.has(x.id)) {
      const postId = writePost(x, "u-me");
      approve(x.id, { postId });
      if (x.topicId) markUsed(x.topicId, USED_IN_PUBLISHING);
    } else dismiss(x.id, "Unticked in the plan");
  }
  showToast(`${ticked.size} posts scheduled`);
}

export const PLAN_CHANGES = Object.freeze([
  { id: "fewer", label: "Fewer posts" },
  { id: "shorter", label: "Shorter posts" },
  { id: "later", label: "Later in the day" },
]);
export function requestPlanChanges(planId, kind) {
  const items = planItems(planId).filter((p) => p.status === "pending");
  const v = (items[0]?.planVersion || 1) + 1;
  const drop = kind === "fewer" ? new Set(items.slice(-2).map((x) => x.id)) : new Set();
  const w = world();
  for (const x of items) {
    if (drop.has(x.id)) {
      dismiss(x.id, `Dropped in v${v}`, "planner");
      continue;
    }
    let { text } = x.post;
    let when = x.slot.when;
    if (kind === "shorter") text = sentences(text.replace(/\n+/g, " "))[0];
    if (kind === "later") {
      const rest = { ...w, proposals: w.proposals.filter((p) => p.id !== x.id) };
      when = E.slotFor(rest, { profileId: x.slot.profileId, network: x.post.network }, x.slot.when + H, 1) ?? when;
    }
    updateProposal(
      x.id,
      {
        planVersion: v,
        post: { ...x.post, text },
        slot: { ...x.slot, when },
        previous: text !== x.post.text || when !== x.slot.when ? { text: x.post.text, when: x.slot.when } : null,
      },
      "u-me",
      "changes-requested",
    );
  }
}

export function rejectPlan(planId, reason) {
  for (const x of planItems(planId).filter((p) => p.status === "pending")) dismiss(x.id, reason || "Plan rejected");
}

// A new plan for the week: every Playbook's empty days, the next version.
export function newPlan(weekStart) {
  const w = world();
  const planId = `plan-${E.localDay(weekStart)}`;
  const v = Math.max(0, ...getProposals({ planId }).map((x) => x.planVersion || 0)) + 1;
  let ww = w;
  const made = [];
  for (const c of getContexts().filter((c) => works("planner", c.id))) {
    const items = E.planner(ww, weekStart, c.id, v);
    made.push(...items);
    ww = { ...ww, proposals: [...ww.proposals, ...items.map((x) => ({ ...x, status: "pending" }))] };
  }
  for (const x of made) addProposal(x);
  return made.length;
}

// ── Send window, Undo ───────────────────────────────────────────────────────
export const STOP_REASONS = Object.freeze(["Wrong time", "Wrong words", "Not now"]);
export function stopPost(postId, reason) {
  const x = getProposals({ postId, status: "done" })[0];
  setPostStatus(postId, "draft", { when: null }, "u-me");
  if (x) undo(x.id, { note: `Stopped: ${reason.toLowerCase()}` });
  showToast("Stopped: back in Drafts");
}
export function letItGo(postId) {
  letGo(postId);
}

// What an agent did alone can be undone: a move until the post goes out; a post
// it wrote within 30 minutes and before it goes out. A fix has been retried: no.
export function canUndo(x, now = Date.now()) {
  if (x.status !== "done" || x.level !== "act") return false;
  const post = x.postId && getPost(x.postId);
  if (!post || post.status === "published" || (post.when != null && post.when <= now)) return false;
  if (isMove(x)) return stillMoved(x);
  if (x.action === "fix-failed") return false;
  return now - x.history.at(-1).at <= GUARDRAILS.undoMinutes * MIN;
}
export function undoDone(id) {
  const x = getProposal(id);
  if (!x || !canUndo(x)) return;
  if (isMove(x)) {
    const from = [...getPost(x.postId).history].reverse().find((h) => h.kind === "moved" && h.by === x.agent)?.from;
    if (from != null) movePost(x.postId, from, "u-me");
  } else setPostStatus(x.postId, "draft", { when: null }, "u-me");
  undo(id, { note: isMove(x) ? "Moved back" : "Back in Drafts" });
  showToast("Undone");
}

// ── The demo clock: real time, a short script, one event every 40 s ────────
// Each event produces through the engine at the action's level; an Act-level
// proposal is acted on at once. The script plays once per page load.
function produce(list, quiet) {
  const done = [];
  for (const fields of list) {
    // An agent turned off, or kept off a Playbook, proposes nothing there.
    if (!works(fields.agent, fields.playbookId)) continue;
    const open = getProposals().filter((x) => E.isOpen(x, Date.now()) && E.isCard(x)).length;
    if (E.isCard(fields) && open >= E.OPEN_CARDS) continue;
    const x = addProposal(fields);
    done.push(x.level === "act" ? actAlone(x.id) || x : x);
  }
  if (!quiet && done.length) showToast(say(done[0]));
  return done;
}
function say(x) {
  const name = agentOf(x.agent)?.name;
  if (x.status === "done") return `${name} acted alone. It's in the Activity.`;
  if (x.history.at(-1)?.kind === "held") return `${name} held a post: publishing is paused.`;
  return `${name} proposed something new in Up next.`;
}

function fillSoon() {
  const queue = list("queues").find((q) => !q.paused);
  if (!queue) return;
  const profileId = queue?.profileIds[0];
  const w = world();
  const used = E.cited(w);
  const src = getPosts({ status: "published", profileId })
    .filter((p) => p.playbookId && !used.has(p.id))
    .sort((a, b) => (b.metrics?.impressions || 0) - (a.metrics?.impressions || 0))[0];
  const when = Math.ceil((Date.now() + 9 * MIN) / MIN) * MIN;
  if (!src || !works("recycler", src.playbookId) || E.loadOn(w, profileId, when) >= GUARDRAILS.postsPerProfilePerDay)
    return;
  const [x] = produce(
    [
      {
        agent: "recycler",
        action: "fill-queue",
        playbookId: src.playbookId,
        sourcePostId: src.id,
        level: E.levelOf(getLevels(), "fill-queue"),
        slot: { when, profileId },
        post: {
          network: src.network,
          text: src.text,
          format: "feed",
          media: src.media || [],
          labels: src.labels || [],
        },
        why: [
          { value: "1", label: `empty ${queue.name} slot today` },
          { value: String(src.metrics?.impressions || 0), label: "impressions the first time" },
        ],
        confidence: 0.81,
      },
    ],
    true,
  );
  // Said from what happened: acted alone, held by a brake, or proposed.
  if (x)
    showToast(
      x.status === "done"
        ? "Recycler filled an empty slot. It goes out in 10 minutes unless you stop it."
        : x.history.at(-1)?.kind === "held"
          ? say(x)
          : "Recycler proposed a post for an empty slot.",
    );
}

function failOne() {
  const used = E.cited(world());
  const p = getPosts({ from: Date.now(), status: "scheduled" }).find(
    (x) => x.playbookId && !used.has(x.id) && x.origin?.kind !== "agent",
  );
  if (!p) return;
  const message =
    p.network === "instagram" && !p.media?.length
      ? "Instagram needs an image or a video. This post has neither."
      : `${networkLabel(p.network)} timed out while publishing. Nothing was sent.`;
  setPostStatus(p.id, "failed", { when: Date.now(), failure: { message, at: Date.now() } }, "system");
  produce(E.guardian(world()));
}

const SCRIPT = [
  fillSoon,
  () => produce(E.trends(world())),
  failOne,
  () => produce(E.curator(world())),
  () => produce(E.recycler(world())),
  () => produce(E.guardian(world())),
  () => setAlert("A critical alert is open in the Inbox: 40 negative comments in an hour on the launch post."),
];
let cursor = 0;
let timer = null;
export function startClock() {
  if (timer) return;
  const step = () => {
    tick();
    if (Date.now() >= nextAt && cursor < SCRIPT.length) {
      SCRIPT[cursor++]();
      nextAt = Date.now() + 40000;
    }
  };
  timer = setInterval(step, 5000);
}
let nextAt = Date.now() + 10000;
export function stopClock() {
  clearInterval(timer);
  timer = null;
}
// Fires the next scripted event now (the agents page's demo control).
export const fireNext = () => cursor < SCRIPT.length && (SCRIPT[cursor++](), (nextAt = Date.now() + 40000));

// What an agent scheduled alone goes out at its time, unless it is on hold.
function tick() {
  const now = Date.now();
  for (const x of getProposals({ status: "done", level: "act" })) {
    const p = x.postId && getPost(x.postId);
    if (p && p.status === "scheduled" && p.when <= now && p.origin?.kind === "agent" && !holdReason(p))
      setPostStatus(p.id, "published", { metrics: { impressions: 0, engagement: 0, clicks: 0 } }, "system");
  }
}
