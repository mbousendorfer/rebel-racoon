// FS chatFirstPosts — the model the four surfaces share (FEATURES « Chat-first
// posts »). Written by the foundation; the P3 sessions read it and don't edit it.
//
// No new store. A card is a draft of posts-store (one draft = one network); the
// cards of one turn are the drafts of a `variant: "draft"` thread message (every
// flow ends in postDraftResult), and that message is their group: its first
// draft's id names it (message ids are minted per load).
//
//   isChatFirst()                   the flag
//   turnPosts(sid, message)         the live drafts of a drafts turn, in its order
//   versionOf(post)                 1 + the versions it keeps (post.versions)
//   snapshotVersion(post, intent)   what one version keeps
//   reviseDraft(sid, postId, partial, intent)
//                                   a new version: the current text kept in
//                                   post.versions, then `partial` applied. Archie's
//                                   rewrites (draft-rewrite.js) keep theirs the same
//                                   way; a hand edit makes no version.
//   draftsReady(sid)                every unscheduled draft passes validatePost:
//                                   the half of « done » the stores can say (the
//                                   other half, « the last message asked no
//                                   edit », is the thread's: P3a)
//   publishingOf(postId)            the schedule-store post a draft became, if any
//                                   (apub-bridge writes origin.postId)
//   cardLink(sessionId, postId)     the path that reopens a chat on a card (?card=)
//   editingIn(root)                 the focus is inside a `[data-cfp-editing]` of root:
//                                   a store-driven repaint waits (right-panel.js: the editor's
//                                   fields; thread-cards.js: « done » waits for it)

import { isFlagOn } from "../feature-flags.js?v=3400";
import { formatTimeOfDay, escapeHtml } from "../utils.js?v=3400";
import { networkIcon, networkLabel } from "../social-profiles.js?v=3400";
import { getPosts, updatePostContent } from "../posts-store.js?v=3400";
import { getPosts as getPublishing } from "../schedule-store.js?v=3400";
import { isPostValid } from "../post-validation.js?v=3400";

export const isChatFirst = () => isFlagOn("chatFirstPosts");

export function turnPosts(sessionId, message) {
  const posts = getPosts(sessionId);
  return (message.drafts || []).map((d) => posts.find((p) => p.id === d.id)).filter(Boolean);
}

export const versionOf = (post) => 1 + (post.versions?.length || 0);

// What a version keeps: the words and the media as they were.
export function snapshotVersion(post, intent) {
  return {
    text: [...(post.text || [])],
    hashtags: [...(post.hashtags || [])],
    cta: post.cta || "",
    imageUrl: post.imageUrl || null,
    intent,
    at: Date.now(),
  };
}

export function reviseDraft(sessionId, postId, partial, intent = "edit") {
  const post = getPosts(sessionId).find((p) => p.id === postId);
  if (!post) return;
  updatePostContent(sessionId, postId, {
    ...partial,
    versions: [...(post.versions || []), snapshotVersion(post, intent)],
  });
}

export function draftsReady(sessionId) {
  const open = getPosts(sessionId).filter((p) => p.status !== "scheduled");
  return open.length > 0 && open.every(isPostValid);
}

export function publishingOf(postId) {
  return getPublishing().find((p) => p.origin?.postId === postId) || null;
}

export const editingIn = (root) => !!root?.contains(document.activeElement?.closest("[data-cfp-editing]") || null);

// The one way a post's date reads, on every surface of the FS: « Thu, Dec 17 · 9am ».
export const formatDayTime = (ts) =>
  ts == null
    ? ""
    : `${new Date(ts).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })} · ${formatTimeOfDay(ts)}`;

// A post at its smallest, the same anatomy as its card (the network, the words,
// one fact): Archie's replies, the scheduling rows, Publishing. `tag` is the
// element (a button that shows the card, or a plain span), `attrs` its data-*.
export function postChip({ network, text, meta = "", tag = "span", attrs = "" }) {
  const words = String(text || "").split("\n")[0];
  return `<${tag}${tag === "button" ? ' type="button"' : ""} class="cfp-chip" ${attrs}>
    <i class="${networkIcon(network)} cfp-chip__network" role="img" aria-label="${escapeHtml(networkLabel(network))}"></i>
    <span class="cfp-chip__text">${escapeHtml(words)}</span>${meta ? `<span class="cfp-chip__meta">${escapeHtml(meta)}</span>` : ""}
  </${tag}>`;
}

export const cardLink = (sessionId, postId) => `/session/${sessionId}?card=${encodeURIComponent(postId)}`;
