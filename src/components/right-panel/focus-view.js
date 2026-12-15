// The side panel under contentPanel. The root, « In this chat », is four
// sections that are always there, empty or not: Drafts, Ideas, Clips, Sources.
// An empty one says how to fill it. Each thing I made cites what it came from
// (an idea and its source, a clip, your ask, your post plan, a top post): a
// chat with no source is as complete as one with sources, its drafts cite your
// ask. Opening a thing shows it alone, under a head with a way back.
// Render-only: right-panel.js owns the focus and the delegated clicks
// (data-rpanel-focus="kind:id", data-rpanel-goto, data-rpanel-show-in-chat).

import { escapeAttr, escapeText, formatClock, plural } from "../../utils.js?v=3345";
import { getThread } from "../../assistant.js?v=3345";
import { getSources } from "../../sources-stream.js?v=3345";
import { getIdeas } from "../../library.js?v=3345";
import { getPosts } from "../../posts-store.js?v=3345";
import { isPostValid } from "../../post-validation.js?v=3345";
import { networkIcon, networkLabel } from "../../social-profiles.js?v=3345";
import { iconFor } from "../../file-kinds.js?v=3345";
import { FORMATS } from "../../clip-formats.js?v=3345";
import { thumbBackground } from "../clip-card.js?v=3345";
import { lineageOf } from "../../lineage.js?v=3345";
import { collectAllClips, renderClipsList, renderIdeasList } from "./ideas-view.js?v=3345";
import { renderAttachMenu, renderLiveConnectors, renderSourceRow } from "./sources-view.js?v=3345";

export function chatLineage(sid) {
  if (!sid) return lineageOf({});
  return lineageOf({ sources: getSources(sid), ideas: getIdeas(sid), posts: getPosts(sid), thread: getThread(sid) });
}

// "A", "A and B", "A, B and C".
const andList = (items) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);
const networksOf = (posts) => andList([...new Set(posts.map((p) => networkLabel(p.network)))]);
const capitalize = (s) => (s ? s[0].toUpperCase() + s.slice(1) : "");

// How drafts stand, in words.
function draftsMeta(posts) {
  if (!posts.length) return "No drafts yet";
  const toFix = posts.filter((p) => !isPostValid(p)).length;
  return toFix
    ? `${plural(posts.length, "draft")} · ${toFix} ${toFix === 1 ? "needs" : "need"} fixes`
    : `${plural(posts.length, "draft")} · ready`;
}

// ── What a thing came from ──────────────────────────────────────────────────
// One origin per parent: { key, icon, short (the chip), label (the sentence),
// focus? (opens it), detail? (what it says) }. Read from the objects' links
// (lineage.js) first, then from the draft's own record (generationContext);
// a draft with neither was written from your messages.

const ASK = { key: "ask", icon: "ap-icon-single-chat-bubble", short: "Your ask", label: "your ask" };

// A source's own icon wins (a Topic's, a repurposed post's network), as in sources-view.
const srcIcon = (s) => s.iconClass || iconFor(s.kind);
const lowerFirst = (t) => (t ? t[0].toLowerCase() + t.slice(1) : "");

const sourceOrigin = (s) => ({
  key: `source:${s.id}`,
  icon: srcIcon(s),
  short: s.filename,
  label: s.filename,
  focus: `source:${s.id}`,
});

function originsOf(posts, L) {
  const out = new Map();
  const add = (o) => out.has(o.key) || out.set(o.key, o);
  for (const p of posts) {
    const ideas = L.ideasOfPost(p);
    for (const i of ideas) {
      add({
        key: `idea:${i.id}`,
        icon: "ap-icon-sparkles",
        short: "An idea",
        label: i.title,
        focus: `idea:${i.id}`,
        detail: i.body,
        idea: true,
      });
      L.sourcesOfIdea(i).forEach((s) => add(sourceOrigin(s)));
    }
    if (ideas.length) continue;
    const g = p.generationContext?.source;
    const direct = L.directSourceOf(p);
    if (direct) {
      add({ ...sourceOrigin(direct), clip: !!p.clipRef, direct: true, detail: g?.detail });
      continue;
    }
    if (!g || g.label === "Your ask") add({ ...ASK, detail: g?.detail });
    // An idea this chat no longer holds (its source was removed): its words are all there is.
    else if (g.label === "1 source idea")
      add({
        key: `gone:${g.detail}`,
        icon: "ap-icon-sparkles",
        short: "An idea",
        label: "an idea",
        detail: g.detail,
        idea: true,
      });
    else if (g.label === "Post plan")
      add({ key: "plan", icon: g.icon, short: "Your post plan", label: "your post plan", detail: g.detail });
    else add({ key: `ctx:${g.label}`, icon: g.icon, short: g.label, label: lowerFirst(g.label), detail: g.detail });
  }
  return [...out.values()];
}

const chip = (o) =>
  `<span class="ap-tag grey"><i class="${o.icon}" aria-hidden="true"></i><span class="rpanel-cite__text">${escapeText(o.short)}</span></span>`;
// In a row, several ideas read as one chip (« 3 ideas »), then their sources.
function cites(origins) {
  if (!origins.length) return "";
  const ideas = origins.filter((o) => o.idea);
  const rest = origins.filter((o) => !o.idea);
  const lead = ideas.length > 1 ? [{ icon: "ap-icon-sparkles", short: plural(ideas.length, "idea") }] : ideas;
  return `<span class="rpanel-row__cites"><span>From</span>${[...lead, ...rest].map(chip).join("")}</span>`;
}

// ── Rows ────────────────────────────────────────────────────────────────────

function row({ focus, goto, icon, title, meta, end = "", origins = [] }) {
  const target = focus ? `data-rpanel-focus="${escapeAttr(focus)}"` : `data-rpanel-goto="${escapeAttr(goto)}"`;
  return `
    <button type="button" class="rpanel-row" ${target}>
      <span class="rpanel-row__icon" aria-hidden="true"><i class="${icon}"></i></span>
      <span class="rpanel-row__text">
        <span class="rpanel-row__title">${escapeText(title)}</span>
        <span class="rpanel-row__meta">${escapeText(meta)}</span>
        ${cites(origins)}
      </span>
      ${end}
      <i class="ap-icon-chevron-right rpanel-row__go" aria-hidden="true"></i>
    </button>`;
}

function ideaRow(idea, L, { withOrigin = false } = {}) {
  const drafts = L.draftsOfIdea(idea.id);
  // Drafted: what its card says (idea.used), even once its drafts are scheduled.
  const meta = [
    capitalize(idea.kind),
    drafts.length ? plural(drafts.length, "draft") : idea.used > 0 ? "drafted" : "not drafted yet",
  ]
    .filter(Boolean)
    .join(" · ");
  return row({
    focus: `idea:${idea.id}`,
    icon: "ap-icon-sparkles",
    title: idea.title,
    meta,
    origins: withOrigin ? L.sourcesOfIdea(idea).map(sourceOrigin) : [],
  });
}

function draftRow(p) {
  const ok = isPostValid(p);
  return row({
    focus: `post:${p.id}`,
    icon: networkIcon(p.network),
    title: (Array.isArray(p.text) ? p.text[0] : p.text) || "Untitled draft",
    meta: networkLabel(p.network),
    end: `<span class="ap-status ${ok ? "green" : "orange"}">${ok ? "Ready" : "Needs fixes"}</span>`,
  });
}

// A drafts turn: what it is about, how many, where, how they stand, and what it came from.
function turnRow(msg, posts, L) {
  return row({
    focus: `batch:${msg.drafts[0].id}`,
    icon: "ap-icon-pen",
    title: capitalize(msg.ideaTitle) || plural(posts.length, "draft"),
    meta: `${draftsMeta(posts)} · ${networksOf(posts)}`,
    origins: originsOf(posts, L),
  });
}

const section = ({ icon, title, metric, body, link = "" }) => `
  <section class="rpanel-lineage__section">
    <header class="rpanel-lineage__head">
      <i class="${icon} rpanel-lineage__icon" aria-hidden="true"></i>
      <h3 class="rpanel-lineage__title">${title}</h3>
      <span class="rpanel-lineage__metric">${metric}</span>
      ${link}
    </header>
    ${body}
  </section>`;

const emptyBox = (text, action = "") =>
  `<div class="rpanel-lineage__empty-box"><p class="rpanel-lineage__empty">${text}</p>${action}</div>`;
const seeAll = (n, attr) => `<button type="button" class="ap-link rpanel-lineage__link" ${attr}>See all ${n}</button>`;

// ── The head ────────────────────────────────────────────────────────────────

export function focusPosts(focus, L) {
  if (focus?.kind === "batch") return L.postsOfBatch(L.batchOf(focus.id)?.id); // named by its first draft
  if (focus?.kind === "post") return L.live.filter((p) => focus.id.split(",").includes(p.id));
  return [];
}

function titleOf(focus, L, sid) {
  if (!focus) return { title: "In this chat" };
  if (focus.kind === "all") return { title: "All drafts", sub: `${draftsMeta(L.live)}` };
  if (focus.kind === "ideas") return { title: "All ideas", sub: plural(getIdeas(sid).length, "idea") };
  if (focus.kind === "source") {
    const s = L.source(focus.id);
    return { title: s?.filename || "Source", sub: s ? usedFor(s, L) : "" };
  }
  if (focus.kind === "idea") {
    const i = L.idea(focus.id);
    return {
      title: i?.title || "Idea",
      sub: [capitalize(i?.kind), draftsMeta(L.draftsOfIdea(focus.id))].filter(Boolean).join(" · "),
    };
  }
  const posts = focusPosts(focus, L);
  const msg = focus.kind === "batch" ? L.batchOf(focus.id) : null;
  return {
    title: capitalize(msg?.ideaTitle) || plural(posts.length, "draft"),
    sub: `${draftsMeta(posts)} · ${networksOf(posts)}`,
  };
}

// Above drafts: what they were made from, said once, and the way back to the turn.
function madeFrom(focus, L, sid) {
  const posts = focusPosts(focus, L);
  const origins = originsOf(posts, L);
  if (!origins.length) return "";
  // The parents: ideas, a clip's video, your ask, your plan, a top post. An
  // idea's source is cited beside it, not counted as one more parent.
  const parents = origins.filter((o) => o.idea || o.direct || !o.key.startsWith("source:"));
  const lead = parents[0];
  const msg = focus.kind === "batch" ? L.batchOf(focus.id) : null;
  const label =
    parents.length > 1
      ? parents.every((o) => o.idea)
        ? `Written from ${plural(parents.length, "idea")}`
        : "Written from"
      : lead.idea
        ? "Written from an idea"
        : lead.clip
          ? `Cut from ${escapeText(lead.label)}`
          : `Written from ${escapeText(lead.label)}`;
  // What the draft recorded first; for an ask with no record, the message you sent.
  const quote = parents.length > 1 ? "" : lead.detail || (lead.key === "ask" && msg ? askBefore(sid, msg.id) : "");
  const links = origins
    .filter((o) => o.focus)
    .map(
      (o) =>
        `<button type="button" class="ap-link rpanel-made__link" data-rpanel-focus="${escapeAttr(o.focus)}"><i class="${o.icon}" aria-hidden="true"></i><span>${escapeText(o.idea ? o.label : o.short)}</span></button>`,
    )
    .join("");
  return `
    <div class="rpanel-made">
      <div class="rpanel-made__head">
        <i class="${lead.icon}" aria-hidden="true"></i>
        <span class="rpanel-made__label">${label}</span>
        ${msg ? `<button type="button" class="ap-link rpanel-made__show" data-rpanel-show-in-chat="drafts:${escapeAttr(msg.id)}">Show in chat</button>` : ""}
      </div>
      ${quote ? `<p class="rpanel-made__quote">${escapeText(quote)}</p>` : ""}
      ${links ? `<div class="rpanel-made__cites">${links}</div>` : ""}
    </div>`;
}

// The message you sent right before a drafts turn: what « your ask » said.
function askBefore(sid, msgId) {
  const thread = getThread(sid);
  const at = thread.findIndex((m) => m.id === msgId);
  for (let i = at - 1; i >= 0; i -= 1) if (thread[i].role === "user" && thread[i].text) return thread[i].text;
  return "";
}

export function renderFocusHead(focus, L, sid) {
  const { title, sub } = titleOf(focus, L, sid);
  const back = focus
    ? `<button type="button" class="ap-icon-button" data-rpanel-focus="root:" aria-label="Back to In this chat" title="In this chat"><i class="ap-icon-chevron-left" aria-hidden="true"></i></button>`
    : "";
  const made = focus?.kind === "batch" || focus?.kind === "post" ? madeFrom(focus, L, sid) : "";
  return `
    <div class="rpanel-head">
      <div class="rpanel-head__row">
        ${back}
        <div class="rpanel-head__text">
          <h2 class="rpanel-head__title" title="${escapeAttr(title)}">${escapeText(title)}</h2>
          ${sub ? `<p class="rpanel-head__sub">${escapeText(sub)}</p>` : ""}
        </div>
        <button type="button" class="ap-icon-button" data-rpanel-close aria-label="Close panel" title="Close panel">
          <i class="ap-icon-close" aria-hidden="true"></i>
        </button>
      </div>
      ${made}
    </div>`;
}

// ── In this chat: four sections, always there ───────────────────────────────

function usedFor(src, L) {
  const ideas = L.ideasOf(src.id).length;
  const clips = Array.isArray(src.clips) ? src.clips.length : 0;
  const drafts = L.draftsOfSource(src.id).length;
  const parts = [
    ideas && plural(ideas, "idea"),
    clips && plural(clips, "clip"),
    drafts && plural(drafts, "draft"),
  ].filter(Boolean);
  return parts.length ? `Used for ${andList(parts)}` : "Not used yet";
}

const DRAFTS_SHOWN = 4;
const IDEAS_SHOWN = 3;

function draftsSection(sid, L) {
  // Newest first: each drafts turn, then drafts written outside one (Regenerate).
  const turns = getThread(sid)
    .filter((m) => m.variant === "draft" && Array.isArray(m.drafts) && m.drafts.length)
    .map((m) => ({ m, posts: L.postsOfBatch(m.id) }))
    .filter(({ posts }) => posts.length)
    .reverse();
  const inTurn = new Set(turns.flatMap(({ posts }) => posts.map((p) => p.id)));
  const loose = L.live.filter((p) => !inTurn.has(p.id));
  const rows = [...turns.map(({ m, posts }) => turnRow(m, posts, L)), ...loose.map(draftRow)];
  return section({
    icon: "ap-icon-pen",
    title: "Drafts",
    metric: L.live.length ? draftsMeta(L.live) : "None yet",
    body: rows.length
      ? rows.slice(0, DRAFTS_SHOWN).join("")
      : emptyBox("No drafts yet. Ask me for a post, or pick an idea and I’ll write it."),
    link: rows.length > DRAFTS_SHOWN ? seeAll(L.live.length, 'data-rpanel-goto="drafts"') : "",
  });
}

function ideasSection(sid, L) {
  const ideas = getIdeas(sid);
  const drafted = ideas.filter((i) => i.used > 0 || L.draftsOfIdea(i.id).length).length;
  return section({
    icon: "ap-icon-sparkles",
    title: "Ideas",
    metric: ideas.length ? `${plural(ideas.length, "idea")} · ${drafted} drafted` : "None yet",
    body: ideas.length
      ? ideas
          .slice(0, IDEAS_SHOWN)
          .map((i) => ideaRow(i, L, { withOrigin: true }))
          .join("")
      : emptyBox("No ideas yet. I find them in a source or a Topic: attach one and I’ll read it."),
    link: ideas.length > IDEAS_SHOWN ? seeAll(ideas.length, 'data-rpanel-focus="ideas:"') : "",
  });
}

// A clip frame in its own format: the same height, the width its ratio gives.
function frame(c) {
  const ratio = (FORMATS[c.format] || FORMATS["16:9"]).ratio;
  return `
    <button type="button" class="rpanel-frame" data-rpanel-focus="clip:${escapeAttr(c.id)}" title="${escapeAttr(c.title || "Clip")}">
      <span class="rpanel-frame__thumb" style="aspect-ratio:${ratio};background-image:${thumbBackground(c.hue)}">
        <span class="rpanel-frame__time">${formatClock((c.end || 0) - (c.start || 0))}</span>
      </span>
    </button>`;
}

function clipsSection(sid) {
  const videos = getSources(sid).filter((s) => Array.isArray(s.clips) && s.clips.length);
  const total = videos.reduce((n, s) => n + s.clips.length, 0);
  return section({
    icon: "ap-icon-video",
    title: "Clips",
    metric: total ? plural(total, "clip") : "None yet",
    body: videos.length
      ? videos
          .map(
            (s) => `
        <div class="rpanel-video">
          <div class="rpanel-video__head">
            <i class="${srcIcon(s)}" aria-hidden="true"></i>
            <button type="button" class="rpanel-video__name" data-rpanel-focus="source:${escapeAttr(s.id)}">${escapeText(s.filename)}</button>
            <span class="rpanel-lineage__metric">${plural(s.clips.length, "clip")}</span>
            <button type="button" class="ap-link rpanel-lineage__link" data-rpanel-source-clips="${escapeAttr(s.id)}">Open in Clips</button>
          </div>
          <div class="rpanel-video__strip">${s.clips.map(frame).join("")}</div>
        </div>`,
          )
          .join("")
      : emptyBox("No clips yet. Drop a video in the chat and I’ll cut short moments you can post."),
  });
}

function sourcesSection(sid, L) {
  const sources = getSources(sid);
  // A repurposed top post is a source of its own (top-posts-flow), cited by its drafts.
  const rows = sources.map((s) =>
    row({ focus: `source:${s.id}`, icon: srcIcon(s), title: s.filename, meta: usedFor(s, L) }),
  );
  const count = sources.length;
  return section({
    icon: "ap-icon-file",
    title: "Sources",
    metric: count ? plural(count, "source") : "None",
    body: rows.length
      ? `${rows.join("")}<div class="rpanel-lineage__actions">${renderAttachMenu("ghost grey", "Attach a source")}</div>`
      : emptyBox(
          "No sources. I write from what you ask, and from a source when you give me one.",
          renderAttachMenu("stroked grey", "Attach a source"),
        ),
  });
}

export function renderRootView(sid) {
  const L = chatLineage(sid);
  const toFix = L.live.filter((p) => !isPostValid(p)).length;
  const warning = toFix
    ? `
      <div class="ap-infobox warning">
        <i class="ap-icon-warning_fill" aria-hidden="true"></i>
        <div class="ap-infobox-content"><div class="ap-infobox-texts">
          <span class="ap-infobox-message">${plural(toFix, "draft")} ${toFix === 1 ? "needs fixes before it can" : "need fixes before they can"} go out.</span>
          <button type="button" class="ap-link" data-rpanel-goto="drafts" data-rpanel-goto-filter="needs_fixes">Show ${toFix === 1 ? "it" : "them"}</button>
        </div></div>
      </div>`
    : "";
  return `
    <div class="rpanel-lineage">
      ${warning}
      ${draftsSection(sid, L)}
      ${ideasSection(sid, L)}
      ${clipsSection(sid)}
      ${sourcesSection(sid, L)}
      ${renderLiveConnectors()}
    </div>`;
}

// ── All ideas ───────────────────────────────────────────────────────────────

export function renderAllIdeas() {
  return `<div class="rpanel-lineage"><div data-rpanel-ideas-body>${renderIdeasList()}</div></div>`;
}

// ── An idea: the card, then the drafts written from it ─────────────────────

export function renderIdeaFocus(sid, ideaId) {
  const L = chatLineage(sid);
  const drafts = L.draftsOfIdea(ideaId);
  return `
    <div class="rpanel-lineage">
      <div data-rpanel-ideas-body>${renderIdeasList()}</div>
      ${section({
        icon: "ap-icon-pen",
        title: "Drafts from this idea",
        metric: drafts.length ? draftsMeta(drafts) : "None yet",
        body: drafts.length
          ? drafts.map(draftRow).join("")
          : emptyBox("No drafts yet. Use it in the chat and I’ll write them."),
      })}
    </div>`;
}

// ── A source: its card, its ideas, its clips, the drafts they gave ─────────

export function renderSourceFocus(sid, srcId) {
  const L = chatLineage(sid);
  const src = L.source(srcId);
  if (!src) return "";
  const ideas = L.ideasOf(srcId);
  const clips = collectAllClips();
  const directDrafts = L.directDraftsOf(srcId);
  // The source's own card (Reference, Rename, Reanalyze, Remove…), without its
  // ideas: they are the rows below.
  return `
    <div class="rpanel-lineage">
      ${renderSourceRow(src, { withOutputs: false })}
      ${section({
        icon: "ap-icon-sparkles",
        title: "Ideas from it",
        metric: ideas.length ? plural(ideas.length, "idea") : "None yet",
        body: ideas.length ? ideas.map((i) => ideaRow(i, L)).join("") : emptyBox("No ideas from it yet."),
      })}
      ${
        clips.length
          ? section({
              icon: "ap-icon-video",
              title: "Clips",
              metric: plural(clips.length, "clip"),
              body: renderClipsList(clips),
              link: `<button type="button" class="ap-link rpanel-lineage__link" data-rpanel-source-clips="${escapeAttr(src.id)}">Open in Clips</button>`,
            })
          : ""
      }
      ${
        directDrafts.length
          ? section({
              icon: "ap-icon-pen",
              title: "Drafts from it",
              metric: draftsMeta(directDrafts),
              body: directDrafts.map(draftRow).join(""),
            })
          : ""
      }
    </div>`;
}
