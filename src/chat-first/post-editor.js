// FS chatFirstPosts — the editor on the right (session P3b, FEATURES §23
// « L'édition »). The exception to editing in the thread, opened by a card's
// « Preview »:
//
//   openPostEditor(sessionId, postId)   opens the side panel on one draft
//   closePostEditor()                   closes it (back to nothing open)
//
// It is the panel's hosted view « editor » (right-panel.js registerPanelView):
// the panel is the shell's grid column, its width, resize and Esc are the
// panel's. It edits the same draft as the card in the thread (posts-store), so
// an edit here shows there through the store's subscribers, never through the
// thread's DOM.
//
// What it holds, top to bottom (the place where a post is edited, Matt
// 2026-12-15): the text and its versions, then
//   - the faithful preview: post-card.js renderPostCard, which lays the network
//     out with renderNetworkLayout and carries its header, footer, media and
//     validatePost's infoboxes (those helpers are private to post-card). The
//     app's tooling around the card is hidden by chat-first-editor.css. Its
//     image controls (Generate an image, Image Studio, Add / Replace, Remove)
//     are the drafts panel's `data-post-*`, which the panel's own click
//     listener already routes (drafts-view handleDraftsClick): not wired twice.
//   - (the text, above: a hand edit, saved to the store on a typing pause with
//     no version, a version is what Archie or a typed ask makes, model.js; the
//     preview is patched in place, the panel isn't repainted under the caret.
//     « v2 · See v1 » reads an earlier version, read-only.)
//   - the mentions (mentions.js): searched on LinkedIn, Facebook and X, typed on
//     Instagram and TikTok, none on YouTube.
//   - « Also post to »: a copy of the draft for another network the chat can
//     write for, as a new drafts turn in the thread (so it gets its card).
// A scheduled draft is read-only here: the stock holds its snapshot.

import { html, raw, escapeText, escapeAttr } from "../utils.js?v=3390";
import {
  getPosts,
  addPostDraft,
  attachImageToDraft,
  attachCarouselToDraft,
  updatePostContent,
} from "../posts-store.js?v=3390";
import {
  networkLabel,
  networkIcon,
  networkMeta,
  normalizeNetwork,
  draftDestinations,
  renderAvatar,
} from "../social-profiles.js?v=3390";
import { renderPostCard } from "../components/post-card.js?v=3390";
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
} from "../mentions.js?v=3390";
import { postDraftResult, getThread } from "../assistant.js?v=3390";
import { requireConnectedProfiles } from "../connect-profiles-flow.js?v=3390";
import {
  registerPanelView,
  openPanelView,
  getPanelView,
  closePanel,
  renderPanel,
  activeSessionId,
} from "../components/right-panel.js?v=3390";
import { versionOf, publishingOf, formatDayTime } from "./model.js?v=3390";
import { isFlagOn } from "../feature-flags.js?v=3390";

const findPost = (sid, postId) => getPosts(sid).find((p) => p.id === postId) || null;
const firstLine = (post) => (post.text?.[0] || "").trim();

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

// The networks a copy can go to: the chat's destinations, minus the ones that
// already hold this text (this draft and its earlier copies). YouTube takes a
// video only, so not without one.
function copyTargets(sid, post) {
  const taken = new Set(
    getPosts(sid)
      .filter((p) => firstLine(p) === firstLine(post))
      .map((p) => normalizeNetwork(p.network)),
  );
  return [...new Set(draftDestinations().map((d) => normalizeNetwork(d.platform)))].filter(
    (n) => networkMeta(n) && !taken.has(n) && (networkMeta(n).requiresMedia !== "video" || post.clipRef),
  );
}

function renderAlsoPostTo(sid, post) {
  const targets = copyTargets(sid, post);
  if (!targets.length) return "";
  return html`<section class="cfp-editor__section" aria-labelledby="cfpEditorCopy">
    <h3 class="cfp-editor__label" id="cfpEditorCopy">Also post to</h3>
    <p class="cfp-editor__hint">I'll add a copy of this post to the chat, as a new draft.</p>
    <div class="cfp-editor__copies">
      ${targets.map(
        (n) =>
          html`<button type="button" class="ap-button stroked grey" data-cfp-editor-copy="${n}">
            <i class="${networkIcon(n)}" aria-hidden="true"></i><span>${networkLabel(n)}</span>
          </button>`,
      )}
    </div>
  </section>`;
}

const dayLabel = formatDayTime;

// The date the stock holds (the draft's own label is a seed's shorthand).
function renderLocked(post) {
  const left = publishingOf(post.id);
  const at = left?.when ?? post.scheduledFor;
  const when = at ? dayLabel(at) : post.scheduledForLabel || "";
  const where =
    post.status === "scheduled" || left?.status === "scheduled"
      ? `Scheduled${when ? ` for ${escapeText(when)}` : ""}. It goes out as it is, so you can't edit it here.`
      : left?.status === "published"
        ? "Published. You can't edit it here."
        : left?.status === "unapproved"
          ? "In review in Publishing. The reviewer sees it as it was sent, so you can't edit it here."
          : "Saved as a draft in Publishing. Edit it there, or Undo in this chat to bring it back.";
  return `<div class="ap-infobox info" role="status">
    <i class="ap-icon-info_fill" aria-hidden="true"></i>
    <div class="ap-infobox-content"><div class="ap-infobox-texts">
      <div class="ap-infobox-message">${where}</div>
    </div></div>
  </div>`;
}

registerPanelView("editor", {
  title: "Edit post",
  render({ sessionId, postId, peek = null }) {
    const post = findPost(sessionId, postId);
    if (!post) return "";
    const net = normalizeNetwork(post.network);
    // Locked once it left the chat: scheduled here, or sent to Publishing (the
    // stock holds its copy, an edit here would never reach it).
    const locked = post.status === "scheduled" || !!publishingOf(post.id);
    return html`<div class="cfp-editor${locked ? " is-locked" : ""}" data-cfp-editor="${post.id}">
      <header class="cfp-editor__head">
        <i class="${networkIcon(net)}" aria-hidden="true"></i>
        <h2 class="cfp-editor__title" tabindex="-1">${networkLabel(net)} post</h2>
        <button
          type="button"
          class="ap-icon-button transparent cfp-editor__close"
          data-rpanel-close
          aria-label="Close"
          title="Close"
        >
          <i class="ap-icon-close" aria-hidden="true"></i>
        </button>
      </header>
      ${raw(locked ? renderLocked(post) : "")} ${raw(locked ? "" : renderText(post, peek))}
      <div class="cfp-editor__preview" data-cfp-editor-preview>${raw(preview(post))}</div>
      ${raw(locked ? "" : renderMentions(post))} ${raw(renderAlsoPostTo(sessionId, post))}
    </div>`;
  },
});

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

// A scheduled draft has no text field: the preview above already reads it.
function renderText(post, peek) {
  const old = peek != null ? post.versions?.[peek] : null;
  if (old)
    return html`<section class="cfp-editor__section">
      <div class="cfp-editor__label-row">
        <span class="cfp-editor__label">Text</span>${raw(renderVersions(post, peek))}
      </div>
      <div class="cfp-editor__old">${raw(old.text.map((t) => `<p>${escapeText(t)}</p>`).join(""))}</div>
    </section>`;
  return html`<section class="cfp-editor__section">
    <div class="ap-form-field" data-cfp-editing>
      <div class="cfp-editor__label-row"><label for="cfpEditorText">Text</label>${raw(renderVersions(post, null))}</div>
      <div class="ap-textarea-field resizable">
        <textarea
          id="cfpEditorText"
          rows="8"
          data-cfp-editor-text="${post.id}"
          ${raw(post.isRegenerating ? "disabled" : "")}
        >
${serialize(post)}</textarea
        >
      </div>
    </div>
  </section>`;
}

export function openPostEditor(sessionId, postId) {
  openPanelView("editor", { sessionId, postId });
  // Focus goes where the editing happens (keyboard and screen-reader users).
  setTimeout(() => {
    const root = document.querySelector(`[data-cfp-editor="${CSS.escape(postId)}"]`);
    const target = root?.querySelector("#cfpEditorText:not([disabled])") || root?.querySelector(".cfp-editor__title");
    target?.focus({ preventScroll: true });
  }, 0);
}

export function closePostEditor() {
  if (getPanelView()?.name === "editor") closePanel();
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
  updatePostContent(sid, postId, { ...parse(value), revision: null });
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

document.addEventListener("click", (event) => {
  const root = editorOf(event.target);
  if (!root) return;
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
    openPanelView("editor", { sessionId: sid, postId: post.id, peek: at === "" ? null : Number(at) });
    return;
  }
  const copy = event.target.closest("[data-cfp-editor-copy]");
  if (copy) copyTo(sid, post, copy.dataset.cfpEditorCopy);
});

// « Also post to »: the same words and media for another network, as a drafts
// turn of its own (a draft outside one gets no card). The mentions stay behind:
// their text is the source network's (ponytail: plain text on the copy; adapt
// them per network when a copy needs it).
function copyTo(sid, post, network) {
  requireConnectedProfiles(sid, {
    onReady: () => {
      const turn = getThread(sid).find((m) => m.variant === "draft" && m.drafts?.some((d) => d.id === post.id));
      const copy = addPostDraft(sid, {
        network,
        text: [...post.text],
        hashtags: [...(post.hashtags || [])],
        clipRef: post.clipRef,
        format: post.format,
        language: post.language,
      });
      if (post.cta) updatePostContent(sid, copy.id, { cta: post.cta });
      if (post.carousel?.length > 1) attachCarouselToDraft(sid, copy.id, post.carousel);
      else if (post.imageUrl) attachImageToDraft(sid, copy.id, post.imageUrl);
      postDraftResult(sid, { ideaTitle: turn?.ideaTitle, drafts: [copy] });
    },
  });
}
