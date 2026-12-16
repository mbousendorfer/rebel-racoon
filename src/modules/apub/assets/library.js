// APub — the Asset library (/library?folder=<id> · ?bin=1), transcribed from
// prod (content/library/frontend/libs/library/assets: library-asset-list,
// -list-nav-top, -filter-nav, -list-actions, -create-actions, -grid-view,
// -list-view, -list-empty). The top bar (the breadcrumb, the sort, Grid / List,
// Create New), replaced by the bulk bar while files are selected; the filter
// rail on the right (the search, « Search in this folder », Asset Type, Asset
// usage, Labels, Creator); folders then files in three tile sizes, or the list.
// Folders four levels deep, Upload (a real file picker, or files dropped on
// the page, kept in memory), Move, Add labels, Delete → the Recycle bin →
// Restore, Delete permanently, Empty bin; Publish opens the Calendar's post
// panel with the selection (`?post=new&media=<ids>`, P3a). « Used in N posts »
// counts the posts of schedule-store whose media carry the file.
// Folder and bin live in the URL (Back works); the rest is this page's state.

import { html, raw, fold, plural, formatDayLabel } from "../../../utils.js?v=3427";
import { getPosts } from "../../../schedule-store.js?v=3427";
import { list, get, add, update, remove } from "../state/collections.js?v=3427";
import { getMember, memberName } from "../../../org.js?v=3427";
import { setHashQuery } from "../../../url-state.js?v=3427";
import { navigate } from "../../../router.js?v=3427";
import { open as confirm } from "../../../components/confirm-modal.js?v=3427";
import { open as askName } from "../../../components/rename-modal.js?v=3427";
import { dsSelect } from "../../../screens/clips/shared.js?v=3427";
import { labelsDialog } from "../drafts/index.js?v=3427";
import { showToast } from "../../../components/toast.js?v=3427";
import { openDialog } from "./dialog.js?v=3427";
import * as M from "../menu.js?v=3427";

const MAX_DEPTH = 4;
const BIN_DAYS = 30;
const DAY = 86400000;
const P = "assets";
// The filters: multi-select, as prod's checkboxes; « Search in this folder » off by default.
const f = { q: "", inFolder: false, type: new Set(), usage: new Set(), label: new Set(), creator: new Set() };
const sel = new Set();
let view = "grid";
let size = "small";
let sort = "";
let root = null;
let ctx = null;

// Prod's sort options; the two by file size aren't kept (the files carry no size).
const SORTS = {
  "name-asc": "Name: A-Z",
  "name-desc": "Name: Z-A",
  "date-asc": "Oldest to Newest",
  "date-desc": "Newest to Oldest",
};
const SIZES = { small: ["Small", "view-small-grid"], medium: ["Medium", "view-grid"], large: ["Large", "view-cards"] };
const IMG = "./assets/illustrations/library/";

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
const usedText = (n) => (n ? `Used in ${plural(n, "post")}` : "Unused");
const ext = (a) => (a.name.match(/\.([a-z0-9]+)$/i)?.[1] || "").toUpperCase();
const daysLeft = (a) => Math.max(0, BIN_DAYS - Math.floor((Date.now() - a.deletedAt) / DAY));
const filtering = () => Boolean(f.q || f.type.size || f.usage.size || f.label.size || f.creator.size);

// A search or a filter looks in every folder, unless « Search in this folder » (prod).
function matches(a, used, folderId) {
  return (
    (filtering() && !f.inFolder ? true : (a.folderId || null) === folderId) &&
    (!f.q || fold(a.name).includes(fold(f.q))) &&
    (!f.type.size || f.type.has(a.kind)) &&
    (!f.usage.size || f.usage.has(used.has(a.id) ? "used" : "unused")) &&
    (!f.label.size || a.labels.some((l) => f.label.has(l))) &&
    (!f.creator.size || f.creator.has(a.createdBy))
  );
}

function sorted(items, bin) {
  const by = sort || (bin ? "date-asc" : "name-asc");
  const date = (a) => (bin ? a.deletedAt : a.createdAt) || 0;
  const cmp = by.startsWith("name") ? (a, b) => a.name.localeCompare(b.name) : (a, b) => date(a) - date(b);
  return [...items].sort(by.endsWith("desc") ? (a, b) => cmp(b, a) : cmp);
}

// ── Pieces ──────────────────────────────────────────────────────────────────
// The tooltip says the action; the screen-reader name adds its object (« Delete agents-demo.mp4 »).
const iconButton = (act, icon, label, cls = "transparent grey", name = label) =>
  html`<button type="button" class="ap-icon-button ${cls}" data-apub-assets-act="${act}" data-tooltip="${label}">
    <i class="ap-icon-${icon}" aria-hidden="true"></i><span class="apub-sr">${name}</span>
  </button>`;

const box = (id, label) =>
  raw(
    html`<label class="ap-checkbox-container"
      ><input
        type="checkbox"
        data-apub-assets-pick="${id}"
        ${raw(sel.has(id) ? "checked" : "")}
        aria-label="${label}" /><i></i
    ></label>`,
  );

// The still (a video's poster), an uploaded image itself, an uploaded video's first frame, or its glyph.
function thumb(a) {
  const src = a.thumb || (a.kind === "image" ? a.url : null);
  if (src) return html`<img src="${src}" alt="" loading="lazy" />`;
  if (a.url) return html`<video src="${a.url}" muted playsinline preload="metadata" aria-hidden="true"></video>`;
  return html`<i class="ap-icon-${a.kind === "video" ? "video" : "image"}" aria-hidden="true"></i>`;
}

// Prod's asset tile: the thumbnail, the play mark of a video, the white overlay
// with its actions on hover, focus or selection, the checkbox, the name.
const folderPath = (a) =>
  pathOf(a.folderId)
    .map((x) => x.name)
    .join(" › ") || "My library";

function assetTile(a, used, bin, showPath) {
  return html`<li class="apub-lib__asset${sel.has(a.id) ? " is-picked" : ""}" data-apub-assets-file="${a.id}">
    <div class="apub-lib__thumb">
      ${raw(thumb(a))}
      ${a.kind === "video"
        ? raw(`<span class="apub-lib__play" aria-hidden="true"><i class="ap-icon-play_fill"></i></span>`)
        : ""}
      <div class="apub-lib__over">
        <span class="apub-lib__over-tl"
          >${raw(
            bin
              ? iconButton(`purge:${a.id}`, "trash", "Delete permanently", undefined, `Delete ${a.name} permanently`)
              : iconButton(`del:${a.id}`, "trash", "Delete", undefined, `Delete ${a.name}`),
          )}</span
        >
        <span class="apub-lib__over-mid"
          >${bin ? `${plural(daysLeft(a), "day")} remaining` : usedText(used.get(a.id) || 0)}</span
        >
        ${a.labels.length
          ? raw(
              html`<span class="apub-lib__over-bl" data-tooltip="${a.labels.join(", ")}"
                ><i class="ap-icon-tag" aria-hidden="true"></i
                ><span class="apub-sr">Labels: ${a.labels.join(", ")}</span></span
              >`,
            )
          : ""}
        ${bin
          ? raw(
              html`<span class="apub-lib__over-br"
                >${raw(iconButton(`restore:${a.id}`, "reset", "Restore", undefined, `Restore ${a.name}`))}</span
              >`,
            )
          : ""}
      </div>
      <span class="apub-lib__check">${box(a.id, `Select ${a.name}`)}</span>
    </div>
    <span class="apub-lib__name" title="${showPath ? `${a.name} · in ${folderPath(a)}` : a.name}">${a.name}</span>
    ${showPath ? raw(html`<span class="apub-lib__path">${folderPath(a)}</span>`) : ""}
  </li>`;
}

// Prod's folder tile: the folder, its name, its count; Delete and Rename on hover or focus.
function folderTile(x, assets) {
  const files = assets.filter((a) => under(x.id).includes(a.folderId)).length;
  return html`<li class="apub-lib__folder">
    <a class="apub-lib__folder-open" href="#/library?folder=${x.id}" title="${x.name}"
      ><i class="ap-icon-folder" aria-hidden="true"></i><span class="apub-lib__folder-name">${x.name}</span></a
    >
    <span class="apub-lib__folder-count">${plural(files, "file")}</span>
    <span class="apub-lib__folder-del">${raw(iconButton(`delfolder:${x.id}`, "trash", `Delete ${x.name}`))}</span>
    <span class="apub-lib__folder-ren">${raw(iconButton(`renamefolder:${x.id}`, "pen", `Rename ${x.name}`))}</span>
  </li>`;
}

// Prod's list view, as a DS table: folders, then files.
function table(folders, files, assets, used, bin, showPath) {
  const who = (id) => {
    const m = getMember(id);
    return html`<span class="apub-lib__who"
      ><span class="ap-avatar size-16" aria-hidden="true"
        ><span class="ap-avatar-initials">${m?.initials || "?"}</span></span
      >${m ? memberName(id) : "Deleted user"}</span
    >`;
  };
  return html`<table class="ap-table header-background apub-lib__table">
    <thead>
      <tr>
        <th scope="col" class="apub-lib__col-pick"><span class="apub-sr">Select</span></th>
        <th scope="col">Name</th>
        <th scope="col">Creator</th>
        <th scope="col">${bin ? "Deleted" : "Creation date"}</th>
        <th scope="col">Extension</th>
        <th scope="col">${bin ? "Deleted for good in" : "Usage"}</th>
        <th scope="col"><span class="apub-sr">Actions</span></th>
      </tr>
    </thead>
    <tbody>
      ${folders.map(
        (x) =>
          html`<tr class="apub-lib__row">
            <td></td>
            <td>
              <a class="apub-lib__rowname" href="#/library?folder=${x.id}"
                ><i class="ap-icon-folder apub-lib__rowfolder" aria-hidden="true"></i><b>${x.name}</b
                ><span class="apub-lib__rowcount"
                  >${plural(assets.filter((a) => under(x.id).includes(a.folderId)).length, "file")}</span
                ></a
              >
            </td>
            <td>—</td>
            <td>—</td>
            <td>—</td>
            <td>—</td>
            <td class="apub-lib__rowacts">
              ${raw(iconButton(`renamefolder:${x.id}`, "pen", `Rename ${x.name}`))}
              ${raw(iconButton(`delfolder:${x.id}`, "trash", `Delete ${x.name}`))}
            </td>
          </tr>`,
      )}
      ${files.map(
        (a) =>
          html`<tr class="apub-lib__row${sel.has(a.id) ? " is-picked" : ""}" data-apub-assets-file="${a.id}">
            <td class="apub-lib__col-pick">${box(a.id, `Select ${a.name}`)}</td>
            <td>
              <span class="apub-lib__rowname"
                ><span class="apub-lib__rowthumb" aria-hidden="true">${raw(thumb(a))}</span><b>${a.name}</b>${showPath
                  ? raw(html`<span class="apub-lib__rowcount">${folderPath(a)}</span>`)
                  : ""}</span
              >
            </td>
            <td>${raw(who(a.createdBy))}</td>
            <td>${formatDayLabel(bin ? a.deletedAt : a.createdAt)}</td>
            <td>${ext(a) || "—"}</td>
            <td>${bin ? plural(daysLeft(a), "day") : usedText(used.get(a.id) || 0)}</td>
            <td class="apub-lib__rowacts">
              ${raw(
                bin
                  ? iconButton(`restore:${a.id}`, "reset", "Restore", undefined, `Restore ${a.name}`) +
                      iconButton(
                        `purge:${a.id}`,
                        "trash",
                        "Delete permanently",
                        undefined,
                        `Delete ${a.name} permanently`,
                      )
                  : iconButton(`del:${a.id}`, "trash", "Delete", undefined, `Delete ${a.name}`) +
                      iconButton(
                        `publish:${a.id}`,
                        "paper-plane",
                        "Publish this asset",
                        undefined,
                        `Publish ${a.name}`,
                      ),
              )}
            </td>
          </tr>`,
      )}
    </tbody>
  </table>`;
}

function breadcrumb(folderId, bin) {
  const step = (x, last) =>
    html`<i class="ap-icon-chevron-right apub-lib__crumb-sep" aria-hidden="true"></i>${last
        ? raw(
            html`<span class="apub-lib__crumb" aria-current="page"
              ><i class="ap-icon-folder" aria-hidden="true"></i><b>${x.name}</b></span
            >`,
          )
        : raw(
            html`<a class="apub-lib__crumb" href="#/library?folder=${x.id}"
              ><i class="ap-icon-folder" aria-hidden="true"></i><b>${x.name}</b></a
            >`,
          )}`;
  const trail = bin ? [] : pathOf(folderId);
  const rootLabel = html`<i class="ap-icon-${bin ? "trash" : "feature-library"}" aria-hidden="true"></i
    ><b>${bin ? "Recycle bin" : "My library"}</b>`;
  return html`<nav class="apub-lib__crumbs" aria-label="Folder">
    ${trail.length
      ? raw(html`<a class="apub-lib__crumb is-root" href="#/library">${raw(rootLabel)}</a>`)
      : raw(html`<span class="apub-lib__crumb is-root" aria-current="page">${raw(rootLabel)}</span>`)}
    ${trail.map((x, i) => step(x, i === trail.length - 1))}
  </nav>`;
}

// Prod's « Create New » split button: the main button creates a folder (as
// prod's does), the menu uploads files or creates a folder.
function createButton(folderId) {
  const full = depth(folderId) >= MAX_DEPTH;
  const folderItem = [
    "newfolder",
    folderId ? "Create a subfolder" : "Create a new folder",
    "ap-icon-folder--plus",
    full ? { disabled: true, tooltip: "You can only have 4 levels of subfolders" } : {},
  ];
  return html`<span class="apub-menu apub-lib__create">
    <span class="ap-split-button primary blue">
      <button
        type="button"
        data-apub-assets-act="newfolder"
        ${raw(full ? `disabled data-tooltip="You can only have 4 levels of subfolders"` : "")}
      >
        <span>Create New</span>
      </button>
      <button
        type="button"
        data-apub-assets-menu="create"
        aria-label="More ways to create"
        aria-haspopup="menu"
        aria-expanded="false"
      >
        <i class="ap-icon-chevron-down" aria-hidden="true"></i>
      </button>
    </span>
    ${raw(M.menuList(P, [["upload", "Upload file(s)", "ap-icon-upload"], folderItem], "is-right"))}
  </span>`;
}

function viewButtons() {
  const b = (v, icon, label) =>
    html`<button
      type="button"
      class="ap-icon-button stroked${view === v ? " blue" : ""}"
      data-apub-assets-act="view:${v}"
      aria-pressed="${view === v}"
      data-tooltip="${label}"
    >
      <i class="ap-icon-${icon}" aria-hidden="true"></i><span class="apub-sr">${label}</span>
    </button>`;
  return html`<span class="apub-lib__views" role="group" aria-label="View"
    >${raw(b("grid", "view-small-grid", "Grid view") + b("list", "view-list", "List view"))}</span
  >`;
}

function sortSelect(bin) {
  const current = sort || (bin ? "date-asc" : "name-asc");
  return dsSelect({
    label: "Sort",
    valueHtml: html`${SORTS[current]}`,
    options: Object.entries(SORTS).map(([id, label]) => ({ id: `sort:${id}`, label })),
    attr: "data-apub-assets-filter",
    current: `sort:${current}`,
    bare: true,
    extraClass: "apub-lib__sort",
  });
}

// Prod's bulk bar replaces the top bar while files are selected.
function bulkBar(shown, bin) {
  const all = shown.length && shown.every((a) => sel.has(a.id));
  const picked = [...sel].map((id) => get("assets", id)).filter(Boolean);
  const mixed = new Set(picked.map((a) => a.kind)).size > 1;
  return html`<div class="apub-lib__bulk" role="region" aria-label="Selected files">
    <label class="ap-checkbox-container${all ? "" : " indeterminate"}"
      ><input type="checkbox" data-apub-assets-pickall checked /><i></i
      ><span>${all ? "Unselect all" : "Select all"}</span></label
    >
    <span class="apub-lib__count" role="status">(${plural(sel.size, "file")} selected)</span>
    ${raw(
      bin
        ? iconButton("bulkrestore", "reset", "Restore", "stroked") +
            iconButton("bulkpurge", "trash", "Delete permanently", "stroked")
        : iconButton("move", "folder--arrow-left", "Move to a folder", "stroked") +
            iconButton("labels", "tag--plus", "Add labels", "stroked") +
            iconButton("delete", "trash", "Delete", "stroked"),
    )}
    ${bin
      ? ""
      : raw(
          html`<button
            type="button"
            class="ap-button primary blue apub-lib__publish"
            data-apub-assets-act="publish"
            ${raw(
              mixed
                ? `aria-disabled="true" data-tooltip="It is not possible to upload images and video at the same time"`
                : "",
            )}
          >
            <i class="ap-icon-paper-plane" aria-hidden="true"></i><span>Publish</span>
          </button>`,
        )}
  </div>`;
}

function topBar(folderId, bin, shown, count) {
  if (sel.size) return bulkBar(shown, bin);
  const where = folderId ? `"${get("folders", folderId).name}"` : '"My library"';
  return html`<div class="apub-lib__bar">
    ${filtering()
      ? raw(
          html`<span class="apub-lib__searching"
            >${f.inFolder ? raw(html`Search in <b>${where}</b>`) : "Search in all folders"}</span
          >`,
        )
      : raw(breadcrumb(folderId, bin))}
    ${raw(sortSelect(bin))} ${raw(viewButtons())}
    ${bin
      ? count
        ? raw(
            html`<button type="button" class="ap-button stroked red" data-apub-assets-act="emptybin">
              <i class="ap-icon-trash" aria-hidden="true"></i><span>Empty bin</span>
            </button>`,
          )
        : ""
      : raw(createButton(folderId))}
  </div>`;
}

// Prod's filter rail.
function rail(assets, bin) {
  const group = (k, title, options) =>
    options.length
      ? html`<fieldset class="apub-lib__group">
          <legend>${title}</legend>
          <div class="apub-lib__options${k === "label" || k === "creator" ? " is-scroll" : ""}">
            ${options.map(
              ([id, label, lead = ""]) =>
                html`<label class="ap-checkbox-container"
                  ><input
                    type="checkbox"
                    data-apub-assets-check="${k}:${id}"
                    ${raw(f[k].has(id) ? "checked" : "")}
                  /><i></i><span class="apub-lib__option">${raw(lead)}<span>${label}</span></span></label
                >`,
            )}
          </div>
        </fieldset>`
      : "";
  const creators = [...new Set(assets.map((a) => a.createdBy))].map((id) => {
    const m = getMember(id);
    return [
      id,
      m ? memberName(id) : "Deleted user",
      html`<span class="ap-avatar size-16" aria-hidden="true"
        ><span class="ap-avatar-initials">${m?.initials || "?"}</span></span
      >`,
    ];
  });
  return html`<aside class="apub-lib__rail" aria-label="Filters">
    <h2 class="ap-h4">Filters</h2>
    <div class="ap-input-group apub-lib__search">
      <i class="ap-icon-search" aria-hidden="true"></i>
      <input
        type="search"
        placeholder="${bin ? "Search the bin" : "Search in library"}"
        value="${f.q}"
        data-apub-assets-search
        aria-label="${bin ? "Search the bin" : "Search in library"}"
      />
    </div>
    ${bin
      ? ""
      : raw(
          html`<label class="ap-checkbox-container"
            ><input type="checkbox" data-apub-assets-infolder ${raw(f.inFolder ? "checked" : "")} /><i></i
            ><span>Search in this folder</span></label
          >`,
        )}
    ${raw(
      group("type", "Asset Type", [
        ["image", "Images"],
        ["video", "Videos"],
      ]),
    )}
    ${raw(
      group("usage", "Asset usage", [
        ["used", "Used"],
        ["unused", "Unused"],
      ]),
    )}
    ${raw(
      group(
        "label",
        "Labels",
        [...new Set(assets.flatMap((a) => a.labels))].sort().map((l) => [l, l]),
      ),
    )}
    ${raw(group("creator", "Creator", creators))}
  </aside>`;
}

// Prod's empty states, one per case, each with its illustration.
function empty(kind, folderId) {
  const [img, w, h, title, line] = {
    root: [
      "folder",
      330,
      121,
      "You don’t have any files in your library.",
      "You can now upload a file or create a folder.",
    ],
    folder: [
      "empty_folder",
      152,
      145,
      "This folder is empty.",
      "Drag and drop files onto this window to upload. Or click on the « Create New » button.",
    ],
    search: ["loupe", 399, 188, "None of your files or folders match your search", ""],
    bin: ["bin", 135, 135, "The recycle bin is empty.", "Items placed in the recycle bin will appear here."],
  }[kind];
  return html`<div class="apub-lib__empty">
    <img src="${IMG}${img}.png" alt="" width="${w}" height="${h}" />
    <h2 class="ap-h1">${title}</h2>
    ${line ? raw(html`<p class="ap-subtitle">${line}</p>`) : ""} ${kind === "root" ? raw(createButton(folderId)) : ""}
  </div>`;
}

function page(folderId, bin) {
  if (folderId && !get("folders", folderId)) folderId = null;
  const all = list("assets");
  const assets = all.filter((a) => !a.deletedAt);
  const gone = all.filter((a) => a.deletedAt);
  const used = usage();
  const pool = bin ? gone : assets;
  const folders =
    bin || filtering()
      ? []
      : sorted(
          list("folders").filter((x) => (x.parentId || null) === folderId),
          false,
        );
  const files = sorted(
    pool.filter((a) => (bin ? !filtering() || matches(a, used, a.folderId || null) : matches(a, used, folderId))),
    bin,
  );
  // A file hidden by a filter, or gone elsewhere, leaves the selection.
  for (const id of sel) if (!files.some((a) => a.id === id)) sel.delete(id);

  // A search across folders says where each file lives.
  const showPath = !bin && filtering() && !f.inFolder;
  let body;
  if (!folders.length && !files.length)
    body = empty(filtering() ? "search" : bin ? "bin" : folderId ? "folder" : "root", folderId);
  else if (view === "list") body = table(folders, files, assets, used, bin, showPath);
  else
    body = html`<div class="apub-lib__sizes" role="group" aria-label="Tile size">
        ${Object.entries(SIZES).map(
          ([k, [label, icon]]) =>
            html`<button
              type="button"
              class="ap-icon-button stroked${size === k ? " blue" : ""}"
              data-apub-assets-act="size:${k}"
              aria-pressed="${size === k}"
              data-tooltip="${label}"
            >
              <i class="ap-icon-${icon}" aria-hidden="true"></i><span class="apub-sr">${label}</span>
            </button>`,
        )}
      </div>
      ${folders.length
        ? raw(
            html`<h2 class="ap-h4">Folders</h2>
              <ul class="apub-lib__grid is-${size}">
                ${folders.map((x) => folderTile(x, assets))}
              </ul>`,
          )
        : ""}
      ${files.length
        ? raw(
            html`${bin ? "" : raw(`<h2 class="ap-h4">Files</h2>`)}
              <ul class="apub-lib__grid is-${size}">
                ${files.map((a) => assetTile(a, used, bin, showPath))}
              </ul>`,
          )
        : ""}`;

  return html`<div class="apub-lib${bin ? " is-bin" : ""}">
    <div class="apub-lib__main" data-apub-assets-drop>
      ${!bin && !folderId && !filtering() && !folders.length && !files.length
        ? ""
        : raw(topBar(folderId, bin, files, gone.length))}
      ${bin
        ? raw(
            html`<div class="ap-infobox info apub-lib__note" role="note">
              <i class="ap-icon-info" aria-hidden="true"></i>
              <div class="ap-infobox-content">
                <div class="ap-infobox-texts">
                  <span class="ap-infobox-message"
                    >Items placed in the recycle bin will be permanently deleted after ${BIN_DAYS} days</span
                  >
                </div>
              </div>
            </div>`,
          )
        : ""}
      ${filtering() && (folders.length || files.length)
        ? raw(html`<p class="apub-lib__results"><b>Search results</b> (${files.length})</p>`)
        : ""}
      <div class="apub-lib__content">${raw(body)}</div>
      <input type="file" multiple accept="image/*,video/*" data-apub-assets-upload hidden />
      <div class="apub-lib__drop" aria-hidden="true">
        <i class="ap-icon-image" aria-hidden="true"></i>
        <p class="ap-h1">Drag and drop<br />your photos/videos here</p>
      </div>
    </div>
    ${raw(rail(pool, bin))}
  </div>`;
}

export function render(target, c) {
  root = target;
  ctx = c;
  const bin = Boolean(c.query.get("bin"));
  target.innerHTML = page(bin ? null : c.query.get("folder") || null, bin);
  const all = target.querySelector("[data-apub-assets-pickall]");
  if (all) all.indeterminate = all.closest(".indeterminate") !== null;
  bindDrop(target, bin);
}

const repaint = () => root?.isConnected && M.keepFocus(root, P, () => render(root, ctx));
const here = () => (get("folders", ctx.query.get("folder")) ? ctx.query.get("folder") : null);

// ── Upload: the file picker, or files dropped on the page (prod's drop zone) ─
function addFiles(files) {
  const folderId = here();
  for (const file of files) {
    if (!/^(image|video)\//.test(file.type)) continue;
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
}

function bindDrop(target, bin) {
  const zone = target.querySelector("[data-apub-assets-drop]");
  if (!zone || bin) return;
  const files = (e) => [...(e.dataTransfer?.items || [])].some((i) => i.kind === "file");
  zone.addEventListener("dragover", (e) => {
    if (!files(e)) return;
    e.preventDefault();
    zone.classList.add("is-dragging");
  });
  zone.addEventListener("dragleave", (e) => {
    if (!zone.contains(e.relatedTarget)) zone.classList.remove("is-dragging");
  });
  zone.addEventListener("drop", (e) => {
    if (!files(e)) return;
    e.preventDefault();
    zone.classList.remove("is-dragging");
    addFiles(e.dataTransfer.files);
  });
}

// ── Gestures ────────────────────────────────────────────────────────────────
function moveDialog(ids) {
  const from = new Set(ids.map((id) => get("assets", id)?.folderId || ""));
  const here = from.size === 1 ? [...from][0] : null;
  const opt = (id, name, level) =>
    html`<label class="apub-dialog__choice" style="--apub-indent: ${level}"
      ><span class="ap-radio-container"
        ><input type="radio" name="apubMoveFolder" value="${id}" ${raw(id === here ? "disabled" : "")} /></span
      ><span>${name}${id === here ? " (current folder)" : ""}</span></label
    >`;
  const tree = (parentId, level) =>
    list("folders")
      .filter((x) => (x.parentId || null) === parentId)
      .flatMap((x) => [opt(x.id, x.name, level), ...tree(x.id, level + 1)]);
  openDialog({
    title: "Move to a folder",
    confirmLabel: "Move",
    body: html`<fieldset class="apub-dialog__field apub-dialog__tree">
      <legend class="apub-dialog__label">Select a folder</legend>
      ${raw(opt("", "My library", 0))} ${tree(null, 1)}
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
    title: "Delete this folder?",
    body: files.length
      ? `Its ${plural(files.length, "file")} will be sent to your recycle bin; restored, they come back to My library. The folder${ids.length > 1 ? ` and its ${plural(ids.length - 1, "subfolder")}` : ""} can't be brought back.`
      : `The folder${ids.length > 1 ? ` and its ${plural(ids.length - 1, "subfolder")}` : ""} can't be brought back.`,
    confirmLabel: "Delete",
    danger: true,
    onConfirm() {
      const at = Date.now();
      // A restored file comes back to the library's top level: its folder is gone.
      for (const a of files) update("assets", a.id, { deletedAt: at, folderId: null });
      for (const fid of ids) remove("folders", fid);
      if (ids.includes(here())) navigate(x.parentId ? `/library?folder=${x.parentId}` : "/library");
    },
  });
}

function deleteFiles(ids) {
  confirm({
    title: ids.length === 1 ? "Delete this file?" : "Delete these files?",
    body:
      ids.length === 1
        ? "If you delete this file, it will be sent to your recycle bin."
        : `If you delete these files, they will be sent to your recycle bin. They will be permanently deleted in ${BIN_DAYS} days.`,
    confirmLabel: "Delete",
    danger: true,
    onConfirm() {
      const at = Date.now();
      ids.forEach((id) => sel.delete(id));
      for (const id of ids) update("assets", id, { deletedAt: at });
    },
  });
}

function purgeFiles(ids, label = "Delete permanently") {
  confirm({
    title: ids.length === 1 ? "Delete this file permanently?" : `Delete ${plural(ids.length, "file")} permanently?`,
    body: `${ids.length === 1 ? "It" : "They"} will no longer be available in your library. This can't be undone.`,
    confirmLabel: label,
    danger: true,
    onConfirm() {
      ids.forEach((id) => sel.delete(id));
      ids.forEach((id) => remove("assets", id));
    },
  });
}

// A restored file leaves the bin for a place the page doesn't show: the toast says where.
function restoreFiles(ids) {
  ids.forEach((id) => update("assets", id, { deletedAt: null }));
  const where = pathOf(get("assets", ids[0])?.folderId).at(-1)?.name || "My library";
  showToast(ids.length === 1 ? `Restored to ${where}.` : `${plural(ids.length, "file")} restored.`);
}

function publish(ids) {
  const q = new URLSearchParams(ctx.query);
  q.set("post", "new");
  q.set("media", ids.join(","));
  setHashQuery(ctx.path, q);
}

const act = {
  publish: (id) => publish(id ? [id] : [...sel]),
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
  delete: () => deleteFiles([...sel]),
  del: (id) => deleteFiles([id]),
  view(v) {
    view = v;
    repaint();
  },
  size(v) {
    size = v;
    repaint();
  },
  upload: () => root.querySelector("[data-apub-assets-upload]").click(),
  newfolder() {
    const parentId = here();
    if (depth(parentId) >= MAX_DEPTH) return;
    askName({
      title: "New folder",
      placeholder: "Folder name",
      confirmLabel: "Create",
      onSubmit: (name) => add("folders", { name: name.trim(), parentId }),
    });
  },
  renamefolder(id) {
    askName({
      title: "Rename your folder",
      initialName: get("folders", id).name,
      placeholder: "Folder name",
      confirmLabel: "Rename",
      onSubmit: (name) => update("folders", id, { name: name.trim() }),
    });
  },
  delfolder: deleteFolder,
  // Restoring is undone by deleting again: no confirm (the house's destructive pattern).
  restore(id) {
    sel.delete(id);
    restoreFiles([id]);
  },
  bulkrestore() {
    const ids = [...sel];
    sel.clear();
    restoreFiles(ids);
  },
  purge: (id) => purgeFiles([id]),
  bulkpurge: () => purgeFiles([...sel]),
  emptybin: () =>
    purgeFiles(
      list("assets")
        .filter((a) => a.deletedAt)
        .map((a) => a.id),
      "Empty bin",
    ),
};

export function onClick(e) {
  if (!root) return;
  if (M.menuClick(e, root, P)) return;
  const t = e.target;
  const a = t.closest("[data-apub-assets-act]");
  if (a) {
    if (a.disabled || a.getAttribute("aria-disabled") === "true") return;
    const [name, arg] = a.dataset.apubAssetsAct.split(/:(.*)/s);
    return act[name]?.(arg);
  }
  const opt = t.closest("[data-apub-assets-filter]");
  if (opt) {
    sort = opt.dataset.apubAssetsFilter.split(":")[1];
    opt.closest("details")?.removeAttribute("open");
    return repaint();
  }
  // A click on a file that isn't one of its controls picks it: the library is a picker.
  const file = t.closest("[data-apub-assets-file]");
  if (file && !t.closest("input, .ap-checkbox-container, a, button, [tabindex]")) {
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
  // Prod's « Select all »: every file shown, or none once all are.
  if (t.matches("[data-apub-assets-pickall]")) {
    const shown = [...root.querySelectorAll("[data-apub-assets-pick]")].map((x) => x.dataset.apubAssetsPick);
    const all = shown.every((id) => sel.has(id));
    sel.clear();
    if (!all) shown.forEach((id) => sel.add(id));
    return repaint();
  }
  if (t.matches("[data-apub-assets-check]")) {
    const [k, v] = t.dataset.apubAssetsCheck.split(/:(.*)/s);
    t.checked ? f[k].add(v) : f[k].delete(v);
    return repaint();
  }
  if (t.matches("[data-apub-assets-infolder]")) {
    f.inFolder = t.checked;
    return repaint();
  }
  if (t.matches("[data-apub-assets-upload]")) {
    addFiles(t.files);
    t.value = "";
  }
}

export function onInput(e) {
  if (!e.target.matches("[data-apub-assets-search]")) return;
  const [from, to] = [e.target.selectionStart, e.target.selectionEnd];
  f.q = e.target.value;
  repaint();
  root.querySelector("[data-apub-assets-search]").setSelectionRange(from, to);
}

export const onKeydown = (e) => M.menuKeydown(e, root);
