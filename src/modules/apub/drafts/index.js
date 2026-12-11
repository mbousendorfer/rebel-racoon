// APub (flag aPub) — Drafts (/drafts). Owned by P3b. FEATURES §22 › Drafts.
//
// The categories (accordions, each with its count, New draft and a menu), the
// drafts table (Content · Post type · Creation date · Networks · Labels; Category
// only while searching, as in prod: the group already says it), the filters (search, Profile, Post type, Creator, Labels), the bulk
// bar (Move, Add labels, Delete) and the row menu (Duplicate, Move to…,
// Delete…), Create draft with Create category and Bulk import from CSV.
// A draft is a post of schedule-store with status "draft"; a category lives in
// state/collections.js. Opening a draft is the Calendar's post panel
// (`?post=<id>`, P3a); a draft written in a chat links back to its chat.
// Filters, selection and folded categories are this page's state, in memory.

import { html, raw, fold, plural, formatDayLabel, newId } from "../../../utils.js?v=3303";
import {
  getPosts,
  getPost,
  addToQueue,
  updatePost,
  setLabels,
  duplicatePost,
  deletePosts,
} from "../../../schedule-store.js?v=3303";
import { list, add, update, remove } from "../state/collections.js?v=3303";
import { agentOf } from "../agents/catalog.js?v=3303";
import { memberName } from "../../../org.js?v=3303";
import {
  NETWORK_LABEL,
  getAccountById,
  profileForNetwork,
  normalizeNetwork,
  renderProfileTag,
} from "../../../social-profiles.js?v=3303";
import { setHashQuery } from "../../../url-state.js?v=3303";
import { renderEmptyState } from "../../../components/empty-state.js?v=3303";
import { open as confirm } from "../../../components/confirm-modal.js?v=3303";
import { open as askName } from "../../../components/rename-modal.js?v=3303";
import { dsSelect, bindSelectDismiss } from "../../../screens/clips/shared.js?v=3303";
import { openDialog, closeDialog } from "../assets/dialog.js?v=3303";

const NONE = "none"; // the "No category" group
const FILTERS = { profile: "Profile", type: "Post type", creator: "Creator", label: "Labels" };
const f = { q: "", profile: "", type: "", creator: "", label: "" };
const sel = new Set();
const folded = new Set();
let root = null;
let ctx = null;
let unbindSelects = null;

// ── What a draft says about itself ──────────────────────────────────────────
function postType(p) {
  if (p.format === "story") return "Story";
  if (p.format === "reel") return "Reel";
  const m = p.media || [];
  if (!m.length) return "Text";
  if (m.some((x) => x.kind === "video")) return "Video";
  if (m.some((x) => x.kind === "document")) return "Document";
  return m.length > 1 ? "Images" : "Image";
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

// ── Pieces ──────────────────────────────────────────────────────────────────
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
    <div class="ap-action-dropdown apub-menu__list" role="menu" hidden>
      ${items.map(
        ([act, text, icon]) =>
          html`<button type="button" role="menuitem" class="ap-action-dropdown-item" data-apub-drafts-act="${act}">
            <i class="${icon}" aria-hidden="true"></i>
            <span class="ap-action-dropdown-item-text"
              ><span class="ap-action-dropdown-item-label-container"
                ><span class="ap-action-dropdown-item-label">${text}</span></span
              ></span
            >
          </button>`,
      )}
    </div>
  </span>`;

const box = (attr, on, label) =>
  raw(
    html`<label class="ap-checkbox-container"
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

function row(p, cats) {
  const cat = cats.find((c) => c.id === p.categoryId);
  const d = createdAt(p);
  return html`<tr data-apub-drafts-open="${p.id}" class="${sel.has(p.id) ? "is-picked" : ""}">
    <td class="apub-drafts__pick">${box(`data-apub-drafts-pick="${p.id}"`, sel.has(p.id), "Select draft")}</td>
    <td class="apub-drafts__content">
      <span class="apub-drafts__text">${p.text?.trim() || "No text"}</span>
      ${raw(origin(p))}
    </td>
    ${f.q ? raw(html`<td>${cat?.name || "No category"}</td>`) : ""}
    <td>${postType(p)}</td>
    <td class="apub-drafts__num">${d ? formatDayLabel(d) : "–"}</td>
    <td>
      ${p.network ? raw(renderProfileTag(getAccountById(p.profileId), { network: p.network })) : "No profile yet"}
    </td>
    <td>${(p.labels || []).map((l) => html`<span class="ap-tag grey">${l}</span>`)}</td>
    <td class="apub-drafts__menu">
      ${raw(
        menu(`row:${p.id}`, "Actions for this draft", [
          [`duplicate:${p.id}`, "Duplicate", "ap-icon-copy"],
          [`move:${p.id}`, "Move to…", "ap-icon-move"],
          [`delete:${p.id}`, "Delete…", "ap-icon-trash"],
        ]),
      )}
    </td>
  </tr>`;
}

function table(drafts, cats, key) {
  if (!drafts.length)
    return html`<p class="apub-drafts__none">${filtering() ? "No results" : "No drafts in this category"}</p>`;
  const all = drafts.every((p) => sel.has(p.id));
  return html`<table class="ap-table header-background clickable-rows apub-drafts__table">
    <thead>
      <tr>
        <th scope="col" class="apub-drafts__pick">
          ${box(`data-apub-drafts-pickall="${key}"`, all, all ? "Deselect all" : "Select all")}
        </th>
        <th scope="col">Content</th>
        ${f.q ? raw(`<th scope="col" class="is-cat">Category</th>`) : ""}
        <th scope="col" class="is-type">Post type</th>
        <th scope="col" class="is-date">Creation date</th>
        <th scope="col" class="is-nets">Networks</th>
        <th scope="col" class="is-labels">Labels</th>
        <th scope="col" class="is-menu"><span class="apub-sr">Actions</span></th>
      </tr>
    </thead>
    <tbody>
      ${drafts.map((p) => row(p, cats))}
    </tbody>
  </table>`;
}

function category(key, name, drafts, cats) {
  const closed = folded.has(key);
  const own = key !== NONE;
  return html`<section class="ap-accordion apub-drafts__cat${closed ? " collapsed" : ""}">
    <div class="ap-accordion-header">
      <button
        type="button"
        class="ap-icon-button transparent grey"
        data-apub-drafts-fold="${key}"
        aria-expanded="${closed ? "false" : "true"}"
        aria-label="Toggle open draft category ${name}"
      >
        <i class="ap-icon-chevron-up ap-accordion-toggle" aria-hidden="true"></i>
      </button>
      <h2 class="ap-accordion-title">
        ${name} <span class="apub-drafts__count">${plural(drafts.length, "draft")}</span>
      </h2>
      <button type="button" class="ap-button ghost blue" data-apub-drafts-act="new:${key}">
        <i class="ap-icon-plus" aria-hidden="true"></i><span>New draft</span>
      </button>
      ${own
        ? raw(
            menu(`cat:${key}`, `Action menu for category ${name}`, [
              [`rename:${key}`, "Edit category…", "ap-icon-pen"],
              [`delcat:${key}`, "Delete category…", "ap-icon-trash"],
            ]),
          )
        : ""}
    </div>
    <div class="ap-accordion-content">${raw(table(drafts, cats, key))}</div>
  </section>`;
}

function filterBar(drafts) {
  const opts = {
    profile: [...new Set(drafts.map((p) => p.profileId).filter(Boolean))].map((id) => [
      id,
      profileName(drafts.find((p) => p.profileId === id)),
    ]),
    type: [...new Set(drafts.map(postType))].map((t) => [t, t]),
    creator: [...new Set(drafts.map((p) => p.createdBy).filter(Boolean))].map((id) => [id, who(id)]),
    label: [...new Set(drafts.flatMap((p) => p.labels || []))].sort().map((l) => [l, l]),
  };
  const all = { profile: "All profiles", type: "All post types", creator: "Anyone", label: "All labels" };
  return html`<div class="apub-drafts__filters">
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
    ${Object.entries(FILTERS).map(([k, label]) =>
      dsSelect({
        label,
        valueHtml: html`${opts[k].find(([id]) => id === f[k])?.[1] || all[k]}`,
        options: [{ id: `${k}:`, label: all[k] }, ...opts[k].map(([id, l]) => ({ id: `${k}:${id}`, label: l }))],
        attr: "data-apub-drafts-filter",
        current: `${k}:${f[k]}`,
      }),
    )}
    ${filtering()
      ? raw(
          html`<button type="button" class="ap-button ghost grey" data-apub-drafts-act="clear">Reset filters</button>`,
        )
      : ""}
  </div>`;
}

function bulkBar() {
  const n = sel.size;
  return html`<div class="apub-drafts__bulk" role="region" aria-label="Selected drafts">
    <span>${plural(n, "draft selected", "drafts selected")}</span>
    <button type="button" class="ap-button stroked grey" data-apub-drafts-act="bulkmove">
      <i class="ap-icon-move" aria-hidden="true"></i><span>Move</span>
    </button>
    <button type="button" class="ap-button stroked grey" data-apub-drafts-act="bulklabel">
      <i class="ap-icon-tag--plus" aria-hidden="true"></i><span>Add labels</span>
    </button>
    <button type="button" class="ap-button stroked grey" data-apub-drafts-act="bulkdelete">
      <i class="ap-icon-trash" aria-hidden="true"></i><span>Delete</span>
    </button>
    <button type="button" class="ap-button ghost grey" data-apub-drafts-act="unselect">Clear selection</button>
  </div>`;
}

const toolbar = () =>
  html`<div class="apub-drafts__create">
    <button type="button" class="ap-button primary blue" data-apub-drafts-act="new:${NONE}">
      <i class="ap-icon-plus" aria-hidden="true"></i><span>Create draft</span>
    </button>
    ${raw(
      menu("create", "More ways to create", [
        ["newcat", "Create category", "ap-icon-folder--plus"],
        ["import", "Bulk import from CSV", "ap-icon-upload"],
      ]),
    )}
  </div>`;

export function render(target, c) {
  root = target;
  ctx = c;
  unbindSelects ||= bindSelectDismiss(document);
  const drafts = getPosts({ status: "draft" });
  const cats = list("categories");
  // A draft deleted elsewhere leaves the selection.
  for (const id of sel) if (!drafts.some((p) => p.id === id)) sel.delete(id);
  const shown = drafts.filter(matches);

  let body;
  if (!drafts.length && !cats.length) {
    body = renderEmptyState({
      icon: "ap-icon-file--text",
      title: "No drafts yet",
      body: "When you create a draft, it will show up here.",
      actionHtml: `<button type="button" class="ap-button primary blue" data-apub-drafts-act="new:${NONE}">Create draft</button>`,
      wrapperClass: "apub-empty",
      level: 2,
    });
  } else if (filtering() && !shown.length) {
    body = renderEmptyState({
      icon: "ap-icon-search",
      title: "No results",
      body: "There are no drafts matching this search.",
      actionHtml: `<button type="button" class="ap-button stroked grey" data-apub-drafts-act="clear">Reset filters</button>`,
      wrapperClass: "apub-empty",
      level: 2,
    });
  } else {
    const groups = cats.map((c) => [c.id, c.name]);
    const loose = shown.filter((p) => catKey(p, cats) === NONE);
    if (loose.length || !filtering()) groups.push([NONE, "No category"]);
    body = groups
      .map(([key, name]) => [key, name, shown.filter((p) => catKey(p, cats) === key)])
      // Filtering hides a category with nothing to show; « No category » only shows when it holds drafts.
      .filter(([key, , ds]) => ds.length || (!filtering() && key !== NONE))
      .map(([key, name, ds]) => category(key, name, ds, cats))
      .join("");
  }

  target.innerHTML = html`<div class="apub-drafts">
    <div class="apub-drafts__head">
      ${raw(sel.size ? bulkBar() : drafts.length ? filterBar(drafts) : "")}${raw(toolbar())}
    </div>
    ${raw(body)}
  </div>`;
}

export function unmount() {
  unbindSelects?.();
  unbindSelects = null;
  closeDialog();
  root = null;
}

const repaint = () => root?.isConnected && render(root, ctx);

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
  unselect() {
    sel.clear();
    repaint();
  },
  bulkmove: () => moveDialog([...sel]),
  bulklabel: () => bulkLabels([...sel]),
  bulkdelete: () => deleteDrafts([...sel]),
};

function closeMenus(except) {
  root?.querySelectorAll(".apub-menu__list:not([hidden])").forEach((m) => {
    if (m === except) return;
    m.hidden = true;
    m.previousElementSibling?.setAttribute("aria-expanded", "false");
  });
}

export function onClick(e, c) {
  if (c.surface !== "drafts" || !root) return;
  const t = e.target;
  const trigger = t.closest("[data-apub-drafts-menu]");
  if (trigger) {
    const list = trigger.nextElementSibling;
    closeMenus(list);
    list.hidden = !list.hidden;
    trigger.setAttribute("aria-expanded", String(!list.hidden));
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
  if (tr && !t.closest("a, button, input, label, .ap-checkbox-container")) openPost(tr.dataset.apubDraftsOpen);
}

export function onChange(e, c) {
  if (c.surface !== "drafts") return;
  const t = e.target;
  if (t.matches("[data-apub-drafts-pick]")) {
    t.checked ? sel.add(t.dataset.apubDraftsPick) : sel.delete(t.dataset.apubDraftsPick);
    return repaint();
  }
  if (t.matches("[data-apub-drafts-pickall]")) {
    const key = t.dataset.apubDraftsPickall;
    const cats = list("categories");
    const ids = getPosts({ status: "draft" })
      .filter((p) => matches(p) && catKey(p, cats) === key)
      .map((p) => p.id);
    ids.forEach((id) => (t.checked ? sel.add(id) : sel.delete(id)));
    return repaint();
  }
}

// Escape closes an open menu.
export function onKeydown(e, c) {
  if (c.surface === "drafts" && e.key === "Escape") closeMenus();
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
