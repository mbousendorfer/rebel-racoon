// APub — the one form dialog Drafts and Library share (move to, labels, a
// queue, the CSV import). DS .ap-dialog over the app backdrop, through the
// modal coordinator like every app modal; positioned by .apub-dialog
// (styles/screens/apub-assets.css). One open at a time. A delete is the app's
// confirm-modal, a name the rename-modal: this is only for a form.
//
// openDialog({ title, body, confirmLabel, onConfirm(el), onMount?(el), wide?, cls? }):
// onConfirm returning false keeps the dialog open (a field to fix).

import { html, raw } from "../../../utils.js?v=3426";
import { requestOpen, notifyClose, showOverlay } from "../../../modal-coordinator.js?v=3426";

const ID = "apub-dialog";
let current = null;

export function openDialog({ title, body, confirmLabel = "Save", onConfirm, onMount, wide = false, cls = "" }) {
  const opener = document.activeElement;
  closeDialog();
  const backdrop = document.createElement("div");
  backdrop.className = "app-modal-backdrop";
  const el = document.createElement("aside");
  el.className = `ap-dialog apub-dialog${wide ? " apub-dialog--wide" : ""} ${cls}`;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-labelledby", "apubDialogTitle");
  el.innerHTML = html`<div class="ap-dialog-header">
      <h2 class="ap-dialog-title" id="apubDialogTitle">${title}</h2>
    </div>
    <button type="button" class="ap-dialog-close" data-apub-dialog="close" aria-label="Close">
      <i class="ap-icon-close" aria-hidden="true"></i>
    </button>
    <div class="ap-dialog-content apub-dialog__content">${raw(body)}</div>
    <div class="ap-dialog-footer">
      <div class="ap-dialog-footer-right">
        <button type="button" class="ap-button ghost grey" data-apub-dialog="close">Cancel</button>
        <button type="button" class="ap-button primary blue" data-apub-dialog="confirm">${confirmLabel}</button>
      </div>
    </div>`;
  document.body.append(backdrop, el);
  const onKey = (e) => e.key === "Escape" && closeDialog();
  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-apub-dialog]");
    if (!b) return;
    if (b.dataset.apubDialog === "close" || onConfirm?.(el) !== false) closeDialog();
  });
  backdrop.addEventListener("click", closeDialog);
  document.addEventListener("keydown", onKey);
  current = { el, backdrop, onKey, opener };
  requestOpen(ID, closeDialog);
  showOverlay(el, backdrop);
  onMount?.(el);
  return el;
}

export function closeDialog() {
  if (!current) return;
  const { el, backdrop, onKey, opener } = current;
  current = null;
  document.removeEventListener("keydown", onKey);
  el.remove();
  backdrop.remove();
  notifyClose(ID);
  // The focus goes back where it was, when that control is still on the page.
  // An item of a ⋯ menu is hidden by then: its menu's trigger takes it.
  const back = opener?.closest?.(".apub-menu")?.querySelector("[aria-haspopup=menu]") || opener;
  if (back?.isConnected) back.focus();
}
