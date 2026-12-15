// APub — Agentic Publishing (flag aPub): the route handlers and the event
// plumbing. No session after the foundation edits this file: it dispatches to
// one handler per surface, each in its own folder.
//
// The handler contract (calendar/, drafts/, assets/, agents/ index.js):
//   render(target, ctx)   paint the page into target. ctx = { surface, params,
//                         query (URLSearchParams of the hash), path }.
//   overlay?(ctx)         called after every render, on every APub route: the
//                         panels that open over any surface (?post= is the
//                         Calendar's, ?proposal= the agents').
//   unmount?()            the route is left: remove what render or overlay put
//                         outside target (on <body>).
//   on<Event>?(e, ctx)    the delegated document events while an APub route is
//                         mounted: onClick, onChange, onInput, onKeydown,
//                         onDragstart, onDragover, onDrop, onDragend. Every
//                         handler receives every event and acts on its own
//                         attributes only: data-apub-cal-*, data-apub-drafts-*,
//                         data-apub-assets-*, data-apub-ag-*.
//   onHook?(e, el, ctx)   the agents only: a click on an agentic slot of the
//                         Calendar (hooks.js), whatever the surface. A click on
//                         a <summary> inside one (the Stop menu) stays the
//                         surface's: it opens its menu.
// Any store change (posts, proposals, collections, Topics) or agents' state
// (levels, Pause all, the alert) repaints the page.
//
// Flag OFF: /calendar and /drafts stay the New Nav's placeholders; the other
// routes go home. FS chatFirstPosts with aPub OFF: /calendar is its Publishing,
// the Calendar with the agents cut (ctx.agents false): no brake in the topbar,
// no Needs you counter, no other surface's handler, no hook handed to the agents;
// the Calendar reads ctx.agents for its marks (calendar/model.js).

import { navigate, getPath } from "../../router.js?v=3425";
import { isFlagOn } from "../../feature-flags.js?v=3425";
import { parseHashParams } from "../../url-state.js?v=3425";
import { setTopbarActions } from "../../components/topbar.js?v=3425";
import { renderSidebar } from "../../components/sidebar.js?v=3425";
import { renderPlaceholder } from "../../screens/placeholder.js?v=3425";
import { subscribe as subscribePosts } from "../../schedule-store.js?v=3425";
import { subscribe as subscribeTopics } from "../../topics-store.js?v=3425";
import { subscribe as subscribeProposals } from "./state/proposals.js?v=3425";
import { subscribe as subscribeCollections } from "./state/collections.js?v=3425";
import { subscribe as subscribeAgents, isPaused } from "./agents/state.js?v=3425";
import { HOOK_SELECTOR } from "./hooks.js?v=3425";
import { needsYouCount } from "./agents/needs-you.js?v=3425";
import * as calendar from "./calendar/index.js?v=3425";
import * as drafts from "./drafts/index.js?v=3425";
import * as assets from "./assets/index.js?v=3425";
import * as agents from "./agents/index.js?v=3425";

const SURFACES = {
  upnext: [agents, "Up next"],
  plan: [agents, "The week's plan"],
  agents: [agents, "Agents"],
  activity: [agents, "Agents"], // one title: Agents and Activity are its tabs
  calendar: [calendar, "Calendar"],
  drafts: [drafts, "Drafts"],
  assets: [assets, "Library"],
  queues: [assets, "Library"], // one title: Assets and Queues are the Library's tabs
};
const HANDLERS = [calendar, drafts, assets, agents];
const EVENTS = ["click", "change", "input", "keydown", "dragstart", "dragover", "drop", "dragend"];
const method = (type) => "on" + type[0].toUpperCase() + type.slice(1);

let target = null;
let ctx = null;
const cleanups = [];

export function renderApub(surface) {
  return (params, el) => {
    const agentsOn = isFlagOn("aPub");
    const bare = !agentsOn && surface === "calendar" && isFlagOn("chatFirstPosts");
    if (!agentsOn && !bare) {
      const path = getPath();
      if (surface === "calendar" || surface === "drafts") renderPlaceholder(path)(params, el);
      else navigate("/");
      return;
    }
    const [handler] = SURFACES[surface];
    target = el;
    ctx = { surface, params, query: parseHashParams(), path: getPath(), agents: agentsOn };
    mount();
    paint(handler);
    return teardown;
  };
}

let navCount = -1;
function paint(handler = SURFACES[ctx.surface][0]) {
  if (!target?.isConnected) return;
  // The nav's Up next counter follows Needs you.
  if (ctx.agents && navCount !== (navCount = needsYouCount())) renderSidebar();
  topbar();
  handler.render(target, ctx);
  for (const h of handlers()) h.overlay?.(ctx);
}

// The title, and the brake on every Publishing page, the agents page included.
// Paused, the brakes notice says it with Resume, on Up next, the plan, the
// agents, the Activity and the Calendar. The agents handle the click.
function topbar() {
  if (!ctx.agents) return setTopbarActions(ctx.path, "", { left: `<h1 class="app-topbar__title">Publishing</h1>` });
  const brake = isPaused()
    ? ""
    : `<button type="button" class="ap-button stroked grey" data-apub-ag-pause><i class="ap-icon-pause" aria-hidden="true"></i><span>Pause all publishing</span></button>`;
  setTopbarActions(ctx.path, brake, { left: `<h1 class="app-topbar__title">${SURFACES[ctx.surface][1]}</h1>` });
}

function mount() {
  teardown();
  for (const type of EVENTS) {
    const fn = (e) => dispatch(type, e);
    document.addEventListener(type, fn);
    cleanups.push(() => document.removeEventListener(type, fn));
  }
  const repaint = () => paint();
  for (const sub of [subscribePosts, subscribeTopics, subscribeProposals, subscribeCollections, subscribeAgents])
    cleanups.push(sub(repaint));
}

function dispatch(type, e) {
  const hook = ctx.agents && type === "click" && !e.target.closest?.("summary") && e.target.closest?.(HOOK_SELECTOR);
  if (hook) return agents.onHook?.(e, hook, ctx);
  for (const h of handlers()) h[method(type)]?.(e, ctx);
}

function teardown() {
  for (const off of cleanups.splice(0)) off();
  for (const h of HANDLERS) h.unmount?.();
}

// Without the agents (FS chatFirstPosts), the Calendar is the only surface.
const handlers = () => (ctx?.agents === false ? [calendar] : HANDLERS);
