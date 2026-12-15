// FS chatFirstPosts — the small panel, Outputs and Sources (session P3a,
// FEATURES §23 « Le fil »). It says what the chat holds, in one-line rows.
//
//   renderInfoButton()   the topbar's button on a chat (topbar.js, under the flag,
//                        in place of « In this chat »)
//   the hosted view « info » (right-panel.js): every way into the side panel
//   opens it under the flag. props.all: the sections shown in full.
//
//   `data-cfp-output="<postId>"`  a draft (the post component, thread-cards.js renderPostRow):
//                                 its card comes into view and its editor opens;
//                                 closing the editor comes back to this panel
//   `data-cfp-source="<id>"`      a source: the thread scrolls to where it came in
//   `data-cfp-info-create`        Outputs' +: the composer takes the focus
//   `data-cfp-info-add`           Sources' +: the composer's Add menu opens
//   `data-cfp-info-all="<section>"` Show all, past three rows
//   `data-cfp-info-toggle`        the topbar button

import { html, raw } from "../utils.js?v=3401";
import { getPosts } from "../posts-store.js?v=3401";
import { getThread } from "../assistant.js?v=3401";
import { turnPosts } from "./model.js?v=3401";
import { getSources } from "../sources-stream.js?v=3401";
import { iconFor } from "../file-kinds.js?v=3401";
import { networkLabel } from "../social-profiles.js?v=3401";
import { firstLine } from "../schedule-engine.js?v=3401";
import {
  registerPanelView,
  openPanelView,
  getPanelView,
  closePanel,
  activeSessionId,
} from "../components/right-panel.js?v=3401";
import { renderPostRow, showCard } from "./thread-cards.js?v=3401";
import { openPostEditor } from "./post-editor.js?v=3401";

const SHOWN = 3;

function section({ name, title, plus, rows, empty, all }) {
  const shown = all ? rows : rows.slice(0, SHOWN);
  return html`<section class="cfp-info__section" aria-label="${title}">
    <header class="cfp-info__head">
      <h2 class="cfp-info__title">${title}</h2>
      <button type="button" class="ap-icon-button" ${raw(plus.attr)} aria-label="${plus.label}" title="${plus.label}">
        <i class="ap-icon-plus" aria-hidden="true"></i>
      </button>
    </header>
    ${raw(rows.length ? shown.join("") : empty)}
    ${raw(
      rows.length > SHOWN && !all
        ? html`<button type="button" class="cfp-info__row is-muted" data-cfp-info-all="${name}">
            <i class="ap-icon-view-list" aria-hidden="true"></i
            ><span class="cfp-info__label">Show all ${rows.length}</span>
          </button>`
        : "",
    )}
  </section>`;
}

// The drafts in the order the thread shows them (posts-store keeps the newest
// first), then any draft no turn shows.
function threadOrder(sid) {
  const shown = getThread(sid)
    .filter((m) => m.variant === "draft")
    .flatMap((m) => turnPosts(sid, m));
  return [...shown, ...[...getPosts(sid)].reverse().filter((p) => !shown.includes(p))];
}

// A draft, in the post component at its default size (renderPostRow): its
// stretched button brings the card into view and opens its editor.
function outputRow(post) {
  return html`<div class="cfp-info__post">
    <button
      type="button"
      class="cfp-info__post-open"
      data-cfp-output="${post.id}"
      aria-label="Edit the ${networkLabel(post.network)} post: ${firstLine(post)}"
    ></button>
    ${raw(renderPostRow(post))}
  </div>`;
}

const sourceRow = (s) =>
  html`<button type="button" class="cfp-info__row" data-cfp-source="${s.id}">
    <i class="${iconFor(s.kind)}" aria-hidden="true"></i>
    <span class="cfp-info__label">${s.filename}</span>
  </button>`;

registerPanelView("info", {
  title: "In this chat",
  render({ all = [] } = {}) {
    const sid = activeSessionId();
    const posts = sid ? threadOrder(sid) : [];
    const sources = sid ? getSources(sid) : [];
    return html`<div class="cfp-info">
      <div class="cfp-info__close">
        <button type="button" class="ap-icon-button" data-rpanel-close aria-label="Close" title="Close">
          <i class="ap-icon-close" aria-hidden="true"></i>
        </button>
      </div>
      ${raw(
        section({
          name: "outputs",
          title: "Outputs",
          plus: { attr: "data-cfp-info-create", label: "Write a post" },
          rows: posts.map(outputRow),
          empty: html`<button type="button" class="cfp-info__row is-muted" data-cfp-info-create>
            <i class="ap-icon-pen" aria-hidden="true"></i><span class="cfp-info__label">Create content</span>
          </button>`,
          all: all.includes("outputs"),
        }),
      )}
      ${raw(
        section({
          name: "sources",
          title: "Sources",
          plus: { attr: "data-cfp-info-add", label: "Add a source" },
          rows: sources.map(sourceRow),
          empty: html`<button type="button" class="cfp-info__row is-muted" data-cfp-info-add>
            <i class="ap-icon-plus" aria-hidden="true"></i><span class="cfp-info__label">Add a source</span>
          </button>`,
          all: all.includes("sources"),
        }),
      )}
    </div>`;
  },
});

export function renderInfoButton() {
  const open = getPanelView()?.name === "info";
  return `<div class="app-topbar__content">
    <button type="button" class="ap-button stroked grey" data-cfp-info-toggle aria-pressed="${open}">
      <i class="ap-icon-folder" aria-hidden="true"></i><span>In this chat</span>
    </button>
  </div>`;
}

document.addEventListener("click", (event) => {
  const t = event.target;
  if (t.closest("[data-cfp-info-toggle]")) {
    if (getPanelView()?.name === "info") closePanel();
    else openPanelView("info");
    return;
  }
  const row = t.closest("[data-cfp-output]");
  if (row) {
    showCard(row.dataset.cfpOutput);
    // Closing the editor comes back here, sections as they were shown.
    return openPostEditor(activeSessionId(), row.dataset.cfpOutput, { back: getPanelView()?.props || {} });
  }
  const source = t.closest("[data-cfp-source]");
  if (source) {
    const el = document.querySelector(`[data-intake-source="${CSS.escape(source.dataset.cfpSource)}"]`);
    return el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  const all = t.closest("[data-cfp-info-all]");
  if (all) {
    const props = getPanelView()?.props || {};
    return openPanelView("info", { ...props, all: [...(props.all || []), all.dataset.cfpInfoAll] });
  }
  if (t.closest("[data-cfp-info-create]")) return document.querySelector("#assistantInput")?.focus();
  if (t.closest("[data-cfp-info-add]")) document.querySelector("[data-assistant-attach-toggle]")?.click();
});
