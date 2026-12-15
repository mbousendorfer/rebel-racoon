// The side panel under contentPanel: one object at a time, and the path to it.
// No tabs, no list per kind. What's open is a drafts turn, an idea, a source,
// or « In this chat » (the root): the chat's content by what came out of what.
// The head is the path (In this chat › source › idea › N drafts), each step a
// link back up; under a drafts turn, a line says what it was written from.
// Render-only: right-panel.js owns the focus and the delegated clicks
// (data-rpanel-focus="kind:id", data-rpanel-goto, data-rpanel-close).

import { escapeAttr, escapeText, plural } from "../../utils.js?v=3329";
import { getThread } from "../../assistant.js?v=3329";
import { getSources } from "../../sources-stream.js?v=3329";
import { getIdeas } from "../../library.js?v=3329";
import { getPosts } from "../../posts-store.js?v=3329";
import { isPostValid } from "../../post-validation.js?v=3329";
import { networkIcon, networkLabel } from "../../social-profiles.js?v=3329";
import { iconFor } from "../../file-kinds.js?v=3329";
import { lineageOf } from "../../lineage.js?v=3329";
import { collectAllClips, renderClipsList, renderIdeasList } from "./ideas-view.js?v=3329";
import { renderLiveConnectors } from "./sources-view.js?v=3329";

export function chatLineage(sid) {
  if (!sid) return lineageOf({});
  return lineageOf({ sources: getSources(sid), ideas: getIdeas(sid), posts: getPosts(sid), thread: getThread(sid) });
}

// Something to open: the topbar's « In this chat » is off on an empty chat.
export function hasChatContent(sid) {
  return !!sid && (getSources(sid).length > 0 || getIdeas(sid).length > 0 || getPosts(sid).length > 0);
}

// "A", "A and B", "A, B and C".
const andList = (items) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

const focusLink = (kind, id, label) =>
  `<button type="button" class="ap-link" data-rpanel-focus="${kind}:${escapeAttr(id)}">${escapeText(label)}</button>`;
// A step of the path: the same link, its label cut to one line.
const crumbLink = (kind, id, label) =>
  `<button type="button" class="ap-link" data-rpanel-focus="${kind}:${escapeAttr(id)}" title="${escapeAttr(label)}"><span class="rpanel-crumbs__label">${escapeText(label)}</span></button>`;

// How its drafts stand, in words.
function draftsMeta(posts) {
  if (!posts.length) return "No drafts yet";
  const toFix = posts.filter((p) => !isPostValid(p)).length;
  return toFix
    ? `${plural(posts.length, "draft")} · ${toFix} ${toFix === 1 ? "needs" : "need"} fixes`
    : plural(posts.length, "draft");
}

function row({ focus, goto, icon, title, meta, end = "" }) {
  const target = focus ? `data-rpanel-focus="${escapeAttr(focus)}"` : `data-rpanel-goto="${escapeAttr(goto)}"`;
  return `
    <button type="button" class="rpanel-row" ${target}>
      <span class="rpanel-row__icon" aria-hidden="true"><i class="${icon}"></i></span>
      <span class="rpanel-row__text">
        <span class="rpanel-row__title">${escapeText(title)}</span>
        <span class="rpanel-row__meta">${escapeText(meta)}</span>
      </span>
      ${end}
      <i class="ap-icon-chevron-right rpanel-row__go" aria-hidden="true"></i>
    </button>`;
}

const ideaRow = (idea, L) =>
  row({
    focus: `idea:${idea.id}`,
    icon: "ap-icon-sparkles",
    title: idea.title,
    meta: draftsMeta(L.draftsOfIdea(idea.id)),
  });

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

const section = (title, metric, body, link = "") => `
  <section class="rpanel-lineage__section">
    ${title ? `<header class="rpanel-lineage__head"><h3 class="rpanel-lineage__title">${title}</h3>${metric ? `<span class="rpanel-lineage__metric">${metric}</span>` : ""}${link}</header>` : ""}
    ${body}
  </section>`;

// ── The head: where you are, and what it came from ─────────────────────────

// The path to an object, first parent first. Each crumb: [kind, id, label].
function pathTo(focus, L) {
  const up = [["root", "", "In this chat"]];
  if (!focus) return { up: [], here: "In this chat" };
  if (focus.kind === "all") return { up, here: "All drafts" };
  if (focus.kind === "source") return { up, here: L.source(focus.id)?.filename || "Source" };
  const ideaUp = (idea) => {
    const src = L.parentOfIdea(idea);
    return src ? [...up, ["source", src.id, src.filename]] : up;
  };
  if (focus.kind === "idea") {
    const idea = L.idea(focus.id);
    return { up: idea ? ideaUp(idea) : up, here: idea?.title || "Idea" };
  }
  // A drafts turn, or one draft written outside any.
  const posts = focusPosts(focus, L);
  const parent = posts[0] && L.parentOfPost(posts[0]);
  const trail =
    parent?.kind === "idea"
      ? [...ideaUp(parent.obj), ["idea", parent.obj.id, parent.obj.title]]
      : parent?.kind === "source"
        ? [...up, ["source", parent.obj.id, parent.obj.filename]]
        : up;
  return { up: trail, here: plural(posts.length, "draft") };
}

export function focusPosts(focus, L) {
  if (focus?.kind === "batch") return L.postsOfBatch(L.batchOf(focus.id)?.id); // named by its first draft
  if (focus?.kind === "post") return L.live.filter((p) => p.id === focus.id);
  return [];
}

// Under drafts: everything they came from, every parent named (an idea can
// come from two sources, a turn can mix ideas), and the networks.
function writtenFrom(posts, L) {
  if (!posts.length) return "";
  const ideas = [...new Map(posts.flatMap((p) => L.ideasOfPost(p)).map((i) => [i.id, i])).values()];
  const clipSources = ideas.length ? [] : [...new Set(posts.map((p) => L.clipSourceOf(p)).filter(Boolean))];
  const networks = [...new Set(posts.map((p) => networkLabel(p.network)))];
  const from = ideas.length
    ? andList(ideas.map((i) => focusLink("idea", i.id, i.title)))
    : clipSources.length
      ? `the clips of ${andList(clipSources.map((s) => focusLink("source", s.id, s.filename)))}`
      : "your messages";
  return `Written from ${from} for ${escapeText(andList(networks))}.`;
}

export function renderFocusHead(focus, L) {
  const { up, here } = pathTo(focus, L);
  const crumbs = up
    .map(
      ([kind, id, label]) =>
        `${crumbLink(kind, id, label)}<i class="ap-icon-chevron-right rpanel-crumbs__sep" aria-hidden="true"></i>`,
    )
    .join("");
  let line = "";
  if (focus?.kind === "batch" || focus?.kind === "post") line = writtenFrom(focusPosts(focus, L), L);
  else if (focus?.kind === "idea") {
    const sources = L.idea(focus.id) ? L.sourcesOfIdea(L.idea(focus.id)) : [];
    if (sources.length > 1) line = `From ${andList(sources.map((s) => focusLink("source", s.id, s.filename)))}.`;
  }
  return `
    <div class="rpanel-head">
      <div class="rpanel-head__text">
        <nav class="rpanel-crumbs" aria-label="Where you are in this chat">
          ${crumbs}<span class="rpanel-crumbs__here" aria-current="page" title="${escapeAttr(here)}">${escapeText(here)}</span>
        </nav>
        ${line ? `<p class="rpanel-head__from">${line}</p>` : ""}
      </div>
      <button type="button" class="ap-icon-button" data-rpanel-close aria-label="Close panel" title="Close panel">
        <i class="ap-icon-close" aria-hidden="true"></i>
      </button>
    </div>`;
}

// ── In this chat (the root) ────────────────────────────────────────────────

export function renderRootView(sid) {
  const L = chatLineage(sid);
  const sources = getSources(sid);
  if (!sources.length && !getIdeas(sid).length && !L.live.length) {
    return `
      <div class="app-right-panel__empty">
        <div class="app-right-panel__empty-icon"><i class="ap-icon-folder ap-icon-xl" aria-hidden="true"></i></div>
        <div class="app-right-panel__empty-title">Nothing in this chat yet</div>
        <div class="app-right-panel__empty-sub">Attach a source or ask me for a post. What comes out of it lands here.</div>
      </div>
      ${renderLiveConnectors()}`;
  }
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
  const all = L.live.length
    ? row({ goto: "drafts", icon: "ap-icon-pen", title: "All drafts in this chat", meta: draftsMeta(L.live) })
    : "";
  const tree = sources
    .map((src) => {
      const ideas = L.ideasOf(src.id);
      const clips = Array.isArray(src.clips) ? src.clips.length : 0;
      const drafts = L.draftsOfSource(src.id).length;
      const meta = [
        ideas.length && plural(ideas.length, "idea"),
        clips && plural(clips, "clip"),
        drafts && plural(drafts, "draft"),
      ].filter(Boolean);
      const kids = [
        ...ideas.map((i) => ideaRow(i, L)),
        ...(clips
          ? [
              row({
                focus: `source:${src.id}`,
                icon: "ap-icon-video",
                title: plural(clips, "clip"),
                meta: draftsMeta(L.clipDraftsOf(src.id)),
              }),
            ]
          : []),
      ];
      return section(
        "",
        "",
        `${row({ focus: `source:${src.id}`, icon: iconFor(src.kind), title: src.filename, meta: meta.join(" · ") })}
         ${kids.length ? `<div class="rpanel-lineage__kids">${kids.join("")}</div>` : ""}`,
      );
    })
    .join("");
  const loose = [...L.looseIdeas.map((i) => ideaRow(i, L)), ...L.looseDrafts.map(draftRow)];
  return `
    <div class="rpanel-lineage">
      ${warning}
      ${all}
      ${tree}
      ${loose.length ? section("From your messages", "", loose.join("")) : ""}
      ${renderLiveConnectors()}
    </div>`;
}

// ── An idea: the card, then the drafts written from it ─────────────────────

export function renderIdeaFocus(sid, ideaId) {
  const L = chatLineage(sid);
  const drafts = L.draftsOfIdea(ideaId);
  return `
    <div class="rpanel-lineage">
      <div data-rpanel-ideas-body>${renderIdeasList()}</div>
      ${section("Drafts from this idea", drafts.length ? draftsMeta(drafts) : "", drafts.length ? drafts.map(draftRow).join("") : `<p class="rpanel-lineage__empty">No drafts yet. Use it in the chat and I'll write them.</p>`)}
    </div>`;
}

// ── A source: what it is, its ideas, its clips, the drafts they gave ───────

export function renderSourceFocus(sid, srcId) {
  const L = chatLineage(sid);
  const src = L.source(srcId);
  if (!src) return "";
  const ideas = L.ideasOf(srcId);
  const clips = collectAllClips();
  const clipDrafts = L.clipDraftsOf(srcId);
  const facts = [src.kind, src.addedAt && `added ${src.addedAt}`].filter(Boolean).join(" · ");
  return `
    <div class="rpanel-lineage">
      <div class="rpanel-object">
        <span class="rpanel-row__icon" aria-hidden="true"><i class="${iconFor(src.kind)}"></i></span>
        <div class="rpanel-row__text">
          <h3 class="rpanel-object__title">${escapeText(src.filename)}</h3>
          ${facts ? `<span class="rpanel-row__meta">${escapeText(facts)}</span>` : ""}
        </div>
      </div>
      ${section(`Ideas from it`, ideas.length ? plural(ideas.length, "idea") : "", ideas.length ? ideas.map((i) => ideaRow(i, L)).join("") : `<p class="rpanel-lineage__empty">No ideas from it yet.</p>`)}
      ${
        clips.length
          ? section(
              "Clips",
              plural(clips.length, "clip"),
              renderClipsList(clips),
              `<button type="button" class="ap-link rpanel-lineage__link" data-rpanel-source-clips="${escapeAttr(src.id)}">Open in Clips</button>`,
            )
          : ""
      }
      ${clipDrafts.length ? section("Drafts from its clips", draftsMeta(clipDrafts), clipDrafts.map(draftRow).join("")) : ""}
    </div>`;
}
