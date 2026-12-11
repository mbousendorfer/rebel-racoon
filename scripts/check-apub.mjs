// Self-check of APub (flag aPub). Foundation stub: the seed's invariants, read
// from the pure data (mocks/apub.js, mocks/topics.js, agents/catalog.js). The
// agents' engine (P3c) adds its own checks here.
// Run: npm run check:apub
import assert from "node:assert";
import fs from "node:fs";
const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const { APUB_POSTS, APUB_PROPOSALS } = await import(root + "/src/mocks/apub.js");
const { topics, topicFeeds } = await import(root + "/src/mocks/topics.js");
const { ACTIONS } = await import(root + "/src/modules/apub/agents/catalog.js");

assert.ok(!/^import /m.test(fs.readFileSync(root + "/src/mocks/apub.js", "utf8")), "mocks/apub.js cites ids only");

const now = Date.now();
const post = (id) => APUB_POSTS.find((p) => p.id === id);
const topic = (id) => topics.find((t) => t.id === id);
const action = (id) => ACTIONS.find((a) => a.id === id);
const toReview = (t) => (t.seedStatus || "new") === "new" && t.kind === "ready";

for (const p of APUB_POSTS) {
  if (p.status === "published") assert.ok(p.when < now && p.metrics, `${p.id}: published in the past, with metrics`);
  if (p.status === "scheduled") assert.ok(p.when > now, `${p.id}: scheduled in the future`);
  if (p.status === "draft") assert.equal(p.when, null, `${p.id}: a draft has no date`);
}

for (const x of APUB_PROPOSALS) {
  assert.ok(action(x.action), `${x.id}: action ${x.action} is in the catalogue`);
  if (x.topicId) {
    const t = topic(x.topicId);
    assert.ok(t, `${x.id}: Topic ${x.topicId} is seeded`);
    const feed = topicFeeds.find((f) => f.id === t.feedId);
    assert.equal(x.playbookId, feed.playbookId, `${x.id}: the Playbook of its Topic's feed`);
    assert.notEqual(t.seedStatus, "ignored", `${x.id}: never an ignored Topic`);
  }
  if (x.sourcePostId) assert.ok(post(x.sourcePostId), `${x.id}: source post ${x.sourcePostId} exists`);
  if (x.level === "suggest") assert.equal(x.slot, null, `${x.id}: a post to write has no slot`);
}

const open = APUB_PROPOSALS.filter((x) => x.status === "pending");
const cards = open.filter((x) => !action(x.action).needsYou);
const plan = open.filter((x) => x.planId);
assert.ok(cards.length <= 8, "Up next holds 8 open proposals at most");
for (const x of open) {
  const t = x.topicId && topic(x.topicId);
  if (x.agent === "trends" && t) assert.ok(t.isTrending && toReview(t), `${x.id}: Trends reads Trending Topics`);
  if (["curator", "planner"].includes(x.agent) && t)
    assert.ok(toReview(t) && !t.isTrending, `${x.id}: ${x.agent} reads Topics to review`);
  if (x.action === "republish") assert.ok(post(x.sourcePostId).metrics, `${x.id}: republishes a published post`);
  if (x.action === "fix-failed") assert.equal(post(x.sourcePostId).status, "failed", `${x.id}: fixes a failed post`);
}
const keys = (list) => new Set(list.flatMap((x) => [x.topicId, x.sourcePostId, x.postId]).filter(Boolean));
const shared = [...keys(cards)].filter((k) => keys(plan).has(k));
assert.deepEqual(shared, [], "a card and the plan never share a post or a Topic");

// 3 posts per profile per day at most, ghosts and the plan counted.
const day = (ts) => new Date(ts).toDateString();
const load = new Map();
const goesOut = APUB_POSTS.filter(
  (p) => p.when != null && ["scheduled", "queued", "unapproved", "pending"].includes(p.status),
);
for (const s of [...goesOut, ...open.filter((x) => x.slot).map((x) => ({ ...x.slot, id: x.id }))]) {
  const k = `${s.profileId} ${day(s.when)}`;
  load.set(k, [...(load.get(k) || []), s.id]);
}
for (const [k, ids] of load) assert.ok(ids.length <= 3, `${k}: ${ids.length} posts (${ids.join(", ")})`);

// ── The engine, on the seed ────────────────────────────────────────────────
const E = await import(root + "/src/modules/apub/agents/engine.js");
const { APUB_ASSETS, APUB_NOTES } = await import(root + "/src/mocks/apub.js");
const engineSrc = fs.readFileSync(root + "/src/modules/apub/agents/engine.js", "utf8");
assert.ok(
  !/topics-store|markUsed\(|document\.|window\./.test(engineSrc),
  "the engine reads data only, never marks a Topic",
);
const feedPb = Object.fromEntries(topicFeeds.map((f) => [f.id, f.playbookId]));
// The best times are schedule-engine's own; it loads the stores, which want a window.
globalThis.window ??= { localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
const SE = await import(root + "/src/schedule-engine.js");
const OPTIMAL = { ...SE.PER_NETWORK_OPTIMAL, fallback: SE.FALLBACK_OPTIMAL };
const world = {
  now,
  topics: topics
    .filter((t) => t.seedStatus !== "ignored")
    .map((t) => ({ ...t, playbookId: feedPb[t.feedId], trending: !!t.isTrending, toReview: toReview(t) })),
  posts: APUB_POSTS,
  proposals: APUB_PROPOSALS,
  notes: APUB_NOTES,
  assets: APUB_ASSETS,
  levels: {},
  optimal: OPTIMAL,
  cadence: {},
};
const ran = E.run(world);
assert.deepEqual(
  E.run(world),
  ran.map((x) => ({ ...x })),
  "the engine is deterministic",
);
const after = [...APUB_PROPOSALS, ...ran.map((x) => ({ ...x, status: "pending" }))];
const citedTwice = (list, key) =>
  list
    .map((x) => x[key])
    .filter(Boolean)
    .filter((v, i, a) => a.indexOf(v) !== i);
assert.deepEqual(citedTwice(after, "topicId"), [], "a Topic is cited once, whatever the status");
assert.deepEqual(citedTwice(after, "sourcePostId"), [], "a post is cited once");
assert.ok(after.filter((x) => x.status === "pending" && E.isCard(x)).length <= E.OPEN_CARDS, "8 open cards at most");
for (const x of ran) {
  const t = x.topicId && topic(x.topicId);
  if (t) assert.equal(x.playbookId, feedPb[t.feedId], `${x.action}: the Playbook of its Topic's feed`);
  if (x.sourcePostId)
    assert.equal(x.playbookId, post(x.sourcePostId).playbookId, `${x.action}: the source post's Playbook`);
  if (x.agent === "trends") assert.ok(t.isTrending && toReview(t), "Trends: Trending to review");
  if (x.agent === "curator") assert.ok(!t.isTrending && toReview(t) && x.slot == null, "Curator: to review, no slot");
  assert.ok(
    x.why.every((w) => w.value && w.label),
    `${x.action}: every figure is named`,
  );
}
// The guardian proposes nothing twice: both seeded failures already have their fix.
assert.equal(ran.filter((x) => x.action === "fix-failed").length, 0, "the seeded failures are already proposed");
// A new failure gets a fix, from Library when the network wants an image.
const failing = { ...APUB_POSTS.find((p) => p.id === "apost-failed-ig"), id: "apost-new-fail" };
const fix = E.guardian({ ...world, posts: [...APUB_POSTS, failing] }).find((x) => x.sourcePostId === "apost-new-fail");
assert.ok(fix?.post.media.length === 1, "a missing image is fixed from Library");
// Levels: a locked action never leaves Suggest.
assert.equal(E.levelOf({ "voice-rule": "act" }, "voice-rule"), "suggest", "Always you stays Suggest");
// Slots: 3 per profile per day, an hour apart.
const w2 = { ...world, proposals: after };
for (const x of ran.filter((x) => x.slot)) {
  const others = [
    ...APUB_POSTS.filter(
      (p) =>
        p.profileId === x.slot.profileId &&
        p.when != null &&
        ["scheduled", "queued", "unapproved", "pending"].includes(p.status),
    ),
  ];
  assert.ok(
    others.every((p) => Math.abs(p.when - x.slot.when) >= 3600000),
    `${x.action}: an hour from any post`,
  );
  assert.ok(E.loadOn(w2, x.slot.profileId, x.slot.when) <= 3, `${x.action}: 3 posts that day at most`);
}
// The Planner: a plan for the week after next, its own Topics, never a republish.
const d = new Date(now);
d.setHours(0, 0, 0, 0);
d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + 14);
const plan2 = E.planner(w2, d.getTime(), "ctx-acme");
assert.ok(plan2.length > 0, "the Planner plans the empty days of the week after next");
assert.ok(
  plan2.every((x) => !x.sourcePostId && x.planId === `plan-${E.localDay(d.getTime())}`),
  "one plan id, no republish",
);
assert.deepEqual(citedTwice([...after, ...plan2], "topicId"), [], "the plan shares no Topic with a card");
const perDay = new Map();
for (const x of plan2) perDay.set(E.localDay(x.slot.when), (perDay.get(E.localDay(x.slot.when)) || 0) + 1);
assert.ok(
  [...perDay.values()].every((n) => n <= 2),
  "two plan posts a day at most",
);

console.log(
  `apub: ok (${APUB_POSTS.length} posts, ${APUB_PROPOSALS.length} proposals, ${cards.length} open cards; engine: ${ran.length} new, plan of ${plan2.length})`,
);
