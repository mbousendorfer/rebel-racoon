// APub (flag aPub) — Drafts (/drafts). Owned by P3b. FEATURES §22 › Drafts.
//
// Transcribed from prod (content/publishing/frontend/libs/publishing/drafts/
// ui-smart: drafts.component + drafts-filter-bar). The filter bar (Creator,
// Labels, Filters holding Profile and Post type, Reset filters, the search,
// Create draft as a split button with Create category… and Bulk import from
// CSV); the actions bar (select all, the count, the bulk icon buttons); one
// group per category (its header: the toggle, the name, the counter, New draft,
// a menu) and its drafts as rows (the thumbnail, the text, the post type, the
// creation date, the profile, the labels, a menu); a search shows one group of
// results with a Category column, as prod does.
// A draft is a post of schedule-store with status "draft"; a category lives in
// state/collections.js. Opening a draft is the Calendar's post panel
// (`?post=<id>`, P3a); a draft written in a chat links back to its chat.
// Filters, selection and folded categories are this page's state, in memory.

import { html, raw, fold, plural, formatDayLabel, newId } from "../../../utils.js?v=3362";
import {
  getPosts,
  getPost,
  addToQueue,
  updatePost,
  setLabels,
  duplicatePost,
  deletePosts,
} from "../../../schedule-store.js?v=3362";
import { list, add, update, remove } from "../state/collections.js?v=3362";
import { agentOf } from "../agents/catalog.js?v=3362";
import { memberName } from "../../../org.js?v=3362";
import {
  NETWORK_LABEL,
  getAccountById,
  profileForNetwork,
  normalizeNetwork,
  renderAvatar,
} from "../../../social-profiles.js?v=3362";
import { setHashQuery } from "../../../url-state.js?v=3362";
import { open as confirm } from "../../../components/confirm-modal.js?v=3362";
import { open as askName } from "../../../components/rename-modal.js?v=3362";
import { dsSelect, bindSelectDismiss } from "../../../screens/clips/shared.js?v=3362";
import { openDialog, closeDialog } from "../assets/dialog.js?v=3362";

const NONE = "none"; // the "No category" group
const f = { q: "", profile: "", type: "", creator: "", label: "" };
const sel = new Set();
const folded = new Set();
let filtersOpen = false;
let root = null;
let ctx = null;
let unbindSelects = null;

// ── What a draft says about itself ──────────────────────────────────────────
// Prod's post types (publishing.post-types) and their symbol (post-type-symbol.pipe).
const TYPES = {
  text: ["Text", "ap-icon-small-caps"],
  photo: ["Image(s)", "ap-icon-image"],
  photoAndVideo: ["Multi media", "ap-icon-multiple-images"],
  video: ["Video", "ap-icon-video"],
  document: ["Document", "ap-icon-paper-clip"],
};
function postType(p) {
  const m = p.media || [];
  if (!m.length) return "text";
  if (m.some((x) => x.kind === "document")) return "document";
  const video = m.some((x) => x.kind === "video");
  const image = m.some((x) => x.kind === "image");
  return video && image ? "photoAndVideo" : video ? "video" : "photo";
}
function typeIcon(p, t) {
  if (t === "photo" && p.media.length > 1) return "ap-icon-multiple-images";
  if (t === "video" && p.format === "reel") return "ap-icon-meta-reel";
  return TYPES[t][1];
}
const createdAt = (p) => (p.history || []).find((h) => h.kind === "created")?.at ?? p.history?.[0]?.at;
const who = (id) => (id && (agentOf(id)?.name || memberName(id))) || "Unknown";
const profileName = (p) => getAccountById(p.profileId)?.handle || NETWORK_LABEL[p.network] || "No profile yet";
const catKey = (p, cats) => (cats.some((c) => c.id === p.categoryId) ? p.categoryId : NONE);

function matches(p) {
  return (
    (!f.q || fold(p.text).includes(fold(f.q))) &&
    (!f.profile || p.profileId === f.profile) &&
    (!f.type || postType(p) === f.type) &&
    (!f.creator || p.createdBy === f.creator) &&
    (!f.label || (p.labels || []).includes(f.label))
  );
}
const filtering = () => Object.values(f).some(Boolean);
const moreFilters = () => [f.profile, f.type].filter(Boolean).length;

// ── Pieces ──────────────────────────────────────────────────────────────────
const menuList = (items, cls = "") =>
  html`<div class="ap-action-dropdown apub-menu__list ${cls}" role="menu" hidden>
    ${items.map(
      ([act, text, icon]) =>
        html`<button type="button" role="menuitem" class="ap-action-dropdown-item" data-apub-drafts-act="${act}">
          ${icon ? raw(`<i class="${icon}" aria-hidden="true"></i>`) : ""}
          <span class="ap-action-dropdown-item-text"
            ><span class="ap-action-dropdown-item-label-container"
              ><span class="ap-action-dropdown-item-label">${text}</span></span
            ></span
          >
        </button>`,
    )}
  </div>`;

const menu = (id, label, items) =>
  html`<span class="apub-menu">
    <button
      type="button"
      class="ap-icon-button transparent grey"
      data-apub-drafts-menu="${id}"
      aria-label="${label}"
      aria-haspopup="menu"
      aria-expanded="false"
    >
      <i class="ap-icon-more" aria-hidden="true"></i>
    </button>
    ${raw(menuList(items))}
  </span>`;

const box = (attr, on, label, cls = "") =>
  raw(
    html`<label class="ap-checkbox-container ${cls}"
      ><input type="checkbox" ${raw(attr)} ${raw(on ? "checked" : "")} aria-label="${label}" /><i></i
    ></label>`,
  );

function origin(p) {
  if (p.origin?.kind === "chat")
    return html`<a class="apub-drafts__origin" href="#/session/${p.origin.sessionId}" data-apub-drafts-chat
      ><i class="ap-icon-single-chat-bubble" aria-hidden="true"></i>Written in a chat · Open the chat</a
    >`;
  if (p.origin?.kind === "clips")
    return html`<a class="apub-drafts__origin" href="#/clips/${p.origin.videoId}"
      ><i class="ap-icon-video" aria-hidden="true"></i>Written in Clips · Open the video</a
    >`;
  if (p.origin?.kind === "agent") return html`<span class="apub-drafts__origin">From ${who(p.origin.agent)}</span>`;
  return "";
}

// Prod's ap-media-thumbnail (44px, cover). A media with no picture shows its type's glyph on
// grey-05; a draft with no media, the empty tile (the Post type column already says Text).
function thumb(p, t) {
  const m = (p.media || []).find((x) => x.src);
  if (m) return html`<span class="apub-drafts__thumb" aria-hidden="true"><img src="${m.src}" alt="" /></span>`;
  return html`<span class="apub-drafts__thumb is-empty" aria-hidden="true"
    >${p.media?.length ? raw(`<i class="${typeIcon(p, t)}"></i>`) : ""}</span
  >`;
}

function row(p, cats, search) {
  const t = postType(p);
  const d = createdAt(p);
  const acc = getAccountById(p.profileId);
  const name = profileName(p);
  const text = p.text?.trim();
  const open = new URLSearchParams(ctx?.query).get("post") === p.id;
  return html`<div
    class="apub-drafts__row${sel.has(p.id) ? " is-picked" : ""}${open ? " is-open" : ""}"
    data-apub-drafts-open="${p.id}"
  >
    <div class="apub-drafts__pick">
      ${box(`data-apub-drafts-pick="${p.id}"`, sel.has(p.id), `Select draft: ${text || "No text"}`)}
    </div>
    <div class="apub-drafts__card">
      <button
        type="button"
        class="apub-drafts__open"
        aria-label="Open draft: ${text || "No text"}"
        ${raw(open ? 'aria-current="true"' : "")}
      ></button>
      <div class="apub-drafts__cell apub-drafts__content">
        ${raw(thumb(p, t))}
        <span class="apub-drafts__msg">
          ${text
            ? raw(html`<span class="apub-drafts__text">${text}</span>`)
            : raw(`<span class="apub-drafts__none">No text</span>`)}
          ${raw(origin(p))}
        </span>
      </div>
      ${search
        ? raw(
            html`<div class="apub-drafts__cell">
              <span class="apub-drafts__cat-name"
                >${cats.find((c) => c.id === p.categoryId)?.name || "No category"}</span
              >
            </div>`,
          )
        : ""}
      <div class="apub-drafts__cell is-center">
        <span class="apub-drafts__type" data-tooltip="${TYPES[t][0]}"
          ><i class="${typeIcon(p, t)}" aria-hidden="true"></i><span class="apub-sr">${TYPES[t][0]}</span></span
        >
      </div>
      <div class="apub-drafts__cell is-center apub-drafts__date">
        <span class="apub-sr">Created</span>${d ? formatDayLabel(d) : "–"}
      </div>
      <div class="apub-drafts__cell">
        ${p.network
          ? raw(
              html`<span class="apub-drafts__avatar" data-tooltip="${name}"
                >${raw(renderAvatar({ photo: acc?.photo, initials: acc?.initials, network: p.network, size: 24 }))}<span
                  class="apub-sr"
                  >${name}</span
                ></span
              >`,
            )
          : raw(`<span class="apub-drafts__none">No profile yet</span>`)}
      </div>
      <div class="apub-drafts__cell apub-drafts__labels">
        ${(p.labels || []).map((l) => html`<span class="ap-tag grey">${l}</span>`)}
      </div>
      <div class="apub-drafts__cell apub-drafts__menu">
        ${raw(
          menu(`row:${p.id}`, `Action menu for draft ${text || "No text"}`, [
            [`duplicate:${p.id}`, "Duplicate", "ap-icon-copy"],
            [`move:${p.id}`, "Move to…", "ap-icon-folder--arrow-left"],
            [`delete:${p.id}`, "Delete…", "ap-icon-trash"],
          ]),
        )}
      </div>
    </div>
  </div>`;
}

function grid(drafts, cats, search) {
  return html`<div class="apub-drafts__grid${search ? " is-search" : ""}">
    <div class="apub-drafts__head-row" aria-hidden="true">
      <span></span><span>Content</span>${search ? raw("<span>Category</span>") : ""}<span>Post type</span
      ><span>Creation date</span><span>Networks</span><span>Labels</span><span></span>
    </div>
    ${drafts.map((p) => row(p, cats, search))}
  </div>`;
}

// One category: prod's expansion panel. « No category » has no toggle and stays open;
// the search's one group has neither counter nor menu.
function group(key, name, drafts, cats, kind = "own") {
  const closed = kind === "own" && folded.has(key);
  const picked = drafts.length && drafts.some((p) => sel.has(p.id));
  return html`<section class="apub-drafts__group is-${kind}${closed ? " is-closed" : ""}">
    <div class="apub-drafts__group-head">
      ${kind === "own"
        ? raw(
            html`<button
              type="button"
              class="ap-icon-button transparent grey apub-drafts__toggle"
              data-apub-drafts-fold="${key}"
              aria-expanded="${closed ? "false" : "true"}"
              aria-label="Toggle open draft category ${name}"
            >
              <i class="ap-icon-chevron-down" aria-hidden="true"></i>
            </button>`,
          )
        : ""}
      <h2 class="apub-drafts__group-title">${name}</h2>
      ${kind === "search"
        ? ""
        : raw(
            html`<span class="ap-counter normal ${kind === "own" ? "blue" : "grey"}"
                >${String(drafts.length)}<span class="apub-sr"> ${drafts.length === 1 ? "draft" : "drafts"}</span></span
              >
              <button type="button" class="ap-link standalone apub-drafts__new" data-apub-drafts-act="new:${key}">
                <i class="ap-icon-plus" aria-hidden="true"></i>New draft
              </button>
              <span class="apub-drafts__spacer"></span>
              ${raw(
                menu(`cat:${key}`, `Action menu for category ${name}`, [
                  [`pickcat:${key}`, picked ? "Deselect all" : "Select all"],
                  ...(kind === "own"
                    ? [
                        [`rename:${key}`, "Edit category…", "ap-icon-pen"],
                        [`delcat:${key}`, "Delete category…", "ap-icon-trash"],
                      ]
                    : []),
                ]),
              )}`,
          )}
    </div>
    ${closed
      ? ""
      : raw(
          drafts.length
            ? grid(drafts, cats, kind === "search")
            : html`<p class="apub-drafts__empty-group">No drafts in this category</p>`,
        )}
  </section>`;
}

function filterBar(drafts) {
  const opts = {
    profile: [...new Set(drafts.map((p) => p.profileId).filter(Boolean))].map((id) => [
      id,
      profileName(drafts.find((p) => p.profileId === id)),
    ]),
    type: [...new Set(drafts.map(postType))].map((t) => [t, TYPES[t][0]]),
    creator: [...new Set(drafts.map((p) => p.createdBy).filter(Boolean))].map((id) => [id, who(id)]),
    label: [...new Set(drafts.flatMap((p) => p.labels || []))].sort().map((l) => [l, l]),
  };
  const sel = (k, label, all) =>
    dsSelect({
      label,
      valueHtml: html`${opts[k].find(([id]) => id === f[k])?.[1] || all}`,
      options: [{ id: `${k}:`, label: all }, ...opts[k].map(([id, l]) => ({ id: `${k}:${id}`, label: l }))],
      attr: "data-apub-drafts-filter",
      current: `${k}:${f[k]}`,
    });
  const n = moreFilters();
  return html`<div class="apub-drafts__filterbar">
    <div class="apub-drafts__bar">
      <div class="ap-input-group apub-drafts__search">
        <i class="ap-icon-search" aria-hidden="true"></i>
        <input
          type="search"
          placeholder="Search drafts"
          value="${f.q}"
          data-apub-drafts-search
          aria-label="Search drafts"
        />
      </div>
      <div class="apub-drafts__filters">
        ${raw(sel("creator", "Creator", "Select"))} ${raw(sel("label", "Labels", "Select"))}
        <button
          type="button"
          class="ap-button stroked grey transparent"
          aria-expanded="${String(filtersOpen)}"
          data-apub-drafts-act="filters"
        >
          <i class="ap-icon-filter" aria-hidden="true"></i>${n
            ? raw(`<span class="ap-counter normal blue">${n}</span>`)
            : ""}<span>Filters</span>
        </button>
        ${filtering()
          ? raw(
              html`<button type="button" class="ap-button ghost blue" data-apub-drafts-act="clear">
                <i class="ap-icon-reset" aria-hidden="true"></i><span>Reset filters</span>
              </button>`,
            )
          : ""}
      </div>
      ${raw(createButton())}
    </div>
    ${filtersOpen
      ? raw(
          html`<div class="apub-drafts__filterrow" role="group" aria-label="Filters">
            ${raw(sel("profile", "Profile", "Select"))} ${raw(sel("type", "Post types", "Select"))}
          </div>`,
        )
      : ""}
  </div>`;
}

// Prod's actions toolbar: select all the drafts shown, the count, then the bulk icon buttons.
function actionsBar(shown) {
  const n = sel.size;
  const bulk = (act, icon, label) =>
    html`<button type="button" class="ap-icon-button stroked" data-apub-drafts-act="${act}" data-tooltip="${label}">
      <i class="${icon}" aria-hidden="true"></i><span class="apub-sr">${label}</span>
    </button>`;
  return html`<div class="apub-drafts__actions" role="region" aria-label="Selected drafts">
    ${box(
      `data-apub-drafts-pickall="all"`,
      n > 0,
      "Select all loaded drafts",
      `apub-drafts__pickall${n && n < shown.length ? " indeterminate" : ""}`,
    )}
    <span class="apub-drafts__total" role="status"
      ><b>${String(n || shown.length)}</b> ${n
        ? n === 1
          ? "draft selected"
          : "drafts selected"
        : shown.length <= 1
          ? "draft"
          : "drafts"}</span
    >
    ${n
      ? raw(
          [
            bulk("bulklabel", "ap-icon-tag--plus", "Add labels to selected drafts"),
            bulk("bulkmove", "ap-icon-folder--arrow-left", "Move selected drafts"),
            bulk("bulkdelete", "ap-icon-trash", "Delete selected drafts"),
          ].join(""),
        )
      : ""}
  </div>`;
}

const createButton = () =>
  html`<span class="apub-menu apub-drafts__create">
    <span class="ap-split-button primary blue">
      <button type="button" data-apub-drafts-act="new:${NONE}">
        <i class="ap-icon-plus" aria-hidden="true"></i><span>Create draft</span>
      </button>
      <button
        type="button"
        data-apub-drafts-menu="create"
        aria-label="More ways to create"
        aria-haspopup="menu"
        aria-expanded="false"
      >
        <i class="ap-icon-chevron-down" aria-hidden="true"></i>
      </button>
    </span>
    ${raw(
      menuList(
        [
          ["newcat", "Create category…", "ap-icon-plus"],
          ["import", "Bulk import from CSV", "ap-icon-upload"],
        ],
        "is-right",
      ),
    )}
  </span>`;

// Prod's empty view: drafts-empty.svg, the title, the line, one action.
// Filtered to nothing: prod's « No results », said of the filters when there's no search.
const emptyView = (search) =>
  html`<div class="apub-drafts__emptyview">
    <img src="./assets/illustrations/drafts-empty.svg" alt="" width="345" height="175" />
    <div class="apub-drafts__emptymsg">
      <h2 class="ap-h1">${search ? "No results" : "No drafts yet"}</h2>
      <p class="ap-subtitle">
        ${!search
          ? "When you create a draft, it will show up here"
          : f.q
            ? "There are no drafts matching this search"
            : "There are no drafts matching these filters"}
      </p>
    </div>
    ${search
      ? raw(
          html`<button type="button" class="ap-button ghost blue" data-apub-drafts-act="clear">
            ${f.q ? "Clear search" : "Reset filters"}
          </button>`,
        )
      : raw(
          html`<button type="button" class="ap-button primary blue" data-apub-drafts-act="new:${NONE}">
            <i class="ap-icon-plus" aria-hidden="true"></i><span>Create draft</span>
          </button>`,
        )}
  </div>`;

export function render(target, c) {
  root = target;
  ctx = c;
  unbindSelects ||= bindSelectDismiss(document);
  const drafts = getPosts({ status: "draft" });
  const cats = list("categories");
  const shown = drafts.filter(matches);
  // A draft deleted elsewhere, or hidden by a filter, leaves the selection: a bulk action
  // only ever acts on drafts in view.
  for (const id of sel) if (!shown.some((p) => p.id === id)) sel.delete(id);

  let body;
  if (!drafts.length && !cats.length) body = emptyView(false);
  else if (filtering() && !shown.length) body = emptyView(true);
  else if (f.q) body = group("search", "Results of your search", shown, cats, "search");
  else {
    const groups = cats.map((c) => [c.id, c.name]);
    if (shown.some((p) => catKey(p, cats) === NONE)) groups.push([NONE, "No category"]);
    body = groups
      .map(([key, name]) => [key, name, shown.filter((p) => catKey(p, cats) === key)])
      // Filtering hides a category with nothing to show.
      .filter(([, , ds]) => ds.length || !filtering())
      .map(([key, name, ds]) => group(key, name, ds, cats, key === NONE ? "loose" : "own"))
      .join("");
  }
  const empty = !drafts.length && !cats.length;

  target.innerHTML = html`<div class="apub-drafts">
    ${raw(filterBar(drafts))} ${empty || (filtering() && !shown.length) ? "" : raw(actionsBar(shown))}
    <div class="apub-drafts__groups">${raw(body)}</div>
  </div>`;
  const all = target.querySelector(".apub-drafts__pickall.indeterminate input");
  if (all) all.indeterminate = true;
}

export function unmount() {
  unbindSelects?.();
  unbindSelects = null;
  closeDialog();
  root = null;
}

// A repaint replaces the page: the focused control gets its focus back, found by its data-* hook.
function repaint() {
  if (!root?.isConnected) return;
  const el = document.activeElement;
  const hook = root.contains(el) && [...el.attributes].find((a) => a.name.startsWith("data-apub-drafts-"));
  render(root, ctx);
  if (hook) root.querySelector(`[${hook.name}="${CSS.escape(hook.value)}"]`)?.focus();
}

// ── Gestures ────────────────────────────────────────────────────────────────
function openPost(id) {
  const q = new URLSearchParams(ctx.query);
  q.set("post", id);
  setHashQuery(ctx.path, q);
}

function newDraft(key) {
  const id = newId("post");
  const at = Date.now();
  addToQueue({
    id,
    status: "draft",
    when: null,
    text: "",
    network: null,
    profileId: null,
    categoryId: key === NONE ? null : key,
    createdBy: "u-me",
    history: [{ at, kind: "created", by: "u-me" }],
  });
  openPost(id);
}

function moveDialog(ids) {
  const cats = list("categories");
  const current = ids.length === 1 ? getPost(ids[0])?.categoryId || NONE : null;
  const opt = (id, name) =>
    html`<label class="apub-dialog__choice"
      ><span class="ap-radio-container"
        ><input type="radio" name="apubMoveTo" value="${id}" ${raw(id === current ? "checked" : "")} /></span
      ><span>${name}</span></label
    >`;
  openDialog({
    title: ids.length === 1 ? "Move draft to category" : `Move ${plural(ids.length, "draft")}`,
    confirmLabel: "Move",
    body: html`<fieldset class="apub-dialog__field">
      <legend class="apub-dialog__label">Category</legend>
      ${cats.map((c) => opt(c.id, c.name))} ${raw(opt(NONE, "No category"))}
    </fieldset>`,
    onConfirm(el) {
      const to = el.querySelector("input[name=apubMoveTo]:checked")?.value;
      if (!to) return false;
      sel.clear();
      for (const id of ids) updatePost(id, { categoryId: to === NONE ? null : to });
    },
  });
}

// Labels, shared with the Library: the ones already used, ticked to add, and a
// new one typed.
export function labelsDialog({ title, known, onSave }) {
  openDialog({
    title,
    confirmLabel: "Add labels",
    body: html`${known.length
        ? raw(
            html`<fieldset class="apub-dialog__field">
              <legend class="apub-dialog__label">Labels in use</legend>
              ${known.map(
                (l) =>
                  html`<label class="apub-dialog__choice"
                    ><span class="ap-checkbox-container"
                      ><input type="checkbox" value="${l}" data-apub-label /><i></i></span
                    ><span>${l}</span></label
                  >`,
              )}
            </fieldset>`,
          )
        : ""}
      <label class="apub-dialog__field">
        <span class="apub-dialog__label">New label</span>
        <span class="ap-input-group"><input type="text" placeholder="Label name" data-apub-label-new /></span>
      </label>`,
    onConfirm(el) {
      const picked = [...el.querySelectorAll("[data-apub-label]:checked")].map((x) => x.value);
      const typed = el.querySelector("[data-apub-label-new]").value.trim();
      const labels = [...picked, ...(typed ? [typed] : [])];
      if (!labels.length) return false;
      onSave(labels);
    },
  });
}

function bulkLabels(ids) {
  labelsDialog({
    title: `Add labels to ${plural(ids.length, "draft")}`,
    known: [...new Set(getPosts({ status: "draft" }).flatMap((p) => p.labels || []))].sort(),
    onSave(labels) {
      sel.clear();
      for (const id of ids) setLabels(id, [...new Set([...(getPost(id).labels || []), ...labels])]);
    },
  });
}

function deleteDrafts(ids) {
  confirm({
    title: ids.length === 1 ? "Delete this draft?" : `Delete ${plural(ids.length, "draft")}?`,
    body: `If you delete ${ids.length === 1 ? "this draft" : "these drafts"}, ${ids.length === 1 ? "it" : "they"} will no longer be accessible. This can't be undone.`,
    confirmLabel: "Delete",
    danger: true,
    onConfirm() {
      ids.forEach((id) => sel.delete(id));
      deletePosts(ids);
    },
  });
}

function deleteCategory(key) {
  const c = list("categories").find((x) => x.id === key);
  const inside = getPosts({ status: "draft", categoryId: key });
  confirm({
    title: `Delete the category "${c.name}"?`,
    body: inside.length
      ? `${inside.length === 1 ? "Its draft moves" : `Its ${inside.length} drafts move`} to No category. The category can't be brought back.`
      : "The category can't be brought back.",
    confirmLabel: "Delete category",
    danger: true,
    onConfirm() {
      for (const p of inside) updatePost(p.id, { categoryId: null });
      remove("categories", key);
    },
  });
}

const act = {
  new: newDraft,
  duplicate: (id) => duplicatePost(id),
  move: (id) => moveDialog([id]),
  delete: (id) => deleteDrafts([id]),
  rename(key) {
    const c = list("categories").find((x) => x.id === key);
    askName({
      title: `Edit category "${c.name}"`,
      initialName: c.name,
      placeholder: "Draft category name",
      onSubmit: (name) => update("categories", key, { name: name.trim() }),
    });
  },
  delcat: deleteCategory,
  newcat: () =>
    askName({
      title: "Create category",
      placeholder: "Draft category name",
      confirmLabel: "Create category",
      onSubmit: (name) => add("categories", { name: name.trim() }),
    }),
  import: () => importDialog(),
  clear() {
    Object.assign(f, { q: "", profile: "", type: "", creator: "", label: "" });
    repaint();
  },
  filters() {
    filtersOpen = !filtersOpen;
    repaint();
  },
  // A category's menu: select its drafts, or clear them when some are selected.
  pickcat(key) {
    const cats = list("categories");
    const ids = getPosts({ status: "draft" })
      .filter((p) => matches(p) && catKey(p, cats) === key)
      .map((p) => p.id);
    const some = ids.some((id) => sel.has(id));
    ids.forEach((id) => (some ? sel.delete(id) : sel.add(id)));
    repaint();
  },
  bulkmove: () => moveDialog([...sel]),
  bulklabel: () => bulkLabels([...sel]),
  bulkdelete: () => deleteDrafts([...sel]),
};

// A menu is its trigger and its list inside one .apub-menu (the split button's chevron included).
const triggerOf = (list) => list.closest(".apub-menu")?.querySelector("[data-apub-drafts-menu]");
function closeMenus(except) {
  root?.querySelectorAll(".apub-menu__list:not([hidden])").forEach((m) => {
    if (m === except) return;
    m.hidden = true;
    triggerOf(m)?.setAttribute("aria-expanded", "false");
    triggerOf(m)?.classList.remove("open");
  });
}

export function onClick(e, c) {
  if (c.surface !== "drafts" || !root) return;
  const t = e.target;
  const trigger = t.closest("[data-apub-drafts-menu]");
  if (trigger) {
    const list = trigger.closest(".apub-menu").querySelector(".apub-menu__list");
    closeMenus(list);
    list.hidden = !list.hidden;
    trigger.setAttribute("aria-expanded", String(!list.hidden));
    trigger.classList.toggle("open", !list.hidden);
    return;
  }
  closeMenus();
  const a = t.closest("[data-apub-drafts-act]");
  if (a) {
    const [name, arg] = a.dataset.apubDraftsAct.split(/:(.*)/s);
    return act[name]?.(arg);
  }
  const opt = t.closest("[data-apub-drafts-filter]");
  if (opt) {
    const [k, v] = opt.dataset.apubDraftsFilter.split(/:(.*)/s);
    f[k] = v;
    opt.closest("details")?.removeAttribute("open");
    return repaint();
  }
  const fold = t.closest("[data-apub-drafts-fold]");
  if (fold) {
    const k = fold.dataset.apubDraftsFold;
    folded.has(k) ? folded.delete(k) : folded.add(k);
    return repaint();
  }
  // A click on a row that isn't one of its controls opens the draft.
  const tr = t.closest("[data-apub-drafts-open]");
  if (tr && (t.closest(".apub-drafts__open") || !t.closest("a, button, input, label, .ap-checkbox-container")))
    openPost(tr.dataset.apubDraftsOpen);
}

export function onChange(e, c) {
  if (c.surface !== "drafts") return;
  const t = e.target;
  if (t.matches("[data-apub-drafts-pick]")) {
    t.checked ? sel.add(t.dataset.apubDraftsPick) : sel.delete(t.dataset.apubDraftsPick);
    return repaint();
  }
  // Prod's select all: ticked, every draft shown; unticked, the selection clears.
  if (t.matches("[data-apub-drafts-pickall]")) {
    if (t.checked)
      getPosts({ status: "draft" })
        .filter(matches)
        .forEach((p) => sel.add(p.id));
    else sel.clear();
    return repaint();
  }
}

// A menu: Escape closes it and gives the focus back to its trigger; the arrows, Home and
// End move through its items.
export function onKeydown(e, c) {
  if (c.surface !== "drafts" || !root) return;
  const list = e.target.closest?.(".apub-menu")?.querySelector(".apub-menu__list:not([hidden])");
  if (e.key === "Escape") {
    const trigger = list && triggerOf(list);
    closeMenus();
    return trigger?.focus();
  }
  if (!list || !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
  e.preventDefault();
  const items = [...list.querySelectorAll("[role=menuitem]")];
  const i = items.indexOf(e.target);
  const next = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key];
  items[(next + items.length) % items.length]?.focus();
}

export function onInput(e, c) {
  if (c.surface !== "drafts" || !e.target.matches("[data-apub-drafts-search]")) return;
  f.q = e.target.value;
  repaint();
  const input = root.querySelector("[data-apub-drafts-search]");
  input.focus();
  input.setSelectionRange(f.q.length, f.q.length);
}

// ── Bulk import from CSV ────────────────────────────────────────────────────
// A real parse of a real file, in memory: one draft per row. Columns by their
// header: text (or content / message), network, labels (separated by « ; »).
// A row whose network has no connected profile is shown and skipped, with why.
const EXAMPLE = `text,network,labels
"Three launches, one page each: what we kept.",linkedin,Evergreen
A launch is a promise with a date on it.,x,Evergreen;Launch
"Behind the desk tour, part three.",instagram,
Our first post on Mastodon,mastodon,`;

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') ((cell += '"'), i++);
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") (row.push(cell), (cell = ""));
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows.filter((r) => r.some((x) => x.trim()));
}

function toDrafts(text) {
  const [head = [], ...rows] = parseCsv(text);
  const col = (...names) => head.findIndex((h) => names.includes(h.trim().toLowerCase()));
  const [ti, ni, li] = [col("text", "content", "message"), col("network", "profile"), col("labels", "label")];
  if (ti < 0) return { error: 'The first row must name a "text" column.' };
  return {
    rows: rows.map((r) => {
      const net = normalizeNetwork((r[ni] || "").trim());
      const profile = net && profileForNetwork(net);
      return {
        text: (r[ti] || "").trim(),
        network: net || (r[ni] || "").trim(),
        profile,
        labels: (r[li] || "")
          .split(";")
          .map((x) => x.trim())
          .filter(Boolean),
        skip: !profile
          ? `no ${NETWORK_LABEL[net] || r[ni] || "such"} profile connected`
          : !r[ti]?.trim()
            ? "no text"
            : "",
      };
    }),
  };
}

function importDialog() {
  let parsed = null;
  const cats = list("categories");
  const preview = () => {
    if (!parsed) return html`<p class="apub-dialog__hint">Nothing loaded yet.</p>`;
    if (parsed.error)
      return html`<div class="ap-infobox error" role="alert">
        <i class="ap-icon-warning_fill" aria-hidden="true"></i>
        <div class="ap-infobox-content">
          <div class="ap-infobox-texts"><span class="ap-infobox-message">${parsed.error}</span></div>
        </div>
      </div>`;
    const ok = parsed.rows.filter((r) => !r.skip).length;
    return html`<p class="apub-dialog__hint">
        ${plural(ok, "draft")} to import${parsed.rows.length > ok ? `, ${parsed.rows.length - ok} skipped` : ""}
      </p>
      <table class="ap-table outer-border header-background apub-dialog__table">
        <thead>
          <tr>
            <th scope="col">Text</th>
            <th scope="col">Profile</th>
            <th scope="col">Labels</th>
            <th scope="col">Import</th>
          </tr>
        </thead>
        <tbody>
          ${parsed.rows.map(
            (r) =>
              html`<tr>
                <td>${r.text || "–"}</td>
                <td>${r.profile ? r.profile.handle || NETWORK_LABEL[r.profile.platform] : r.network || "–"}</td>
                <td>${r.labels.join(", ") || "–"}</td>
                <td>${r.skip ? `Skipped: ${r.skip}` : "Yes"}</td>
              </tr>`,
          )}
        </tbody>
      </table>`;
  };
  const load = (el, text) => {
    parsed = toDrafts(text);
    el.querySelector("[data-apub-csv-preview]").innerHTML = preview();
  };
  openDialog({
    title: "Bulk import from CSV",
    confirmLabel: "Import drafts",
    wide: true,
    body: html`<p class="apub-dialog__hint">
        One draft per row. Columns: text, network, labels (separated by ";"). Nothing is sent anywhere: the file is read
        in your browser.
      </p>
      <div class="apub-dialog__row">
        <button type="button" class="ap-button stroked grey" data-apub-csv-pick>
          <i class="ap-icon-upload" aria-hidden="true"></i><span>Choose a CSV file</span>
        </button>
        <input type="file" accept=".csv,text/csv" data-apub-csv-file hidden />
        <button type="button" class="ap-button ghost blue" data-apub-csv-example>Use an example file</button>
      </div>
      <label class="apub-dialog__field">
        <span class="apub-dialog__label">Category</span>
        <select class="ap-native-select" data-apub-csv-cat>
          ${cats.map((c) => html`<option value="${c.id}">${c.name}</option>`)}
          <option value="">No category</option>
        </select>
      </label>
      <div data-apub-csv-preview>${raw(preview())}</div>`,
    onMount(el) {
      el.addEventListener("click", (e) => {
        if (e.target.closest("[data-apub-csv-example]")) load(el, EXAMPLE);
        if (e.target.closest("[data-apub-csv-pick]")) el.querySelector("[data-apub-csv-file]").click();
      });
      el.addEventListener("change", async (e) => {
        const file = e.target.matches("[data-apub-csv-file]") && e.target.files[0];
        if (file) load(el, await file.text());
      });
    },
    onConfirm(el) {
      const ok = parsed?.rows?.filter((r) => !r.skip) || [];
      if (!ok.length) return false;
      const categoryId = el.querySelector("[data-apub-csv-cat]").value || null;
      const at = Date.now();
      addToQueue(
        ok.map((r) => ({
          id: newId("post"),
          status: "draft",
          when: null,
          text: r.text,
          network: r.profile.platform,
          profileId: r.profile.id,
          labels: r.labels,
          categoryId,
          createdBy: "u-me",
          history: [{ at, kind: "created", by: "u-me", note: "Bulk import from CSV" }],
        })),
      );
    },
  });
}
