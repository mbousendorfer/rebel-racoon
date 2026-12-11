// APub (flag aPub) — Library (/library) and its Queues (/library/queues[/:id]).
// « assets », never « library »: src/library.js is the ideas. Owned by P3b.
// Foundation skeleton: the folders and their assets, the Recycle bin, the queues
// and, on a queue, its slots and queued posts.

import { html } from "../../../utils.js?v=3278";
import { getPosts } from "../../../schedule-store.js?v=3278";
import { list, get } from "../state/collections.js?v=3278";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function folderTree(folders, assets, parentId) {
  return folders
    .filter((f) => f.parentId === parentId)
    .map(
      (f) =>
        html`<li>
          ${f.name} (${assets.filter((a) => a.folderId === f.id).length} files)
          <ul>
            ${folderTree(folders, assets, f.id)}
          </ul>
        </li>`,
    );
}

function library() {
  const all = list("assets");
  const assets = all.filter((a) => !a.deletedAt);
  return html`<div class="apub-assets">
    <ul>
      ${folderTree(list("folders"), assets, null)}
      <li>Not in a folder (${assets.filter((a) => !a.folderId).length} files)</li>
    </ul>
    <ul>
      ${assets.map((a) => html`<li>${a.name} · ${a.kind}${a.labels.length ? ` · ${a.labels.join(", ")}` : ""}</li>`)}
    </ul>
    <p>Recycle bin: ${all.length - assets.length} files</p>
    <ul>
      ${list("queues").map(
        (q) => html`<li><a href="#/library/queues/${q.id}">${q.name}</a>${q.paused ? " · Paused" : ""}</li>`,
      )}
    </ul>
  </div>`;
}

function queue(id) {
  const q = get("queues", id) || list("queues")[0];
  if (!q) return html`<p>No queues yet.</p>`;
  return html`<div class="apub-assets">
    <h2>${q.name}${q.paused ? " · Paused" : ""}</h2>
    <p>Timeslots: ${q.slots.map((s) => `${DAYS[s.dow]} ${s.time}`).join(", ")}</p>
    <ul>
      ${getPosts({ queueId: q.id }).map((p) => html`<li>${p.network} · ${p.text}</li>`)}
    </ul>
  </div>`;
}

export function render(target, ctx) {
  target.innerHTML = ctx.surface === "queues" ? queue(ctx.params.id) : library();
}
