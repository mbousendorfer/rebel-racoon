// FS chatFirstPosts — the editor on the right (session P3b). Foundation stub: a
// working skeleton for P3b to replace, not the design.
//
//   openPostEditor(sessionId, postId)   opens the side panel on one draft
//   closePostEditor()                   closes it (back to nothing open)
//
// It is the panel's hosted view « editor » (right-panel.js registerPanelView):
// the panel is the shell's grid column, its width, resize and Esc are the
// panel's. The view draws its own head and close (data-rpanel-close), and edits
// the same draft as the card in the thread (posts-store), so an edit here shows
// there. The faithful preview is post-card.js (renderPostCard → renderNetworkLayout).

import { html, raw } from "../utils.js?v=3357";
import { getPosts } from "../posts-store.js?v=3357";
import { networkLabel } from "../social-profiles.js?v=3357";
import { renderPostCard } from "../components/post-card.js?v=3357";
import { registerPanelView, openPanelView, getPanelView, closePanel } from "../components/right-panel.js?v=3357";

registerPanelView("editor", {
  title: "Edit post",
  render({ sessionId, postId }) {
    const post = getPosts(sessionId).find((p) => p.id === postId);
    if (!post) return "";
    return html`<div class="cfp-editor" data-cfp-editor="${post.id}">
      <header class="cfp-editor__head">
        <h2 class="cfp-editor__title">${networkLabel(post.network)} post</h2>
        <button type="button" class="ap-icon-button transparent" data-rpanel-close aria-label="Close" title="Close">
          <i class="ap-icon-close" aria-hidden="true"></i>
        </button>
      </header>
      ${raw(renderPostCard(post, { railActions: [] }))}
    </div>`;
  },
});

export function openPostEditor(sessionId, postId) {
  openPanelView("editor", { sessionId, postId });
}

export function closePostEditor() {
  if (getPanelView()?.name === "editor") closePanel();
}
