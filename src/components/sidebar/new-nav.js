// Flag newNav — the two-level navigation. Column 1 is the product's Left Nav
// (Figma V2 Molecules « Left Nav », Archie variant, node 6824:63288; recipe in
// design-guidelines organisms O5): Chats · Publishing › Clips, Calendar, Drafts ·
// Inbox › Agents, Activity, Escalations, Permissions (the last ones under flag agenticInbox), then Notifications, Add user/profile, Help &
// resources and the user. Column 2, on Archie surfaces only, is what the old
// sidebar held for the chats: New chat, Search, the list, Playbooks at the foot.
//
// Pure markup: every click goes through sidebar.js's delegated handler
// (data-sidebar-nav / -new / -toggle / -foot-toggle, plus data-new-nav-group for
// the accordion). Collapse (⌘B, the slip, the R9 auto-collapse) minifies column 1
// only; column 2 stays.

import { isFlagOn } from "../../feature-flags.js?v=3056";
import { inboxNav } from "../../modules/agentic-inbox/state.js?v=3056";

const GROUPS = [
  {
    id: "publishing",
    icon: "ap-icon-feature-publishing",
    label: "Publishing",
    children: [
      { path: "/clips", label: "Clips", match: (p) => p === "/clips" || p.startsWith("/clips/") },
      { path: "/calendar", label: "Calendar" },
      { path: "/drafts", label: "Drafts" },
    ],
  },
  {
    id: "inbox",
    icon: "ap-icon-feature-inbox",
    label: "Inbox",
    children: [
      { path: "/inbox/agents", label: "Agents", match: (p) => p === "/inbox/agents" || p.startsWith("/inbox/agents/") },
      { path: "/inbox/activity", label: "Activity", flag: "agenticInbox" },
      { path: "/inbox/escalations", label: "Escalations" },
      {
        path: "/inbox/permissions",
        label: "Permissions",
        match: (p) => p === "/inbox/permissions" || p.startsWith("/inbox/permissions/"),
        flag: "agenticInbox",
      },
    ],
  },
];

// Column 2 by page. Archie surfaces (chats, Playbooks, and the Topic Feed /
// Connectors / Insights still reachable by URL) get the chats — and light Chats.
// /inbox/* gets the Agentic Inbox column (flag agenticInbox). The other product
// pages get none.
const NON_ARCHIE = /^\/(clips|calendar|drafts|inbox|notifications|add-user|account)(\/|$)/;

export function secondColumn(path) {
  if (!NON_ARCHIE.test(path)) return "chats";
  // Permissions lists the agents itself: column 2 would repeat it.
  if (path.startsWith("/inbox/permissions")) return null;
  if (path.startsWith("/inbox/") && isFlagOn("agenticInbox")) return "inbox";
  return null;
}

// Accordion state: open when a sub-item is current, or when the user opened it.
// Session-local on purpose (no persisted key).
const opened = new Set();
export function toggleNavGroup(id) {
  if (opened.has(id)) opened.delete(id);
  else opened.add(id);
}

const childActive = (c, path) => (c.match ? c.match(path) : path === c.path);

function entry({ icon, label, attrs, active = false, trailing = "" }) {
  return `
    <button type="button" class="new-nav__item ${active ? "is-active" : ""}" ${attrs}
      title="${label}" ${active ? 'aria-current="page"' : ""}>
      <i class="${icon}" aria-hidden="true"></i>
      <span class="new-nav__label">${label}</span>
      ${trailing}
    </button>`;
}

function group(g, path, collapsed) {
  g = { ...g, children: g.children.filter((c) => !c.flag || isFlagOn(c.flag)) };
  const current = g.children.some((c) => childActive(c, path));
  const isOpen = !collapsed && (current || opened.has(g.id));
  // Minified, the group's tile opens its first sub-item (organisms O5).
  const attrs = collapsed
    ? `data-sidebar-nav="${g.children[0].path}" aria-label="${g.label}"`
    : `data-new-nav-group="${g.id}" aria-expanded="${isOpen}"`;
  const subs = isOpen
    ? g.children
        .map((c) => {
          const on = childActive(c, path);
          return `<button type="button" class="new-nav__item new-nav__sub ${on ? "is-active" : ""}"
            data-sidebar-nav="${c.path}" ${on ? 'aria-current="page"' : ""}>${c.label}</button>`;
        })
        .join("")
    : "";
  return `
    <div class="new-nav__group ${isOpen ? "is-open" : ""} ${current ? "has-current" : ""}">
      ${entry({
        icon: g.icon,
        label: g.label,
        attrs,
        trailing: `<i class="ap-icon-chevron-down new-nav__chevron" aria-hidden="true"></i>`,
      })}
      ${subs}
    </div>`;
}

// Column 2 on /inbox/*: one row per agent with its count (grey in Auto, « Off »
// when off). Agents and Escalations stay in column 1 only. Same rows as chats.
function inboxColumn(path) {
  const n = inboxNav();
  const row = ({ to, icon, label, color = "", trailing = "" }) => {
    const on = path === to;
    return `<button type="button" class="app-sidebar__nav-item ${on ? "is-active" : ""}" data-sidebar-nav="${to}"
        ${on ? 'aria-current="page"' : ""}>
        <i class="${icon}" ${color ? `style="color: ${color}"` : ""} aria-hidden="true"></i>
        <span>${label}</span>${trailing}
      </button>`;
  };
  const counter = (count, tone) => (count ? `<span class="ap-counter normal ${tone}">${count}</span>` : "");
  return `
    <div class="new-nav__chats" aria-label="Agentic Inbox">
      <nav class="app-sidebar__nav " aria-label="Agents">
        <span class="new-nav__column-title">Agents</span>
        ${n.agents
          .map((a) =>
            row({
              to: `/inbox/agents/${a.key}`,
              icon: a.icon,
              label: a.name,
              color: a.color,
              trailing: a.off ? `<span class="new-nav__off">Off</span>` : counter(a.count, a.auto ? "grey" : "blue"),
            }),
          )
          .join("")}
      </nav>
    </div>`;
}

// `column`: which column 2 is shown ("chats", "inbox" or null). `parts`: markup
// sidebar.js already renders for the old sidebar (New chat + Search rows, Sort &
// group, the list, the Playbooks row, the Help popmenu) — reused as-is.
export function renderNewNav({ path, collapsed, column, parts }) {
  const chats = column === "chats";
  const notifications = 3; // ponytail: mock count, no notifications store yet
  const rail = `
    <nav class="new-nav__rail ${collapsed ? "is-collapsed" : ""}" aria-label="Main navigation">
      <div class="new-nav__header">
        <button type="button" class="new-nav__logo" data-sidebar-nav="/" aria-label="Archie, go to chats">
          ${
            collapsed
              ? `<i class="ap-icon-feature-archie" aria-hidden="true"></i>`
              : `<img src="assets/logos/archie-wordmark.svg" alt="" />`
          }
        </button>
        <button type="button" class="new-nav__toggle" data-sidebar-toggle
          aria-label="${collapsed ? "Expand navigation" : "Collapse navigation"}"
          title="${collapsed ? "Expand" : "Collapse"} navigation (⌘B)" aria-expanded="${!collapsed}">
          <i class="${collapsed ? "ap-icon-arrow-expand" : "ap-icon-arrow-reduce"}" aria-hidden="true"></i>
        </button>
      </div>
      <div class="new-nav__items">
        ${entry({ icon: "ap-icon-feature-archie", label: "Chats", attrs: 'data-sidebar-nav="/"', active: chats })}
        ${GROUPS.map((g) => group(g, path, collapsed)).join("")}
      </div>
      <div class="new-nav__options">
        ${entry({
          icon: "ap-icon-bell",
          label: "Notifications",
          attrs: `data-sidebar-nav="/notifications" aria-label="Notifications, ${notifications} unread"`,
          active: path === "/notifications",
          trailing: `<span class="ap-counter notif new-nav__counter" aria-hidden="true">${notifications}</span>`,
        })}
        ${entry({ icon: "ap-icon-plus", label: "Add user/profile", attrs: 'data-sidebar-nav="/add-user"', active: path === "/add-user" })}
        <div class="new-nav__help">
          ${entry({
            icon: "ap-icon-question",
            label: "Help &amp; resources",
            attrs: 'data-sidebar-foot-toggle aria-haspopup="menu" aria-expanded="false"',
          })}
          ${parts.helpMenu}
        </div>
        <button type="button" class="new-nav__user ${path === "/account" ? "is-active" : ""}" data-sidebar-nav="/account"
          title="User settings" aria-label="User settings, Matt Bousendorfer">
          <span class="ap-avatar size-24">MB</span>
          <span class="new-nav__user-name">Matt Bousendorfer</span>
        </button>
      </div>
    </nav>`;

  if (column === "inbox") return rail + inboxColumn(path);
  if (!chats) return rail;
  return `${rail}
    <div class="new-nav__chats" aria-label="Chats">
      <nav class="app-sidebar__nav" aria-label="Chat actions">${parts.actions}</nav>
      ${parts.organize}
      <div class="app-sidebar__list" aria-label="Recent chats">${parts.list}</div>
      <nav class="app-sidebar__nav new-nav__chats-foot" aria-label="Playbooks">${parts.playbooks}</nav>
    </div>`;
}
