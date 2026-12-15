// FS chatFirstPosts — Publishing, the minimal one (session P3d). Foundation
// stub: a working skeleton for P3d to replace, not the design.
//
//   renderPublishing(params, target)   /publishing while chatFirstPosts is ON and
//                                      aPub OFF (app.js); aPub ON, the route is
//                                      APub's Up next and nothing here shows.
//
// Reads schedule-store, the one stock (a chat's posts land there through
// apub-bridge writeFromChat): what goes out from today on, then what has no date
// (drafts, in review). A post written in a chat reopens it on its card
// (origin.sessionId / postId → cardLink, model.js). Repaints on every store change.

import { html, raw } from "../utils.js?v=3356";
import { navigate } from "../router.js?v=3356";
import { setTopbarActions } from "../components/topbar.js?v=3356";
import { getPosts, subscribe } from "../schedule-store.js?v=3356";
import { startOfDay, firstLine } from "../schedule-engine.js?v=3356";
import { networkLabel } from "../social-profiles.js?v=3356";
import { cardLink } from "../chat-first/model.js?v=3356";

const when = (ts) =>
  new Date(ts).toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

function row(p) {
  const chat = p.origin?.kind === "chat" ? cardLink(p.origin.sessionId, p.origin.postId) : null;
  return html`<li class="publishing__row">
    <span>${networkLabel(p.network)}</span>
    <span>${p.when ? when(p.when) : p.status === "unapproved" ? "In review" : "Draft"}</span>
    <span>${firstLine(p)}</span>
    ${raw(
      chat
        ? html`<button type="button" class="ap-button stroked grey" data-publishing-open="${chat}">
            Open in chat
          </button>`
        : "",
    )}
  </li>`;
}

export function renderPublishing(_params, target) {
  setTopbarActions("/publishing", "", { left: html`<h1 class="app-topbar__title">Publishing</h1>` });
  const paint = () => {
    const upcoming = getPosts({ from: startOfDay(Date.now()).getTime() }).filter((p) => p.status !== "published");
    const undated = getPosts({ status: ["draft", "unapproved"] }).filter((p) => p.when == null);
    target.innerHTML = html`<section class="publishing">
      <h2>Upcoming</h2>
      <ul class="publishing__list">
        ${upcoming.map(row)}
      </ul>
      <h2>Not scheduled</h2>
      <ul class="publishing__list">
        ${undated.map(row)}
      </ul>
    </section>`;
  };
  paint();
  const off = subscribe(paint);
  const onClick = (e) => {
    const open = e.target.closest("[data-publishing-open]");
    if (open) navigate(open.dataset.publishingOpen);
  };
  target.addEventListener("click", onClick);
  return () => {
    off();
    target.removeEventListener("click", onClick);
  };
}
