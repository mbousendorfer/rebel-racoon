// APub (flag aPub) — Drafts (/drafts): the categories and their drafts. Owned
// by P3b. Foundation skeleton: each category with its drafts, then the drafts
// with no category.

import { html, raw } from "../../../utils.js?v=3278";
import { getPosts } from "../../../schedule-store.js?v=3278";
import { list } from "../state/collections.js?v=3278";

const draftRow = (p) =>
  html`<li>
    ${p.network} · ${p.text}${p.origin.kind === "chat" ? ` · Written in a chat (${p.origin.sessionId})` : ""}
  </li>`;

const group = (name, drafts) =>
  html`<section class="apub-drafts__category">
    <h2>${name} (${drafts.length})</h2>
    <ul>
      ${drafts.map(draftRow)}
    </ul>
  </section>`;

export function render(target) {
  const drafts = getPosts({ status: "draft" });
  const categories = list("categories");
  const loose = drafts.filter((p) => !categories.some((c) => c.id === p.categoryId));
  target.innerHTML = html`<div class="apub-drafts">
    ${categories.map((c) =>
      group(
        c.name,
        drafts.filter((p) => p.categoryId === c.id),
      ),
    )}
    ${loose.length ? raw(group("No category", loose)) : ""}
  </div>`;
}
