// APub — the ⋯ menus and the repaint that keeps the focus, shared by Drafts and
// the Library (Assets, Queues). A menu is its trigger and its list inside one
// .apub-menu (a split button's chevron included). A page names its hooks by a
// prefix: data-apub-<prefix>-menu on the trigger, data-apub-<prefix>-act on an
// item. Styles: .apub-menu* in apub-assets.css.

import { html, raw } from "../../utils.js?v=3424";

// A DS action dropdown: [act, label, icon?, {disabled, tooltip}?] per item.
export const menuList = (prefix, items, cls = "") =>
  html`<div class="ap-action-dropdown apub-menu__list ${cls}" role="menu" hidden>
    ${items.map(
      ([act, text, icon, o = {}]) =>
        html`<button
          type="button"
          role="menuitem"
          class="ap-action-dropdown-item"
          data-apub-${prefix}-act="${act}"
          ${raw(o.disabled ? "disabled" : "")}
          ${raw(o.tooltip ? html`data-tooltip="${o.tooltip}"` : "")}
        >
          ${icon ? raw(`<i class="${icon}" aria-hidden="true"></i>`) : ""}
          <span class="ap-action-dropdown-item-text"
            ><span class="ap-action-dropdown-item-label-container"
              ><span class="ap-action-dropdown-item-label">${text}</span></span
            ></span
          >
        </button>`,
    )}
  </div>`;

// A ⋯ icon button and its list.
export const menu = (prefix, id, label, items, cls = "") =>
  html`<span class="apub-menu">
    <button
      type="button"
      class="ap-icon-button transparent grey"
      data-apub-${prefix}-menu="${id}"
      aria-label="${label}"
      aria-haspopup="menu"
      aria-expanded="false"
    >
      <i class="ap-icon-more" aria-hidden="true"></i>
    </button>
    ${raw(menuList(prefix, items, cls))}
  </span>`;

const triggerOf = (list) => list.closest(".apub-menu")?.querySelector("[aria-haspopup=menu]");

export function closeMenus(root, except) {
  root?.querySelectorAll(".apub-menu__list:not([hidden])").forEach((m) => {
    if (m === except) return;
    m.hidden = true;
    triggerOf(m)?.setAttribute("aria-expanded", "false");
    triggerOf(m)?.classList.remove("open");
  });
}

// A click: opens or closes the menu of a trigger (true when it was one), or
// closes every menu.
export function menuClick(e, root, prefix) {
  const trigger = e.target.closest(`[data-apub-${prefix}-menu]`);
  if (!trigger) {
    closeMenus(root);
    return false;
  }
  const list = trigger.closest(".apub-menu").querySelector(".apub-menu__list");
  closeMenus(root, list);
  list.hidden = !list.hidden;
  trigger.setAttribute("aria-expanded", String(!list.hidden));
  trigger.classList.toggle("open", !list.hidden);
  // Opened from the keyboard (Enter, Space: no pointer), the focus goes to its first item.
  if (!list.hidden && e.detail === 0) list.querySelector("[role=menuitem]:not([disabled])")?.focus();
  return true;
}

// Escape closes the menu and gives the focus back to its trigger; the arrows,
// Home and End move through its items.
export function menuKeydown(e, root) {
  if (!root) return;
  const list = e.target.closest?.(".apub-menu")?.querySelector(".apub-menu__list:not([hidden])");
  if (e.key === "Escape") {
    const trigger = list && triggerOf(list);
    closeMenus(root);
    return trigger?.focus();
  }
  if (!list || !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
  e.preventDefault();
  const items = [...list.querySelectorAll("[role=menuitem]:not([disabled])")];
  const i = items.indexOf(e.target);
  const next = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key];
  items[(next + items.length) % items.length]?.focus();
}

// A repaint replaces the page: the focused control gets its focus back, found by
// its data-apub-<prefix>-* hook.
export function keepFocus(root, prefix, paint) {
  const el = document.activeElement;
  const hook = root?.contains(el) && [...el.attributes].find((a) => a.name.startsWith(`data-apub-${prefix}-`));
  paint();
  if (hook) root.querySelector(`[${hook.name}="${CSS.escape(hook.value)}"]`)?.focus();
}
