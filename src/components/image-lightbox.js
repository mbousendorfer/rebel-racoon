// Full-size preview of the pictures sent with a message (flag
// composerAttachments). A native <dialog>: the browser gives the backdrop, the
// focus trap, Esc and the return of focus to the thumbnail.
//
//   openImageLightbox([{ url, name }], index)

import { escapeHtml, escapeAttr } from "../utils.js?v=3296";

export function openImageLightbox(images, index = 0) {
  if (!images.length) return;
  const many = images.length > 1;
  const dialog = document.createElement("dialog");
  dialog.className = "image-lightbox";
  dialog.setAttribute("aria-label", "Image preview");
  let at = index;

  const paint = () => {
    const image = images[at];
    dialog.innerHTML = `
      <header class="image-lightbox__bar">
        <span class="image-lightbox__name">${escapeHtml(image.name)}</span>
        ${
          many
            ? `<span class="image-lightbox__count">${at + 1} of ${images.length}</span>
        <button type="button" class="ap-icon-button transparent grey" data-lightbox-step="-1" aria-label="Previous image">
          <i class="ap-icon-chevron-left"></i>
        </button>
        <button type="button" class="ap-icon-button transparent grey" data-lightbox-step="1" aria-label="Next image">
          <i class="ap-icon-chevron-right"></i>
        </button>`
            : ""
        }
        <button type="button" class="ap-icon-button transparent grey" data-lightbox-close aria-label="Close preview" autofocus>
          <i class="ap-icon-close"></i>
        </button>
      </header>
      <div class="image-lightbox__stage">
        <img src="${escapeAttr(image.url)}" alt="${escapeAttr(image.name)}" />
      </div>`;
  };
  const step = (by) => {
    at = (at + by + images.length) % images.length;
    paint();
    dialog.querySelector(`[data-lightbox-step="${by}"]`)?.focus();
  };

  dialog.addEventListener("click", (event) => {
    const stepper = event.target.closest("[data-lightbox-step]");
    if (stepper) return step(Number(stepper.dataset.lightboxStep));
    // The dialog element itself is the backdrop's click target.
    if (event.target === dialog || event.target.closest("[data-lightbox-close]")) dialog.close();
  });
  dialog.addEventListener("keydown", (event) => {
    if (!many) return;
    if (event.key === "ArrowLeft") step(-1);
    if (event.key === "ArrowRight") step(1);
  });
  dialog.addEventListener("close", () => dialog.remove());

  paint();
  document.body.append(dialog);
  dialog.showModal();
}
