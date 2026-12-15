// FS chatFirstPosts — the editor on the right (FEATURES §23 « L'édition »), a
// simple post editor, like an artifact (Matt, 2026-12-15):
//
//   openPostEditor(sessionId, postId, { back })   opens the side panel on one draft;
//                                       `back` (from Outputs): closing returns
//                                       to the small panel
//   closePostEditor()                   closes it (or goes back)
//
// It is the panel's hosted view « editor » (right-panel.js registerPanelView):
// the panel is the shell's grid column, its width and resize are the panel's,
// and so is Esc, except from Outputs (Esc goes back there, like Close). It edits the same draft as the card in the thread (posts-store), so
// an edit here shows there through the store's subscribers, never through the
// thread's DOM.
//
// Two modes, a tab in its head (`mode` in the view's props):
//   - Edit, the default: the text and its versions (a hand edit, saved to the
//     store on a typing pause with no version; « v2 · See v1 » reads an earlier
//     one), the image (Generate, Image Studio, Add / Replace, Remove: the
//     drafts panel's data-post-*, routed by the panel's own click listener to
//     drafts-view handleDraftsClick, not wired twice), the mentions (under
//     draftMentions). No « Also post to » (Matt, 2026-12-15: « ceci est inutile »).
//   - Preview: the faithful preview alone, post-card.js renderPostCard (the
//     network's layout, renderNetworkLayout), the app's tooling hidden.
// A draft that left the chat (scheduled, or in Publishing) reads in Preview only.

import { html, raw, escapeText, escapeAttr } from "../utils.js?v=3417";
import { getPosts, updatePostContent } from "../posts-store.js?v=3417";
import {
  networkLabel,
  networkIcon,
  normalizeNetwork,
  renderAvatar,
  profileForNetwork,
} from "../social-profiles.js?v=3417";
import { validatePost } from "../post-validation.js?v=3417";
import { renderPostCard } from "../components/post-card.js?v=3417";
import {
  mentionMode,
  searchMentions,
  typedAccount,
  applyMention,
  removeMention,
  mentionCaption,
  mentionAvatar,
  nameForHandle,
  HANDLE_RE,
} from "../mentions.js?v=3417";
import {
  registerPanelView,
  openPanelView,
  getPanelView,
  closePanel,
  renderPanel,
  activeSessionId,
} from "../components/right-panel.js?v=3417";
import { versionOf, publishingOf, formatDayTime, asSent, qualityOf, scoreBand } from "./model.js?v=3417";
import { sessionPlaybookId } from "../active-playbook.js?v=3417";
import { getContextById } from "../contexts-store.js?v=3417";
import { networkVoice } from "../voice-parts.js?v=3417";
import { isFlagOn } from "../feature-flags.js?v=3417";
import { isOverlayEscape } from "../modal-coordinator.js?v=3417";

const findPost = (sid, postId) => getPosts(sid).find((p) => p.id === postId) || null;

// The text as one field: paragraphs, then the hashtags on a line, then the CTA,
// a blank line between blocks (the way it publishes).
function serialize(post) {
  const blocks = [...(post.text || [])];
  if (post.hashtags?.length) blocks.push(post.hashtags.map((h) => `#${h}`).join(" "));
  if (post.cta) blocks.push(post.cta);
  return blocks.join("\n\n");
}

// Back again: the hashtag-only block becomes the hashtags, every other block a
// paragraph (the CTA folds into the text, as in the drafts panel's editor).
function parse(value) {
  const text = [];
  let hashtags = [];
  for (const block of value.replace(/\r/g, "").split(/\n\s*\n+/)) {
    const b = block.trim();
    if (!b) continue;
    if (!hashtags.length && /^(#\S+\s*)+$/.test(b)) hashtags = b.split(/\s+/).map((t) => t.replace(/^#/, ""));
    else text.push(b);
  }
  return { text, hashtags, cta: "" };
}

const preview = (post) => renderPostCard(post, { railActions: [] });

// The mentions the text still holds (one rubbed out by hand no longer counts).
function liveMentions(post) {
  return Object.entries(post.mentions || {}).filter(([key]) => (post.text || []).some((p) => p.includes(key)));
}

// A typed username has no caption of its own: the name it belongs to, if known.
const caption = (a) =>
  mentionMode(a.network) === "typed"
    ? `${a.entity !== a.handle ? `${a.entity} on ` : ""}${networkLabel(a.network)}`
    : mentionCaption(a);

function renderMentionList(post) {
  return liveMentions(post)
    .map(([key, a]) => {
      const av = mentionAvatar(a);
      return `<li class="cfp-editor__mention">
        ${renderAvatar({ photo: av.imageUrl, initials: (a.entity || a.name || "?").slice(0, 2).toUpperCase(), size: 24 })}
        <span class="cfp-editor__mention-text"><strong>${escapeText(key)}</strong>
          <span class="cfp-editor__muted">${escapeText(caption(a))}</span></span>
        <button type="button" class="ap-icon-button transparent grey cfp-editor__unmention" data-cfp-editor-unmention="${escapeAttr(key)}" aria-label="Remove the mention of ${escapeAttr(a.name)}" title="Remove the mention">
          <i class="ap-icon-close" aria-hidden="true"></i>
        </button>
      </li>`;
    })
    .join("");
}

// Matt, 2026-12-15: the section follows the flag draftMentions.
function renderMentions(post) {
  const mode = mentionMode(post.network);
  if (!mode || !isFlagOn("draftMentions")) return "";
  const label = networkLabel(normalizeNetwork(post.network));
  const typed = mode === "typed";
  return html`<section class="cfp-editor__section" aria-labelledby="cfpEditorMentions">
    <h3 class="cfp-editor__label" id="cfpEditorMentions">Mentions</h3>
    <ul class="cfp-editor__mentions" data-cfp-editor-mentions>
      ${raw(renderMentionList(post))}
    </ul>
    <div class="cfp-editor__mention-field">
      <div class="ap-input-group cfp-editor__mention-input" data-cfp-editing>
        <i class="ap-icon-at" aria-hidden="true"></i>
        <input
          type="text"
          data-cfp-editor-mention="${typed ? "typed" : "search"}"
          placeholder="${typed ? `${label} username` : `Search ${label} accounts`}"
          aria-label="${typed ? `Mention a ${label} username` : `Search ${label} accounts to mention`}"
          autocomplete="off"
        />
      </div>
      ${raw(
        typed
          ? `<button type="button" class="ap-button stroked grey" data-cfp-editor-mention-add>Mention</button>`
          : "",
      )}
    </div>
    <p class="cfp-editor__hint" data-cfp-editor-mention-note hidden></p>
    <div class="ap-action-dropdown cfp-editor__results" data-cfp-editor-results role="listbox" hidden></div>
  </section>`;
}

const dayLabel = formatDayTime;

// The date the stock holds (the draft's own label is a seed's shorthand).
// Publishing's panel for a post: its week when it has a date, else the List.
const ymd = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const publishingLink = (p) =>
  `/calendar?${p.when ? `view=week&date=${ymd(p.when)}` : "view=list"}&post=${encodeURIComponent(p.id)}`;

function renderLocked(post) {
  const left = publishingOf(post.id);
  const at = left?.when ?? post.scheduledFor;
  const when = at ? dayLabel(at) : post.scheduledForLabel || "";
  // Publishing holds it now, and edits it: the notice opens its panel there.
  // Undated, it is a draft that Publishing doesn't show (FS without APub): no link.
  const shown = left && (left.when || isFlagOn("aPub"));
  const there = (label) => (shown ? `<a class="ap-link" href="#${publishingLink(left)}">${label}</a>` : "");
  const where =
    post.status === "scheduled" || left?.status === "scheduled"
      ? `Scheduled${when ? ` for ${escapeText(when)}` : ""}. ${shown ? `${there("Edit it in Publishing")}.` : "It goes out as it is."}`
      : left?.status === "published"
        ? `Published.${shown ? ` ${there("See it in Publishing")}.` : ""}`
        : left?.status === "unapproved"
          ? shown
            ? `In review in Publishing. The reviewer sees it as it was sent. ${there("Open it there")}.`
            : "In review. The reviewer sees it as it was sent."
          : shown
            ? `Saved as a draft in Publishing. ${there("Edit it there")}, or Undo in this chat to bring it back.`
            : "Saved as a draft. Undo in this chat to bring it back.";
  return `<div class="ap-infobox info" role="status">
    <i class="ap-icon-info_fill" aria-hidden="true"></i>
    <div class="ap-infobox-content"><div class="ap-infobox-texts">
      <div class="ap-infobox-message">${where}</div>
    </div></div>
  </div>`;
}

// Edit (the default) or Preview: a tab in the head (Matt, 2026-12-15: « un toggle
// […] qui permet de passer en mode preview », an artifact-like editor). `mode`
// lives in the view's props, like `peek`. A post that left the chat reads in
// Preview only. `back`: the small panel's props when it opened from Outputs, so
// closing goes back there.
function renderTabs(mode) {
  return html`<div class="ap-tabs cfp-editor__tabs">
    <div class="ap-tabs-nav" role="tablist" aria-label="Editor mode">
      ${[
        ["edit", "Edit"],
        ["preview", "Preview"],
      ].map(
        ([id, label]) =>
          html`<button
            type="button"
            role="tab"
            class="ap-tabs-tab${mode === id ? " active" : ""}"
            aria-selected="${mode === id ? "true" : "false"}"
            data-cfp-editor-mode="${id}"
          >
            ${label}
          </button>`,
      )}
    </div>
  </div>`;
}

// What keeps it from going out, said where it comes from (interaction-patterns
// §6: under its field): the text's issues under the text, a missing media
// where the media goes. Derived on every render, and patched while typing.
function issuesOf(post) {
  const { errors, warnings } = validatePost(post);
  const notMedia = (e) => e.field !== "media";
  return {
    errors: errors.filter(notMedia),
    warnings: warnings.filter(notMedia),
    textBlocks: errors.some(notMedia),
    media: [...errors, ...warnings].filter((e) => e.field === "media"),
  };
}

const textMessages = (post) => {
  const { errors, warnings } = issuesOf(post);
  return [
    ...errors.map((e) => `<p class="ap-form-message error">${escapeText(e.message)}</p>`),
    ...warnings.map((e) => `<p class="cfp-editor__note">${escapeText(e.message)}</p>`),
  ].join("");
};

// The media, inside the post, under its words: the picture, or, when the
// network can't publish without one, the one thing to do about it. The other
// image gestures are the toolbar's.
function renderMedia(post) {
  if (post.clipRef) return html`<p class="cfp-editor__note">A clip from your video. Edit it in Clips.</p>`;
  const url = post.imageUrl || post.carousel?.[0];
  const count = post.carousel?.length > 1 ? post.carousel.length : 0;
  if (post.isGeneratingImage)
    return html`<div class="cfp-editor__media">
      <span class="cfp-editor__thumb is-busy"><i class="ap-icon-image" aria-hidden="true"></i></span>
      <p class="cfp-editor__note" role="status">Making an image…</p>
    </div>`;
  if (url)
    return html`<div class="cfp-editor__media">
      <span class="cfp-editor__thumb"><img src="${url}" alt="" /></span>
      ${count ? raw(html`<p class="cfp-editor__note">${count} slides</p>`) : ""}
    </div>`;
  const needed = issuesOf(post).media[0];
  return needed
    ? html`<div class="cfp-editor__need">
        <p class="cfp-editor__note">${needed.message}</p>
        <button type="button" class="ap-button primary orange" data-post-image="${post.id}">
          <i class="ap-icon-sparkles" aria-hidden="true"></i><span>Generate an image</span>
        </button>
      </div>`
    : "";
}

// The toolbar under the canvas: what you add to a post, as icon buttons named
// in their label and tooltip. Mentions opens its row under the toolbar.
function renderTools(post, tool) {
  const url = post.imageUrl || post.carousel?.[0];
  const busy = post.isGeneratingImage || post.clipRef;
  const btn = (attrs, icon, label, extra = "") =>
    `<button type="button" class="ap-icon-button transparent grey${extra}" ${attrs} aria-label="${label}" title="${label}"><i class="${icon}" aria-hidden="true"></i></button>`;
  const image = busy
    ? []
    : [
        !url && !issuesOf(post).media.length
          ? btn(`data-post-image="${post.id}"`, "ap-icon-sparkles-mermaid", "Generate an image")
          : "",
        btn(`data-post-studio="${post.id}"`, "ap-icon-image", "Open in Image Studio"),
        btn(`data-post-image-upload="${post.id}"`, "ap-icon-upload", url ? "Replace the image" : "Add an image"),
        url ? btn(`data-post-image-remove="${post.id}"`, "ap-icon-trash", "Remove the image") : "",
      ];
  const mentions =
    mentionMode(post.network) && isFlagOn("draftMentions")
      ? `<button type="button" class="ap-icon-button transparent grey${tool === "mentions" ? " active" : ""}" data-cfp-editor-tool="mentions" aria-label="Mentions" title="Mentions" aria-expanded="${tool === "mentions"}"><i class="ap-icon-at" aria-hidden="true"></i></button>`
      : "";
  return html`<div class="cfp-editor__tools" role="toolbar" aria-label="Add to the post">
    ${raw(image.join(""))}${raw(mentions)}
  </div>`;
}

// Who publishes it, as the card in the thread says it: the account, its avatar
// and the network's badge; the network alone when no account is connected.
function renderIdentity(post) {
  const net = normalizeNetwork(post.network);
  const account = profileForNetwork(net);
  const mark = account
    ? renderAvatar({ photo: account.photo, network: net, size: 24 })
    : `<i class="${networkIcon(net)}" aria-hidden="true"></i>`;
  return html`<span class="cfp-editor__who">
    ${raw(mark)}
    <h2 class="cfp-editor__title" tabindex="-1">${account?.handle || account?.name || networkLabel(net)}</h2>
    <span class="cfp-editor__caption">${networkLabel(net)}</span>
  </span>`;
}

registerPanelView("editor", {
  title: "Edit post",
  render({ sessionId, postId, peek = null, mode = "edit", tool = null, scores = false }) {
    const post = findPost(sessionId, postId);
    if (!post) return "";
    // Locked once it left the chat: scheduled here, or sent to Publishing (the
    // stock holds its copy, an edit here would never reach it).
    const locked = post.status === "scheduled" || !!publishingOf(post.id);
    const shown = locked ? "preview" : mode;
    // Like an artifact: the post is the page (its words, then its media), the
    // gestures sit in one toolbar under it, and Quality is one line at the
    // foot, its feedback folded (prod's admin-voice-score: tags, then Details).
    const canvas =
      shown === "preview"
        ? html`${raw(locked ? renderLocked(post) : "")}
            <div class="cfp-editor__preview" data-cfp-editor-preview>${raw(preview(asSent(post)))}</div>`
        : html`${raw(renderText(post, peek))} ${raw(renderMedia(post))}`;
    return html`<div class="cfp-editor is-${shown}${locked ? " is-locked" : ""}" data-cfp-editor="${post.id}">
      <header class="cfp-editor__head">
        ${raw(renderIdentity(post))}
        <button
          type="button"
          class="ap-icon-button transparent cfp-editor__close"
          data-cfp-editor-close
          aria-label="Close"
          title="Close"
        >
          <i class="ap-icon-close" aria-hidden="true"></i>
        </button>
      </header>
      ${raw(locked ? "" : renderTabs(shown))}
      <div class="cfp-editor__canvas">${raw(canvas)}</div>
      ${raw(
        shown === "edit"
          ? html`<div class="cfp-editor__bar">${raw(renderTools(post, tool))} ${raw(renderVersions(post, peek))}</div>
              ${raw(tool === "mentions" ? renderMentions(post) : "")}`
          : "",
      )}
      ${raw(renderQuality(post, sessionId, scores))}
    </div>`;
  },
});

// Quality (Matt, 2026-12-15: « Dans l'éditeur seulement »): prod's three scores
// (admin-voice-score: its labels, its bands as DS tags), each named in text with
// its feedback, and the voice it was scored against, in the house words. One
// line at the editor's foot, its feedback folded behind Details (Matt: « l'encart
// quality a beaucoup trop d'importance »). Both modes, a post that left included.
const BAND_TAG = { pass: "green", warn: "tagOrange", fail: "red" };

function voiceUsed(sessionId, network) {
  const ctx = getContextById(sessionPlaybookId(sessionId));
  return ctx && networkVoice(ctx, network).state === "own"
    ? `${networkLabel(normalizeNetwork(network))} voice`
    : "default voice";
}

function renderQuality(post, sessionId, open) {
  const q = qualityOf(post);
  const scores = [
    q.toneScoringSkipped ? null : ["Voice", q.toneScore, q.toneFeedback],
    ["Practices", q.practicesScore, q.practicesFeedback],
    q.sourceFidelityScoringSkipped ? null : ["Accuracy", q.sourceFidelityScore, q.sourceFidelityFeedback],
  ].filter((r) => r && typeof r[1] === "number");
  if (!scores.length) return "";
  // Scores are the generated version's (prod): after a hand edit, it says which.
  const v = versionOf(post);
  const edited = post.editedOn === v ? ` On v${v}, before your edits.` : "";
  const against = q.toneScoringSkipped
    ? `Voice not scored: no account was picked when it was written.${edited}`
    : `Scored against the ${voiceUsed(sessionId, post.network)}.${edited}`;
  const tags = scores
    .map(
      ([label, score]) =>
        html`<span class="ap-tag mini ${BAND_TAG[scoreBand(score)]}"><span>${label} ${score}/10</span></span>`,
    )
    .join("");
  const details = scores
    .filter(([, , feedback]) => feedback)
    .map(([label, , feedback]) => html`<li><strong>${label}.</strong> ${feedback}</li>`)
    .join("");
  return html`<footer class="cfp-editor__quality" aria-label="Quality">
    <div class="cfp-editor__quality-row">
      <span class="cfp-editor__quality-label">Quality</span>
      <span class="cfp-editor__tags">${raw(tags)}</span>
      <button type="button" class="ap-link small cfp-editor__details" data-cfp-editor-scores aria-expanded="${open}">
        ${open ? "Hide" : "Details"}
      </button>
    </div>
    ${raw(
      open
        ? html`<div class="cfp-editor__quality-more">
            <p class="cfp-editor__caption">${against}</p>
            <ul class="cfp-editor__feedback">
              ${raw(details)}
            </ul>
          </div>`
        : "",
    )}
  </footer>`;
}

// The versions live here (the card shows the latest): « v2 · See v1 », an
// earlier one read-only, step by step, then back. `peek` (an index in
// post.versions) is the view's props, never the store.
function renderVersions(post, peek) {
  const v = versionOf(post);
  if (v < 2) return "";
  const link = (at, label) =>
    html`<button type="button" class="ap-link small" data-cfp-editor-peek="${at}">${label}</button>`;
  if (peek == null) return html`<span class="cfp-editor__muted">v${v} · ${raw(link(v - 2, `See v${v - 1}`))}</span>`;
  return html`<span class="cfp-editor__muted"
    >Reading v${peek + 1} ·
    ${raw(peek > 0 ? `${link(peek - 1, `See v${peek}`)} · ` : "")}${raw(link("", `Back to v${v}`))}</span
  >`;
}

// The words, the page of the editor: no heading, it is the post (its field is
// named for screen readers). An earlier version reads in place of the field.
function renderText(post, peek) {
  const old = peek != null ? post.versions?.[peek] : null;
  if (old)
    return html`<div class="cfp-editor__old">${raw(old.text.map((t) => `<p>${escapeText(t)}</p>`).join(""))}</div>`;
  return html`<div class="ap-form-field cfp-editor__field" data-cfp-editing>
    <div class="ap-textarea-field${issuesOf(post).textBlocks ? " invalid" : ""}" data-cfp-editor-text-box>
      <textarea
        id="cfpEditorText"
        rows="12"
        aria-label="Post text"
        data-cfp-editor-text="${post.id}"
        ${raw(post.isRegenerating ? "disabled" : "")}
      >
${serialize(post)}</textarea
      >
    </div>
    <div data-cfp-editor-text-issues>${raw(textMessages(post))}</div>
  </div>`;
}

// `back`: the small panel's props, when it opens from Outputs (closing returns there).
export function openPostEditor(sessionId, postId, { back = null } = {}) {
  openPanelView("editor", { sessionId, postId, back });
  // Focus goes where the editing happens (keyboard and screen-reader users).
  setTimeout(() => {
    const root = document.querySelector(`[data-cfp-editor="${CSS.escape(postId)}"]`);
    const target = root?.querySelector("#cfpEditorText:not([disabled])") || root?.querySelector(".cfp-editor__title");
    target?.focus({ preventScroll: true });
  }, 0);
}

export function closePostEditor() {
  const view = getPanelView();
  if (view?.name !== "editor") return;
  flush();
  if (view.props.back) openPanelView("info", view.props.back);
  else closePanel();
}

// ── Gestures (delegated on document, scoped to the editor's own data-*) ──

const editorOf = (el) => el?.closest?.("[data-cfp-editor]");
const sidOf = () => getPanelView()?.props?.sessionId || activeSessionId();

// The preview and the mention rows follow the text without repainting the
// panel (the caret stays in the field).
function patch(root, post) {
  const p = root.querySelector("[data-cfp-editor-preview]");
  if (p) p.innerHTML = preview(post);
  const m = root.querySelector("[data-cfp-editor-mentions]");
  if (m) m.innerHTML = renderMentionList(post);
  const t = root.querySelector("[data-cfp-editor-text-issues]");
  if (t) t.innerHTML = textMessages(post);
  root.querySelector("[data-cfp-editor-text-box]")?.classList.toggle("invalid", issuesOf(post).textBlocks);
}

// The text reaches the store once the typing pauses, not on every keystroke:
// each store write repaints the whole thread (session.js). The pending write
// holds its own ids, so closing the panel mid-word loses nothing.
// ponytail: one pending write, enough while a single editor is open.
let pending = null;
let timer = 0;
function flush() {
  clearTimeout(timer);
  if (!pending) return;
  const { sid, postId, value } = pending;
  pending = null;
  // `editedOn`: the version a hand edit changed; its scores stay (prod), and say so.
  const post = findPost(sid, postId);
  updatePostContent(sid, postId, { ...parse(value), revision: null, editedOn: post ? versionOf(post) : null });
}

function save(sid, post, partial) {
  flush();
  // A hand edit: the marks of Archie's last rewrite would no longer be true.
  updatePostContent(sid, post.id, { ...partial, revision: null });
  renderPanel();
}

document.addEventListener("input", (event) => {
  const root = editorOf(event.target);
  if (!root) return;
  const sid = sidOf();
  const post = findPost(sid, root.dataset.cfpEditor);
  if (!post) return;
  if (event.target.matches("[data-cfp-editor-text]")) {
    // The preview follows every keystroke; the store (and the card) on a pause.
    pending = { sid, postId: post.id, value: event.target.value };
    clearTimeout(timer);
    timer = setTimeout(flush, 250);
    patch(root, { ...post, ...parse(event.target.value) });
    return;
  }
  const field = event.target.closest("[data-cfp-editor-mention]");
  if (field?.dataset.cfpEditorMention === "search") showResults(root, post, field.value);
});

function showResults(root, post, query) {
  const box = root.querySelector("[data-cfp-editor-results]");
  const found = searchMentions(post.network, query).slice(0, 6);
  const label = networkLabel(normalizeNetwork(post.network));
  box.hidden = query.trim().replace(/^@/, "").length < 2;
  box.innerHTML = found.length
    ? found
        .map(
          (
            a,
          ) => `<button type="button" role="option" class="ap-action-dropdown-item" data-cfp-editor-pick="${escapeAttr(a.id)}">
            <div class="ap-action-dropdown-item-text">
              <div class="ap-action-dropdown-item-label-container"><span class="ap-action-dropdown-item-label">${escapeText(a.name)}</span></div>
              <span class="ap-action-dropdown-item-description">${escapeText(mentionCaption(a))}</span>
            </div>
          </button>`,
        )
        .join("")
    : `<p class="cfp-editor__hint cfp-editor__results-empty">No ${escapeText(label)} account matches.</p>`;
}

function addTyped(root, sid, post) {
  const input = root.querySelector('[data-cfp-editor-mention="typed"]');
  const handle = input.value.trim().replace(/^@/, "");
  const note = root.querySelector("[data-cfp-editor-mention-note]");
  if (!HANDLE_RE.test(handle)) {
    note.hidden = false;
    note.textContent = "Use letters, numbers, periods and underscores, up to 30 characters.";
    input.focus();
    return;
  }
  input.blur();
  mention(sid, post, typedAccount(post.network, handle, nameForHandle(handle)));
}

function mention(sid, post, account) {
  const next = applyMention(post, account);
  if (next) save(sid, post, next);
  else renderPanel();
}

document.addEventListener("focusout", (event) => {
  if (event.target.matches?.("[data-cfp-editor-text]")) flush();
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || !event.target.matches?.('[data-cfp-editor-mention="typed"]')) return;
  const root = editorOf(event.target);
  const sid = sidOf();
  const post = root && findPost(sid, root.dataset.cfpEditor);
  if (!post) return;
  event.preventDefault();
  flush();
  addTyped(root, sid, findPost(sid, post.id));
});

// Esc in an editor opened from Outputs goes back there, as its Close does
// (captured before the panel's own Esc, which closes it).
document.addEventListener(
  "keydown",
  (event) => {
    if (event.key !== "Escape" || isOverlayEscape(event) || !getPanelView()?.props?.back) return;
    if (getPanelView().name !== "editor") return;
    event.stopPropagation();
    closePostEditor();
  },
  true,
);

document.addEventListener("click", (event) => {
  const root = editorOf(event.target);
  if (!root) return;
  if (event.target.closest("[data-cfp-editor-close]")) return closePostEditor();
  const sid = sidOf();
  flush(); // a mention or a copy reads the text as typed
  const post = findPost(sid, root.dataset.cfpEditor);
  if (!post) return;

  const pick = event.target.closest("[data-cfp-editor-pick]");
  if (pick) {
    const account = searchMentions(post.network, root.querySelector("[data-cfp-editor-mention]").value).find(
      (a) => a.id === pick.dataset.cfpEditorPick,
    );
    if (account) mention(sid, post, account);
    return;
  }
  if (event.target.closest("[data-cfp-editor-mention-add]")) {
    addTyped(root, sid, post);
    return;
  }
  const unmention = event.target.closest("[data-cfp-editor-unmention]");
  if (unmention) {
    const next = removeMention(post, unmention.dataset.cfpEditorUnmention);
    if (next) save(sid, post, { text: next.text, mentions: next.mentions });
    return;
  }
  const peek = event.target.closest("[data-cfp-editor-peek]");
  if (peek) {
    const at = peek.dataset.cfpEditorPeek;
    openPanelView("editor", { ...getPanelView().props, peek: at === "" ? null : Number(at) });
    return;
  }
  const tool = event.target.closest("[data-cfp-editor-tool]");
  if (tool) {
    const props = getPanelView().props;
    openPanelView("editor", {
      ...props,
      tool: props.tool === tool.dataset.cfpEditorTool ? null : tool.dataset.cfpEditorTool,
    });
    return;
  }
  if (event.target.closest("[data-cfp-editor-scores]")) {
    const props = getPanelView().props;
    openPanelView("editor", { ...props, scores: !props.scores });
    return;
  }
  const mode = event.target.closest("[data-cfp-editor-mode]");
  if (mode) {
    openPanelView("editor", { ...getPanelView().props, mode: mode.dataset.cfpEditorMode, peek: null });
    return;
  }
});
