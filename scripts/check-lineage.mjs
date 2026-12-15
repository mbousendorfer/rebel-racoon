// Self-check of what came out of what (src/lineage.js), on the seeds and on
// a chat built here: every live draft lands under exactly one parent, a
// draft from your messages under none, a scheduled one nowhere.
// Run: npm run check:lineage
import assert from "node:assert";
const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const { lineageOf } = await import(root + "/src/lineage.js");
const { threadsBySession } = await import(root + "/src/mocks/threads.js");
const { ideasBySession } = await import(root + "/src/mocks/ideas.js");
const { postsBySession } = await import(root + "/src/mocks/posts.js");
const { sourcesBySession } = await import(root + "/src/mocks/sources.js");

for (const sid of Object.keys(postsBySession)) {
  const L = lineageOf({
    sources: sourcesBySession[sid] || [],
    ideas: ideasBySession[sid] || [],
    posts: postsBySession[sid],
    thread: threadsBySession[sid] || [],
  });
  for (const p of L.live) {
    for (const id of p.ideaIds || [])
      assert.ok(L.idea(id), `${sid}: ${p.id} names an idea that isn't in the chat (${id})`);
    // The idea it names is the one its own card cites (generationContext).
    const cited = p.generationContext?.kind === "idea" && p.ideaIds ? p.generationContext.source?.detail : null;
    if (cited) assert.equal(L.idea(p.ideaIds[0]).title, cited, `${sid}: ${p.id} names another idea than its card`);
    // A seeded draft came out of a drafts turn, so the panel can open its batch.
    assert.ok(L.batchOf(p.id), `${sid}: ${p.id} is in no drafts turn`);
  }
  // Each live draft once: under a source, under a sourceless idea, or loose.
  const counted =
    (sourcesBySession[sid] || []).reduce((n, s) => n + L.draftsOfSource(s.id).length, 0) +
    L.looseIdeas.reduce((n, i) => n + L.draftsOfIdea(i.id).length, 0) +
    L.looseDrafts.length;
  assert.equal(counted, L.live.length, `${sid}: ${counted} drafts placed for ${L.live.length}`);
}

// A chat built here: two sources share an idea, a clip gives a draft, a
// message gives one, one is scheduled.
const L = lineageOf({
  sources: [{ id: "s1" }, { id: "s2" }, { id: "v1", clips: [{ id: "c1" }] }],
  ideas: [
    { id: "i1", sourceIds: ["s1", "s2"] },
    { id: "i2", sourceIds: [] },
  ],
  posts: [
    { id: "p1", ideaIds: ["i1"] },
    { id: "p2", clipRef: { sourceId: "v1", clipId: "c1" } },
    { id: "p3" },
    { id: "p4", ideaIds: ["i1"], status: "scheduled" },
    { id: "p5", ideaIds: ["i2"] },
  ],
  thread: [{ id: "m1", variant: "draft", drafts: [{ id: "p1" }, { id: "p4" }] }],
});
assert.deepEqual(
  L.live.map((p) => p.id),
  ["p1", "p2", "p3", "p5"],
);
assert.deepEqual(
  L.sourcesOfIdea(L.idea("i1")).map((s) => s.id),
  ["s1", "s2"],
);
assert.equal(L.parentOfIdea(L.idea("i1")).id, "s1");
assert.deepEqual(L.parentOfPost(L.live[0]), { kind: "idea", obj: L.idea("i1") });
assert.deepEqual(L.parentOfPost(L.live[1]), { kind: "source", obj: L.source("v1") });
assert.deepEqual(
  L.draftsOfSource("v1").map((p) => p.id),
  ["p2"],
);
assert.deepEqual(
  L.looseDrafts.map((p) => p.id),
  ["p3"],
);
assert.deepEqual(
  L.looseIdeas.map((i) => i.id),
  ["i2"],
);
assert.deepEqual(
  L.postsOfBatch("m1").map((p) => p.id),
  ["p1"],
);
assert.equal(L.batchOf("p3"), null);
console.log("lineage: ok");
