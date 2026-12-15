// What came out of what, in one chat: a source gives ideas (and a video its
// clips), an idea gives drafts, a clip can give a draft. A draft with no idea
// nor clip came from your messages. Read by the side panel (flag contentPanel),
// which shows one object at a time and the path to it.
//
// Pure: it takes the chat's data and reads relations, so the check
// (scripts/check-lineage.mjs) runs it on the seeds. The links themselves live
// on the objects: idea.sourceIds, post.ideaIds, post.clipRef.sourceId.
// Scheduled drafts left the chat's workspace: they count nowhere here.

export function lineageOf({ sources = [], ideas = [], posts = [], thread = [] }) {
  const live = posts.filter((p) => p.status !== "scheduled");
  const sourceById = new Map(sources.map((s) => [s.id, s]));
  const ideaById = new Map(ideas.map((i) => [i.id, i]));

  const ideasOfPost = (p) => (p.ideaIds || []).map((id) => ideaById.get(id)).filter(Boolean);
  const sourcesOfIdea = (idea) => (idea.sourceIds || []).map((id) => sourceById.get(id)).filter(Boolean);
  // A clip draft's source; a draft from an idea goes through the idea.
  const clipSourceOf = (p) => sourceById.get(p.clipRef?.sourceId) || null;

  const ideasOf = (srcId) => ideas.filter((i) => (i.sourceIds || []).includes(srcId));
  const draftsOfIdea = (ideaId) => live.filter((p) => (p.ideaIds || []).includes(ideaId));
  const clipDraftsOf = (srcId) => live.filter((p) => !ideasOfPost(p).length && p.clipRef?.sourceId === srcId);
  const draftsOfSource = (srcId) => {
    const ideaIds = new Set(ideasOf(srcId).map((i) => i.id));
    return live.filter(
      (p) =>
        (p.ideaIds || []).some((id) => ideaIds.has(id)) || (!ideasOfPost(p).length && p.clipRef?.sourceId === srcId),
    );
  };

  // The drafts turn that wrote a post, if one did (a regenerated sibling has none).
  const batches = thread.filter((m) => m.variant === "draft" && Array.isArray(m.drafts));
  const batchOf = (postId) => batches.find((m) => m.drafts.some((d) => d.id === postId)) || null;
  const postsOfBatch = (msgId) => {
    const ids = new Set(batches.find((m) => m.id === msgId)?.drafts.map((d) => d.id) || []);
    return live.filter((p) => ids.has(p.id));
  };

  // The first parent of each object: the breadcrumb's path. Every parent, for
  // the « Written from » line, comes from ideasOfPost / sourcesOfIdea.
  const parentOfIdea = (idea) => sourcesOfIdea(idea)[0] || null;
  const parentOfPost = (p) => {
    const idea = ideasOfPost(p)[0];
    if (idea) return { kind: "idea", obj: idea };
    const src = clipSourceOf(p);
    return src ? { kind: "source", obj: src } : null;
  };

  return {
    live,
    source: (id) => sourceById.get(id) || null,
    idea: (id) => ideaById.get(id) || null,
    ideasOf,
    draftsOfIdea,
    clipDraftsOf,
    draftsOfSource,
    ideasOfPost,
    sourcesOfIdea,
    clipSourceOf,
    batchOf,
    postsOfBatch,
    parentOfIdea,
    parentOfPost,
    // Not from any source: ideas from a Topic or a top post, drafts from a message.
    looseIdeas: ideas.filter((i) => !sourcesOfIdea(i).length),
    looseDrafts: live.filter((p) => !parentOfPost(p)),
  };
}
