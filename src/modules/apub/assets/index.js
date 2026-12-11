// APub (flag aPub) — Library (/library) and its Queues (/library/queues[/:id]).
// « assets », never « library »: src/library.js is the ideas. Owned by P3b.
// FEATURES §22 › Library & Queues. Two pages behind one pair of tabs: the
// Asset library (library.js) and the queues (queues.js); this file routes the
// handler contract of ../screen.js to the page on screen.

import { bindSelectDismiss } from "../../../screens/clips/shared.js?v=3281";
import { closeDialog } from "./dialog.js?v=3281";
import * as library from "./library.js?v=3281";
import * as queues from "./queues.js?v=3281";

let unbindSelects = null;
const page = (ctx) => (ctx.surface === "queues" ? queues : library);
const mine = (ctx) => ctx.surface === "assets" || ctx.surface === "queues";

const tab = (ctx, surface, href, label) =>
  `<a class="ap-tabs-tab${ctx.surface === surface ? ' active" aria-current="page' : ""}" href="${href}">${label}</a>`;
const tabs = (ctx) =>
  `<nav class="ap-tabs apub-assets__tabs" aria-label="Library"><div class="ap-tabs-nav">${tab(ctx, "assets", "#/library", "Assets")}${tab(ctx, "queues", "#/library/queues", "Queues")}</div></nav>`;

export function render(target, ctx) {
  unbindSelects ||= bindSelectDismiss(document);
  target.innerHTML = `<div class="apub-assets">${tabs(ctx)}<div data-apub-assets-page></div></div>`;
  page(ctx).render(target.querySelector("[data-apub-assets-page]"), ctx);
}

export function unmount() {
  unbindSelects?.();
  unbindSelects = null;
  closeDialog();
}

export const onClick = (e, ctx) => mine(ctx) && page(ctx).onClick?.(e, ctx);
export const onChange = (e, ctx) => mine(ctx) && page(ctx).onChange?.(e, ctx);
export const onInput = (e, ctx) => mine(ctx) && page(ctx).onInput?.(e, ctx);
