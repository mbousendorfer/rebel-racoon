// What came out of what, in one chat: a source gives ideas (and a video its
// clips), an idea gives drafts, a clip can give a draft. A draft with no idea
// nor clip came from your messages. Read by the side panel (flag contentPanel),
// which shows one object at a time and the path to it.
//
// Pure: it takes the chat's data and reads relations, so the check
// (scripts/check-lineage.mjs) runs it on the seeds. The links themselves live
// on the objects: idea.sourceIds, post.ideaIds, post.clipRef.sourceId, post.sourceIds.
// Scheduled drafts left the chat's workspace: they count nowhere here.

export function lineageOf({ sources = [], ideas = [], posts = [], thread = [] }) {
  const live = posts.filter((p) => p.status !== "scheduled");
  const sourceById = new Map(sources.map((s) => [s.id, s]));
  const ideaById = new Map(ideas.map((i) => [i.id, i]));

  const ideasOfPost = (p) => (p.ideaIds || []).map((id) => ideaById.get(id)).filter(Boolean);
  const sourcesOfIdea = (idea) => (idea.sourceIds || []).map((id) => sourceById.get(id)).filter(Boolean);
  // A draft made straight from a source: a clip's video, a repurposed top post
  // (post.sourceIds). A draft from an idea goes through the idea.
  const directSourceOf = (p) => sourceById.get(p.clipRef?.sourceId) || sourceById.get(p.sourceIds?.[0]) || null;
  const fromSource = (p, srcId) => !ideasOfPost(p).length && directSourceOf(p)?.id === srcId;

  const ideasOf = (srcId) => ideas.filter((i) => (i.sourceIds || []).includes(srcId));
  const draftsOfIdea = (ideaId) => live.filter((p) => (p.ideaIds || []).includes(ideaId));
  const directDraftsOf = (srcId) => live.filter((p) => fromSource(p, srcId));
  const draftsOfSource = (srcId) => {
    const ideaIds = new Set(ideasOf(srcId).map((i) => i.id));
    return live.filter((p) => (p.ideaIds || []).some((id) => ideaIds.has(id)) || fromSource(p, srcId));
  };

  // The drafts turn that wrote a post, if one did (a regenerated sibling has none).
  const batches = thread.filter((m) => m.variant === "draft" && Array.isArray(m.drafts));
  const batchOf = (postId) => batches.find((m) => m.drafts.some((d) => d.id === postId)) || null;
  const postsOfBatch = (msgId) => {
    const ids = new Set(batches.find((m) => m.id === msgId)?.drafts.map((d) => d.id) || []);
    return live.filter((p) => ids.has(p.id));
  };

  return {
    live,
    source: (id) => sourceById.get(id) || null,
    idea: (id) => ideaById.get(id) || null,
    ideasOf,
    draftsOfIdea,
    directDraftsOf,
    draftsOfSource,
    ideasOfPost,
    sourcesOfIdea,
    directSourceOf,
    batchOf,
    postsOfBatch,
  };
}
