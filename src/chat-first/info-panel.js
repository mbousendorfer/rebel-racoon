// FS chatFirstPosts — the small panel, Outputs and Sources (session P3a).
// Foundation stub: a working skeleton for P3a to replace, not the design.
//
//   renderInfoButton()   the topbar's button on a chat (topbar.js, under the flag,
//                        in place of « In this chat »)
//   the hosted view « info » (right-panel.js): every way into the side panel
//   opens it under the flag. Rows: `data-cfp-output="<postId>"` (a draft: scrolls
//   the thread to its card), `data-cfp-info-toggle` (the topbar button).

import { html, escapeText } from "../utils.js?v=3362";
import { getPosts } from "../posts-store.js?v=3362";
import { getSources } from "../sources-stream.js?v=3362";
import { networkIcon, networkLabel } from "../social-profiles.js?v=3362";
import { firstLine } from "../schedule-engine.js?v=3362";
import {
  registerPanelView,
  openPanelView,
  getPanelView,
  closePanel,
  activeSessionId,
} from "../components/right-panel.js?v=3362";

registerPanelView("info", {
  title: "Outputs and sources",
  render() {
    const sid = activeSessionId();
    const posts = sid ? getPosts(sid) : [];
    const sources = sid ? getSources(sid) : [];
    return html`<div class="cfp-info">
      <header class="cfp-info__head">
        <h2 class="cfp-info__title">Outputs</h2>
        <button type="button" class="ap-icon-button transparent" data-rpanel-close aria-label="Close" title="Close">
          <i class="ap-icon-close" aria-hidden="true"></i>
        </button>
      </header>
      ${posts.map(
        (p) =>
          html`<button type="button" class="cfp-info__row" data-cfp-output="${p.id}">
            <i class="${networkIcon(p.network)}" aria-hidden="true"></i>
            <span>${networkLabel(p.network)}: ${firstLine(p)}</span>
          </button>`,
      )}
      <h2 class="cfp-info__title">Sources</h2>
      ${sources.map((s) => `<p class="cfp-info__row">${escapeText(s.filename)}</p>`)}
    </div>`;
  },
});

export function renderInfoButton() {
  const open = getPanelView()?.name === "info";
  return `<div class="app-topbar__content">
    <button type="button" class="ap-button stroked grey" data-cfp-info-toggle aria-pressed="${open}">
      <i class="ap-icon-folder" aria-hidden="true"></i><span>Outputs</span>
    </button>
  </div>`;
}

document.addEventListener("click", (event) => {
  if (event.target.closest("[data-cfp-info-toggle]")) {
    if (getPanelView()?.name === "info") closePanel();
    else openPanelView("info");
    return;
  }
  const row = event.target.closest("[data-cfp-output]");
  if (row) {
    const card = document.querySelector(`[data-cfp-card="${CSS.escape(row.dataset.cfpOutput)}"]`);
    card?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
});
