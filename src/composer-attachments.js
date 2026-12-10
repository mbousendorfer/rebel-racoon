// Per-session list of files waiting in the composer (flag composerAttachments).
// An attachment belongs to the MESSAGE it is sent with: it is not a Source
// (no analysis, no ideas, not in the Sources panel nor the @ picker).
//
// ponytail: in memory only, like the thread itself (assistant.js persists
// nothing). An image is an object URL; switch to data URLs if the thread ever
// persists.
//
// Public API:
//   isAttachable(file)            → true for an image (PNG, JPEG) or a PDF
//   addFiles(sessionId, File[])   → string[] of refusal messages
//   removeAttachment(sessionId, id)
//   hasAttachments(sessionId)
//   takeAttachments(sessionId)    → the list, and empties it (on send)
//   subscribe(sessionId, fn)      → unsubscribe
//   renderInto(container, sessionId)

import { escapeHtml, escapeAttr, newId } from "./utils.js?v=3191";
import { createSessionNotifier } from "./store-utils.js?v=3191";
import { MAX_FILE_BYTES, formatSize } from "./sources-stream.js?v=3191";

const bySession = new Map();
const notifier = createSessionNotifier("composer-attachments");

export const ATTACH_ACCEPT = "image/png,image/jpeg,application/pdf,.pdf";

function kindOf(file) {
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (file.type === "application/pdf" || ext === "pdf") return "pdf";
  if (file.type === "image/png" || file.type === "image/jpeg" || ["png", "jpg", "jpeg"].includes(ext)) return "image";
  return null;
}

export const isAttachable = (file) => kindOf(file) !== null;

function ensure(sessionId) {
  if (!bySession.has(sessionId)) bySession.set(sessionId, []);
  return bySession.get(sessionId);
}

export function addFiles(sessionId, files) {
  const list = ensure(sessionId);
  const refused = [];
  for (const file of files) {
    const kind = kindOf(file);
    if (!kind) refused.push(`Couldn't attach ${file.name}: I can only take images (PNG, JPEG) and PDFs here.`);
    // Same ceiling and wording as a source upload (sources-stream).
    else if (file.size > MAX_FILE_BYTES)
      refused.push(`${file.name} is over 100 MB. Compress or split it, then try again.`);
    else
      list.push({
        id: newId("att"),
        // A pasted screenshot has no useful name.
        name: file.name || "Pasted image.png",
        size: formatSize(file.size),
        kind,
        url: kind === "image" ? URL.createObjectURL(file) : "",
      });
  }
  notifier.notify(sessionId, list.slice());
  return refused;
}

export function removeAttachment(sessionId, id) {
  const list = ensure(sessionId);
  const idx = list.findIndex((a) => a.id === id);
  if (idx < 0) return;
  const [gone] = list.splice(idx, 1);
  // Never sent: nothing else shows this image.
  if (gone.url) URL.revokeObjectURL(gone.url);
  notifier.notify(sessionId, list.slice());
}

export const hasAttachments = (sessionId) => ensure(sessionId).length > 0;

export function takeAttachments(sessionId) {
  const list = ensure(sessionId).splice(0);
  if (list.length) notifier.notify(sessionId, []);
  return list;
}

export const subscribe = notifier.subscribe;

export function renderInto(container, sessionId) {
  if (!container) return;
  const list = ensure(sessionId);
  container.hidden = list.length === 0;
  container.innerHTML = list
    .map((a) => {
      const remove = `
        <button
          type="button"
          class="composer-attachment__remove"
          data-composer-attachment-remove="${escapeAttr(a.id)}"
          aria-label="Remove ${escapeAttr(a.name)}"
          title="Remove"
        >
          <i class="ap-icon-close" aria-hidden="true"></i>
        </button>`;
      return a.kind === "image"
        ? `<span class="composer-attachment composer-attachment--image" title="${escapeAttr(a.name)}">
            <img src="${escapeAttr(a.url)}" alt="${escapeAttr(a.name)}" />
            ${remove}
          </span>`
        : `<span class="composer-attachment composer-attachment--file" title="${escapeAttr(a.name)}">
            <span class="composer-attachment__icon"><i class="ap-icon-file--pdf" aria-hidden="true"></i></span>
            <span class="composer-attachment__body">
              <span class="composer-attachment__name">${escapeHtml(a.name)}</span>
              <span class="composer-attachment__meta">PDF · ${escapeHtml(a.size)}</span>
            </span>
            ${remove}
          </span>`;
    })
    .join("");
}
