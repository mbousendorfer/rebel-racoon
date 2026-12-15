import { html, raw, escapeHtml } from "../utils.js?v=3400";
import { conceptText } from "../concepts.js?v=3400";
import { subscribe as subscribeThread } from "../assistant.js?v=3400";
import { subscribe as subscribeContexts } from "../contexts-store.js?v=3400";
import { subscribe as subscribeProfiles } from "../social-profiles.js?v=3400";
import { getPath } from "../router.js?v=3400";
import { parseHashParams } from "../url-state.js?v=3400";
import { attachImageToDraft, subscribe as subscribePostsStore } from "../posts-store.js?v=3400";
import { onFeedbackClick } from "./feedback-control.js?v=3400";
// Shared compact idea card — same component the standalone Ideas page uses.
import { isSidebarCollapsed, setSidebarCollapsed, isAutoCollapsed } from "./sidebar.js?v=3400";
import {
  getSources as getStreamSources,
  subscribeSources,
  updateSourceClips,
  removeSources,
  renameSource,
} from "../sources-stream.js?v=3400";
import { open as openAddSourceModal } from "./add-source-modal.js?v=3400";
import { open as openRenameModal } from "./rename-modal.js?v=3400";
import { askConnector } from "../connector-ask.js?v=3400";
import { open as openConnectorsModal } from "./connectors-modal.js?v=3400";
import { addMention as addComposerMention } from "../composer-mentions.js?v=3400";
import { getIdeas, removeIdeasForSources, subscribe as subscribeIdeas } from "../library.js?v=3400";
import { isFlagOn } from "../feature-flags.js?v=3400";
import { editingIn } from "../chat-first/model.js?v=3400";

// The ideas of the chat the panel is looking at.
//
// This used to be `mocks.ideas` — a flat union of EVERY session's ideas — so a
// chat's Ideas tab listed other chats' ideas, and its counts were the account's,
// not the conversation's. Ideas belong to the session that produced them
// (docs/reference/CONCEPTS.md §3), so the panel reads them from that session.
// Resolved per call rather than cached: the panel outlives any single route,
// and `activeSessionId()` is what tells it which chat is on screen. First-time
// mode needs no special case — library.js seeds empty there.
export function sessionIdeas() {
  const sid = activeSessionId();
  return sid ? getIdeas(sid) : [];
}
import { open as openConfirmModal } from "./confirm-modal.js?v=3400";
import { showToast } from "./toast.js?v=3400";
import { isOverlayEscape } from "../modal-coordinator.js?v=3400";
import { closeAllSourceMenus, renderSourcesView } from "./right-panel/sources-view.js?v=3400";
import {
  chatLineage,
  focusPosts,
  renderFocusHead,
  renderAllIdeas,
  renderIdeaFocus,
  renderRootView,
  renderSourceFocus,
} from "./right-panel/focus-view.js?v=3400";
import { getPosts } from "../posts-store.js?v=3400";
import { getThread } from "../assistant.js?v=3400";
import {
  collectAllClips,
  renderIdeasView,
  toggleClipWhyInPlace,
  toggleIdeaFeedback,
  toggleWhyOpen,
} from "./right-panel/ideas-view.js?v=3400";
import {
  cancelEdit,
  commitEdit,
  editingPostId,
  handleDraftsClick,
  onSectionDelete,
  onSectionSave,
  onSectionSchedule,
  renderDraftsView,
  resetDraftsView,
  selectedDraftIds,
  setDraftsFilter,
  setDraftsNetwork,
  setNetworkSelection,
  visibleNetworkPosts,
} from "./right-panel/drafts-view.js?v=3400";

// Global Right Panel — slides in from the right edge of the viewport, overlays
// the session workspace, hosts two modes:
//   • 'drafts' — the AI's batch result (editable BatchCards, network-grouped,
//                Schedule N posts CTA).
//   • 'ideas'  — compact searchable Ideas library that injects a chosen idea
//                into the chat (Lot 5).
//
// State lives module-local; subscribers (the in-thread Drafts summary card,
// any future topbar pills, the assistant bubble) notify on transitions.
//
// Lot 4.2 — DraftsView renders network-grouped BatchCards from the active
// batch's assistant message. Selection state lives in this module and
// resets per batch. The Schedule button is wired but the modal lands in
// Lot 9; until then it shows a toast.

const PANEL_ID = "rightPanel";

// Resize-handle bounds. The width is driven by the (viewport − sidebar) / 3
// formula in layout.css (floor 610px, 380px under 1280px); the runtime override is only
// set transiently while the user drags the handle and is reset on
// every panel open so the formula reasserts as the canonical default.
const PANEL_MIN_WIDTH = 380;
const PANEL_MAX_RIGHT_GAP = 400; // leave at least this much for sidebar+content

// Ideas-mode local UI state — filter chip + search query + sort axis +
// the id of the single card currently expanded (accordion: only one open
// at a time). Survives across renderPanel() calls but is reset when the
// panel re-opens in a fresh session via renderIdeasBodyOnly().
export let ideasFilter = "all";

// Outputs sub-view inside Ideas mode — "ideas" or "clips". Unifies the
// two AI-extracted output types of a source under one persistent surface
// so users keep their workflow continuity (PDF 06.B flow). When the
// session's sources gain clips for the first time, the panel auto-flips
// to the Clips tab so the result feels surfaced rather than buried.
export let outputsView = "ideas";

// Per-clip selection inside the Clips tab — Set<clipId>. Multi-select
// drives the sticky footer "Draft posts from N clips" CTA.
export let clipSelection = new Set();

let state = {
  mode: null, // 'overview' | 'drafts' | 'ideas' | 'sources' | null
  activeBatchRef: null, // { sessionId, messageId } | null
  // Flag contentPanel — the one object open: null (« In this chat »), or
  // { kind: "all" | "batch" (a drafts turn, by its first draft's id) | "post" | "idea" | "source", id }.
  // `mode` follows it (MODE_OF), so the stores' repaints and `?panel=` keep working.
  focus: null,
  // FS chatFirstPosts — mode "hosted": a view another module registers
  // (registerPanelView) fills the panel. { name, props, sid }.
  hosted: null,
};

// FS chatFirstPosts — the panel hosts the views of chat-first/: « info » (the
// small panel, info-panel.js) and « editor » (post-editor.js). Under the flag
// every other way into the panel opens « info » (openMode). Not in the URL: a
// reload closes it, and leaving the chat does too (syncFromUrl).
//   view = { title, render(props) → html } — the view draws its own head and
//   close (data-rpanel-close), and wires its own data-* by delegation.
const VIEWS = new Map();
export function registerPanelView(name, view) {
  VIEWS.set(name, view);
}
export function openPanelView(name, props = {}) {
  openMode("hosted", { hosted: { name, props, sid: activeSessionId() }, rebind: false });
}
export function getPanelView() {
  return state.mode === "hosted" ? state.hosted : null;
}

const MODE_OF = { all: "drafts", batch: "drafts", post: "drafts", ideas: "ideas", idea: "ideas", source: "sources" };
const focusToString = (f) => (f ? `${f.kind}:${f.id || ""}` : "");
function readUrlFocus() {
  const [kind, id] = (parseHashParams().get("focus") || "").split(/:(.*)/s);
  return MODE_OF[kind] ? { kind, id: id || "" } : null;
}

export function getFocus() {
  return state.mode ? state.focus : null;
}

// What the open object narrows the views to (flag contentPanel): the posts of
// a drafts turn, one idea, one source's clips. null = everything.
export function getPanelScope() {
  const f = state.mode && isFlagOn("contentPanel") ? state.focus : null;
  if (!f || f.kind === "all" || f.kind === "ideas") return null;
  if (f.kind === "idea") return { ideaIds: new Set([f.id]) };
  if (f.kind === "source") return { sourceId: f.id };
  return { postIds: new Set(focusPosts(f, chatLineage(activeSessionId())).map((p) => p.id)) };
}

// ── URL persistence ───────────────────────────────────────────────────
// The user-facing panel modes (drafts / ideas / sources) are encoded in
// the hash query as `?panel=<mode>` so the panel re-opens on reload and
// deep-links work.
// `overview` is « In this chat », the root, under the contentPanel flag (focus-view.js).
const VALID_URL_MODES = new Set(["overview", "drafts", "ideas", "sources"]);

// pushState, not a hash navigation: a `hashchange` makes the router re-render
// the whole session screen, which rebuilt the thread and lost its scroll on
// every tab switch. pushState fires no hashchange, and Back still walks the
// panel's history (the hashchange it fires goes through syncFromUrl).
function writeUrlPanel(mode, { replace = false } = {}) {
  const params = parseHashParams();
  if (mode && VALID_URL_MODES.has(mode)) {
    params.set("panel", mode);
  } else {
    params.delete("panel");
  }
  const focus = mode && isFlagOn("contentPanel") ? focusToString(state.focus) : "";
  if (focus) params.set("focus", focus);
  else params.delete("focus");
  const qs = params.toString();
  const next = `#${getPath()}${qs ? `?${qs}` : ""}`;
  // A correction (a gone object moved up, a link without its focus) replaces the
  // entry: pushing it would trap Back on the stale URL.
  if (window.location.hash !== next) history[replace ? "replaceState" : "pushState"](history.state, "", next);
}

function readUrlPanel() {
  const m = parseHashParams().get("panel");
  return VALID_URL_MODES.has(m) ? m : null;
}

// Sync internal state to the URL `panel` param. Called on boot AND on
// hashchange so back/forward buttons work. No-op when state already
// matches (avoids infinite write → hashchange → write loops).
// Skipped off-session — the panel is a session-scoped affordance, so a
// stray `?panel=drafts` on /contexts shouldn't pop the panel.
function syncFromUrl() {
  if (!/^\/session\//.test(getPath())) {
    // The panel is a session-scoped affordance — close it when navigating
    // off a session (Playbooks, Settings, Dashboard…). skipUrl so we don't
    // rewrite the new route's hash.
    if (state.mode) closePanel({ skipUrl: true });
    return;
  }
  // A hosted view isn't in the URL: it stays while its chat does.
  if (state.mode === "hosted") {
    if (state.hosted?.sid !== activeSessionId()) closePanel({ skipUrl: true });
    return;
  }
  const urlMode = readUrlPanel();
  if (isFlagOn("contentPanel")) {
    const urlFocus = readUrlFocus();
    if (!urlMode) {
      if (state.mode) closePanel();
    } else if (
      urlMode !== state.mode ||
      focusToString(urlFocus) !== focusToString(state.focus) ||
      renderedSid !== activeSessionId() // another chat, same panel URL: its own content
    ) {
      openFocus(urlFocus, { replace: true });
    }
    return;
  }
  if (urlMode === state.mode) return;
  if (urlMode === "drafts") openDrafts(null);
  else if (urlMode === "ideas") openIdeas();
  else if (urlMode === "sources") openSources();
  else if (state.mode && VALID_URL_MODES.has(state.mode)) closePanel();
}

// Per-batch selection — Map<"sessionId::messageId", Set<postId>>. Defaults
// to all-selected the first time a batch is shown so the Schedule CTA is
// active out of the box.
// Subscriber bookkeeping — when the panel is open in Drafts mode we listen
// to the assistant thread so the panel re-renders when the batch's status
// changes (e.g. additional drafts land).
let unsubscribeActiveThread = null;
const subs = new Set();

function notify() {
  for (const fn of subs) fn(state);
}

export function getMode() {
  return state.mode;
}

export function getActiveBatchRef() {
  return state.activeBatchRef;
}

export function subscribe(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}

// Minimum comfortable width for the chat column. Only when opening the
// panel alongside an expanded sidebar would squeeze the conversation below
// this floor do we auto-collapse the sidebar to claw back room. On a wide
// viewport there's plenty of space, so the sidebar stays put.
const CHAT_MIN_WIDTH_PX = 560;
// Floor of the panel-width formula in layout.css (--app-right-panel-floor:
// 610px, 380px under 1280px). Mirrored here so the predicted chat width
// matches the rendered grid.
const panelFormulaFloor = (vw) => (vw < 1280 ? 380 : 610);

// Predict the chat column's width *if the sidebar were to stay expanded*
// while the panel is open, mirroring the layout.css grid formula:
//   chat = viewport − sidebar(expanded) − panel
// where panel = the user's drag override if set, else
//   max(PANEL_FORMULA_FLOOR, (viewport − sidebar) / 3).
// Computed (not measured) so it's immune to the grid-template-columns
// transition still being mid-flight when we're called on open.
function predictedChatWidthWithSidebarExpanded() {
  const shell = document.getElementById("appShell");
  const vw = window.innerWidth;
  const css = getComputedStyle(document.documentElement);
  const sidebar = parseFloat(css.getPropertyValue("--app-sidebar-width")) || 260;
  const override = shell?.style.getPropertyValue("--app-right-panel-width-runtime");
  const panel = override ? parseFloat(override) : Math.max(panelFormulaFloor(vw), (vw - sidebar) / 3);
  return vw - sidebar - panel;
}

// Auto-collapse the sidebar only when the chat column would otherwise dip
// below CHAT_MIN_WIDTH_PX. Marked `auto` so a later widen can undo it (see
// syncSidebarToWidth). We don't run on mode swaps inside an already-open
// panel — only on the closed → open transition (and on resize).
function maybeCollapseSidebar() {
  if (!state.mode) return;
  if (isSidebarCollapsed()) return;
  if (predictedChatWidthWithSidebarExpanded() >= CHAT_MIN_WIDTH_PX) return;
  setSidebarCollapsed(true, { auto: true });
}

// Keep the sidebar in step with the viewport while a panel is open: collapse
// when the chat would get cramped, and re-expand when there's room again —
// but only if *we* collapsed it (isAutoCollapsed). A sidebar the user closed
// by hand stays closed. Closing the panel deliberately doesn't restore here
// (the user re-opens manually), so this is a no-op without an open panel.
function syncSidebarToWidth() {
  if (!state.mode) return;
  const roomy = predictedChatWidthWithSidebarExpanded() >= CHAT_MIN_WIDTH_PX;
  if (!roomy) {
    maybeCollapseSidebar();
  } else if (isAutoCollapsed()) {
    setSidebarCollapsed(false, { auto: true });
  }
}

function maybeCollapseSidebarOnOpen(prevMode) {
  if (prevMode !== null) return; // mode swap, not an open
  maybeCollapseSidebar();
}

// Track the element that had focus when the panel opened so we can
// return focus to it on close. Only captured on a fresh open (prev=null);
// mode swaps reuse the original snapshot.
let lastFocusBeforeOpen = null;

function snapshotFocusOnOpen(prevMode) {
  if (prevMode !== null) return;
  const active = document.activeElement;
  lastFocusBeforeOpen = active instanceof HTMLElement ? active : null;
}

function restoreFocusOnClose() {
  const target = lastFocusBeforeOpen;
  lastFocusBeforeOpen = null;
  if (!target || typeof target.focus !== "function") return;
  if (!document.body.contains(target)) return;
  try {
    target.focus({ preventScroll: true });
  } catch {
    // ignore — element may have been removed mid-frame
  }
}

// Open in Drafts mode pinned to a specific assistant message in a session.
// Called by the in-thread Drafts summary card (Lot 4.3).
export function openDrafts(activeBatchRef) {
  // contentPanel: the drafts turn itself (its thread card stays pressed), or all of them.
  if (isFlagOn("contentPanel")) {
    const id = activeBatchRef?.messageId;
    focusKey = id ? `drafts:${id}` : null;
    // A drafts turn is named by its first draft: message ids are minted per load.
    const first = id && getThread(activeBatchRef.sessionId).find((m) => m.id === id)?.drafts?.[0]?.id;
    openFocus(first ? { kind: "batch", id: first } : { kind: "all", id: "" });
    return;
  }
  openMode("drafts", { activeBatchRef, rebind: true });
}

// Open the panel on one object (flag contentPanel); null = « In this chat ».
function openFocus(focus, { replace = false } = {}) {
  // Each object is its own place: the drafts filters and the selections don't follow.
  if (focusToString(focus) !== focusToString(state.focus) || !state.mode) {
    resetDraftsView();
    clipSelection = new Set();
  }
  openMode(MODE_OF[focus?.kind] || "overview", { focus, rebind: true, replace });
}

// The topbar's « In this chat ».
export function openRoot() {
  focusKey = null;
  openFocus(null);
}

// The body every open* shares. Per mode: `activeBatchRef` (Drafts keeps the
// current one when none is given), `view` (the Ideas sub-view, set before the
// sidebar collapses, as before), `rebind` (Drafts and Overview follow the
// thread; the others leave its subscription as it was).
function openMode(mode, { activeBatchRef, view, rebind = false, focus = null, replace = false, hosted = null } = {}) {
  // FS chatFirstPosts: the side panel is the small one; « In this chat » and the
  // Drafts / Ideas views never open (a stale ?panel= link included). One
  // exception, Clips being out of its first pass: a source's own view (its clips,
  // Draft posts from them) still opens, so a chat of clips doesn't break.
  if (mode !== "hosted" && isFlagOn("chatFirstPosts") && focus?.kind !== "source") return openPanelView("info");
  const prev = state.mode;
  if (prev === null) resetPanelWidthOverride();
  snapshotFocusOnOpen(prev);
  state = { mode, activeBatchRef: activeBatchRef || state.activeBatchRef, focus, hosted };
  if (view) outputsView = view;
  maybeCollapseSidebarOnOpen(prev);
  if (rebind) rebindThread();
  renderPanel();
  notify();
  writeUrlPanel(state.mode, { replace }); // renderPanel may have moved a gone focus up
}

export function openIdeas() {
  if (isFlagOn("contentPanel")) return openRoot();
  openMode("ideas", { view: "ideas" });
}

// Same surface as openIdeas (mode: "ideas"), but lands the user on the
// Clips sub-tab. Used by the source-intake bubble's "M clips" pill so
// the user goes directly to the clips view for the source they just
// attached.
export function openClips() {
  if (isFlagOn("contentPanel")) return openRoot();
  openMode("ideas", { view: "clips" });
}

// Sources mode — shows the list of sources currently attached to the
// active session. Distinct surface from Outputs (Ideas/Clips) since a
// source is an INPUT to the conversation, not an AI-generated output.
// An inline reference in Archie's message (chat-refs.js) was clicked: open the
// panel on the object's own surface, then pulse + scroll to its card.
const FOCUS_ATTR = {
  post: "data-post-id",
  idea: "data-idea-id",
  source: "data-source-id",
  clip: "data-clip-id",
};
export function focusInPanel(kind, id) {
  focusManyInPanel(kind, [id]);
}

// Which thread card the panel was opened from (flag contentPanel) — that card
// shows .is-active while the panel stays on it. Cleared on close and on any
// move inside the panel.
let focusKey = null;
export function getFocusKey() {
  return state.mode ? focusKey : null;
}

// A whole batch (the ideas of one source, the drafts of one turn…): open the
// object's surface, pulse every card of it, scroll to the first. `key` names
// the thread card it came from.
export function focusManyInPanel(kind, ids, key = null) {
  // FS chatFirstPosts: a draft is its card in the thread; an edit asked in the
  // chat opens nothing on the side (the reply names the post, its link scrolls).
  if (kind === "post" && isFlagOn("chatFirstPosts")) return;
  if (isFlagOn("contentPanel")) {
    focusKey = key;
    openFocus(focusFor(kind, ids));
    if (FOCUS_ATTR[kind]) pulseInPanel(ids.map((id) => `[${FOCUS_ATTR[kind]}="${CSS.escape(id)}"]`).join(","));
    return;
  }
  if (!FOCUS_ATTR[kind]) return;
  focusKey = key;
  if (kind === "post") openDrafts();
  else if (kind === "idea") openIdeas();
  else if (kind === "clip") openClips();
  else openSources();
  pulseInPanel(ids.map((id) => `[${FOCUS_ATTR[kind]}="${CSS.escape(id)}"]`).join(","));
}

// The object a thread card, a chat reference or a row opens (flag contentPanel):
// a draft opens the drafts turn that wrote it, ideas their source when they
// share one, a clip its video. "root" is « In this chat ».
function focusFor(kind, ids) {
  const sid = activeSessionId();
  const L = chatLineage(sid);
  const [id] = ids;
  if (kind === "all" || kind === "ideas") return { kind, id: "" };
  if (kind === "source" || kind === "idea" || kind === "batch") {
    if (kind !== "idea" || ids.length === 1) return id ? { kind, id } : null;
    const src = L.idea(id)?.sourceIds?.[0];
    return src && ids.every((i) => L.idea(i)?.sourceIds?.[0] === src) ? { kind: "source", id: src } : null;
  }
  if (kind === "post") {
    const batch = L.batchOf(id);
    if (batch && L.postsOfBatch(batch.id).length && ids.every((i) => L.batchOf(i) === batch))
      return { kind: "batch", id: batch.drafts[0].id };
    return { kind: "post", id: ids.join(",") }; // drafts written outside a turn (Regenerate)
  }
  if (kind === "clip") {
    const src = getStreamSources(sid).find((s) => (s.clips || []).some((c) => c.id === id));
    return src ? { kind: "source", id: src.id } : null;
  }
  return null;
}

// An object gone (deleted) or emptied (its drafts scheduled): one level up,
// to the idea or the video its drafts came from, else « In this chat ».
function resolveFocus(sid, L) {
  const f = state.focus;
  if (!f || f.kind === "all" || f.kind === "ideas") return f;
  if (f.kind === "source") return L.source(f.id) ? f : null;
  if (f.kind === "idea") return L.idea(f.id) ? f : null;
  if (focusPosts(f, L).length) return f;
  const ids = f.kind === "batch" ? (L.batchOf(f.id)?.drafts || []).map((d) => d.id) : f.id.split(",");
  const post = getPosts(sid).find((p) => ids.includes(p.id));
  const ideaId = post?.ideaIds?.find((i) => L.idea(i));
  if (ideaId) return { kind: "idea", id: ideaId };
  const direct = post && L.directSourceOf(post);
  return direct ? { kind: "source", id: direct.id } : null;
}

// Wait for the panel re-render, then pulse the target cards (`.is-focused`).
function pulseInPanel(selector) {
  if (!selector) return;
  requestAnimationFrame(() => {
    const cards = [...(document.querySelector(".app-right-panel")?.querySelectorAll(selector) || [])];
    if (!cards.length) return;
    for (const card of cards) {
      card.classList.remove("is-focused");
      void card.offsetWidth;
      card.classList.add("is-focused");
    }
    cards[0].scrollIntoView({ behavior: "smooth", block: "center" });
  });
}

export function openSources() {
  if (isFlagOn("contentPanel")) return openRoot();
  openMode("sources");
}

export function closePanel({ skipUrl = false } = {}) {
  focusKey = null;
  const wasUserMode = VALID_URL_MODES.has(state.mode);
  state = { ...state, mode: null, focus: null, hosted: null };
  if (unsubscribeActiveThread) {
    unsubscribeActiveThread();
    unsubscribeActiveThread = null;
  }
  renderPanel();
  notify();
  // Only clear the `panel` URL param if we were in a user-toggleable mode.
  // `skipUrl` is used when closing as a side-effect of navigating off a
  // session — the new route owns the URL, we mustn't rewrite it.
  if (wasUserMode && !skipUrl) writeUrlPanel(null);
  // Return focus to the element that had it before the panel opened so
  // keyboard users don't get marooned. Modal-coordinator does this
  // automatically for modals; the right-panel is a push panel so we
  // mirror the pattern here.
  restoreFocusOnClose();
}

function setMode(mode) {
  if (mode !== "drafts" && mode !== "ideas") return;
  state = { ...state, mode };
  rebindThread();
  renderPanel();
  notify();
}

// Subscribe to the active session's thread so the panel reflects late-
// landing batch changes. Tear down + re-create on every mode flip / batch
// switch so we never leak listeners across sessions.
function rebindThread() {
  if (unsubscribeActiveThread) {
    unsubscribeActiveThread();
    unsubscribeActiveThread = null;
  }
  // Under contentPanel every view reads the thread (a drafts turn, the path to
  // it), so any open panel follows it.
  if (isFlagOn("contentPanel")) {
    const sid = activeSessionId();
    if (sid) unsubscribeActiveThread = subscribeThread(sid, () => state.mode && renderPanel());
    return;
  }
  if (state.mode !== "drafts" || !state.activeBatchRef?.sessionId) return;
  unsubscribeActiveThread = subscribeThread(state.activeBatchRef.sessionId, () => {
    if (state.mode === "drafts") renderPanel();
  });
}

export function init() {
  let el = document.getElementById(PANEL_ID);
  if (!el) {
    el = document.createElement("aside");
    el.id = PANEL_ID;
    el.className = "app-right-panel";
    // The aria-label is updated per mode in renderPanel() below — this
    // is just the initial value for when the panel is hidden.
    el.setAttribute("aria-label", "Side panel");
    el.hidden = true;
    // Lot 17.d — mount inside #appShell so the panel becomes a grid cell
    // (row 2, column 3). Falls back to <body> if the shell isn't there yet
    // (shouldn't happen in normal boot order, but defensive).
    const shell = document.getElementById("appShell") || document.body;
    shell.appendChild(el);
  }
  // Drop any leftover persisted width from the pre-formula era so the
  // (viewport − sidebar) / 2 default takes hold on first paint.
  resetPanelWidthOverride();

  // Resize handle — mousedown begins drag, document-level mousemove +
  // mouseup tracks until release.
  el.addEventListener("mousedown", (event) => {
    if (event.target.closest("[data-rpanel-resize]")) {
      startResizeDrag(event);
    }
  });

  // Drag & drop an image straight onto a draft's empty media slot.
  //
  // Delegated on the panel root so it survives every re-render, and DRAG EVENTS
  // ONLY — `bindDropzone` is deliberately not used here because its click
  // handler fires the file input for any click inside the zone, which would make
  // pressing Generate open a file picker.
  //
  // dragenter/dragover must both preventDefault or the browser refuses the drop
  // and navigates to the file instead. `dragleave` fires when moving onto a
  // CHILD, so it only clears the highlight once the pointer has actually left
  // the slot's box (relatedTarget check).
  const dropSlot = (event) => event.target.closest?.("[data-post-drop]");
  const overDrag = (event) => {
    const slot = dropSlot(event);
    if (!slot) return;
    event.preventDefault();
    slot.classList.add("is-dragover");
  };
  el.addEventListener("dragenter", overDrag);
  el.addEventListener("dragover", overDrag);
  el.addEventListener("dragleave", (event) => {
    const slot = dropSlot(event);
    if (!slot) return;
    if (event.relatedTarget && slot.contains(event.relatedTarget)) return;
    slot.classList.remove("is-dragover");
  });
  el.addEventListener("drop", (event) => {
    const slot = dropSlot(event);
    if (!slot) return;
    event.preventDefault();
    slot.classList.remove("is-dragover");
    const sid = activeSessionId();
    const file = Array.from(event.dataTransfer?.files || []).find((f) => f.type.startsWith("image/"));
    if (!sid || !file) return;
    // Same throwaway object URL as the file-picker path (onPostImageUpload):
    // never revoked, because the card keeps rendering it as its src.
    attachImageToDraft(sid, slot.dataset.postDrop, URL.createObjectURL(file));
    renderPanel();
  });

  el.addEventListener("click", (event) => {
    // Auto-commit any in-progress edit when the click lands outside the
    // current editor + its Save/Cancel buttons. Falls through so a click
    // on another card's pen icon (or any other action) still routes
    // through the normal handlers below.
    if (editingPostId) {
      const insideCurrent = event.target.closest(
        `[data-post-editor="${editingPostId}"], [data-post-edit-save="${editingPostId}"], [data-post-edit-cancel="${editingPostId}"]`,
      );
      if (!insideCurrent) commitEdit(editingPostId);
    }
    // Shared "how's this?" feedback control (drafts + clip thumbs/reasons).
    // Handled first so the thumb/chip/Send clicks update in place and bail
    // before the per-card action handlers below.
    if (onFeedbackClick(event)) return;
    if (event.target.closest("[data-rpanel-close]")) {
      closePanel();
      return;
    }
    // Header tabs + Overview links (flag contentPanel).
    const goto = event.target.closest("[data-rpanel-goto]");
    if (goto) {
      openTab(goto.dataset.rpanelGoto);
      if (goto.dataset.rpanelGotoFilter) {
        setDraftsFilter(goto.dataset.rpanelGotoFilter);
        renderPanel();
      }
      return;
    }
    const focus = event.target.closest("[data-rpanel-focus]");
    if (focus) {
      const [kind, id] = focus.dataset.rpanelFocus.split(/:(.*)/s);
      focusInPanel(kind, id);
      return;
    }
    const tab = event.target.closest("[data-rpanel-tab]");
    if (tab) {
      setMode(tab.dataset.rpanelTab);
      return;
    }
    // Drafts filter chips — status + network.
    const filterChip = event.target.closest("[data-rpanel-drafts-filter]");
    if (filterChip) {
      setDraftsFilter(filterChip.dataset.rpanelDraftsFilter);
      renderPanel();
      return;
    }
    const networkChip = event.target.closest("[data-rpanel-drafts-network]");
    if (networkChip) {
      setDraftsNetwork(networkChip.dataset.rpanelDraftsNetwork);
      renderPanel();
      return;
    }
    if (event.target.closest("[data-rpanel-drafts-clear]")) {
      setDraftsFilter("all");
      setDraftsNetwork("all");
      renderPanel();
      return;
    }
    // Per-network section bulk actions (live in each section header).
    const sectionSaveBtn = event.target.closest("[data-rpanel-section-save]");
    if (sectionSaveBtn) {
      onSectionSave(sectionSaveBtn.dataset.rpanelSectionSave);
      return;
    }
    const sectionScheduleBtn = event.target.closest("[data-rpanel-section-schedule]");
    if (sectionScheduleBtn) {
      onSectionSchedule(sectionScheduleBtn.dataset.rpanelSectionSchedule);
      return;
    }
    const sectionDeleteBtn = event.target.closest("[data-rpanel-section-delete]");
    if (sectionDeleteBtn) {
      onSectionDelete(sectionDeleteBtn.dataset.rpanelSectionDelete);
      return;
    }
    // Click anywhere on a section band (the separator) toggles select-all
    // for that network — except on the checkbox itself (its native change
    // event owns that) or on a bulk-action button.
    const sectionBand = event.target.closest("[data-rpanel-drafts-band]");
    if (
      sectionBand &&
      !event.target.closest(".ap-checkbox-container") &&
      !event.target.closest("button, [data-tooltip]")
    ) {
      const network = sectionBand.dataset.rpanelDraftsBand;
      const visible = visibleNetworkPosts(network);
      const allSelected = visible.length > 0 && visible.every((p) => selectedDraftIds.has(p.id));
      setNetworkSelection(network, !allSelected);
      return;
    }
    if (handleDraftsClick(event)) return;
    // Sources mode — "Attach source" is a 3-method menu; each item opens
    // its own dedicated add-source modal (upload / url / paste text)
    // scoped to the active session. The upload pipeline creates sources
    // directly in this session's list, and the source-stream subscription
    // below repaints the panel.
    const attachMethod = event.target.closest("[data-rpanel-attach-method]");
    if (attachMethod) {
      const sid = activeSessionId();
      if (!sid) return;
      attachMethod.closest("details")?.removeAttribute("open");
      openAddSourceModal({
        tab: attachMethod.dataset.rpanelAttachMethod,
        currentSessionId: sid,
      });
      return;
    }
    // "Connect" in the Live connectors head — open the connectors modal scoped
    // to this chat (Try-in-chat will ask here, no navigation).
    if (event.target.closest("[data-rpanel-open-connectors]")) {
      openConnectorsModal({ currentSessionId: activeSessionId() });
      return;
    }
    // Live connector "Ask" — a connected connector is a queryable live source.
    // Launch the in-chat ask flow and close the panel so the chat is visible.
    const askConnBtn = event.target.closest("[data-rpanel-ask-connector]");
    if (askConnBtn) {
      const sid = activeSessionId();
      const id = askConnBtn.dataset.rpanelAskConnector;
      if (sid && id) {
        askConnector(sid, id);
        closePanel();
      }
      return;
    }
    // Source card kebab (…) — toggle its dropdown, one open at a time.
    const sourceMoreBtn = event.target.closest("[data-rpanel-source-more]");
    if (sourceMoreBtn) {
      const menu = document.getElementById(sourceMoreBtn.getAttribute("aria-controls"));
      const willOpen = !!menu && menu.hidden;
      closeAllSourceMenus(willOpen ? menu : null);
      if (menu) {
        menu.hidden = !willOpen;
        sourceMoreBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
      }
      return;
    }
    // Kebab → Open in Clips — the video's project in the Clips space.
    const sourceClipsBtn = event.target.closest("[data-rpanel-source-clips]");
    if (sourceClipsBtn) {
      const sid = activeSessionId();
      closeAllSourceMenus();
      if (!sid) return;
      const src = getStreamSources(sid).find((s) => s.id === sourceClipsBtn.dataset.rpanelSourceClips);
      if (!src) return;
      import("../screens/clips/open-in-clips.js?v=3400").then(({ openInClips }) => openInClips(sid, src));
      return;
    }
    // Kebab → Reanalyze (prototype stub — confirms via toast).
    const reanalyzeBtn = event.target.closest("[data-rpanel-source-reanalyze]");
    if (reanalyzeBtn) {
      const sid = activeSessionId();
      closeAllSourceMenus();
      if (!sid) return;
      const src = getStreamSources(sid).find((s) => s.id === reanalyzeBtn.dataset.rpanelSourceReanalyze);
      showToast(`Reanalyzing ${src?.filename || "source"}…`, { duration: 2600 });
      return;
    }
    // Kebab → Edit name (rename the source via the shared rename modal —
    // the same one used to rename a chat).
    const renameBtn = event.target.closest("[data-rpanel-source-rename]");
    if (renameBtn) {
      const sid = activeSessionId();
      closeAllSourceMenus();
      if (!sid) return;
      const id = renameBtn.dataset.rpanelSourceRename;
      const src = getStreamSources(sid).find((s) => s.id === id);
      openRenameModal({
        title: "Rename source",
        initialName: src?.filename || "",
        placeholder: "Source name",
        confirmLabel: "Save name",
        onSubmit: (name) => renameSource(sid, id, name),
      });
      return;
    }
    // Delete source — destructive: it also removes the ideas derived from
    // this source, so gate it behind a confirm modal with an explicit
    // warning before cascading the removal.
    const sourcesDetachBtn = event.target.closest("[data-rpanel-sources-detach]");
    if (sourcesDetachBtn) {
      const sid = activeSessionId();
      if (!sid) return;
      closeAllSourceMenus();
      const id = sourcesDetachBtn.dataset.rpanelSourcesDetach;
      const src = getStreamSources(sid).find((s) => s.id === id);
      const ideaN = sessionIdeas().filter((i) => Array.isArray(i.sourceIds) && i.sourceIds.includes(id)).length;
      const ideaWarning =
        ideaN > 0 ? ` Its ${ideaN} associated idea${ideaN === 1 ? "" : "s"} will be deleted too.` : "";
      openConfirmModal({
        title: "Delete source?",
        body: `"${src?.filename || "This source"}" will be removed from this chat.${ideaWarning} This can't be undone.`,
        confirmLabel: "Delete source",
        danger: true,
        onConfirm: () => {
          // Cascade — drop the ideas derived from this source first, then the
          // source itself (whose removal notifies + repaints the panel). The
          // store owns the cascade: it keeps an idea that ALSO came from another
          // source, which hand-splicing the list here did not.
          removeIdeasForSources(sid, [id]);
          removeSources([id], sid);
        },
      });
      return;
    }
    // Idea link on a source card → switch the panel to Outputs (Ideas tab)
    // and pulse + scroll to that specific idea card so the user lands on it.
    const sourceIdeaLink = event.target.closest("[data-rpanel-source-idea]");
    if (sourceIdeaLink) {
      const ideaId = sourceIdeaLink.dataset.rpanelSourceIdea;
      outputsView = "ideas";
      state = { ...state, mode: "ideas" };
      renderPanel();
      pulseInPanel(`[data-idea-id="${CSS.escape(ideaId)}"]`);
      notify();
      return;
    }
    // Outputs sub-view tab — Ideas | Clips.
    const outputsTab = event.target.closest("[data-rpanel-outputs-tab]");
    if (outputsTab) {
      const next = outputsTab.dataset.rpanelOutputsTab;
      if (next !== outputsView) {
        outputsView = next;
        clipSelection = new Set();
        renderPanel();
      }
      return;
    }
    // Ideas filter chip.
    const chip = event.target.closest("[data-rpanel-ideas-filter]");
    if (chip) {
      ideasFilter = chip.dataset.rpanelIdeasFilter;
      renderPanel();
      return;
    }
    if (event.target.closest("[data-rpanel-ideas-clear]")) {
      ideasFilter = "all";
      renderPanel();
      return;
    }
    // Clip selection toggle is a DS checkbox — handled in the `change`
    // delegate below (mirrors the Drafts per-card checkbox), not on click.
    // Clip-card "Edit" affordance (kebab menu item or thumbnail click).
    // Opens the clip in the Clips space's editor.
    const clipEditBtn = event.target.closest("[data-clip-edit]");
    if (clipEditBtn) {
      const cid = clipEditBtn.getAttribute("data-clip-edit");
      const sid = activeSessionId();
      const entry = collectAllClips().find(({ clip }) => clip.id === cid);
      if (entry && sid) {
        const source = getStreamSources(sid).find((s) => s.id === entry.sourceId);
        // The one editor: the clip opens in the Clips space.
        if (source)
          import("../screens/clips/open-in-clips.js?v=3400").then(({ openInClips }) => openInClips(sid, source, cid));
      }
      return;
    }
    // Clip-card "Remove clip" kebab item — mutates the parent source's
    // clips array via sources-stream. The auto-subscribe in this panel
    // re-renders on the resulting notify.
    const clipRemoveBtn = event.target.closest("[data-clip-remove]");
    if (clipRemoveBtn) {
      const cid = clipRemoveBtn.getAttribute("data-clip-remove");
      const sid = activeSessionId();
      const entry = collectAllClips().find(({ clip }) => clip.id === cid);
      if (entry && sid) {
        const source = getStreamSources(sid).find((s) => s.id === entry.sourceId);
        if (source && Array.isArray(source.clips)) {
          const nextClips = source.clips.filter((c) => c.id !== cid);
          updateSourceClips(source.id, nextClips);
          clipSelection.delete(cid);
        }
      }
      return;
    }
    // (Clip thumbs/reasons feedback is handled by onFeedbackClick above.)
    // "Why this clip" panel — collapse / expand. Toggle the section in
    // place so the user's scroll position survives.
    const clipWhyBtn = event.target.closest("[data-rpanel-clip-why-toggle]");
    if (clipWhyBtn) {
      event.preventDefault();
      toggleClipWhyInPlace(clipWhyBtn.dataset.rpanelClipWhyToggle, clipWhyBtn);
      return;
    }
    // Per-card "Mention" — adds the clip to the composer mention pills
    // for the active session. Same funnel as source/idea mentions so the
    // user can cite a specific clip in their next prompt.
    const clipMentionBtn = event.target.closest("[data-clip-mention]");
    if (clipMentionBtn) {
      const cid = clipMentionBtn.getAttribute("data-clip-mention");
      const sid = activeSessionId();
      const entry = collectAllClips().find(({ clip }) => clip.id === cid);
      if (sid && entry) addComposerMention(sid, entry.clip.title);
      return;
    }
    // Per-card "Draft Post" — kicks off the 3-step quick-picker flow
    // (accounts → aspect ratio → subtitle style) in the session assistant,
    // which then generates one draft per chosen account.
    const clipDraftBtn = event.target.closest("[data-clip-draft]");
    if (clipDraftBtn) {
      const cid = clipDraftBtn.getAttribute("data-clip-draft");
      const entry = collectAllClips().find(({ clip }) => clip.id === cid);
      const sid = activeSessionId();
      if (!sid || !entry) return;
      const { clip, sourceName, sourceId } = entry;
      import("../screens/session/clip-draft-flow.js?v=3400").then(({ startClipDraftFlow }) => {
        startClipDraftFlow(sid, [{ clip, sourceName, sourceId }]);
      });
      return;
    }
    // Footer CTA — draft posts from the selected clips. Hands the selection to
    // the conversational clip-draft flow (ratio → subtitles → accounts), the
    // same flow the per-card "Draft" button uses, so multi-clip drafting goes
    // through one canonical path that asks the export options once.
    if (event.target.closest("[data-rpanel-clips-draft]")) {
      const sid = activeSessionId();
      if (!sid) return;
      const picked = collectAllClips()
        .filter(({ clip }) => clipSelection.has(clip.id))
        .map(({ clip, sourceName, sourceId }) => ({ clip, sourceName, sourceId }));
      if (picked.length === 0) return;
      clipSelection = new Set();
      renderPanel();
      import("../screens/session/clip-draft-flow.js?v=3400").then(({ startClipDraftFlow }) => {
        startClipDraftFlow(sid, picked);
      });
      return;
    }
    // Bulk delete — destructive, so gate behind the confirm modal (like the
    // drafts section delete), then drop the selected clips from their sources
    // with an Undo toast that restores each source's prior clips array.
    if (event.target.closest("[data-rpanel-clips-delete]")) {
      const sid = activeSessionId();
      if (!sid) return;
      const picked = collectAllClips().filter(({ clip }) => clipSelection.has(clip.id));
      const count = picked.length;
      if (count === 0) return;
      const clipWord = count === 1 ? "clip" : "clips";
      const idsBySource = new Map();
      for (const { clip, sourceId } of picked) {
        if (!idsBySource.has(sourceId)) idsBySource.set(sourceId, new Set());
        idsBySource.get(sourceId).add(clip.id);
      }
      // Snapshot each affected source's full clips array so Undo restores order.
      const snapshot = [...idsBySource.keys()].map((srcId) => {
        const source = getStreamSources(sid).find((s) => s.id === srcId);
        return { srcId, clips: source && Array.isArray(source.clips) ? [...source.clips] : [] };
      });
      openConfirmModal({
        title: `Delete ${count} ${clipWord}?`,
        body: `${count === 1 ? "This clip" : `These ${count} clips`} will be removed from this chat. You can undo right after.`,
        confirmLabel: `Delete ${count} ${clipWord}`,
        danger: true,
        onConfirm: () => {
          for (const [srcId, ids] of idsBySource) {
            const source = getStreamSources(sid).find((s) => s.id === srcId);
            if (source && Array.isArray(source.clips)) {
              updateSourceClips(
                srcId,
                source.clips.filter((c) => !ids.has(c.id)),
              );
            }
          }
          clipSelection = new Set();
          renderPanel();
          showToast(`${count} ${clipWord} deleted`, {
            action: {
              label: "Undo",
              onClick: () => {
                for (const { srcId, clips } of snapshot) updateSourceClips(srcId, clips);
                renderPanel();
              },
            },
          });
        },
      });
      return;
    }
    // Mention this idea in the composer.
    const mentionIdeaBtn = event.target.closest("[data-rpanel-mention-idea]");
    if (mentionIdeaBtn) {
      const sid = activeSessionId();
      if (!sid) return;
      const idea = sessionIdeas().find((i) => i.id === mentionIdeaBtn.dataset.rpanelMentionIdea);
      if (idea) addComposerMention(sid, idea.title);
      return;
    }
    // Mention this source in the composer.
    const mentionSourceBtn = event.target.closest("[data-rpanel-mention-source]");
    if (mentionSourceBtn) {
      const sid = activeSessionId();
      if (!sid) return;
      const src = getStreamSources(sid).find((s) => s.id === mentionSourceBtn.dataset.rpanelMentionSource);
      if (src) addComposerMention(sid, src.filename);
      return;
    }
    // Use this idea → opens the count + profile picker flow.
    const useBtn = event.target.closest("[data-rpanel-use-idea]");
    if (useBtn) {
      useIdea(useBtn.dataset.rpanelUseIdea);
      return;
    }
    // Thumbs-up / thumbs-down feedback on an idea card.
    const feedbackBtn = event.target.closest("[data-rpanel-ideas-feedback]");
    if (feedbackBtn) {
      const id = feedbackBtn.dataset.rpanelIdeasFeedback;
      const verdict = feedbackBtn.dataset.verdict;
      toggleIdeaFeedback(id, verdict);
      return;
    }
    // "Why this idea" panel — collapse / expand.
    const whyBtn = event.target.closest("[data-rpanel-idea-why-toggle]");
    if (whyBtn) {
      event.preventDefault();
      toggleWhyOpen(whyBtn.dataset.rpanelIdeaWhyToggle);
      return;
    }
  });
  el.addEventListener("change", (event) => {
    // Per-card multi-select checkbox.
    if (event.target.matches("[data-post-select]")) {
      const id = event.target.dataset.postSelect;
      if (event.target.checked) selectedDraftIds.add(id);
      else selectedDraftIds.delete(id);
      renderPanel();
      return;
    }
    // Per-network "Select all" in a group header — flips every visible
    // draft of that network on or off depending on the new checked state.
    const selectNetworkBox = event.target.matches("[data-rpanel-drafts-select-network]") ? event.target : null;
    if (selectNetworkBox) {
      setNetworkSelection(selectNetworkBox.dataset.rpanelDraftsSelectNetwork, event.target.checked);
      return;
    }
    // Per-clip multi-select checkbox (Clips tab).
    if (event.target.matches("[data-clip-select]")) {
      const cid = event.target.dataset.clipSelect;
      if (event.target.checked) clipSelection.add(cid);
      else clipSelection.delete(cid);
      renderPanel();
      return;
    }
    // Clips "Select all" — toggle every clip in/out of the selection.
    if (event.target.matches("[data-rpanel-clips-select-all]")) {
      const all = collectAllClips().map(({ clip }) => clip.id);
      clipSelection = event.target.checked ? new Set(all) : new Set();
      renderPanel();
      return;
    }
  });
  // Keyboard for the DS <details> menus (Attach a source, All networks): the
  // options are focusable divs, so Enter / Space fire the delegated click and
  // Esc closes the menu back onto its summary (not the panel).
  el.addEventListener("keydown", (event) => {
    const option = event.target.closest(".ap-select-option[tabindex]");
    if (option && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      option.click();
      return;
    }
    const menu = event.target.closest("details.ap-select[open]");
    if (menu && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      menu.open = false;
      menu.querySelector("summary")?.focus();
    }
  });
  // Inline-edit shortcuts — scoped to the active editor.
  // Esc cancels (and stops propagation so the document handler below
  // doesn't also close the panel) ; Cmd/Ctrl+Enter saves.
  el.addEventListener("keydown", (event) => {
    if (!editingPostId) return;
    const editor = event.target.closest(`[data-post-editor="${editingPostId}"]`);
    if (!editor) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      cancelEdit(editingPostId);
    } else if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      commitEdit(editingPostId);
    }
  });
  // Focus moving outside the panel (Tab, click on topbar, etc.) commits
  // any in-progress edit.
  document.addEventListener("focusin", (event) => {
    if (!editingPostId) return;
    if (el.contains(event.target)) return;
    commitEdit(editingPostId);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    // An Esc meant for a dialog opened over the panel closes the dialog only.
    if (isOverlayEscape(event)) return;
    // Escape first dismisses an open source kebab menu; only closes the
    // panel if no menu is open.
    if (document.querySelector(".rpanel-sources__more-menu:not([hidden])")) {
      closeAllSourceMenus();
      return;
    }
    if (state.mode) closePanel();
  });
  // Click anywhere outside an open source kebab menu closes it.
  document.addEventListener("click", (event) => {
    if (event.target.closest(".rpanel-sources__more-wrap")) return;
    closeAllSourceMenus();
  });

  // Lot 21 — re-render the Drafts view when the active session's posts
  // store mutates (per-card save as draft / delete / image attach). The
  // store's subscribe is per-session, so we re-bind whenever the active
  // session changes via `rebindPostsStore()`.
  rebindPostsStore();
  window.addEventListener("hashchange", rebindPostsStore);
  // A Playbook's voice changed: its drafts' voice
  // status repaints — « Give X its own voice » becomes « Rewrite it ».
  subscribeContexts(() => state.mode === "drafts" && renderPanel());
  // An account connected from the chat (genWithoutAccounts): its drafts show it.
  subscribeProfiles(() => state.mode === "drafts" && renderPanel());

  // Sources stream — sources are now per-session, so we re-bind the
  // subscription whenever the active session changes. The subscriber
  // covers both Sources mode (renders the per-session source list) and
  // the Ideas/Clips Outputs mode (Clips tab + auto-switch on first
  // clip batch).
  let unsubscribeSources = null;
  let lastSourcesSessionId = null;
  let lastClipCount = 0;
  function rebindSourcesSubscription() {
    const sid = activeSessionId();
    if (sid === lastSourcesSessionId) return;
    if (unsubscribeSources) {
      unsubscribeSources();
      unsubscribeSources = null;
    }
    lastSourcesSessionId = sid;
    lastClipCount = sid ? collectAllClips().length : 0;
    if (sid) {
      unsubscribeSources = subscribeSources(sid, () => {
        if (
          state.mode === "sources" ||
          state.mode === "ideas" ||
          state.mode === "overview" ||
          state.mode === "hosted" ||
          (state.mode && isFlagOn("contentPanel"))
        ) {
          const next = collectAllClips().length;
          if (state.mode === "ideas" && next > lastClipCount && lastClipCount === 0) {
            outputsView = "clips";
          }
          lastClipCount = next;
          renderPanel();
        }
      });
    }
    // Re-paint immediately on session change so the panel reflects the
    // new conversation's sources without waiting for the next mutation.
    if (state.mode === "sources" || state.mode === "ideas") {
      renderPanel();
    }
  }
  rebindSourcesSubscription();
  window.addEventListener("hashchange", rebindSourcesSubscription);

  // Keep the sidebar in step with the viewport: collapse when the chat column
  // would dip below CHAT_MIN_WIDTH_PX, re-expand when it widens back (if we
  // were the ones who collapsed it). rAF-debounced so a continuous drag
  // doesn't thrash setSidebarCollapsed.
  let resizeRaf = 0;
  window.addEventListener("resize", () => {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      syncSidebarToWidth();
    });
  });

  // Restore panel mode from the URL hash (`?panel=drafts|ideas|sources`)
  // on boot, and re-sync on every hashchange so back/forward buttons +
  // session navigation honor the URL. The no-op guard in syncFromUrl()
  // breaks the write → hashchange → write loop.
  syncFromUrl();
  window.addEventListener("hashchange", syncFromUrl);
}

// Inline close button — placed as the last item of a mode's first control
// row so it aligns with the tabs / select on the row's flex baseline (no
// absolute positioning, no custom surface — a plain DS icon-button).
// Under contentPanel the panel's head carries the one close button, so the
// views' first rows drop theirs.
export function closeInline() {
  return isFlagOn("contentPanel") ? "" : RPANEL_CLOSE_INLINE;
}

const RPANEL_CLOSE_INLINE = `
  <button
    type="button"
    class="ap-icon-button transparent rpanel-row-close"
    data-rpanel-close
    aria-label="Close panel"
    title="Close panel"
  ><i class="ap-icon-close"></i></button>
`;

// A link inside the panel named a surface (data-rpanel-goto): under contentPanel,
// « drafts » is all the chat's drafts and anything else the root.
function openTab(mode) {
  focusKey = null;
  if (isFlagOn("contentPanel")) return openFocus(mode === "drafts" ? { kind: "all", id: "" } : null);
  if (mode === "sources") openSources();
  else if (mode === "ideas") openIdeas();
  else if (mode === "clips") openClips();
  else if (mode === "drafts") openDrafts(null);
}

let pendingScroll = null; // see renderPanel
let renderedSid = null; // the chat the open panel shows (contentPanel)

export function renderPanel() {
  const el = document.getElementById(PANEL_ID);
  if (!el) return;
  // Lot 17.c — toggle the .is-right-panel-open class on the app shell so
  // the main content column reserves space for the panel instead of
  // sitting underneath it. CSS in components/right-panel.css handles the
  // padding-right transition.
  const shell = document.getElementById("appShell");
  if (shell) {
    shell.classList.toggle("is-right-panel-open", !!state.mode);
  }
  if (!state.mode) {
    el.hidden = true;
    el.innerHTML = "";
    return;
  }
  el.hidden = false;
  // No standalone title bar — the active mode is already named by the
  // highlighted topbar pill (and, inside the panel, by each mode's own
  // tabs/header row). We only compute a label here to keep the panel
  // landmark's accessible name in sync. The close affordance is a single
  // floating control pinned to the panel's top-right corner across modes.
  let titleText = "Ideas";
  if (state.mode === "drafts") {
    titleText = "Drafts";
  } else if (state.mode === "sources") {
    titleText = "Sources";
  } else if (state.mode === "overview") {
    titleText = "Overview";
  }

  const hostedView = state.mode === "hosted" ? VIEWS.get(state.hosted.name) : null;
  const isContent = isFlagOn("contentPanel") && !hostedView;
  el.classList.toggle("is-content", isContent);
  // The hosted view's name, for its own stylesheet ([data-hosted="editor"]).
  if (hostedView) el.dataset.hosted = state.hosted.name;
  else delete el.dataset.hosted;
  let view;
  let head = "";
  if (hostedView) {
    view = hostedView.render(state.hosted.props);
    titleText = hostedView.title;
  } else if (isContent) {
    // One object, under the path to it (focus-view.js). One that's gone or
    // emptied sends the panel a level up first.
    const sid = activeSessionId();
    renderedSid = sid;
    const L = chatLineage(sid);
    const resolved = resolveFocus(sid, L);
    if (focusToString(resolved) !== focusToString(state.focus)) {
      state = { ...state, focus: resolved, mode: MODE_OF[resolved?.kind] || "overview" };
      writeUrlPanel(state.mode, { replace: true });
    }
    const f = state.focus;
    head = renderFocusHead(f, L, sid);
    view = !f
      ? renderRootView(sid)
      : f.kind === "ideas"
        ? renderAllIdeas()
        : f.kind === "idea"
          ? renderIdeaFocus(sid, f.id)
          : f.kind === "source"
            ? renderSourceFocus(sid, f.id)
            : renderDraftsView();
    titleText = "In this chat";
  } else {
    view =
      state.mode === "drafts" ? renderDraftsView() : state.mode === "sources" ? renderSourcesView() : renderIdeasView();
  }
  const bodyHtml = `<div class="app-right-panel__body" id="rpanelBody">${view}</div>`;

  // Preserve scrollTop across re-renders so flipping a filter chip or
  // selecting a draft doesn't yank the user back to the top of a long
  // list. The actual scroll container differs by mode: the Drafts view
  // scrolls on its inner `.rpanel-drafts__feed` (the root keeps a fixed
  // header + footer), while the others scroll on the
  // `.app-right-panel__body` wrapper — capture from whichever is
  // actually scrolled. Keyed by mode so each tab keeps its own position;
  // switching modes restarts at the top.
  const previousBody = el.querySelector(".app-right-panel__body");
  const previousScroller = previousBody?.querySelector(".rpanel-drafts__feed") || previousBody;
  // A restore still waiting for its frame wins: two renders in one frame (a
  // rewrite's commit, then its chat card) would read the fresh, unscrolled feed.
  const previousScroll = pendingScroll ?? (previousScroller?.scrollTop || 0);
  // Keyed by what's open, not only the mode: two ideas are two places.
  const viewKey = `${state.mode}|${focusToString(state.focus)}|${state.hosted?.name || ""}`;
  const previousView = el.dataset.rpanelLastView;

  el.dataset.rpanelLastMode = state.mode;
  el.dataset.rpanelLastView = viewKey;
  // Keep the aside's accessible name in sync with the active mode so
  // screen reader users can identify the panel from the landmark list.
  el.setAttribute("aria-label", `${titleText} panel`);
  el.innerHTML = html`
    <div
      class="app-right-panel__resize"
      data-rpanel-resize
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize panel"
      title="Drag to resize"
    ></div>
    ${raw(head)}${raw(bodyHtml)}
  `;

  // A new tab fades in; a re-render of the same tab (a store change) doesn't.
  if (isContent && previousView !== viewKey) {
    el.querySelector(".app-right-panel__body")?.classList.add("is-entering");
  }

  if (previousView === viewKey && previousScroll > 0) {
    const nextBody = el.querySelector(".app-right-panel__body");
    const nextScroller = nextBody?.querySelector(".rpanel-drafts__feed") || nextBody;
    if (nextScroller) {
      pendingScroll = previousScroll;
      requestAnimationFrame(() => {
        pendingScroll = null;
        nextScroller.scrollTop = previousScroll;
      });
    }
  }
}

// --- Resize handle -----------------------------------------------------

// Drop any inline runtime override on the shell so the next render
// resolves the grid column through the formula default. Called on
// every "fresh open" (state.mode transition from null → something).
// The mode-swap path (e.g. Ideas → Drafts) intentionally keeps the
// override so a user's in-session resize survives the swap.
function resetPanelWidthOverride() {
  const shell = document.getElementById("appShell");
  if (!shell) return;
  shell.style.removeProperty("--app-right-panel-width-runtime");
}

// Drag-to-resize handler bound on the panel root. Tracks mousemove on
// document (not on the handle) so the cursor can leave the 4px strip
// without dropping the drag — same pattern as standard split-pane
// implementations.
let resizeDragging = false;
function startResizeDrag(event) {
  event.preventDefault();
  resizeDragging = true;
  document.body.style.cursor = "col-resize";
  document.body.style.userSelect = "none";
  document.addEventListener("mousemove", onResizeDrag);
  document.addEventListener("mouseup", endResizeDrag);
}

function onResizeDrag(event) {
  if (!resizeDragging) return;
  const shell = document.getElementById("appShell");
  if (!shell) return;
  const next = Math.round(window.innerWidth - event.clientX);
  const max = Math.max(PANEL_MIN_WIDTH, window.innerWidth - PANEL_MAX_RIGHT_GAP);
  const clamped = Math.min(max, Math.max(PANEL_MIN_WIDTH, next));
  shell.style.setProperty("--app-right-panel-width-runtime", `${clamped}px`);
}

function endResizeDrag() {
  if (!resizeDragging) return;
  resizeDragging = false;
  document.body.style.cursor = "";
  document.body.style.userSelect = "";
  document.removeEventListener("mousemove", onResizeDrag);
  document.removeEventListener("mouseup", endResizeDrag);
  // No persistence — the override lives on shell.style until the panel
  // closes and reopens, at which point the formula reasserts.
}

// --- Drafts mode (Lot 21 — rich PostCard feed) -------------------------
//
// Source-of-truth shifted from the per-batch `message.drafts` payload to
// the durable per-session `posts-store`. Every post the user has ever
// drafted in a session lives there ; the panel reads + filters that list
// and renders rich PostCards (cf. `post-card.js`). Per-card actions
// (rewrite / save as draft / schedule / delete / generate image) wire
// directly to posts-store mutations + the relevant modals.

// Resolve the active session's id from the URL — the right-panel always
// reflects the route, regardless of which assistant message kicked it
// open. Falls back to the activeBatchRef session when the URL doesn't
// match a session route.
export function activeSessionId() {
  const m = /^\/session\/([^/?]+)/.exec(getPath());
  if (m) return m[1];
  return state.activeBatchRef?.sessionId || null;
}

// Re-bind posts-store subscription when the active session changes
// (route hashchange) or on first init. Keeps the panel reactive without
// leaking listeners across sessions.
let unsubscribePosts = null;
let unsubscribeIdeas = null;
let lastPostsSubscriptionSessionId = null;
function rebindPostsStore() {
  const sid = activeSessionId();
  if (sid === lastPostsSubscriptionSessionId) return;
  if (unsubscribePosts) {
    unsubscribePosts();
    unsubscribePosts = null;
  }
  unsubscribeIdeas?.();
  unsubscribeIdeas = null;
  lastPostsSubscriptionSessionId = sid;
  if (sid) {
    unsubscribePosts = subscribePostsStore(sid, () => {
      // FS chatFirstPosts: not under the caret of the editor (its commit repaints).
      if (state.mode === "hosted" && editingIn(document.getElementById(PANEL_ID))) return;
      if (
        state.mode === "drafts" ||
        state.mode === "overview" ||
        state.mode === "hosted" ||
        (state.mode && isFlagOn("contentPanel"))
      )
        renderPanel();
    });
    // Under contentPanel the root lists the ideas: it follows them too.
    unsubscribeIdeas = subscribeIdeas(sid, () => state.mode && isFlagOn("contentPanel") && renderPanel());
  }
}

// Closes the panel and hands off to the session screen's inline-question
// picker: "How many drafts from this idea?". The picked count drives the
// usual draft-flow pipeline, so the user lands back on the chat surface
// with the picker mounted and ready to answer.
function useIdea(ideaId) {
  const idea = sessionIdeas().find((i) => i.id === ideaId);
  if (!idea) return;
  const sid = activeSessionId();
  if (!sid) return;
  import("../screens/session/draft-questions.js?v=3400").then(({ askAngleQuestion }) => {
    askAngleQuestion(sid, ideaId);
  });
}
