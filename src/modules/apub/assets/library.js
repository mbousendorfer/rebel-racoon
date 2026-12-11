// APub — the Asset library (/library?folder=<id> · ?bin=1). Folders four levels
// deep, files (images, videos) in Grid or List, filters (Type, Usage, Labels,
// Creator), a search in the folder or everywhere, Upload (a real file picker,
// kept in memory), Create folder, Move, Add labels, Delete → the Recycle bin →
// Restore, and Publish: the selection opens the Calendar's post panel with it
// (`?post=new&media=<ids>`, P3a). « Used in N posts » counts the posts of
// schedule-store whose media carry the file.
// Folder and bin live in the URL (Back works); the rest is this page's state.

import { html, raw, fold, plural, formatDayLabel } from "../../../utils.js?v=3308";
import { getPosts } from "../../../schedule-store.js?v=3308";
import { list, get, add, update, remove } from "../state/collections.js?v=3308";
import { memberName } from "../../../org.js?v=3308";
import { setHashQuery } from "../../../url-state.js?v=3308";
import { navigate } from "../../../router.js?v=3308";
import { renderEmptyState } from "../../../components/empty-state.js?v=3308";
import { open as confirm } from "../../../components/confirm-modal.js?v=3308";
import { open as askName } from "../../../components/rename-modal.js?v=3308";
import { dsSelect } from "../../../screens/clips/shared.js?v=3308";
import { labelsDialog } from "../drafts/index.js?v=3308";
import { openDialog } from "./dialog.js?v=3308";

const MAX_DEPTH = 4;
const BIN_DAYS = 30;
const DAY = 86400000;
const f = { type: "", usage: "", label: "", creator: "", q: "", scope: "folder" };
const sel = new Set();
let layout = "grid";
let root = null;
let ctx = null;

// ── Facts ───────────────────────────────────────────────────────────────────
const depth = (id) => (id ? 1 + depth(get("folders", id)?.parentId) : 0);
const pathOf = (id) => (id ? [...pathOf(get("folders", id)?.parentId), get("folders", id)] : []);
const under = (id) => [
  id,
  ...list("folders")
    .filter((x) => x.parentId === id)
    .flatMap((x) => under(x.id)),
];
function usage() {
  const n = new Map();
  for (const p of getPosts()) for (const m of p.media || []) n.set(m.id, (n.get(m.id) || 0) + 1);
  return n;
}
const duration = (s) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "");

function matches(a, used, folderId) {
  const everywhere = f.q && f.scope === "all";
  return (
    (everywhere || (a.folderId || null) === folderId) &&
    (!f.q || fold(a.name).includes(fold(f.q))) &&
    (!f.type || a.kind === f.type) &&
    (!f.usage || (f.usage === "used") === used.has(a.id)) &&
    (!f.label || a.labels.includes(f.label)) &&
    (!f.creator || a.createdBy === f.creator)
  );
}
const filtering = () => Boolean(f.q || f.type || f.usage || f.label || f.creator);

// ── Pieces ──────────────────────────────────────────────────────────────────
const box = (id, label) =>
  raw(
    html`<label class="ap-checkbox-container apub-assets__pick"
      ><input
        type="checkbox"
        data-apub-assets-pick="${id}"
        ${raw(sel.has(id) ? "checked" : "")}
        aria-label="${label}" /><i></i
    ></label>`,
  );

const thumb = (a, size = "ap-icon-xl") =>
  raw(
    a.url
      ? a.kind === "video"
        ? html`<video src="${a.url}" muted playsinline preload="metadata" aria-hidden="true"></video>`
        : html`<img src="${a.url}" alt="" />`
      : html`<i class="${a.kind === "video" ? "ap-icon-video" : "ap-icon-image"} ${size}" aria-hidden="true"></i>`,
  );

const usedText = (n) => (n ? `Used in ${plural(n, "post")}` : "Unused");

function folderTile(x, assets) {
  const files = assets.filter((a) => under(x.id).includes(a.folderId)).length;
  return html`<li class="apub-assets__tile apub-assets__tile--folder">
    <a class="apub-assets__folder" href="#/library?folder=${x.id}">
      <i class="ap-icon-folder ap-icon-xl" aria-hidden="true"></i>
      <span class="apub-assets__name">${x.name}</span>
      <span class="apub-assets__meta">${plural(files, "file")}</span>
    </a>
    <span class="apub-assets__tile-actions">
      <button
        type="button"
        class="ap-icon-button transparent grey"
        data-apub-assets-act="renamefolder:${x.id}"
        aria-label="Rename the folder ${x.name}"
      >
        <i class="ap-icon-pen" aria-hidden="true"></i>
      </button>
      <button
        type="button"
        class="ap-icon-button transparent grey"
        data-apub-assets-act="delfolder:${x.id}"
        aria-label="Delete the folder ${x.name}"
      >
        <i class="ap-icon-trash" aria-hidden="true"></i>
      </button>
    </span>
  </li>`;
}

function fileTile(a, used, showPath) {
  return html`<li class="apub-assets__tile${sel.has(a.id) ? " is-picked" : ""}" data-apub-assets-file="${a.id}">
    ${box(a.id, `Select ${a.name}`)}
    <span class="apub-assets__thumb"
      >${thumb(a)}${a.durationSec
        ? raw(html`<span class="apub-assets__dur">${duration(a.durationSec)}</span>`)
        : ""}</span
    >
    <span class="apub-assets__name" title="${a.name}">${a.name}</span>
    <span class="apub-assets__meta"
      >${usedText(used.get(a.id) || 0)}${showPath
        ? ` · ${
            pathOf(a.folderId)
              .map((x) => x.name)
              .join(" › ") || "Library"
          }`
        : ""}</span
    >
    ${a.labels.length
      ? raw(
          html`<span class="apub-assets__labels"
            >${a.labels.map((l) => html`<span class="ap-tag grey">${l}</span>`)}</span
          >`,
        )
      : ""}
  </li>`;
}

function fileRow(a, used, showPath) {
  return html`<tr data-apub-assets-file="${a.id}" class="${sel.has(a.id) ? "is-picked" : ""}">
    <td class="apub-assets__pickcol">${box(a.id, `Select ${a.name}`)}</td>
    <td>
      <span class="apub-assets__rowname"
        ><span class="apub-assets__thumb apub-assets__thumb--small">${thumb(a, "")}</span><b>${a.name}</b></span
      >
    </td>
    <td>${a.kind === "video" ? `Video${a.durationSec ? `, ${duration(a.durationSec)}` : ""}` : "Image"}</td>
    <td>
      ${showPath
        ? raw(
            html`<span class="apub-assets__path"
              >${pathOf(a.folderId)
                .map((x) => x.name)
                .join(" › ") || "Library"}</span
            >`,
          )
        : ""}${a.labels.map((l) => html`<span class="ap-tag grey">${l}</span>`)}
    </td>
    <td>${memberName(a.createdBy) || "Unknown"}</td>
    <td class="apub-assets__num">${formatDayLabel(a.createdAt)}</td>
    <td class="apub-assets__num">${usedText(used.get(a.id) || 0)}</td>
  </tr>`;
}

// At the root the page title says Library already: no trail, no second title.
function breadcrumb(folderId) {
  const trail = pathOf(folderId);
  if (!trail.length) return "";
  return html`<nav class="apub-assets__crumbs" aria-label="Folder">
    <a href="#/library">Library</a>
    ${trail.map((x, i) =>
      i === trail.length - 1
        ? html`<i class="ap-icon-chevron-right" aria-hidden="true"></i><span aria-current="page">${x.name}</span>`
        : html`<i class="ap-icon-chevron-right" aria-hidden="true"></i
            ><a href="#/library?folder=${x.id}">${x.name}</a>`,
    )}
  </nav>`;
}

function filterBar(assets) {
  const opts = {
    type: [
      ["image", "Images"],
      ["video", "Videos"],
    ],
    usage: [
      ["used", "Used"],
      ["unused", "Unused"],
    ],
    label: [...new Set(assets.flatMap((a) => a.labels))].sort().map((l) => [l, l]),
    creator: [...new Set(assets.map((a) => a.createdBy))].map((id) => [id, memberName(id) || "Unknown"]),
  };
  const names = { type: "Type", usage: "Usage", label: "Labels", creator: "Creator" };
  const all = { type: "All files", usage: "Any", label: "All labels", creator: "Anyone" };
  const pick = (k, label, options, current, allLabel) =>
    dsSelect({
      label,
      valueHtml: html`${options.find(([id]) => id === current)?.[1] || allLabel}`,
      options: [
        ...(allLabel ? [{ id: `${k}:`, label: allLabel }] : []),
        ...options.map(([id, l]) => ({ id: `${k}:${id}`, label: l })),
      ],
      attr: "data-apub-assets-filter",
      current: `${k}:${current}`,
    });
  return html`<div class="apub-assets__filters">
    <div class="ap-input-group apub-assets__search">
      <i class="ap-icon-search" aria-hidden="true"></i>
      <input
        type="search"
        placeholder="Search files"
        value="${f.q}"
        data-apub-assets-search
        aria-label="Search files"
      />
    </div>
    ${raw(
      pick(
        "scope",
        "Search in",
        [
          ["folder", "This folder"],
          ["all", "Everywhere"],
        ],
        f.scope,
      ),
    )}
    ${Object.keys(names).map((k) => pick(k, names[k], opts[k], f[k], all[k]))}
    ${filtering()
      ? raw(
          html`<button type="button" class="ap-button ghost grey" data-apub-assets-act="clear">Reset filters</button>`,
        )
      : ""}
  </div>`;
}

function bulkBar() {
  return html`<div class="apub-assets__bulk" role="region" aria-label="Selected files">
    <span>${plural(sel.size, "file selected", "files selected")}</span>
    <button type="button" class="ap-button primary blue" data-apub-assets-act="publish">
      <i class="ap-icon-calendar--plus" aria-hidden="true"></i><span>Publish</span>
    </button>
    <button type="button" class="ap-button stroked grey" data-apub-assets-act="move">
      <i class="ap-icon-move" aria-hidden="true"></i><span>Move</span>
    </button>
    <button type="button" class="ap-button stroked grey" data-apub-assets-act="labels">
      <i class="ap-icon-tag--plus" aria-hidden="true"></i><span>Add labels</span>
    </button>
    <button type="button" class="ap-button stroked grey" data-apub-assets-act="delete">
      <i class="ap-icon-trash" aria-hidden="true"></i><span>Delete</span>
    </button>
    <button type="button" class="ap-button ghost grey" data-apub-assets-act="unselect">Clear selection</button>
  </div>`;
}

function toolbar(folderId, binCount) {
  const full = depth(folderId) >= MAX_DEPTH;
  return html`<div class="apub-assets__tools">
    <button type="button" class="ap-button stroked grey" data-apub-assets-act="bin">
      <i class="ap-icon-trash" aria-hidden="true"></i><span>Recycle bin (${binCount})</span>
    </button>
    <span class="apub-assets__layout" role="group" aria-label="View">
      <button
        type="button"
        class="ap-icon-button transparent ${layout === "grid" ? "blue" : "grey"}"
        data-apub-assets-act="layout:grid"
        aria-pressed="${layout === "grid"}"
        aria-label="Grid view"
        data-tooltip="Grid view"
      >
        <i class="ap-icon-view-grid" aria-hidden="true"></i>
      </button>
      <button
        type="button"
        class="ap-icon-button transparent ${layout === "list" ? "blue" : "grey"}"
        data-apub-assets-act="layout:list"
        aria-pressed="${layout === "list"}"
        aria-label="List view"
        data-tooltip="List view"
      >
        <i class="ap-icon-view-list" aria-hidden="true"></i>
      </button>
    </span>
    <button
      type="button"
      class="ap-button stroked grey"
      data-apub-assets-act="newfolder"
      ${raw(full ? `disabled title="Folders go ${MAX_DEPTH} levels deep at most"` : "")}
    >
      <i class="ap-icon-folder--plus" aria-hidden="true"></i><span>Create folder</span>
    </button>
    <button type="button" class="ap-button primary blue" data-apub-assets-act="upload">
      <i class="ap-icon-upload" aria-hidden="true"></i><span>Upload files</span>
    </button>
    <input type="file" multiple accept="image/*,video/*" data-apub-assets-upload hidden />
  </div>`;
}

function libraryPage(folderId) {
  if (folderId && !get("folders", folderId)) folderId = null;
  const all = list("assets");
  const assets = all.filter((a) => !a.deletedAt);
  const binCount = all.length - assets.length;
  const used = usage();
  for (const id of sel) if (!assets.some((a) => a.id === id)) sel.delete(id);
  const everywhere = Boolean(f.q && f.scope === "all");
  const folders = filtering() ? [] : list("folders").filter((x) => (x.parentId || null) === folderId);
  const files = assets.filter((a) => matches(a, used, folderId)).sort((a, b) => b.createdAt - a.createdAt);

  let body;
  if (!folders.length && !files.length) {
    body = filtering()
      ? renderEmptyState({
          icon: "ap-icon-search",
          title: "No files match these filters",
          body: everywhere ? "Nothing in the whole library." : "Nothing in this folder. Try searching everywhere.",
          actionHtml: `<button type="button" class="ap-button stroked grey" data-apub-assets-act="clear">Reset filters</button>`,
          wrapperClass: "apub-empty",
          level: 2,
        })
      : renderEmptyState({
          icon: "ap-icon-image",
          title: folderId ? "This folder is empty" : "No files yet",
          body: "Upload images and videos to use them in your posts.",
          wrapperClass: "apub-empty",
          level: 2,
        });
  } else if (layout === "list") {
    body = html`${folders.length
      ? raw(
          html`<ul class="apub-assets__grid is-folders">
            ${folders.map((x) => folderTile(x, assets))}
          </ul>`,
        )
      : ""}
    ${files.length
      ? raw(
          html`<table class="ap-table outer-border header-background clickable-rows apub-assets__table">
            <thead>
              <tr>
                <th scope="col" class="apub-assets__pickcol"><span class="apub-sr">Select</span></th>
                <th scope="col">Name</th>
                <th scope="col">Type</th>
                <th scope="col">${everywhere ? "Folder and labels" : "Labels"}</th>
                <th scope="col">Creator</th>
                <th scope="col">Added</th>
                <th scope="col">Usage</th>
              </tr>
            </thead>
            <tbody>
              ${files.map((a) => fileRow(a, used, everywhere))}
            </tbody>
          </table>`,
        )
      : ""}`;
  } else {
    body = html`${folders.length
      ? raw(
          html`<ul class="apub-assets__grid is-folders">
            ${folders.map((x) => folderTile(x, assets))}
          </ul>`,
        )
      : ""}
    ${files.length
      ? raw(
          html`<ul class="apub-assets__grid">
            ${files.map((a) => fileTile(a, used, everywhere))}
          </ul>`,
        )
      : ""}`;
  }
  // The tools sit on the tabs' row (apub-assets.css), the filters on a row of their own.
  return html`${raw(breadcrumb(folderId))}${raw(toolbar(folderId, binCount))}
    <div class="apub-assets__head">${raw(sel.size ? bulkBar() : assets.length ? filterBar(assets) : "")}</div>
    ${raw(body)}`;
}

function binPage() {
  const gone = list("assets")
    .filter((a) => a.deletedAt)
    .sort((a, b) => b.deletedAt - a.deletedAt);
  const left = (a) => Math.max(0, BIN_DAYS - Math.floor((Date.now() - a.deletedAt) / DAY));
  return html`<nav class="apub-assets__crumbs" aria-label="Folder">
      <a href="#/library">Library</a><i class="ap-icon-chevron-right" aria-hidden="true"></i
      ><span aria-current="page">Recycle bin</span>
    </nav>
    <div class="apub-assets__head">
      <p class="apub-assets__hint">Files stay here ${BIN_DAYS} days, then they're deleted for good.</p>
      ${gone.length
        ? raw(
            html`<button type="button" class="ap-button stroked grey" data-apub-assets-act="emptybin">
              Empty bin
            </button>`,
          )
        : ""}
    </div>
    ${gone.length
      ? raw(
          html`<table class="ap-table outer-border header-background apub-assets__table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Was in</th>
                <th scope="col">Deleted</th>
                <th scope="col"><span class="apub-sr">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              ${gone.map(
                (a) =>
                  html`<tr>
                    <td>
                      <span class="apub-assets__rowname"
                        ><span class="apub-assets__thumb apub-assets__thumb--small">${thumb(a, "")}</span
                        ><b>${a.name}</b></span
                      >
                    </td>
                    <td>
                      ${pathOf(a.folderId)
                        .map((x) => x.name)
                        .join(" › ") || "Library"}
                    </td>
                    <td>${formatDayLabel(a.deletedAt)} · deleted for good in ${plural(left(a), "day")}</td>
                    <td class="apub-assets__rowactions">
                      <button type="button" class="ap-button ghost blue" data-apub-assets-act="restore:${a.id}">
                        Restore
                      </button>
                      <button type="button" class="ap-button ghost grey" data-apub-assets-act="purge:${a.id}">
                        Delete for good
                      </button>
                    </td>
                  </tr>`,
              )}
            </tbody>
          </table>`,
        )
      : raw(
          renderEmptyState({
            icon: "ap-icon-trash",
            title: "The Recycle bin is empty",
            body: "Deleted files wait here for 30 days.",
            wrapperClass: "apub-empty",
            level: 2,
          }),
        )}`;
}

export function render(target, c) {
  root = target;
  ctx = c;
  target.innerHTML = c.query.get("bin") ? binPage() : libraryPage(c.query.get("folder") || null);
}

const repaint = () => root?.isConnected && render(root, ctx);
const here = () => (get("folders", ctx.query.get("folder")) ? ctx.query.get("folder") : null);

// ── Gestures ────────────────────────────────────────────────────────────────
function moveDialog(ids) {
  const opt = (id, name, level) =>
    html`<label class="apub-dialog__choice" style="--apub-indent: ${level}"
      ><span class="ap-radio-container"><input type="radio" name="apubMoveFolder" value="${id}" /></span
      ><span>${name}</span></label
    >`;
  const tree = (parentId, level) =>
    list("folders")
      .filter((x) => (x.parentId || null) === parentId)
      .flatMap((x) => [opt(x.id, x.name, level), ...tree(x.id, level + 1)]);
  openDialog({
    title: `Move ${plural(ids.length, "file")} to a folder`,
    confirmLabel: "Move",
    body: html`<fieldset class="apub-dialog__field apub-dialog__tree">
      <legend class="apub-dialog__label">Folder</legend>
      ${raw(opt("", "Library (no folder)", 0))} ${tree(null, 1)}
    </fieldset>`,
    onConfirm(el) {
      const to = el.querySelector("input[name=apubMoveFolder]:checked");
      if (!to) return false;
      sel.clear();
      for (const id of ids) update("assets", id, { folderId: to.value || null });
    },
  });
}

function deleteFolder(id) {
  const x = get("folders", id);
  const ids = under(id);
  const files = list("assets").filter((a) => !a.deletedAt && ids.includes(a.folderId));
  confirm({
    title: `Delete the folder "${x.name}"?`,
    body: files.length
      ? `${files.length === 1 ? "Its file goes" : `Its ${files.length} files go`} to the Recycle bin for ${BIN_DAYS} days. The folder${ids.length > 1 ? " and its folders" : ""} can't be brought back.`
      : "The folder can't be brought back.",
    confirmLabel: "Delete folder",
    danger: true,
    onConfirm() {
      const at = Date.now();
      // A restored file comes back to the library's top level: its folder is gone.
      for (const a of files) update("assets", a.id, { deletedAt: at, folderId: null });
      for (const fid of ids) remove("folders", fid);
    },
  });
}

const act = {
  publish() {
    const q = new URLSearchParams(ctx.query);
    q.set("post", "new");
    q.set("media", [...sel].join(","));
    setHashQuery(ctx.path, q);
  },
  move: () => moveDialog([...sel]),
  labels: () =>
    labelsDialog({
      title: `Add labels to ${plural(sel.size, "file")}`,
      known: [...new Set(list("assets").flatMap((a) => a.labels))].sort(),
      onSave(labels) {
        const ids = [...sel];
        sel.clear();
        for (const id of ids) update("assets", id, { labels: [...new Set([...get("assets", id).labels, ...labels])] });
      },
    }),
  delete() {
    const ids = [...sel];
    confirm({
      title: ids.length === 1 ? "Delete this file?" : `Delete ${plural(ids.length, "file")}?`,
      body: `${ids.length === 1 ? "It goes" : "They go"} to the Recycle bin, where you can restore ${ids.length === 1 ? "it" : "them"} for ${BIN_DAYS} days.`,
      confirmLabel: "Delete",
      danger: true,
      onConfirm() {
        const at = Date.now();
        sel.clear();
        for (const id of ids) update("assets", id, { deletedAt: at });
      },
    });
  },
  unselect() {
    sel.clear();
    repaint();
  },
  clear() {
    Object.assign(f, { type: "", usage: "", label: "", creator: "", q: "" });
    repaint();
  },
  layout(v) {
    layout = v;
    repaint();
  },
  bin: () => navigate("/library?bin=1"),
  upload: () => root.querySelector("[data-apub-assets-upload]").click(),
  newfolder() {
    const parentId = here();
    if (depth(parentId) >= MAX_DEPTH) return;
    askName({
      title: "Create folder",
      placeholder: "Folder name",
      confirmLabel: "Create folder",
      onSubmit: (name) => add("folders", { name: name.trim(), parentId }),
    });
  },
  renamefolder(id) {
    askName({
      title: "Rename folder",
      initialName: get("folders", id).name,
      placeholder: "Folder name",
      onSubmit: (name) => update("folders", id, { name: name.trim() }),
    });
  },
  delfolder: deleteFolder,
  restore: (id) => update("assets", id, { deletedAt: null }),
  purge(id) {
    confirm({
      title: `Delete "${get("assets", id).name}" for good?`,
      body: "It leaves the Recycle bin and can't be restored.",
      confirmLabel: "Delete for good",
      danger: true,
      onConfirm: () => remove("assets", id),
    });
  },
  emptybin() {
    const gone = list("assets").filter((a) => a.deletedAt);
    confirm({
      title: `Delete ${plural(gone.length, "file")} for good?`,
      body: "The Recycle bin is emptied. Nothing in it can be restored after this.",
      confirmLabel: "Empty bin",
      danger: true,
      onConfirm: () => gone.forEach((a) => remove("assets", a.id)),
    });
  },
};

export function onClick(e) {
  if (!root) return;
  const t = e.target;
  const a = t.closest("[data-apub-assets-act]");
  if (a) {
    const [name, arg] = a.dataset.apubAssetsAct.split(/:(.*)/s);
    return act[name]?.(arg);
  }
  const opt = t.closest("[data-apub-assets-filter]");
  if (opt) {
    const [k, v] = opt.dataset.apubAssetsFilter.split(/:(.*)/s);
    f[k] = v;
    opt.closest("details")?.removeAttribute("open");
    return repaint();
  }
  // A click on a file that isn't its checkbox picks it too: the library is a picker.
  const file = t.closest("[data-apub-assets-file]");
  if (file && !t.closest("input, .ap-checkbox-container, a, button")) {
    const id = file.dataset.apubAssetsFile;
    sel.has(id) ? sel.delete(id) : sel.add(id);
    repaint();
  }
}

export function onChange(e) {
  const t = e.target;
  if (t.matches("[data-apub-assets-pick]")) {
    t.checked ? sel.add(t.dataset.apubAssetsPick) : sel.delete(t.dataset.apubAssetsPick);
    return repaint();
  }
  if (t.matches("[data-apub-assets-upload]")) {
    const folderId = here();
    for (const file of t.files) {
      add("assets", {
        name: file.name,
        kind: file.type.startsWith("video/") ? "video" : "image",
        folderId,
        labels: [],
        createdBy: "u-me",
        createdAt: Date.now(),
        deletedAt: null,
        // In memory only: the prototype keeps the file for this visit.
        url: URL.createObjectURL(file),
      });
    }
    t.value = "";
  }
}

export function onInput(e) {
  if (!e.target.matches("[data-apub-assets-search]")) return;
  f.q = e.target.value;
  repaint();
  const input = root.querySelector("[data-apub-assets-search]");
  input.focus();
  input.setSelectionRange(f.q.length, f.q.length);
}
