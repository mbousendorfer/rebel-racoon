// apub-bridge — what leaves a chat lands in APub (flag aPub; FEATURES §22 › Le pont).
//
// One converter for the chat's three exits, Schedule, Save as draft and Assign
// for review: a chat draft (posts-store shape: text paragraphs, hashtags, cta,
// imageUrl / carousel / clipRef) becomes a post of schedule-store, the one stock,
// with `origin: { kind: "chat", sessionId, postId }` and the chat's Playbook. The
// Clips space's Schedule goes the same way, its drafts keyed by their video:
// `origin: { kind: "clips", videoId, postId }`.
// Each write returns the new ids: an Undo hands them to undoFromChat. Flag OFF,
// nothing is written here and every caller behaves as before.
// FS chatFirstPosts writes here too (its Publishing reads the same stock, and
// reopens a post's chat by its origin), APub ON or not.

import { addToQueue, deletePosts, getPosts, dayKey } from "./schedule-store.js?v=3422";
import { showToast } from "./components/toast.js?v=3422";
import { navigate } from "./router.js?v=3422";
import { queueEntries } from "./schedule-engine.js?v=3422";
import { isFlagOn } from "./feature-flags.js?v=3422";
import { profileForNetwork, normalizeNetwork } from "./social-profiles.js?v=3422";
import { list as listCollection, add as addToCollection } from "./modules/apub/state/collections.js?v=3422";
import { newId } from "./utils.js?v=3422";

// The text as it will go out: paragraphs, then hashtags, then the CTA — what
// post-validation counts (usedCharacters), so a draft valid in the chat stays valid.
function textOf(p) {
  const body = [p.text].flat().filter(Boolean).join("\n\n");
  const tags = (p.hashtags || []).map((h) => `#${h}`).join(" ");
  return [body, tags, p.cta].filter(Boolean).join("\n\n");
}

// APub media are { id, kind, name, src? } (the Library's shape); a chat's media are
// not Library assets, so their ids are the draft's. FS chatFirstPosts: `src`
// carries the picture the chat shows (the Calendar's thumb and the panel's
// preview read it). ponytail: aPub alone still drops it, its call.
function mediaOf(p) {
  const pic = (src) => (isFlagOn("chatFirstPosts") ? { src } : {});
  if (p.clipRef) return [{ id: `${p.id}-clip`, kind: "video", name: p.clipRef.sourceName || "Video clip" }];
  if (p.carousel?.length)
    return p.carousel.map((src, i) => ({
      id: `${p.id}-slide-${i + 1}`,
      kind: "image",
      name: `Slide ${i + 1}`,
      ...pic(src),
    }));
  if (p.imageUrl) return [{ id: `${p.id}-image`, kind: "image", name: "Image", ...pic(p.imageUrl) }];
  return [];
}

// `from`: { sessionId, playbookId } (a chat) or { videoId, playbookId } (the Clips
// space). `fields(post, i)`: what the exit sets (status, when, categoryId,
// assigneeIds, history). Returns the ids, or null when the flag is off.
export function writeFromChat(posts, from, fields = () => ({})) {
  const on = isFlagOn("aPub") || isFlagOn("chatFirstPosts");
  if (!on || !(from?.sessionId || from?.videoId)) return null;
  const at = Date.now();
  const list = posts.map((p, i) => {
    const id = newId("post");
    const network = normalizeNetwork(p.network);
    const own = fields(p, i);
    return {
      id,
      groupId: id,
      profileId: profileForNetwork(network)?.id ?? null,
      network,
      playbookId: from.playbookId ?? null,
      status: "draft",
      when: null,
      text: textOf(p),
      media: mediaOf(p),
      createdBy: "u-me",
      origin: from.sessionId
        ? { kind: "chat", sessionId: from.sessionId, postId: p.id }
        : { kind: "clips", videoId: from.videoId, postId: p.id },
      ...own,
      history: [{ at, kind: "created", by: "u-me" }, ...(own.history || [])],
    };
  });
  addToQueue(list);
  return list.map((p) => p.id);
}

export const undoFromChat = (ids) => ids?.length && deletePosts(ids);

// Schedule: `slots` [{ post, when }] as the Schedule modal and the chat's plan
// hold them. Flag OFF (or no chat), the summary entries of the queue, as before.
export function scheduleFromChat(slots, from) {
  const ids = writeFromChat(
    slots.map((s) => s.post),
    from,
    (_, i) => ({ status: "scheduled", when: slots[i].when }),
  );
  if (!ids) addToQueue(queueEntries(slots));
  return ids;
}

// The toast of a Schedule (both modals, the chat's plan): the message alone, plus
// Undo and View in Calendar when the posts landed in APub (`ids`). Undo takes them
// out of APub, then `onUndo` puts the drafts back where they were.
export function scheduledToast(message, slots, ids, onUndo) {
  const first = Math.min(...slots.map((s) => s.when));
  showToast(message, {
    action: ids && [
      { label: "Undo", onClick: () => (undoFromChat(ids), onUndo?.()) },
      // FS chatFirstPosts without APub: the same Calendar, named Publishing.
      {
        label: isFlagOn("aPub") ? "View in Calendar" : "View in Publishing",
        onClick: () => navigate(`/calendar?date=${dayKey(first)}`),
      },
    ],
  });
}

// The Save dialog's folder picker, when the drafts land in APub: its Drafts
// categories, with the same two verbs as folders-store.
export const draftCategories = {
  getFolders: () =>
    listCollection("categories").map((c) => ({
      ...c,
      count: getPosts({ status: "draft", categoryId: c.id }).length,
    })),
  addFolder: (name) => addToCollection("categories", { name: (name || "").trim() || "Untitled category" }),
};
