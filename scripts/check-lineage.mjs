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
  // A seed that cites an idea cites one this chat holds; a draft asked for in
  // the chat cites your ask, not an idea (the panel and the card agree).
  for (const p of postsBySession[sid]) {
    const g = p.generationContext?.source;
    if (g?.label === "1 source idea")
      assert.ok(
        (ideasBySession[sid] || []).some((i) => i.title === g.detail),
        `${sid}: ${p.id} cites an idea the chat doesn't hold`,
      );
  }
  // An idea is Drafted on its card (used) exactly when a draft cites it.
  for (const i of ideasBySession[sid] || []) {
    const cited = postsBySession[sid].some((p) => (p.ideaIds || []).includes(i.id));
    assert.equal(i.used > 0, cited, `${sid}: ${i.id} used=${i.used}, cited by a draft: ${cited}`);
  }
  // A drafts turn written from one idea is titled by it.
  for (const m of (threadsBySession[sid] || []).filter((m) => m.variant === "draft")) {
    const posts = postsBySession[sid].filter((p) => m.drafts.some((d) => d.id === p.id));
    const ideaIds = [...new Set(posts.flatMap((p) => p.ideaIds || []))];
    if (ideaIds.length === 1) assert.equal(m.ideaTitle, L.idea(ideaIds[0]).title, `${sid}: turn titled ${m.ideaTitle}`);
  }
}

// A chat built here: two sources share an idea, a clip gives a draft, a top
// post gives one, a message gives one, one is scheduled.
const L = lineageOf({
  sources: [{ id: "s1" }, { id: "s2" }, { id: "v1", clips: [{ id: "c1" }] }, { id: "t1" }],
  ideas: [{ id: "i1", sourceIds: ["s1", "s2"] }],
  posts: [
    { id: "p1", ideaIds: ["i1"] },
    { id: "p2", clipRef: { sourceId: "v1", clipId: "c1" } },
    { id: "p3" },
    { id: "p4", ideaIds: ["i1"], status: "scheduled" },
    { id: "p5", sourceIds: ["t1"] },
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
assert.deepEqual(
  L.draftsOfSource("s2").map((p) => p.id),
  ["p1"],
);
assert.equal(L.directSourceOf(L.live[1]).id, "v1");
assert.equal(L.directSourceOf(L.live[3]).id, "t1");
assert.equal(L.directSourceOf(L.live[2]), null);
assert.deepEqual(
  L.directDraftsOf("t1").map((p) => p.id),
  ["p5"],
);
assert.deepEqual(
  L.postsOfBatch("m1").map((p) => p.id),
  ["p1"],
);
assert.equal(L.batchOf("p3"), null);
console.log("lineage: ok");
