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
//   asSent(post)                    the draft as Publishing holds it once edited
//                                   there (text, pictures): what the card and the
//                                   locked editor show
//   cardLink(sessionId, postId)     the path that reopens a chat on a card (?card=)
//   checkLine(post)                 what keeps it from going out, one light line
//   qualityOf(post)                 prod's QualityScores for a draft: its own, the
//                                   seed of its first version, else stand-in scores
//                                   fixed per version (scoreBand: prod's bands)
//   dropChatDrafts(stockPosts)      a post deleted in Publishing leaves its chat too
//   editingIn(root)                 the focus is inside a `[data-cfp-editing]` of root:
//                                   a store-driven repaint waits (right-panel.js: the editor's
//                                   fields; thread-cards.js: « done » waits for it)

import { isFlagOn } from "../feature-flags.js?v=3412";
import { formatTimeOfDay, escapeHtml } from "../utils.js?v=3412";
import { networkIcon, networkLabel } from "../social-profiles.js?v=3412";
import { getPosts, updatePostContent, removePost } from "../posts-store.js?v=3412";
import { getPosts as getPublishing } from "../schedule-store.js?v=3412";
import { isPostValid, validatePost } from "../post-validation.js?v=3412";
import { QUALITY_SEEDS, QUALITY_FEEDBACK } from "../mocks.js?v=3412";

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

// A draft that left and was edited in Publishing reads as Publishing holds it
// (its text, its pictures): the chat shows what goes out, never a stale copy.
// Not edited there, the draft is what was sent.
export function asSent(post) {
  const left = publishingOf(post.id);
  if (!left?.history?.some((h) => h.kind === "edited")) return post;
  const pics = (left.media || []).filter((m) => m.kind === "image");
  return {
    ...post,
    text: (left.text || "").split(/\n{2,}/).filter(Boolean),
    hashtags: [],
    cta: null,
    imageUrl: pics.length === 1 ? (pics[0].src ?? post.imageUrl) : null,
    carousel: pics.length > 1 ? pics.map((m) => m.src).filter(Boolean) : null,
  };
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

// What keeps a draft from going out, as one light line: the card's stat line
// and the editor's Preview (in place of post-card's infobox, under this FS only).
export function checkLine(post) {
  const { errors, warnings } = validatePost(post);
  const first = errors[0] || warnings[0];
  if (!first) return "";
  // Only the media missing is a next step: the warning, not the error.
  const blocking = errors.some((e) => e.field !== "media");
  return `<span class="cfp-card__check${blocking ? " is-error" : ""}"><i class="${
    blocking ? "ap-icon-error_fill" : "ap-icon-warning"
  }" aria-hidden="true"></i><span>${escapeHtml(first.message)}</span></span>`;
}

// A post deleted in Publishing takes its draft out of its chat (Matt,
// 2026-12-15: « Supprimé aussi »): the card goes, and a turn left with no draft
// renders nothing. Called by the Calendar before it deletes (there is no Undo).
export function dropChatDrafts(stockPosts) {
  if (!isChatFirst()) return;
  for (const p of stockPosts)
    if (p?.origin?.kind === "chat" && p.origin.postId) removePost(p.origin.sessionId, p.origin.postId);
}

export const cardLink = (sessionId, postId) => `/session/${sessionId}?card=${encodeURIComponent(postId)}`;

// ── Quality (prod's QualityScores, shown only in the editor) ─────────────────
// Bands as prod's admin-voice-score: pass from 8, warn from 5, fail below.
export const scoreBand = (n) => (n >= 8 ? "pass" : n >= 5 ? "warn" : "fail");

// A draft from no source (a prompt alone) gets no accuracy score: prod skips it
// and auto-passes at 10, which would read as a perfect score.
const hasSource = (post) => !!(post.sourceIds?.length || post.ideaIds?.length || post.angle || post.clipRef);

// ponytail: stand-in scores, stable per draft and version (a hash), where prod's
// scorer runs at generation and on a rewrite. A hand edit keeps them, as in prod.
function standIn(post) {
  let h = 0;
  for (const c of `${post.id}:${versionOf(post)}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const pick = (kind, score, k) => {
    const bank = QUALITY_FEEDBACK[kind][scoreBand(score)];
    return bank[(h >>> k) % bank.length];
  };
  const tone = 6 + (h % 4);
  const practices = 5 + ((h >>> 3) % 5);
  const fidelity = 7 + ((h >>> 6) % 4);
  return {
    toneScore: tone,
    toneFeedback: pick("tone", tone, 2),
    practicesScore: practices,
    practicesFeedback: pick("practices", practices, 5),
    sourceFidelityScore: fidelity,
    sourceFidelityFeedback: pick("fidelity", fidelity, 8),
  };
}

export function qualityOf(post) {
  const scores = post.qualityScores || (versionOf(post) === 1 && QUALITY_SEEDS[post.id]) || standIn(post);
  return hasSource(post) ? scores : { ...scores, sourceFidelityScoringSkipped: true };
}
