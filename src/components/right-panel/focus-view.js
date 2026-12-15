// The side panel under contentPanel. The root, « In this chat », is four
// sections that are always there, empty or not: Drafts, Ideas, Clips, Sources.
// An empty one says how to fill it. Each thing I made cites what it came from
// (an idea and its source, a clip, your ask, your post plan, a top post): a
// chat with no source is as complete as one with sources, its drafts cite your
// ask. Opening a thing shows it alone, under a head with a way back.
// Render-only: right-panel.js owns the focus and the delegated clicks
// (data-rpanel-focus="kind:id", data-rpanel-goto, data-rpanel-show-in-chat).

import { escapeAttr, escapeText, formatClock, plural } from "../../utils.js?v=3351";
import { getThread } from "../../assistant.js?v=3351";
import { getSources } from "../../sources-stream.js?v=3351";
import { getIdeas } from "../../library.js?v=3351";
import { getPosts } from "../../posts-store.js?v=3351";
import { isPostValid } from "../../post-validation.js?v=3351";
import { networkIcon, networkLabel } from "../../social-profiles.js?v=3351";
import { iconFor } from "../../file-kinds.js?v=3351";
import { FORMATS } from "../../clip-formats.js?v=3351";
import { thumbBackground } from "../clip-card.js?v=3351";
import { lineageOf } from "../../lineage.js?v=3351";
import { collectAllClips, renderClipsList, renderIdeasList } from "./ideas-view.js?v=3351";
import { renderAttachMenu, renderLiveConnectors, renderSourceRow } from "./sources-view.js?v=3351";

export function chatLineage(sid) {
  if (!sid) return lineageOf({});
  return lineageOf({ sources: getSources(sid), ideas: getIdeas(sid), posts: getPosts(sid), thread: getThread(sid) });
}

// "A", "A and B", "A, B and C".
const andList = (items) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);
const networksOf = (posts) => andList([...new Set(posts.map((p) => networkLabel(p.network)))]);
const capitalize = (s) => (s ? s[0].toUpperCase() + s.slice(1) : "");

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
      // A clip names its video; a top post is named as the draft records it
      // (« Your top LinkedIn post »), its words quoted below.
      const name = !p.clipRef && g?.label ? g.label : direct.filename;
      add({
        ...sourceOrigin(direct),
        short: name,
        label: p.clipRef ? name : lowerFirst(name),
        clip: !!p.clipRef,
        direct: true,
        detail: g?.detail,
      });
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

// The nearest parent, said once in words: « From 3 ideas », « From your ask »,
// « Cut from founder-keynote.mp4 ». An idea's source is one hop away, in Ideas.
function originLine(origins) {
  const parents = origins.filter((o) => o.idea || o.direct || !o.key.startsWith("source:"));
  if (!parents.length) return "";
  if (parents.length > 1)
    return parents.every((o) => o.idea)
      ? `From ${plural(parents.length, "idea")}`
      : `From ${lowerFirst(parents[0].short)} and ${parents.length - 1} more`;
  const [o] = parents;
  if (o.clip) return `Cut from ${o.label}`;
  return `From ${o.idea ? (o.focus ? o.label : "an idea") : o.label}`;
}

// The networks a set of drafts goes to: their logos, named for assistive tech.
const netIcons = (posts) =>
  [...new Set(posts.map((p) => p.network))]
    .map(
      (n) =>
        `<i class="${networkIcon(n)} rpanel-item__net" role="img" aria-label="${escapeAttr(networkLabel(n))}" title="${escapeAttr(networkLabel(n))}"></i>`,
    )
    .join("");

const fixStatus = (posts) => {
  const toFix = posts.filter((p) => !isPostValid(p)).length;
  return toFix
    ? `<span class="ap-status orange">${toFix === posts.length && toFix === 1 ? "Needs fixes" : `${toFix} to fix`}</span>`
    : "";
};

// ── Rows: one list per section, hairline-separated, no tile, no chevron ─────

function item({ focus, goto, title, meta = "", end = "" }) {
  const target = focus ? `data-rpanel-focus="${escapeAttr(focus)}"` : `data-rpanel-goto="${escapeAttr(goto)}"`;
  return `
    <button type="button" class="rpanel-item" ${target}>
      <span class="rpanel-item__main">
        <span class="rpanel-item__title">${escapeText(title)}</span>
        ${meta ? `<span class="rpanel-item__meta">${meta}</span>` : ""}
      </span>
      ${end}
    </button>`;
}

const list = (rows) => `<div class="rpanel-list">${rows.join("")}</div>`;

// A drafts turn: what it is about; below, where it came from and where it goes.
// Its count only when the section holds several turns (else the head says it).
function turnItem(msg, posts, L, { withCount }) {
  const origin = originLine(originsOf(posts, L));
  const count = withCount ? plural(posts.length, "draft") : "";
  const words = [count, origin && (count ? lowerFirst(origin) : origin)].filter(Boolean).join(" ");
  return item({
    focus: `batch:${msg.drafts[0].id}`,
    title: capitalize(msg.ideaTitle) || plural(posts.length, "draft"),
    meta: `<span class="rpanel-item__words">${escapeText(words)}</span>${netIcons(posts)}`,
    end: fixStatus(posts),
  });
}

function draftItem(p) {
  return item({
    focus: `post:${p.id}`,
    title: (Array.isArray(p.text) ? p.text[0] : p.text) || "Untitled draft",
    meta: netIcons([p]),
    end: fixStatus([p]),
  });
}

// An idea: its title, and how many drafts it gave (nothing when none).
function ideaItem(idea, L) {
  const n = L.draftsOfIdea(idea.id).length;
  // Drafted: what its card says (idea.used), even once its drafts are scheduled.
  const tail = n ? plural(n, "draft") : idea.used > 0 ? "Drafted" : "";
  return item({
    focus: `idea:${idea.id}`,
    title: idea.title,
    end: tail ? `<span class="rpanel-item__aside">${tail}</span>` : "",
  });
}

const section = ({ icon, title, count = 0, body, action = "" }) => `
  <section class="rpanel-lineage__section">
    <header class="rpanel-lineage__head">
      <i class="${icon} rpanel-lineage__icon" aria-hidden="true"></i>
      <h3 class="rpanel-lineage__title">${title}</h3>
      ${count ? `<span class="ap-counter normal grey">${count}</span>` : ""}
      ${action}
    </header>
    ${body}
  </section>`;

const emptyLine = (text) => `<p class="rpanel-lineage__empty">${text}</p>`;
const seeAll = (n, attr) => `<button type="button" class="ap-link rpanel-lineage__link" ${attr}>See all ${n}</button>`;

// ── The head ────────────────────────────────────────────────────────────────

export function focusPosts(focus, L) {
  if (focus?.kind === "batch") return L.postsOfBatch(L.batchOf(focus.id)?.id); // named by its first draft
  if (focus?.kind === "post") return L.live.filter((p) => focus.id.split(",").includes(p.id));
  return [];
}

// Under the title, only what the body doesn't already say: the drafts view
// below carries its counts (All drafts, Needs fixes), so drafts get their networks.
function titleOf(focus, L, sid) {
  if (!focus) return { title: "In this chat" };
  if (focus.kind === "all") return { title: "All drafts", sub: networksOf(L.live) };
  if (focus.kind === "ideas") return { title: "All ideas" };
  if (focus.kind === "source") {
    const s = L.source(focus.id);
    return { title: s?.filename || "Source", sub: s?.kind || "" };
  }
  if (focus.kind === "idea") {
    const i = L.idea(focus.id);
    const src = i ? L.sourcesOfIdea(i)[0] : null;
    return {
      title: i?.title || "Idea",
      sub: [capitalize(i?.kind), src && `from ${src.filename}`].filter(Boolean).join(", "),
    };
  }
  const posts = focusPosts(focus, L);
  const msg = focus.kind === "batch" ? L.batchOf(focus.id) : null;
  return { title: capitalize(msg?.ideaTitle) || plural(posts.length, "draft"), sub: networksOf(posts) };
}

// Above drafts: what they were made from, in one line, then what it said.
// Several ideas: each a link, their sources one click away. One parent: its words.
function madeFrom(focus, L, sid) {
  const posts = focusPosts(focus, L);
  const origins = originsOf(posts, L);
  const parents = origins.filter((o) => o.idea || o.direct || !o.key.startsWith("source:"));
  if (!parents.length) return "";
  const msg = focus.kind === "batch" ? L.batchOf(focus.id) : null;
  const link = (o) =>
    o.focus
      ? `<button type="button" class="ap-link" data-rpanel-focus="${escapeAttr(o.focus)}">${escapeText(o.idea || o.direct ? o.label : o.short)}</button>`
      : escapeText(o.label);
  const lead = parents[0];
  const words =
    parents.length > 1
      ? `From ${andList(parents.map(link))}`
      : lead.clip
        ? `Cut from ${link(lead)}`
        : `From ${lead.idea && !lead.focus ? "an idea" : link(lead)}`;
  // What the draft recorded first; for an ask with no record, the message you sent.
  const said =
    parents.length > 1
      ? ""
      : lead.idea && lead.focus
        ? lead.detail
        : lead.detail || (lead.key === "ask" && msg ? askBefore(sid, msg.id) : "");
  // Not when it only repeats the title (a clip's name is the turn's title).
  const quote = said && said !== msg?.ideaTitle ? said : "";
  return `
    <div class="rpanel-made">
      <p class="rpanel-made__line">
        <span>${words}</span>
        ${msg ? `<button type="button" class="ap-link rpanel-made__show" data-rpanel-show-in-chat="drafts:${escapeAttr(msg.id)}">Show in chat</button>` : ""}
      </p>
      ${quote ? `<p class="rpanel-made__quote">${escapeText(quote)}</p>` : ""}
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

const DRAFTS_SHOWN = 4;
const IDEAS_SHOWN = 5;

function draftsSection(sid, L) {
  // Newest first: each drafts turn, then drafts written outside one (Regenerate).
  const turns = getThread(sid)
    .filter((m) => m.variant === "draft" && Array.isArray(m.drafts) && m.drafts.length)
    .map((m) => ({ m, posts: L.postsOfBatch(m.id) }))
    .filter(({ posts }) => posts.length)
    .reverse();
  const inTurn = new Set(turns.flatMap(({ posts }) => posts.map((p) => p.id)));
  const loose = L.live.filter((p) => !inTurn.has(p.id));
  const withCount = turns.length + loose.length > 1;
  const rows = [...turns.map(({ m, posts }) => turnItem(m, posts, L, { withCount })), ...loose.map(draftItem)];
  return section({
    icon: "ap-icon-pen",
    title: "Drafts",
    count: L.live.length,
    body: rows.length
      ? list(rows.slice(0, DRAFTS_SHOWN))
      : emptyLine("Ask me for a post, or pick an idea and I’ll write it."),
    action: rows.length > DRAFTS_SHOWN ? seeAll(L.live.length, 'data-rpanel-goto="drafts"') : "",
  });
}

// Ideas, grouped under the source they came from: the relation said once.
function ideasSection(sid, L) {
  const ideas = getIdeas(sid);
  const shown = ideas.slice(0, IDEAS_SHOWN);
  const groups = new Map();
  for (const i of shown) {
    const src = L.sourcesOfIdea(i)[0] || null;
    const key = src?.id || "";
    if (!groups.has(key)) groups.set(key, { src, ideas: [] });
    groups.get(key).ideas.push(i);
  }
  const body = [...groups.values()]
    .map(
      ({ src, ideas: group }) => `
      <div class="rpanel-group">
        <p class="rpanel-group__label"><i class="${src ? srcIcon(src) : "ap-icon-single-chat-bubble"}" aria-hidden="true"></i><span>${escapeText(src ? src.filename : "Not from a source")}</span></p>
        ${list(group.map((i) => ideaItem(i, L)))}
      </div>`,
    )
    .join("");
  return section({
    icon: "ap-icon-sparkles",
    title: "Ideas",
    count: ideas.length,
    body: ideas.length ? body : emptyLine("I find ideas in a source or a Topic: attach one and I’ll read it."),
    action: ideas.length > IDEAS_SHOWN ? seeAll(ideas.length, 'data-rpanel-focus="ideas:"') : "",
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
  const body = videos
    .map(
      (s) => `
      <div class="rpanel-group">
        <p class="rpanel-group__label">
          <i class="${srcIcon(s)}" aria-hidden="true"></i><span>${escapeText(s.filename)}</span>
          <button type="button" class="ap-link rpanel-lineage__link" data-rpanel-source-clips="${escapeAttr(s.id)}">Open in Clips</button>
        </p>
        <div class="rpanel-video__strip">${s.clips.map(frame).join("")}</div>
      </div>`,
    )
    .join("");
  return section({
    icon: "ap-icon-video",
    title: "Clips",
    count: total,
    body: videos.length ? body : emptyLine("Drop a video in the chat and I’ll cut short moments you can post."),
  });
}

// Sources: what each is. What came out of it is in the sections above.
function sourcesSection(sid) {
  const sources = getSources(sid);
  return section({
    icon: "ap-icon-file",
    title: "Sources",
    count: sources.length,
    body: sources.length
      ? list(
          sources.map((s) =>
            item({
              focus: `source:${s.id}`,
              title: s.filename,
              meta: `<i class="${srcIcon(s)}" aria-hidden="true"></i><span class="rpanel-item__words">${escapeText(s.kind || "")}</span>`,
            }),
          ),
        )
      : emptyLine("I write from what you ask, and from a file, a link or a video when you give me one."),
    action: renderAttachMenu("ghost grey", "Attach"),
  });
}

export function renderRootView(sid) {
  // A draft that can't go out says so on its own row (« 2 to fix »): no banner
  // above repeating it.
  const L = chatLineage(sid);
  return `
    <div class="rpanel-lineage">
      ${draftsSection(sid, L)}
      ${ideasSection(sid, L)}
      ${clipsSection(sid)}
      ${sourcesSection(sid)}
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
        count: drafts.length,
        body: drafts.length ? list(drafts.map(draftItem)) : emptyLine("Use it in the chat and I’ll write them."),
      })}
    </div>`;
}

// ── A source: its card, its ideas, its clips, the drafts it gave directly ──

export function renderSourceFocus(sid, srcId) {
  const L = chatLineage(sid);
  const src = L.source(srcId);
  if (!src) return "";
  const ideas = L.ideasOf(srcId);
  const clips = collectAllClips();
  const directDrafts = L.directDraftsOf(srcId);
  // The source's own card (Reference, Rename, Reanalyze, Remove…), without its
  // ideas: they are the list below.
  return `
    <div class="rpanel-lineage">
      ${renderSourceRow(src, { withOutputs: false })}
      ${section({
        icon: "ap-icon-sparkles",
        title: "Ideas",
        count: ideas.length,
        body: ideas.length ? list(ideas.map((i) => ideaItem(i, L))) : emptyLine("No ideas from it yet."),
      })}
      ${
        clips.length
          ? section({
              icon: "ap-icon-video",
              title: "Clips",
              count: clips.length,
              body: renderClipsList(clips),
              action: `<button type="button" class="ap-link rpanel-lineage__link" data-rpanel-source-clips="${escapeAttr(src.id)}">Open in Clips</button>`,
            })
          : ""
      }
      ${
        directDrafts.length
          ? section({
              icon: "ap-icon-pen",
              title: "Drafts",
              count: directDrafts.length,
              body: list(directDrafts.map(draftItem)),
            })
          : ""
      }
    </div>`;
}
