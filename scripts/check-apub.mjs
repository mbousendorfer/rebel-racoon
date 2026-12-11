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

console.log(`apub: ok (${APUB_POSTS.length} posts, ${APUB_PROPOSALS.length} proposals, ${cards.length} open cards)`);
