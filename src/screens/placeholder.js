import { html } from "../utils.js?v=3118";
import { navigate } from "../router.js?v=3118";
import { isFlagOn } from "../feature-flags.js?v=3118";
import { setTopbarActions } from "../components/topbar.js?v=3118";

// Flag newNav — the pages the new navigation names but the prototype doesn't
// have. One empty state each (design-guidelines empty-states: bare icon, H3, one
// line, no CTA); nothing to do here, so nothing to click. Off the flag, a typed
// URL bounces home like /connectors and /insights.
export const PLACEHOLDERS = {
  "/calendar": { title: "Calendar", icon: "ap-icon-calendar" },
  "/drafts": { title: "Drafts", icon: "ap-icon-note" },
  "/inbox/agents": { title: "Agents", icon: "ap-icon-feature-inbox" },
  "/inbox/escalations": { title: "Escalations", icon: "ap-icon-feature-inbox" },
  "/notifications": { title: "Notifications", icon: "ap-icon-bell" },
  "/add-user": { title: "Add user/profile", icon: "ap-icon-plus" },
  "/account": { title: "User settings", icon: "ap-icon-cog" },
};

export function renderPlaceholder(path) {
  return (_params, target) => {
    if (!isFlagOn("newNav")) {
      navigate("/");
      return;
    }
    const { title, icon } = PLACEHOLDERS[path];
    setTopbarActions(path, "", { left: html`<h1 class="app-topbar__title">${title}</h1>` });
    target.innerHTML = html`
      <section class="placeholder-page">
        <i class="${icon} placeholder-page__icon" aria-hidden="true"></i>
        <h2 class="placeholder-page__title">${title}</h2>
        <p class="placeholder-page__body">This page isn't in the prototype yet.</p>
      </section>
    `;
  };
}
