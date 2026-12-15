import { escapeAttr as escapeHtmlAttr, escapeHtml, html, raw } from "../utils.js?v=3380";
import { connectFromOffer, dismissConnectOffer } from "../connect-profiles-flow.js?v=3380";
import { navigate } from "../router.js?v=3380";
import { setImageLook } from "../modules/image-studio/index.js?v=3380";
import { IMAGE_LOOK_CHAT_HANDOFF, startImageLookChat } from "../draft-image-flow.js?v=3380";
import { answerLearnedVoice, answerVoiceAsk, finishNetworkVoices } from "../network-voice-flow.js?v=3380";
import { renderTopbar } from "../components/topbar.js?v=3380";
import { connectorDocs } from "../mocks.js?v=3380";
import { getSessionById, getSessions } from "../sessions-store.js?v=3380";
import { getContextById, getContexts, updateContext } from "../contexts-store.js?v=3380";
import { playbookForNewWork } from "../active-playbook.js?v=3380";
import { revokedContextFor, canView } from "../playbook-access.js?v=3380";
import {
  getThread,
  sendMessage,
  postAssistantMessage,
  postUserTurn,
  postSelectionEcho,
  subscribe,
  submitAssistantChoice,
  sendConnectorMessage,
  markConnectPromptResolved,
  retryFailedTurn,
  refreshThread,
  toggleTopPostsWidgetPick,
  answerTopPostsWidget,
  toggleTopicsWidgetPick,
  answerTopicsWidget,
} from "../assistant.js?v=3380";
import { subscribe as subscribePostPlans } from "../post-plan-store.js?v=3380";
import { iconFor as fileIconForKind } from "../file-kinds.js?v=3380";
import { getSources, getIdeas } from "../library.js?v=3380";
import { wireLibraryActions, renderSourcesBulkBar, renderIdeasBulkBar } from "../library-actions.js?v=3380";
import {
  renderInto as renderComposerMentions,
  removeMention as removeComposerMention,
  subscribe as subscribeComposerMentions,
  addMention as addComposerMention,
} from "../composer-mentions.js?v=3380";
import {
  renderInto as renderComposerAttachments,
  addFiles as addComposerAttachments,
  removeAttachment as removeComposerAttachment,
  hasAttachments as hasComposerAttachments,
  takeAttachments as takeComposerAttachments,
  isAttachable,
  subscribe as subscribeComposerAttachments,
} from "../composer-attachments.js?v=3380";
import { setSubtitleStyle, getPosts, subscribe as subscribePosts } from "../posts-store.js?v=3380";
import { executeDraft } from "../draft-flow.js?v=3380";
import * as topPostsFlow from "../top-posts-flow.js?v=3380";
import { startPlaybookChat, handlePbAsk, handlePbSuggest, answerPbText } from "../playbook-chat-flow.js?v=3380";
import * as sidebarWizard from "../sidebar-wizard.js?v=3380";
import * as inlineQuestion from "../inline-question.js?v=3380";
import { onPostImage, openScheduleForPosts } from "../components/right-panel/drafts-view.js?v=3380";
import * as batchStudio from "../batch-studio.js?v=3380";
import { askConnector } from "../connector-ask.js?v=3380";
import { getConnectedConnectors, findConnector, setConnectorStatus } from "../connectors-store.js?v=3380";
import { renderConnectorLogo } from "../connectors-view.js?v=3380";
import {
  getActiveConnector,
  clearActiveConnector,
  subscribe as subscribeComposerConnector,
} from "../composer-connector.js?v=3380";
import { isFlagOn } from "../feature-flags.js?v=3380";
import { setChatGalleryHost } from "./session/chat-gallery.js?v=3380";
import { renderPicker, chatTurn } from "./_analyse-common.js?v=3380";
import { contentState, rerenderContentWorkspaceBody } from "../components/content-workspace.js?v=3380";
import { open as openChatPickerModal } from "../components/chat-picker-modal.js?v=3380";
import { open as openAddSourceModal } from "../components/add-source-modal.js?v=3380";
import { open as openConnectorsModal } from "../components/connectors-modal.js?v=3380";
import {
  classifyFile,
  startFileUpload,
  startUrlImport,
  getSources as getStreamSources,
  subscribeUploads,
  pushScriptedSource,
  completeScriptedSource,
} from "../sources-stream.js?v=3380";
import { onFeedbackClick } from "../components/feedback-control.js?v=3380";
import { showToast } from "../components/toast.js?v=3380";
import { openImageLightbox } from "../components/image-lightbox.js?v=3380";
import {
  openDrafts as openDraftsPanel,
  openIdeas as openIdeasPanel,
  focusInPanel,
  focusManyInPanel,
  openClips as openClipsPanel,
  getMode as getRightPanelMode,
  subscribe as subscribeRightPanel,
} from "../components/right-panel.js?v=3380";
import { setHandoff, consumeHandoff } from "../handoff.js?v=3380";
import { attachTopicToChat, useTopicInChat, startTopicPickerInline, TOPIC_CHAT_HANDOFF } from "../topic-flow.js?v=3380";
import { startObjectiveChat, OBJECTIVE_CHAT_HANDOFF } from "../objective-flow.js?v=3380";
import { getTopicById, markUsed, subscribe as subscribeTopics } from "../topics-store.js?v=3380";
import { openTopicArticle } from "../components/topic-picker-modal.js?v=3380";
import { parseHashParams, setHashQuery } from "../url-state.js?v=3380";
import { updateLoadingWatchdog, stopThinkingTimer } from "./session/thinking-chip.js?v=3380";
import { startIntakeLifecycle } from "./session/intake-lifecycle.js?v=3380";
import { attachClipsToChat } from "../clips-chat.js?v=3380";
import { rebindWizardKeyboard } from "./session/wizard-keyboard.js?v=3380";
import { SWITCH_SKELETON_HTML } from "./session/thread-turns.js?v=3380";
import {
  handleBatchFiles,
  renderBatchStudio,
  repaintBatchRest,
  replayBatchSources,
  startBatchChat,
} from "./session/batch-studio-view.js?v=3380";
import { askRepurposeProfiles, askSourceUse, startIdeaDraft } from "./session/draft-questions.js?v=3380";
import {
  extractionVerdict,
  extractionWhyOpen,
  findExtractionIdea,
  renderThread,
  repaintExtractionCard,
  watchTurnAvatars,
} from "./session/thread-render.js?v=3380";
import {
  animateBannerIn,
  animateBannerOut,
  computeComposerStatus,
  draftBannerFlowInner,
  draftBanners,
  ideaBannerFlowInner,
  ideaBanners,
  renderComposer,
  renderComposerConnector,
  renderComposerStatus,
} from "./session/composer.js?v=3380";
import { renderEmptyHero } from "./session/empty-hero.js?v=3380";
import { routeTypedAsk, askSwitchPostPlan, openPlanInModal } from "./session/drafts-asks.js?v=3380";
import { afterTurn } from "../chat-first/thread-cards.js?v=3380";
import { editingIn } from "../chat-first/model.js?v=3380";
import { keepCaret } from "../chat-first/thread-cards.js?v=3380";

// Default composer placeholder — restored whenever no connector is attached.
// A connected connector swaps it for "Ask {name} anything…".
// sessionId → how many Batch Studio sources are still to arrive in this chat.
const batchArrivals = new Map();
// sessionId → what a workflow starter already said the next source is for
// ("ideas"), so "What should I do with it?" isn't asked a second time.
const starterUse = new Map();

export const COMPOSER_DEFAULT_PLACEHOLDER = "Ask a follow-up, or refine a draft…";

// Session screen — persistent assistant panel on the left, workspace with
// tabs on the right.
//
// URL:   #/session/:id?tab=posts|library|ideas|context
//
// For a real session id (e.g. s-acme-launch) in returning-user mode, the
// tabs render populated views; otherwise they render empty states.

function readQuery() {
  const params = parseHashParams();
  // Posts tab dropped at Lot 4.4 (Q4). Legacy `?tab=posts` URLs land on
  // Content + auto-open the right panel Drafts in renderSession below.
  const rawTab = params.get("tab");
  const tab = !rawTab || rawTab === "posts" ? "content" : rawTab;
  return {
    tab,
    populated: params.get("populated") === "1" || params.get("populated") === "true",
    title: params.get("title") || "",
    contextId: params.get("contextId") || "",
    focusIdea: params.get("focusIdea") || "",
    view: params.get("view") || "sources",
  };
}

// Library selection — module-local Sets, mutated in place by
// library-actions.js. One Set per kind (sources / ideas) so the matching
// bulk bar shows up only when its view is active. Cleared whenever the
// user navigates to a different session id; persists across tab + view
// switches within the same session.
const sourceSelection = new Set();
const ideaSelection = new Set();
let previousSessionId = null;
function clearSelection() {
  sourceSelection.clear();
  ideaSelection.clear();
}

// Unsubscribe fn for the assistant thread + library subscriptions.
let currentUnsubscribe = null;

// Controller used to abort the click/keydown listeners that bindSession
// attaches to the stable #app element. Each renderSession call aborts the
// previous batch and hands bindSession a fresh controller — otherwise tab
// switches stack listeners and `[data-add-source]` fires N times per click.
let currentListenerController = null;

export function renderSession(params, target) {
  const mockedSession = getSessionById(params.id);
  const q = readQuery();

  const session = mockedSession || {
    id: params.id,
    name: q.title || (params.id === "new" ? "New chat" : "Untitled chat"),
    // New Chat starts pre-bound to the default playbook so the composer pill
    // shows a real selection (and the first send uses it instead of
    // auto-launching the create-a-playbook wizard). The user can swap it via
    // the composer pill before sending. Creation flows (new-ctx-*) never hit
    // this "new" branch.
    // A chat always needs a Playbook — pre-bind the default one whenever
    // we land on a fresh `/session/new` or `/session/new-<id>`. The
    // user can still swap it via the composer pill before the first send.
    contextId:
      q.contextId || (params.id === "new" || params.id.startsWith("new-") ? playbookForNewWork()?.id || null : null),
  };
  // Reset selection when switching to a different chat. Tab + URL-param
  // changes within the same session keep the selection intact.
  const isSessionSwitch = previousSessionId !== session.id;
  if (isSessionSwitch) {
    clearSelection();
    previousSessionId = session.id;
  }

  // Batch Studio — dedicated "Batch from a source" intake in its own `batch-*`
  // session. Gated on a one-shot handoff so a re-render after the user
  // navigates away doesn't relaunch it. Pre-selects the default Playbook.
  if (session.id.startsWith("batch-") && !batchStudio.isActive(session.id)) {
    if (consumeHandoff("pendingStartBatch"))
      batchStudio.start(session.id, { contextId: playbookForNewWork()?.id || null });
  }

  renderTopbar({ crumb: session.name });

  // Resolution priority — URL state wins over the mock seed so wizard-
  // driven changes (save as new global) take effect immediately without
  // needing to mutate the mock object. Every chat references a single
  // global context (the local-context concept was removed):
  //  1. URL contextId       → getContextById (wizard "save as global", or
  //                                            initial nav with explicit param)
  //  2. session.contextId   → mock seed (initial state for s-acme-launch etc.)
  //  3. URL populated=1     → first global (legacy demo flag)
  //  4. null                → transient creation phase (wizard active, no
  //                                            context yet)
  // Filtered through the access layer at the last step: a chat whose Playbook
  // stopped being shared reads as a chat with NO Playbook attached — which is
  // exactly what it now is — rather than naming one it can't open. The chat
  // still knows the id (session.contextId is untouched), so revokedContextFor()
  // can still say what it lost.
  const resolvedContext = q.contextId
    ? getContextById(q.contextId)
    : session.contextId
      ? getContextById(session.contextId)
      : q.populated
        ? getContexts()[0]
        : null;
  const attachedContext = resolvedContext && canView(resolvedContext) ? resolvedContext : null;

  // Lot 13 — handoff alignment. The session screen is now a chat-only body
  // (full width assistant panel) with the right-panel overlay handling
  // Drafts / Ideas. The previous Content + Context workspace tabs were
  // dropped here: Content is covered by the standalone /sources + /ideas
  // routes (Lots 6 + 7), Context is reachable through the ContextDrawer
  // (Lot 8) — both via the sidebar nav, not as inline session workspace.
  // A chat whose Playbook stopped being shared can still be read, saved and
  // scheduled — it just can't produce anything new. The class dims the
  // generating affordances; the capture-phase guard in bindSession stops them.
  //
  // On <body>, not on the session root: the drafts panel is part of the app
  // shell and lives OUTSIDE #app, so a class on the section would leave every
  // "Generate an image" and "Rewrite" in the panel looking perfectly alive.
  const revoked = revokedContextFor(session);
  document.body.classList.toggle("playbook-revoked", !!revoked);
  target.innerHTML = html`
    <section class="screen session session--solo">${raw(renderAssistantPanel(session, attachedContext))}</section>
  `;

  bindSession(target, session);
  wireAssistantPanel(target, session, attachedContext);

  // Switching to a different chat: briefly show skeleton bubbles where the
  // conversation will land, so the swap reads as "loading this chat" rather
  // than an instant content pop. Only for a started conversation in the normal
  // layout (the helper self-skips the empty hero / wizard / studios).
  if (isSessionSwitch) showSwitchSkeleton(target);

  // FIND-B: return a cleanup so the router tears down per-screen state on
  // route change (and not only on the next session mount). Without this,
  // navigating from /session/:id to /ideas left the assistant subscribers
  // wired against stale DOM nodes for the lifetime of the next route.
  return () => {
    document.body.classList.remove("playbook-revoked");
    if (currentUnsubscribe) {
      currentUnsubscribe();
      currentUnsubscribe = null;
    }
    if (currentListenerController) {
      currentListenerController.abort();
      currentListenerController = null;
    }
  };
}

// A conversation has "started" (→ show the thread + bottom composer instead of
// the empty "What are you working on?" hero) once any of these land: a real user
// message, the assistant-choice posted by a starter, a rich assistant variant,
// or a source intake (Batch-from-a-source handoff or an Add-source on a fresh
// chat). Shared by renderAssistantPanel (layout) and the offThread subscription
// (so the empty → started transition triggers a full re-render that adds the
// bottom composer).
function isThreadStarted(messages) {
  return (
    messages.some((m) => m.role === "user") ||
    messages.some((m) => m.role === "assistant-choice") ||
    messages.some((m) => m.role === "assistant" && m.variant) ||
    messages.some((m) => m.role === "source-intake")
  );
}

// Skeleton bubbles shown for a short beat when switching chats. Alternating
// assistant (left) / user (right) placeholders with a shimmer, so the
// conversation area reads as "loading" before the real thread swaps in.
// Render the skeleton into the thread, then restore the real content after a
// short delay. Synchronous innerHTML swap (before the browser paints) means the
// real thread never flashes first. Self-skips when there's no started thread to
// cover (empty hero, wizard, studios — those layouts have no
// `.session__assistant-thread`, or carry the hero instead of a thread).
function showSwitchSkeleton(root) {
  const threadEl = root.querySelector(".session__assistant-thread[data-assistant-thread]");
  if (!threadEl) return;
  if (threadEl.querySelector("[data-empty-chat]")) return; // empty conversation — nothing to load
  const real = threadEl.innerHTML;
  threadEl.innerHTML = SWITCH_SKELETON_HTML;
  threadEl.classList.add("is-switching");
  window.setTimeout(() => {
    // Bail if the user switched again (this node was replaced/detached).
    if (!document.contains(threadEl)) return;
    threadEl.classList.remove("is-switching");
    threadEl.innerHTML = real;
    threadEl.scrollTop = threadEl.scrollHeight;
  }, 340);
}

function renderAssistantPanel(session, attachedContext) {
  const thread = getThread(session.id);

  // Batch Studio — dedicated full-page "Batch from a source" intake (upload 1+
  // sources + pick a Playbook → new chat). Owns the panel while active.
  if (batchStudio.isActive(session.id)) {
    return renderBatchStudio(session);
  }
  // Wizard mode — when sidebar-wizard has state for this session, replace the
  // normal thread + composer with the analyse-style wizard chrome.
  if (sidebarWizard.isActive(session.id)) {
    return renderAssistantPanelWizard(session);
  }
  // Inline single-question mode — same chrome as the wizard but for one-shot
  // pickers (e.g. "Which profile to draft for?").
  // A question with a way out stays in the thread below
  // (threadHtml), the composer open.
  if (inlineQuestion.isActive(session.id) && !inlineQuestion.isSuggestion(session.id)) {
    return renderAssistantPanelQuestion(session);
  }

  // Empty conversation = nothing has happened yet. Hides the empty hero once any
  // rich turn lands (user msg, assistant variant, the assistant-choice posted by
  // a starter, or a source landing) so the in-flight work stays visible across
  // remounts. See isThreadStarted.
  const isEmptyConversation = !isThreadStarted(thread);

  // The composer markup is the same regardless of where it appears — bottom
  // of the panel (default) or inline inside the empty hero. We render it
  // once and place it via `${composerMarkup}` so click handlers (delegated
  // on #app) keep working in both positions.
  const composerMarkup = renderComposer(attachedContext, session, isEmptyConversation);
  return html`
    <aside class="session__assistant" aria-label="Chat with Archie">
      <div
        class="session__assistant-thread"
        id="assistantThread"
        data-assistant-thread
        aria-live="polite"
        aria-atomic="false"
      >
        ${isEmptyConversation
          ? raw(renderEmptyHero(session.id, composerMarkup, session))
          : raw(threadHtml(thread, session.id))}
      </div>
      ${isEmptyConversation ? "" : raw(composerMarkup)}
    </aside>
  `;
}

// ─── Batch studio ─────────────────────────────────────────────────────────
// A full-page stage rooted on `.session__assistant` so drag/drop binding and
// the refreshAssistantAside node-swap keep working.

// context.color → DS color token for the pill dot. A Playbook's « blue » is
// data, and electric blue is the interactive colour: it takes soft blue, like
// the sidebar dot (decided 2026-10-30, CH-04).
const CONTEXT_DOT_TOKEN = { blue: "soft-blue" };
export function dotColorVar(colorName) {
  const token = CONTEXT_DOT_TOKEN[colorName] || colorName || "grey";
  return `var(--ref-color-${token}-100)`;
}

// ── Composer mention picker ───────────────────────────────────────────
// Popup that floats above the composer card listing the session's
// sources + ideas. Picking one delegates to addComposerMention(name);
// the existing composer-mentions subscriber repaints the pill row.
//
// Triggered by:
//   • Click on the composer "@ Mention" toolbar button
//   • Typing "@" in the textarea
//
// Closed by:
//   • Picking an item
//   • Clicking outside the picker / trigger
//   • Pressing Escape

// Module-local index of the currently-highlighted row in the @mention
// picker — mirrors the search-modal pattern (search-modal.js). Arrow
// keys increment/decrement, Enter selects, mousemove syncs to row
// under the cursor. Reset to 0 every time the picker opens.
let mentionHighlightIndex = 0;

// The picker popup is shared between two modes:
//   • "mention" → "@" lists the session's sources + ideas (context pills).
//   • "command" → "/" lists CONNECTED connectors to ask via MCP.
// Keyboard nav / highlight / positioning are mode-agnostic (they operate
// on [data-mention-row-index] rows), so only the rendered body differs.

function renderMentionPickerInto(container, sessionId, mode = "mention") {
  if (!container) return;
  let cursor = 0;

  // "/" command mode — connectors render as a classic DS action-dropdown
  // (label + description + brand logo). Only connected connectors are
  // live/queryable.
  if (mode === "command") {
    // Compact single-line items (logo + name) — a classic DS dropdown.
    const renderItem = (iconHtml, name, dataAttr) => {
      const index = cursor++;
      return `
    <button
      type="button"
      class="ap-action-dropdown-item"
      role="option"
      tabindex="0"
      aria-selected="false"
      data-mention-row-index="${index}"
      ${dataAttr}
    >
      ${iconHtml}
      <div class="ap-action-dropdown-item-text">
        <div class="ap-action-dropdown-item-label-container">
          <span class="ap-action-dropdown-item-label">${escapeHtmlAttr(name)}</span>
        </div>
      </div>
    </button>
  `;
    };
    const connectors = getConnectedConnectors();
    container.innerHTML =
      connectors.length > 0
        ? `<div class="ap-action-dropdown" role="group">
            ${connectors
              .map((c) =>
                renderItem(renderConnectorLogo(c, 16), c.name, `data-mention-pick-connector="${escapeHtmlAttr(c.id)}"`),
              )
              .join("")}
          </div>`
        : `<div class="composer-mention-picker__empty muted">No connectors yet. Connect one in Connectors.</div>`;
    return;
  }

  // "@" mention mode — original custom picker (sources + ideas).
  const renderRow = (icon, name, kindLabel, dataAttr) => {
    const index = cursor++;
    return `
    <li
      class="composer-mention-picker__row"
      role="option"
      tabindex="0"
      data-mention-row-index="${index}"
      ${dataAttr}
    >
      <span class="composer-mention-picker__row-icon" aria-hidden="true">
        <i class="${icon}"></i>
      </span>
      <span class="composer-mention-picker__row-name">${escapeHtmlAttr(name)}</span>
      ${kindLabel ? `<span class="composer-mention-picker__row-kind muted">${escapeHtmlAttr(kindLabel)}</span>` : ""}
    </li>
  `;
  };
  const sources = getSources(sessionId).filter((s) => s.status !== "Processing");
  const ideas = getIdeas(sessionId);
  const sourcesSection =
    sources.length > 0
      ? `
        <div class="composer-mention-picker__section">
          <div class="composer-mention-picker__header">Reference a source</div>
          <ul class="composer-mention-picker__list" role="group">
            ${sources
              .map((s) =>
                renderRow(
                  "ap-icon-archie-official",
                  s.filename,
                  s.kind || "",
                  `data-mention-pick-source="${escapeHtmlAttr(s.id)}"`,
                ),
              )
              .join("")}
          </ul>
        </div>
      `
      : "";
  const ideasSection =
    ideas.length > 0
      ? `
        <div class="composer-mention-picker__section">
          <div class="composer-mention-picker__header">Reference an idea</div>
          <ul class="composer-mention-picker__list" role="group">
            ${ideas
              .map((i) =>
                renderRow(
                  "ap-icon-archie-official",
                  i.title,
                  i.kind || "",
                  `data-mention-pick-idea="${escapeHtmlAttr(i.id)}"`,
                ),
              )
              .join("")}
          </ul>
        </div>
      `
      : "";
  container.innerHTML =
    sourcesSection || ideasSection
      ? sourcesSection + ideasSection
      : `<div class="composer-mention-picker__empty muted">Nothing to reference yet. Add a source first.</div>`;
}

function openMentionPicker(root, sessionId, mode = "mention") {
  const picker = root.querySelector("[data-composer-mention-picker]");
  const trigger = root.querySelector("[data-composer-mention-trigger]");
  if (!picker) return;
  // Command mode swaps the custom picker chrome for the DS dropdown's own
  // surface — the modifier strips this wrapper's box so they don't double up.
  picker.classList.toggle("composer-mention-picker--command", mode === "command");
  renderMentionPickerInto(picker, sessionId, mode);
  picker.hidden = false;
  mentionHighlightIndex = 0;
  syncMentionHighlight(picker);
  if (trigger) trigger.setAttribute("aria-expanded", "true");
}

function closeMentionPicker(root) {
  const picker = root.querySelector("[data-composer-mention-picker]");
  const trigger = root.querySelector("[data-composer-mention-trigger]");
  if (picker) {
    picker.hidden = true;
    picker.innerHTML = "";
  }
  if (trigger) trigger.setAttribute("aria-expanded", "false");
}

function toggleMentionPicker(root, sessionId) {
  const picker = root.querySelector("[data-composer-mention-picker]");
  if (!picker) return;
  if (picker.hidden) openMentionPicker(root, sessionId);
  else closeMentionPicker(root);
}

// Toggle .is-highlighted + aria-selected on the row at the current
// index. Scroll it into view so keyboard nav stays on screen.
function syncMentionHighlight(picker) {
  const rows = picker.querySelectorAll("[data-mention-row-index]");
  if (!rows.length) return;
  if (mentionHighlightIndex < 0) mentionHighlightIndex = rows.length - 1;
  else if (mentionHighlightIndex >= rows.length) mentionHighlightIndex = 0;
  rows.forEach((row) => {
    const idx = Number(row.dataset.mentionRowIndex);
    const active = idx === mentionHighlightIndex;
    // Mention rows use the custom .is-highlighted; the "/" command DS
    // dropdown uses the DS .focused state. Toggle both — each surface
    // only styles its own class, so the other is a harmless no-op.
    row.classList.toggle("is-highlighted", active);
    row.classList.toggle("focused", active);
    row.setAttribute("aria-selected", active ? "true" : "false");
    if (active) row.scrollIntoView({ block: "nearest" });
  });
}

// Click the row at the current highlight — selects + closes the
// picker via the existing pickSource / pickIdea click delegates.
function activateHighlightedMention(picker) {
  const rows = picker.querySelectorAll("[data-mention-row-index]");
  const row = rows[mentionHighlightIndex];
  if (row) row.click();
}

// Strip the "/" command trigger token from the textarea before attaching
// a connector, so the leftover "/" (and anything typed after it) doesn't
// pollute the message routed to the connector. Removes the "/" + the run
// of non-whitespace chars immediately preceding the caret.
function removeSlashToken(input) {
  if (!input) return;
  const caret = input.selectionStart ?? input.value.length;
  const before = input.value.slice(0, caret);
  const stripped = before.replace(/\/\S*$/, "");
  if (stripped === before) return;
  const after = input.value.slice(caret);
  input.value = stripped + after;
  const pos = stripped.length;
  input.setSelectionRange(pos, pos);
}

// (The context pill that used to live here moved to the app header next
// to the chat title — see components/topbar.js → renderContextPill.)

// Wizard chrome — replaces the normal thread + suggestions + composer when
// sidebar-wizard is active. Reuses the analyse-* picker rendering and
// keyboard binding so the UX is identical to the standalone /analyse routes.
function renderAssistantPanelWizard(session) {
  const chrome = sidebarWizard.renderChrome(session.id);
  if (!chrome) return "";
  return html`
    <aside class="session__assistant session__assistant--wizard" aria-label="Chat with Archie">
      <div class="session__assistant-wizard-chat analyse__chat" id="sidebarWizardChat">
        <div class="analyse__chat-inner">${raw(chrome.body)}</div>
      </div>
      <div
        class="analyse__sticky-bar session__assistant-wizard-bar session__picker-scope"
        role="group"
        aria-label="Answer"
      >
        <div class="analyse__sticky-bar-inner">
          ${raw(chrome.picker ? renderPicker(chrome.picker) : "")}
          <p class="analyse__hints muted">
            <kbd>↑</kbd><kbd>↓</kbd> navigate · <kbd>1</kbd>–<kbd>9</kbd> pick · <kbd>Enter</kbd> submit ·
            <kbd>Esc</kbd> exit
          </p>
        </div>
      </div>
    </aside>
  `;
}

// The open question card, the last turn of the thread: in Archie's run when
// his turn comes right before (no second avatar), else a turn of its own with
// his mark. Answered, it folds in place (inline-question.js `settle`).
function renderAskTurn(thread, picker) {
  const ask = `<div class="session__picker-scope session__ask" role="group" aria-label="Answer">
      ${picker ? renderPicker(picker) : ""}
      <p class="analyse__hints muted">
        <kbd>↑</kbd><kbd>↓</kbd> navigate · <kbd>1</kbd>–<kbd>9</kbd> pick · <kbd>Enter</kbd> submit ·
        <kbd>Esc</kbd> exit
      </p>
    </div>`;
  const last = [...thread].reverse().find((m) => !m.hidden);
  return last?.role === "assistant"
    ? `<div class="session__ask-indent">${ask}</div>`
    : chatTurn({ role: "ai", contentHtml: ask });
}

// chatSuggestions — the thread, then the open suggestion as Archie's last turn
// (the composer stays below). No keyboard hints: the keys type in the composer.
function threadHtml(messages, sessionId) {
  const chrome = inlineQuestion.isSuggestion(sessionId) ? inlineQuestion.renderChrome(sessionId) : null;
  return renderThread(messages, sessionId) + (chrome ? renderSuggestionTurn(messages, chrome.picker) : "");
}

// The select's list (chatSuggestions): each network band's checkbox shows its
// rows' state, checked, partial or empty; the submit counts the ticks.
function syncSelectList(opts) {
  for (const band of opts.querySelectorAll("[data-inline-question-group]")) {
    const rows = [...opts.querySelectorAll("[data-inline-question]")].filter(
      (r) => r.dataset.group === band.dataset.inlineQuestionGroup && !r.disabled,
    );
    const on = rows.filter((r) => r.classList.contains("is-selected")).length;
    const box = band.querySelector("input");
    box.checked = on > 0 && on === rows.length;
    // The DS draws the partial state from the container's `.indeterminate`.
    box.closest(".ap-checkbox-container").classList.toggle("indeterminate", on > 0 && on < rows.length);
  }
  const submit = opts.querySelector("[data-inline-question-submit]");
  const ticked = opts.querySelectorAll("[data-inline-question].is-selected").length;
  if (submit) submit.disabled = !ticked;
  if (submit?.dataset.countLabel)
    submit.querySelector("span").textContent = submit.dataset.countLabel.replace("{n}", ticked);
}

function setRowSelected(row, on) {
  row.classList.toggle("is-selected", on);
  row.setAttribute("aria-pressed", on ? "true" : "false");
  const box = row.querySelector("input[type=checkbox]");
  if (box) box.checked = on;
}

// A profile, in full: the DS avatar with its network badge, the name, the caption.
function profileChipAvatar(avatar, size = 32) {
  if (!avatar) return "";
  const inner = avatar.imageUrl
    ? `<img src="${escapeHtml(avatar.imageUrl)}" alt="" />`
    : `<span class="ap-avatar-initials">${escapeHtml(avatar.initials || "")}</span>`;
  const badge = avatar.networkIcon
    ? `<span class="ap-avatar-network"><i class="${avatar.networkIcon}"></i></span>`
    : "";
  return `<span class="ap-avatar size-${size}${avatar.square ? " square" : ""}" aria-hidden="true">${inner}${badge}</span>`;
}

// Chips and profile chips carry the question above them (the card's title);
// the card draws its own.
function renderSuggestionBody(picker) {
  const layout = inlineQuestion.suggestionLayout(picker);
  const question = picker.title ? `<p class="suggestion-question">${escapeHtml(picker.title)}</p>` : "";
  if (layout === "chips") {
    const chips = picker.items
      .map(
        (it) =>
          `<li><button type="button" class="ap-filter-chip blue" data-inline-question="${escapeHtml(it.value)}">${escapeHtml(it.label)}</button></li>`,
      )
      .join("");
    return `${question}<ul class="pb-suggests suggestion-chips" aria-label="Suggested answers">${chips}</ul>`;
  }
  if (layout === "profile-chips") {
    // In multi each chip answers with that one profile; Both / All with every one.
    const attr = picker.multi ? "data-inline-question-one" : "data-inline-question";
    const chip = (it) =>
      `<button type="button" class="profile-chip" ${attr}="${escapeHtml(it.value)}">${profileChipAvatar(it.avatar)}<span class="profile-chip__text"><span class="profile-chip__name">${escapeHtml(it.label)}</span>${it.caption ? `<span class="profile-chip__caption">${escapeHtml(it.caption)}</span>` : ""}</span></button>`;
    const n = picker.items.length;
    const all = picker.multi
      ? `<button type="button" class="profile-chip" data-inline-question-all="${escapeHtml(picker.items.map((it) => it.value).join("\n"))}"><span class="profile-chip__stack">${picker.items.map((it) => profileChipAvatar(it.avatar, 24)).join("")}</span><span class="profile-chip__name">${n === 2 ? "Both" : `All ${n}`}</span></button>`
      : "";
    return `${question}<div class="profile-chips">${picker.items.map(chip).join("")}${all}</div>`;
  }
  return renderPicker(picker);
}

function renderSuggestionTurn(thread, picker) {
  // Its actions sit in the footer of the plan card it answers (thread-render.js).
  if (picker.onCard) return "";
  const ask = `<div class="session__picker-scope session__ask session__ask--suggestion" role="group" aria-label="Answer">${renderSuggestionBody(picker)}</div>`;
  const last = [...thread].reverse().find((m) => !m.hidden);
  const cont = last?.role === "assistant";
  const mark = cont
    ? ""
    : `<span class="e-turn__mark" aria-hidden="true"><i class="ap-icon-archie-official"></i></span>`;
  return `<div class="e-turn e-turn--ai${cont ? " e-turn--cont" : ""}"><span class="e-turn__avatar">${mark}</span><div class="e-turn__content">${ask}</div></div>`;
}

// Inline question chrome — same shell as the wizard but for one-shot pickers.
function renderAssistantPanelQuestion(session) {
  const chrome = inlineQuestion.renderChrome(session.id);
  if (!chrome) return "";
  // The full assistant thread is rendered above the picker so the
  // wizard reads as a real conversation — each pick / submit posts a
  // user-turn and each AI prompt posts an assistant-turn, all visible
  // and scrollable. `chrome.body` (the current question's intro) is
  // only appended when callers chose to pass `intro:` to
  // inlineQuestion.ask; with the conversational pattern (post the
  // prompt via postAssistantMessage instead) it stays empty.
  const thread = getThread(session.id);
  // The thread container carries `data-assistant-thread` so the assistant
  // subscriber in wireAssistantPanel repaints it on new turns (postUserTurn /
  // postAssistantMessage / postSystemNotice during a wizard step). Without
  // it, new messages would be invisible until the picker state next changes.
  // `chrome.body` (legacy intro) sits in its own sibling div so the
  // subscriber can swap the thread innerHTML without nuking it — most modern
  // callers leave chrome.body empty by passing the prompt through
  // postAssistantMessage instead.

  return html`
    <aside class="session__assistant session__assistant--wizard" aria-label="Chat with Archie">
      <div class="session__assistant-wizard-chat analyse__chat" id="inlineQuestionChat">
        <div class="analyse__chat-inner">
          <div data-assistant-thread>${raw(renderThread(thread, session.id))}</div>
          ${raw(chrome.body)} ${raw(renderAskTurn(thread, chrome.picker))}
        </div>
      </div>
    </aside>
  `;
}

// Build + show the "What would you like to know about this source?" inline
// question. Triggered after the user clicks "Ask" on a source card and
// picks the chat to ask in. Suggested prompts + a free-text custom row.
function askWhatToKnow(sessionId, filename, sourceId = null) {
  // Echo the chosen source as a selection card so the pick stays visible.
  const src = sourceId ? getStreamSources(sessionId).find((s) => s.id === sourceId) : null;
  postSelectionEcho(sessionId, {
    icon: fileIconForKind(src?.kind),
    title: filename || "this source",
    meta: src?.kind ? `${src.kind} source` : "Source",
  });
  inlineQuestion.ask(sessionId, {
    title: `What would you like to know about ${filename || "this source"}?`,
    stepLabel: "Source",
    items: [
      { value: "What's the main takeaway?", label: "What's the main takeaway?", icon: "ap-icon-archie-official" },
      { value: "Summarize this in 3 bullet points.", label: "Summarize it", icon: "ap-icon-numbered-list" },
      { value: "Find a contrarian angle worth posting.", label: "Find a contrarian angle", icon: "ap-icon-bolden" },
    ],
    customPlaceholder: "Type your own question…",
    onPick: (text) => sendMessage(sessionId, text),
    onCustom: (text) => sendMessage(sessionId, text),
    onSkip: () => {},
  });
}

// Confirm prompt before editing a section of a global context. Contexts
// are now always shared — any edit propagates to every chat using the
// context — so we surface that explicitly before launching the wizard.
// Cancel quietly drops the request; Continue runs the section wizard.
function startEditConfirmPrompt(session, section, ctxId) {
  const sectionTitle = section === "voice" ? "Voice profile" : section === "brief" ? "Brief" : "Branding";
  postAssistantMessage(session.id, `Editing the ${sectionTitle} applies to every chat that uses this Playbook.`);
  inlineQuestion.ask(session.id, {
    title: `Edit ${sectionTitle}?`,
    stepLabel: "Confirm",
    items: [
      {
        value: "continue",
        label: `Yes, edit ${sectionTitle}`,
        caption: "Open the editor.",
        icon: "ap-icon-check",
      },
      {
        value: "cancel",
        label: "Cancel",
        caption: "Leave the Playbook as is.",
        icon: "ap-icon-close",
      },
    ],
    onPick: (choice) => {
      if (choice === "continue") startSectionEdit(session, section, ctxId);
    },
    onSkip: () => {},
  });
}

// Single-stage wizard for editing one section of an attached context.
// skipMemorize bypasses the save/name prompt — we're editing an existing
// global, not creating a new one. On completion we bump the global's
// updatedAt timestamp so the "Updated …" subline in consumers refreshes.
function startSectionEdit(session, section, contextId) {
  sidebarWizard.startWizard(session.id, {
    stages: [section],
    skipMemorize: true,
    onComplete: () => {
      const sectionTitle = section === "voice" ? "Voice profile" : section === "brief" ? "Brief" : "Branding";
      if (contextId) updateContext(contextId, { updatedAt: "just now" });
      postAssistantMessage(session.id, `${sectionTitle} updated in every chat that uses this Playbook.`);
    },
  });
}

// Triggered from a source card's "Ask" button — routes through the chat
// picker the same way "Draft Post" does, then the chosen session shows
// the askWhatToKnow inline question.
function startAskFlowFromSession(sessionId, sourceId, filename) {
  const handoff = (choice) => {
    if (choice.kind === "existing" && choice.session.id === sessionId) {
      // Already in the picked chat — skip the navigation and ask now.
      askWhatToKnow(sessionId, filename, sourceId);
      return;
    }
    setHandoff("pendingAskSource", { sourceId, filename });
    if (choice.kind === "new") {
      const qs = new URLSearchParams({ tab: "posts", title: defaultChatNameLocal() });
      navigate(`/session/new?${qs.toString()}`);
    } else {
      navigate(`/session/${choice.session.id}?tab=posts`);
    }
  };
  if (getSessions().length === 0) {
    handoff({ kind: "new" });
  } else {
    openChatPickerModal({
      title: "Which chat should I answer in?",
      subtitle: "I'll read the source there. Pick a chat, or start fresh.",
      onPick: handoff,
    });
  }
}

// Provenance for a draft cut from a video clip → the collapsible "Generation
// context" panel (post-card.js): the clip it was generated from as the
// headline + the source video it was cut out of. Mirrors ideaContext /
// repurposeContext in draft-flow / top-posts-flow.
// Local copy of dashboard's defaultChatName — keeps session.js standalone
// without a circular import for a 5-line helper.
function defaultChatNameLocal() {
  const fmt = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  return `Chat · ${fmt.format(new Date())}`;
}

// ── The composer's Topic pick lands ────────────────────────────────────────
// The inline "Pick from the Topic Feed" widget was confirmed. Mark the Topic Used
// and attach it as a source to THIS chat — the same attachTopicToChat the handoff
// path runs at mount, so the source-intake card, the Sources panel and every
// downstream verb light up with no special case — then ask what to do with it.
//
// Mirrors the top-posts confirm (data-topposts-widget-confirm) in two ways: no
// echo turn, because the frozen widget already shows the pick and the intake
// card names the Topic again; and the tail is askSourceUse, because a Topic that
// has just landed is a source the reader has not yet said what to do with.
function finishTopicPick(session, topicId) {
  const topic = topicId ? getTopicById(topicId) : null;
  if (!topic) {
    postAssistantMessage(session.id, "That Topic isn't in the Topic Feed anymore. Pick another one there.");
    return;
  }
  // The generating hooks' revoked-Playbook refusal is a click-CAPTURE guard on
  // the card buttons; a programmatic tail walks straight past it, so it is
  // repeated here with the same words.
  const revoked = revokedContextFor(session);
  if (revoked) {
    showToast(
      `I can't draft here: ${revoked.ownerName} stopped sharing ${revoked.name}. Start a chat with another Playbook.`,
      { variant: "error" },
    );
    return;
  }
  markUsed(topic.id);
  // addReadySource dedupes on the id SILENTLY, so a second pick of the same Topic
  // would look like nothing happened. Say it instead — and still offer the next
  // step, since the source is there either way.
  const already = getStreamSources(session.id).some((s) => s.id === topic.id);
  if (already) showToast("Already in this chat's sources.");
  else attachTopicToChat(session.id, topic.id);

  // The Topic is a source of this chat now, so it gets the question every
  // source that lands gets — "What should I do with it?".
  askSourceUse(session.id, [topic.id], {
    onAsk: (src) => askWhatToKnow(session.id, src.filename, src.id),
  });
}

// Drag-and-drop a file anywhere on the assistant panel → kicks off the
// upload pipeline directly (no modal). Matches the handoff "drop a file
// anywhere to add it as a source" hint shown under the composer. Files
// that don't classify (wrong extension, too big) fall back to the Add
// Source modal so the user gets the explicit error UX.
//
// Called from wireAssistantPanel on first mount AND from
// refreshAssistantAside after each wholesale swap of the
// `.session__assistant` element (FIND-A).
// composerAttachments — put files in the composer's waiting row; a refused one
// says why in a toast.
function attachToComposer(sessionId, files) {
  const refused = addComposerAttachments(sessionId, files);
  if (refused.length) showToast(refused[0]);
}

// Send is live with words OR a waiting attachment.
function syncComposerSend(root, sessionId) {
  const input = root.querySelector("#assistantInput");
  const send = root.querySelector("[data-assistant-send]");
  if (input && send)
    send.setAttribute("aria-disabled", String(!input.value.trim() && !hasComposerAttachments(sessionId)));
}

function bindDragAndDrop(aside, session) {
  if (!aside) return;
  let dragDepth = 0;
  aside.addEventListener("dragenter", (event) => {
    if (!event.dataTransfer || !Array.from(event.dataTransfer.types || []).includes("Files")) return;
    event.preventDefault();
    dragDepth += 1;
    aside.classList.add("is-drop-target");
  });
  aside.addEventListener("dragover", (event) => {
    if (!event.dataTransfer || !Array.from(event.dataTransfer.types || []).includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  });
  aside.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) aside.classList.remove("is-drop-target");
  });
  aside.addEventListener("drop", (event) => {
    if (!event.dataTransfer || !event.dataTransfer.files?.length) return;
    event.preventDefault();
    dragDepth = 0;
    aside.classList.remove("is-drop-target");
    const files = Array.from(event.dataTransfer.files);
    // Batch Studio upload screen — stage dropped files (multi) instead of the
    // normal in-session source intake.
    if (batchStudio.isActive(session.id)) {
      handleBatchFiles(session, files);
      return;
    }
    // composerAttachments — an image or a PDF waits in the composer and goes
    // with the next message; anything else is still a source.
    let sourceFiles = files;
    // No composer on screen (a wizard, a question card took its place): no row
    // to show a waiting file, so the drop stays a source.
    if (aside.querySelector("[data-composer-attachments]") && !revokedContextFor(session)) {
      const attachable = files.filter(isAttachable);
      if (attachable.length) {
        attachToComposer(session.id, attachable);
        // The field was hidden behind the drop zone: give it the caret back.
        aside.querySelector("#assistantInput")?.focus();
      }
      sourceFiles = files.filter((f) => !isAttachable(f));
      if (!sourceFiles.length) return;
    }
    let started = 0;
    let firstReject = null;
    for (const file of sourceFiles) {
      const classification = classifyFile(file);
      if (classification.ok) {
        startFileUpload(file, classification, session.id);
        started += 1;
      } else if (!firstReject) {
        firstReject = classification.reason;
      }
    }
    if (started > 0) {
      showToast(
        started === 1 ? `Uploading "${sourceFiles[0].name}"…` : `Uploading ${started} file${started === 1 ? "" : "s"}…`,
      );
    }
    if (firstReject) {
      // Fall back to the modal so the user sees the explicit error UX
      // and can retry with a supported file.
      openAddSourceModal({ tab: "upload" });
    }
  });
}

function wireAssistantPanel(root, session, attachedContext) {
  // Tear down any subscriptions attached to the previous render.
  if (currentUnsubscribe) {
    currentUnsubscribe();
    currentUnsubscribe = null;
  }
  stopThinkingTimer();

  // The assistant aside (and thread inside it) gets replaced wholesale
  // when sidebarWizard / inlineQuestion subscribers re-render the panel.
  // Querying lazily inside the subscriber keeps writes hitting the live
  // DOM node instead of an orphaned one.
  const getThreadEl = () => root.querySelector("[data-assistant-thread]");
  {
    const thread = getThreadEl();
    if (thread) {
      queueMicrotask(() => {
        // A thread reads from its latest turn; an empty chat reads from its
        // top (logo, promise, field): scrolled to the bottom on a short screen
        // it opened with the promise hidden above the fold.
        thread.scrollTop = thread.querySelector("[data-empty-chat]") ? 0 : thread.scrollHeight;
      });
    }
  }

  // Arm the "taking longer than expected" watchdog for any loading turn carried
  // over from a prior render. The composer status bar itself is painted
  // declaratively by renderComposerStatus on each render, so no imperative sync
  // is needed here.
  updateLoadingWatchdog(session.id);

  // Composer mentions — the floating status card pushes source mentions
  // here via the composer-mentions store. Render once on mount, then
  // re-render on store updates (per-session subscription).
  const mentionsContainer = root.querySelector("[data-composer-mentions]");
  renderComposerMentions(mentionsContainer, session.id);
  const unsubMentions = subscribeComposerMentions(session.id, () => {
    renderComposerMentions(root.querySelector("[data-composer-mentions]"), session.id);
  });

  // Composer attachments (flag composerAttachments) — same render-then-subscribe.
  const paintAttachments = () => {
    renderComposerAttachments(root.querySelector("[data-composer-attachments]"), session.id);
    syncComposerSend(root, session.id);
  };
  paintAttachments();
  const unsubAttachments = subscribeComposerAttachments(session.id, paintAttachments);

  // Composer connector chip — "Ask a connector" attaches the connector here;
  // render once on mount, then re-render (and focus) when the active connector
  // changes. The submit handler routes the next message to it.
  renderComposerConnector(root, session.id);
  const unsubConnector = subscribeComposerConnector(session.id, () => {
    renderComposerConnector(root, session.id, { focus: true });
  });

  // Subscribe to the assistant thread.
  // When a NEW draft message lands we auto-open the right panel in Drafts
  // mode pinned to that batch — matches the handoff App.jsx "if the reply
  // has a batch, set activeBatchRef and switch to drafts" rule (§ State
  // Management → send transitions).
  //
  // Seed from the existing latest draft so a fresh renderSession (e.g. after
  // a panel-driven URL change) doesn't treat the seeded "drafts ready" turn
  // as new and re-trigger openDraftsPanel → URL write → re-render → loop.
  const seededLatestDraft = [...getThread(session.id)].reverse().find((m) => m.variant === "draft");
  let lastDraftMessageId = seededLatestDraft?.id || null;
  const seededLatestExtraction = [...getThread(session.id)].reverse().find((m) => m.variant === "extraction");
  let lastExtractionMessageId = seededLatestExtraction?.id || null;
  // Track whether we've already crossed the empty → started boundary (see
  // isThreadStarted). The first time we cross it the layout changes shape — the
  // empty hero (with its inline composer) gives way to the thread + a bottom
  // composer — so we must re-render the whole aside, not just repaint the thread
  // in place (which would drop the composer). Covers a first user message AND a
  // source landing (Batch-from-a-source / Add-source on a fresh chat).
  let threadStartedSeen = isThreadStarted(getThread(session.id));
  // A hero → conversation View Transition waiting for its swap (see
  // refreshAssistantAside): until then the hero stays as it is, so the browser
  // snapshots it, and the swap renders whatever the chat holds by then.
  let heroExit = null;
  // Reconcile the single composer status slot (grey in-progress / green ready /
  // none) against the live state, reusing the enter/exit animations. The
  // data-status-key makes per-tick updates cheap and jank-free: same key → no-op
  // (source/clip tickers advance without re-animating); same variant, changed
  // text → in-place update; variant swap (grey↔green) → in-place markup swap, no
  // re-collapse; appear/disappear → animate in/out.
  const syncComposerStatus = () => {
    const inner = root.querySelector(".session__composer-inner");
    if (!inner) return;
    const existing = inner.querySelector(".session__composer-status");
    const status = computeComposerStatus(session.id);
    if (!status) {
      // Re-sync once the exit completes: if a new state became desired while the
      // bar was leaving (e.g. drafts land just as "Thinking…" clears), this
      // re-inserts it — covering the grey→green handoff across two notifies.
      if (existing && !existing.classList.contains("is-leaving")) {
        animateBannerOut(existing, () => syncComposerStatus());
      }
      return;
    }
    if (existing && !existing.classList.contains("is-leaving")) {
      if (existing.dataset.statusKey === status.key) return; // unchanged → no-op
      // The post plan strip's Switch link comes and goes with the plan count —
      // re-render it whole rather than patch its text.
      if (status.shape === "plan" || existing.dataset.statusShape === "plan") {
        existing.outerHTML = renderComposerStatus(session.id);
        return;
      }
      if (existing.dataset.statusShape === status.shape) {
        // Same shape, new text — update in place, no re-entrance.
        if (status.shape === "drafts") {
          const flow = existing.querySelector(".flow");
          if (flow) flow.innerHTML = draftBannerFlowInner(status.count);
        } else if (status.shape === "ideas") {
          const flow = existing.querySelector(".flow");
          if (flow) flow.innerHTML = ideaBannerFlowInner(status.count);
        } else {
          const label = existing.querySelector("[data-status-label]");
          if (label) label.textContent = status.label;
        }
        existing.dataset.statusKey = status.key;
        return;
      }
      // Shape swap (grey↔drafts↔ideas): replace markup in place, stay visible.
      existing.outerHTML = renderComposerStatus(session.id);
      return;
    }
    if (existing) return; // mid-exit; let it finish (a later tick re-inserts)
    const card = inner.querySelector(".session__composer-card");
    if (!card) return;
    card.insertAdjacentHTML("beforebegin", renderComposerStatus(session.id));
    animateBannerIn(inner.querySelector(".session__composer-status"));
  };
  let threadLength = getThread(session.id).length;
  const offThread = subscribe(session.id, (messages) => {
    const thread = getThreadEl();
    // FS chatFirstPosts: a turn changed in place (a card, the scheduling turn)
    // keeps the reader where they are; only a new message scrolls down.
    const keepScroll = isFlagOn("chatFirstPosts") && messages.length === threadLength;
    threadLength = messages.length;
    // The thread's first real turn rebuilds the whole aside below (hero →
    // conversation); repainting the thread first would wipe the hero before the
    // rebuild could transition from it.
    const startsNow = !threadStartedSeen && isThreadStarted(messages);
    if (thread && !startsNow && !heroExit) {
      const top = thread.scrollTop;
      // FS chatFirstPosts: a card being typed in keeps its caret through the rebuild.
      const rebuild = () => (thread.innerHTML = threadHtml(messages, session.id));
      if (isFlagOn("chatFirstPosts")) keepCaret(thread, rebuild);
      else rebuild();
      thread.scrollTop = keepScroll ? top : thread.scrollHeight;
    }
    // In wizard layouts the actual scroll container is the wizard chat
    // wrapper, not the [data-assistant-thread] inner div — scroll it
    // explicitly so newly posted turns stay pinned to the bottom.
    const wizardChat = root.querySelector("#inlineQuestionChat, .session__assistant-wizard-chat");
    if (wizardChat) wizardChat.scrollTop = wizardChat.scrollHeight;
    updateLoadingWatchdog(session.id);
    if (!threadStartedSeen && isThreadStarted(messages)) {
      threadStartedSeen = true;
      refreshAssistantAside();
    }
    const latestDraft = [...messages].reverse().find((m) => m.variant === "draft");
    if (latestDraft && latestDraft.id !== lastDraftMessageId) {
      lastDraftMessageId = latestDraft.id;
      // Drafts ready — notify without hijacking the conversation or forcing the
      // panel open. A toast (auto-dismiss) + the persistent topbar Drafts count
      // do the announcing; "Review" opens the panel pinned to this batch.
      const n = latestDraft.count ?? (latestDraft.drafts ? latestDraft.drafts.length : 0);
      // Under contentPanel the panel opens on the batch (asked 2026-12-10: « faut
      // ouvrir le panel de drafts une fois générés »), the card stays in the thread.
      // FS chatFirstPosts: the cards are in the thread; nothing opens, nothing announces.
      const chatFirst = isFlagOn("chatFirstPosts");
      if (isFlagOn("contentPanel") && !chatFirst) openDraftsPanel({ sessionId: session.id, messageId: latestDraft.id });
      else if (!chatFirst)
        showToast(`${n} draft${n === 1 ? "" : "s"} ready to review`, {
          action: {
            label: "Review",
            onClick: () => openDraftsPanel({ sessionId: session.id, messageId: latestDraft.id }),
          },
        });
      // Second, persistent surface (until reviewed): the green DS status bar.
      // Skip it if the user is already in the Drafts panel. The actual bar
      // reconcile happens once below — after draftBanners is set — so a grey
      // in-progress bar swaps straight to green (no flicker).
      if (getRightPanelMode() !== "drafts" && !isFlagOn("contentPanel") && !isFlagOn("chatFirstPosts")) {
        draftBanners.set(session.id, { batchId: latestDraft.id, count: n, at: Date.now() });
      }
    }
    // Ideas extracted — mirror the drafts bar: a persistent green "N ideas
    // ready" bar (until the Ideas panel is opened), in addition to the
    // "N ideas ready" snackbar fired centrally by postExtractionResult.
    const latestExtraction = [...messages].reverse().find((m) => m.variant === "extraction");
    if (latestExtraction && latestExtraction.id !== lastExtractionMessageId) {
      lastExtractionMessageId = latestExtraction.id;
      const n = latestExtraction.count ?? (latestExtraction.ideas ? latestExtraction.ideas.length : 0);
      if (getRightPanelMode() !== "ideas" && !isFlagOn("contentPanel")) {
        ideaBanners.set(session.id, { count: n, at: Date.now() });
      }
    }
    // Reconcile the composer status bar against the new thread state (grey
    // in-progress / green ready / none) — once per thread change.
    syncComposerStatus();
    if (isFlagOn("chatFirstPosts")) afterTurn(session.id, messages);
  });

  // Subscribe to the right-panel state — when the active batch flips or the
  // panel opens/closes, the in-thread Drafts summary card needs to swap its
  // .is-active visual. Cheaper than re-rendering everything: just repaint
  // the thread.
  const offRightPanel = subscribeRightPanel(() => {
    const thread = getThreadEl();
    if (!thread) return;
    const messages = getThread(session.id);
    const rebuild = () => (thread.innerHTML = threadHtml(messages, session.id));
    if (isFlagOn("chatFirstPosts")) {
      // FS chatFirstPosts: a panel change (the editor opening on a card) keeps the reader's place.
      const top = thread.scrollTop;
      keepCaret(thread, rebuild);
      thread.scrollTop = top;
    } else rebuild();
    // Drafts panel opened some other way (e.g. topbar pill) while the green bar
    // is up → the batch is being reviewed; drop it and reconcile (the bar exits,
    // or flips to grey if background work is still running). The bar's own Review
    // deletes the entry first, so this is a no-op for that path.
    if (getRightPanelMode() === "drafts" && draftBanners.has(session.id)) {
      draftBanners.delete(session.id);
      syncComposerStatus();
    }
    // Same lifecycle for the ideas bar — opening the Ideas panel clears it.
    if (getRightPanelMode() === "ideas" && ideaBanners.has(session.id)) {
      ideaBanners.delete(session.id);
      syncComposerStatus();
    }
  });

  // The library subscription used to re-render the in-session Content tab.
  // Lot 13 dropped that tab — now /sources, /ideas (standalone routes) own
  // the rendering. Keep a no-op offLibrary so the unsubscribe slot in
  // currentUnsubscribe stays the same shape.
  const offLibrary = () => {};

  // Subscribe to sidebar-wizard state — when state changes, re-render the
  // entire assistant panel (wizard chrome <-> normal thread+composer) and
  // re-bind keyboard nav for the wizard picker.
  const rebindWizardKeyboardIfActive = () => {
    rebindWizardKeyboard(root.querySelector(".session__assistant"), session.id);
  };
  const afterAsideSwap = () => {
    rebindWizardKeyboardIfActive();
    // The previous aside was swapped wholesale — re-bind drag/drop on the
    // fresh element. Without this, dropping a file after any wizard
    // refresh became a silent no-op (FIND-A).
    bindDragAndDrop(root.querySelector(".session__assistant"), session);
    // …and the fresh composer shows the files still waiting.
    paintAttachments();
    // Wizard chat (inline-question / sidebar-wizard layouts) renders the
    // full thread above the picker — keep it pinned to the bottom on every
    // re-render so newly posted turns stay in view. Uses queueMicrotask so
    // it runs after the DOM swap above has committed.
    queueMicrotask(() => {
      // …and the plain thread when a suggestion just landed at its end.
      const wizardChat =
        root.querySelector("#inlineQuestionChat, .session__assistant-wizard-chat") ||
        (inlineQuestion.isSuggestion(session.id) ? getThreadEl() : null);
      if (wizardChat) wizardChat.scrollTop = wizardChat.scrollHeight;
    });
  };
  const buildAside = () => {
    // Recompute the attached playbook from the live state so a pill the
    // user picked (which set session.contextId) survives the empty→active
    // re-render — not the stale value captured when the panel first mounted.
    const liveQ = readQuery();
    const liveCtx = liveQ.contextId
      ? getContextById(liveQ.contextId)
      : session.contextId
        ? getContextById(session.contextId)
        : attachedContext;
    const tmp = document.createElement("div");
    tmp.innerHTML = renderAssistantPanel(session, liveCtx);
    return tmp.firstElementChild;
  };
  const refreshAssistantAside = () => {
    // A hero exit is pending: its swap renders the latest state, nothing to do.
    if (heroExit) return;
    const aside = root.querySelector(".session__assistant");
    const newAside = aside?.parentElement ? buildAside() : null;
    if (!newAside) return afterAsideSwap();
    // Leaving the newChatHero hero for the conversation: a View Transition
    // glides the composer (or the question card that takes its place) from
    // the middle of the hero to the foot, and the hero fades out
    // (view-transition-name archie-composer, session.css; asked 2026-11-27:
    // « une petite animation sympa de transition pour faire passer le
    // composer en bas de l'écran et passer en mode conversation »). The
    // browser snapshots the page at the next frame, so the hero must still be
    // there then: the swap waits for the transition's callback, and renders
    // the chat as it is by that time (the first question already asked).
    const leavesHero =
      aside.querySelector(".empty-chat--rows") &&
      !newAside.querySelector(".empty-chat--rows") &&
      document.startViewTransition &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!leavesHero) {
      aside.replaceWith(newAside);
      return afterAsideSwap();
    }
    // Three beats, one after the other (session.css, « Flag newChatHero — from
    // the hero to the conversation »): the hero leaves, the composer travels
    // down, then the turns come in one by one. `--arrive-i` orders the turns.
    document.documentElement.classList.add("is-hero-exit");
    heroExit = document.startViewTransition(() => {
      heroExit = null;
      root.querySelector(".session__assistant")?.replaceWith(buildAside());
      const thread = root.querySelector(".session__assistant-thread");
      thread?.classList.add("is-arriving");
      // The turn whole (.e-turn: avatar, time and content), not only its bubble.
      thread?.querySelectorAll(":scope > *").forEach((t, i) => t.style.setProperty("--arrive-i", i));
      afterAsideSwap();
    });
    heroExit.finished.finally(() => {
      document.documentElement.classList.remove("is-hero-exit");
      // Once the last turn is in, a repaint of the thread must not replay it.
      window.setTimeout(
        () => root.querySelector(".session__assistant-thread.is-arriving")?.classList.remove("is-arriving"),
        2200,
      );
    });
  };
  const offWizard = sidebarWizard.subscribe(session.id, refreshAssistantAside);
  const offInlineQuestion = inlineQuestion.subscribe(session.id, refreshAssistantAside);
  // Triaging a Topic anywhere — the feed, the dialog, this list — has to show up
  // here without a reload. Guarded on the hero actually being mounted so a
  // started conversation never re-renders its whole aside because a Topic moved.
  const offTopics = subscribeTopics(() => {
    if (root.querySelector("[data-empty-chat] .empty-chat__topics")) refreshAssistantAside();
  });
  // Batch Studio — re-render the aside on every staged-source / Playbook change.
  // Batch Studio — staging changes repaint only the list + commit (the intake
  // card stays put so the field isn't clobbered mid-typing). start/exit
  // transitions (no [data-batch-rest] yet) fall back to a full aside re-render.
  const offBatchStudio = batchStudio.subscribe(session.id, () => {
    if (root.querySelector("[data-batch-rest]")) repaintBatchRest(root, session);
    else refreshAssistantAside();
  });
  // Initial bind in case the panel was rendered with wizard / question mode on.
  rebindWizardKeyboardIfActive();

  // A "what changed" card reads its draft (Undo, Redo, or changed since), so
  // the thread repaints when a draft moves — only once it holds such a card.
  // The right-panel Drafts surface listens to the store on its own.
  // FS chatFirstPosts: the cards ARE the drafts, so any change of one repaints.
  const offPosts = subscribePosts(session.id, () => {
    const repaints = (m) =>
      m.variant === "revision" ||
      m.variant === "revision-group" ||
      (m.variant === "draft" && isFlagOn("chatFirstPosts"));
    if (isFlagOn("chatFirstPosts") && editingIn(getThreadEl())) return; // the edit's commit repaints
    if (getThread(session.id).some(repaints)) repaintThreadFromSources();
  });

  // Thread re-paints on source changes so inline clip-extraction cards
  // flip from pending to ready (and pick up clipExtractionStatus + clips
  // count) without an extra notify hop.
  const repaintThreadFromSources = () => {
    const thread = getThreadEl();
    if (!thread) return;
    thread.innerHTML = threadHtml(getThread(session.id), session.id);
  };

  // Write posts from the Clips space: the video joins as a source the chat
  // already has (before the intake's baseline, so no loading card), then the
  // accounts question — see open-in-clips.js.
  const fromSpace = attachClipsToChat(session.id);
  if (fromSpace)
    import("./session/clip-draft-flow.js?v=3380").then(({ startClipDraftFromSpace }) =>
      setTimeout(() => startClipDraftFromSpace(session.id, fromSpace), 150),
    );

  // Intake-turn lifecycle (loading → ready) — see intake-lifecycle.js.
  // The post plan strip follows the chat's plans (stage, switch).
  const offPostPlans = subscribePostPlans(session.id, () => syncComposerStatus());

  const offComposerSources = startIntakeLifecycle(session.id, {
    onSourcesChange: () => {
      repaintThreadFromSources();
      // Drive the grey "Analyzing …" composer bar as sources enter/leave the
      // Processing state (keyed reconcile → no churn on per-tick progress).
      syncComposerStatus();
    },
    // Every new source waits for "What should I do with it?" — one question
    // per arrival.
    onSourcesReady: (sourceIds) => {
      // Sources replayed from the Batch Studio were sent with « Extract ideas »:
      // the question was answered there, so it isn't asked again.
      const fromBatch = Math.min(batchArrivals.get(session.id) || 0, sourceIds.length);
      if (fromBatch) batchArrivals.set(session.id, (batchArrivals.get(session.id) || 0) - fromBatch);
      // A starter's answer holds for one arrival.
      const fromStarter = starterUse.get(session.id) || null;
      starterUse.delete(session.id);
      askSourceUse(session.id, sourceIds, {
        onAsk: (src) => askWhatToKnow(session.id, src.filename, src.id),
        answer: fromBatch === sourceIds.length ? "ideas" : fromStarter,
      });
    },
    // A source whose use was already decided and that carries ideas — surface
    // the persistent green "N ideas ready" bar, same as the flow-based
    // extractions.
    onSourceReady: (sourceId, src) => {
      const n = src.ideaCount || 0;
      if (n > 0 && getRightPanelMode() !== "ideas") {
        ideaBanners.set(session.id, { count: n, at: Date.now() });
        syncComposerStatus();
      }
    },
  });

  // Uploads → no extra wiring needed: startFileUpload already takes a
  // session.id, so the resulting source lands in this session's list
  // and the source subscription above handles intake + ready flips.
  const offComposerUploads = subscribeUploads(() => {});

  // Batch Studio hand-off — a "Start drafting" press on the batch screen minted
  // this chat and stashed the staged sources in batch-studio's in-memory slot.
  // Replay them now (after the intake lifecycle's baseline is set) so each runs
  // the classic source → idea-extraction workflow in this fresh conversation.
  const pendingBatch = batchStudio.consumePending();
  if (pendingBatch?.sources?.length) {
    batchArrivals.set(session.id, pendingBatch.sources.length);
    setTimeout(() => replayBatchSources(session.id, pendingBatch), 50);
  }

  // Apply idea focus on initial render if ?focusIdea= is present.
  applyIdeaFocus(root);

  // Hand-off from a Topic's "Use in chat", from any of the four surfaces that
  // offer it. Attaching is all it does: intake-lifecycle turns the source into
  // the source-intake card in the thread, so the Topic names itself and the
  // composer is right there. No echoed message and no follow-up question — the
  // card already says which Topic is in the chat.
  // Hand-off from Insights — an objective's "Work on this", or a linked post's
  // "Repurpose". Archie opens on the diagnosis (or on the post, quoted back with
  // what it did) and offers the angles as a question picker, so the chat starts
  // where the reader left off instead of on a blank composer.
  const pendingObjective = consumeHandoff(OBJECTIVE_CHAT_HANDOFF);
  if (pendingObjective?.ctxId) {
    setTimeout(() => startObjectiveChat(session.id, pendingObjective), 150);
  }

  // Hand-off from the Playbook's Generate an image block ("Help me pick in a
  // chat"): the chat opens on the first image's look questions.
  const pendingImageLook = consumeHandoff(IMAGE_LOOK_CHAT_HANDOFF);
  if (pendingImageLook?.contextId) {
    setTimeout(() => startImageLookChat(session.id, pendingImageLook), 150);
  }

  const pendingTopic = consumeHandoff(TOPIC_CHAT_HANDOFF);
  if (pendingTopic?.topicId) {
    setTimeout(() => attachTopicToChat(session.id, pendingTopic.topicId), 100);
  }

  // Hand-off from a source card's "Ask" button on the dashboard or another
  // session — open the askWhatToKnow inline question in this freshly mounted
  // chat.
  const pendingAsk = consumeHandoff("pendingAskSource");
  if (pendingAsk?.filename) {
    setTimeout(() => askWhatToKnow(session.id, pendingAsk.filename, pendingAsk.sourceId), 150);
  }

  // Hand-off from the Connectors gallery's (or right-panel's) "Try in chat" /
  // "Ask" on a connected connector — launch the live-connector ask flow.
  const pendingAskConnector = consumeHandoff("pendingAskConnector");
  if (pendingAskConnector?.connectorId) {
    setTimeout(() => askConnector(session.id, pendingAskConnector.connectorId), 200);
  }

  bindDragAndDrop(root.querySelector(".session__assistant"), session);
  const offTurnAvatars = watchTurnAvatars(root);

  currentUnsubscribe = () => {
    offTurnAvatars();
    offThread();
    offRightPanel();
    offLibrary();
    offPosts();
    offWizard();
    offInlineQuestion();
    offTopics();
    offBatchStudio();
    offComposerSources();
    offPostPlans();
    offComposerUploads();
    unsubMentions();
    unsubAttachments();
    unsubConnector();
    stopThinkingTimer();
  };
}

// --- Focused-idea highlight ---------------------------------------------

function applyIdeaFocus(root) {
  const q = readQuery();
  if (!q.focusIdea || q.tab !== "content" || q.view !== "ideas") return;
  const card = root.querySelector(`[data-idea-id="${q.focusIdea}"]`);
  if (!card) return;
  card.classList.add("is-focused");
  card.scrollIntoView({ behavior: "smooth", block: "center" });
  setTimeout(() => card.classList.remove("is-focused"), 1800);
}

// Thin wrapper around the shared rerenderContentWorkspaceBody — keeps the
// session.js call sites unchanged while the actual rendering lives in the
// shared module. Also threads selection state + bulk bar through so the
// in-place repaint after a checkbox toggle stays consistent with the
// initial render.
function rerenderContentWorkspace(root, session) {
  const q = readQuery();
  if (q.tab !== "content") return;
  const view = q.view === "ideas" ? "ideas" : "sources";
  const sourceSel = view === "sources" ? sourceSelection : null;
  const ideaSel = view === "ideas" ? ideaSelection : null;
  rerenderContentWorkspaceBody(root, {
    sources: getSources(session.id),
    ideas: getIdeas(session.id),
    view,
    sourceSelection: sourceSel,
    sourcesBulkBar: sourceSel && sourceSel.size > 0 ? renderSourcesBulkBar(sourceSel.size) : "",
    ideaSelection: ideaSel,
    ideasBulkBar: ideaSel && ideaSel.size > 0 ? renderIdeasBulkBar(ideaSel.size) : "",
    sessionId: session.id,
  });
}

// ─── Composer side state ─────────────────────────────────────────────────
//
// The legacy per-session composer-pill machinery (composerStates,
// getComposerState, resolveComposerPill, renderComposerPill,
// paintComposerPills, dismissComposerIdeasBadge) was removed when
// sources moved into the right-panel "Sources" mode. Sources now live
// directly in sources-stream's per-session list and render in the
// panel — the composer stays minimal.

// Label map for subtitle preset picks — used by the toast confirmation
// after the user resolves the "Add subtitles?" turn (PDF flow 06.B).
const SUBTITLE_PICK_LABEL = {
  bold: "Bold",
  clean: "Clean",
  caption: "Caption",
};

const SCRIPTED_KINDS = {
  pdf: { kindLabel: "PDF", filename: "Roadmap Q3.pdf" },
  video: { kindLabel: "Video", filename: "Demo replay.mp4" },
  url: { kindLabel: "URL", filename: "blog.example.com/post" },
};

function startPillFromKind(_root, session, kind) {
  const spec = SCRIPTED_KINDS[kind];
  if (!spec) return;
  const sessionId = session.id;
  // Uniform pipeline: push a Processing source, then flip it Processed
  // after ~6s. The chat stays interactive throughout; once the source is
  // in, the intake lifecycle asks what to do with it like any other source.
  const sourceId = pushScriptedSource({ filename: spec.filename, kind: spec.kindLabel, sessionId });
  setTimeout(() => {
    completeScriptedSource(sourceId, { signal: "Medium relevance", signalColor: "tagOrange" });
  }, 6000);
}

// Everything in a chat that PRODUCES something. When the chat's Playbook is
// gone these all have to stop — while saving, scheduling, reading and the panels
// keep working, which is the whole promise of the degraded state (doc §6.3).
//
// Guarded in one capture-phase listener rather than threaded through five card
// renderers: the cards stay ignorant of sharing, and the reason gets said out
// loud at the click instead of being silently swallowed.
const GENERATE_HOOKS = [
  "[data-bulk-extract]",
  "[data-source-extract-one]",
  "[data-idea-generate]",
  "[data-post-image]",
  "[data-post-image-edit]",
  "[data-clip-draft]",
  "[data-rpanel-clips-draft]",
  "[data-starter-prompt]",
  "[data-starter-action]",
].join(",");

function bindSession(root, session) {
  // Abort any listeners attached by the previous render so they don't stack
  // on the stable #app element and fire N times per click.
  if (currentListenerController) currentListenerController.abort();
  currentListenerController = new AbortController();
  const { signal } = currentListenerController;

  document.addEventListener(
    "click",
    (event) => {
      const revoked = revokedContextFor(session);
      if (!revoked) return;
      const hook = event.target.closest(GENERATE_HOOKS);
      if (!hook) return;
      event.preventDefault();
      event.stopPropagation();
      // error, not success: this is a refusal, and a green snackbar reads like
      // the click worked.
      showToast(
        `I can't draft here: ${revoked.ownerName} stopped sharing ${revoked.name}. Start a chat with another Playbook.`,
        { variant: "error" },
      );
    },
    { capture: true, signal },
  );

  // Library actions (selection toggles, bulk Extract/Delete, per-row "…"
  // menu) are wired through the shared library-actions module so the
  // dashboard and the in-session Content tab behave identically.
  wireLibraryActions(root, {
    sessionId: session.id,
    sourceSelection,
    ideaSelection,
    getSources: () => getSources(session.id),
    onRerender: () => rerenderContentWorkspace(root, session),
    signal,
  });

  const getInput = () => root.querySelector("#assistantInput");

  function submitInput() {
    // Second line of defence behind the disabled send button — Enter, the
    // starter cards and the flows all land here.
    if (revokedContextFor(session)) return;
    const input = getInput();
    if (!input) return;
    const text = input.value.trim();
    // composerAttachments — a message can be its files alone; with files it
    // goes straight to the thread, past the typed-ask routing.
    if (hasComposerAttachments(session.id)) {
      inlineQuestion.closeUnanswered(session.id);
      sendMessage(session.id, text, { attachments: takeComposerAttachments(session.id) });
      input.value = "";
      autosizeInput(input);
      return;
    }
    if (!text) return;
    // chatSuggestions — writing past an open question closes it for good.
    inlineQuestion.closeUnanswered(session.id);
    // The Playbook conversation asked something in words: this is its answer.
    if (answerPbText(session.id, text)) {
      input.value = "";
      autosizeInput(input);
      return;
    }
    // A connected connector attached to the composer routes the message to the
    // live source (simulated MCP) instead of the normal assistant thread, then
    // detaches itself so the next message is a normal follow-up.
    const activeConnector = getActiveConnector(session.id);
    if (!activeConnector && routeTypedAsk(session, text)) {
      // handled in the chat: a question, a plan or a confirm
    } else if (activeConnector) {
      sendConnectorMessage(session.id, activeConnector, text);
      clearActiveConnector(session.id);
    } else {
      sendMessage(session.id, text);
    }
    input.value = "";
    // Snap the textarea back to its CSS min-height — without this it
    // keeps the autosized height from the last message.
    autosizeInput(input);
  }

  // Grow the textarea with content. CSS provides min-height (2 lines)
  // and max-height (clamped so the chrome doesn't get pushed off-
  // screen on a long paste); we just keep the height pinned to the
  // current content's scrollHeight.
  // Empty field → Send says so to assistive tech too: the CSS paints it grey
  // (:placeholder-shown) and a click sends nothing, so aria-disabled matches.
  // Called from autosizeInput, which every value change goes through.
  function syncSendState(input) {
    if (input) syncComposerSend(root, session.id);
  }

  function autosizeInput(input) {
    syncSendState(input);
    if (!input) return;
    input.style.height = "auto";
    input.style.height = input.scrollHeight + "px";
  }

  // Run the handler for a choice turn (freeze the message + dispatch). Called
  // by both the Submit-button path and the instant chip-click path.
  function dispatchChoiceSubmit(msg, selectedValues) {
    submitAssistantChoice(session.id, msg.id, selectedValues);
    if (msg.handler === "draft-channels" && msg.context?.ideaId) {
      executeDraft(
        session.id,
        msg.context.ideaId,
        selectedValues,
        1,
        msg.context.angle || null,
        msg.context.language || null,
      );
    } else if (msg.handler === "subtitle-style-pick") {
      // PDF flow step 06.B — user picks a subtitle preset (or "none") for
      // the clip-derived drafts. Applies the style to each draft id we
      // stashed in the message context.
      const { draftIds = [] } = msg.context || {};
      const pick = selectedValues[0];
      if (draftIds.length > 0 && pick) {
        setSubtitleStyle(session.id, draftIds, pick);
        const count = draftIds.length;
        const draftWord = count === 1 ? "draft" : "drafts";
        const message =
          pick === "none"
            ? `Subtitles removed from ${count} ${draftWord}`
            : `Subtitles added to ${count} ${draftWord}, ${SUBTITLE_PICK_LABEL[pick] || pick} style`;
        showToast(message, { duration: 3200 });
      }
    }
  }

  // The Admin panel's chat catalogue (⇧D) plays in this chat. A typed ask goes
  // through submitInput, like a real one.
  setChatGalleryHost({
    session,
    send: (text) => {
      const input = getInput();
      if (!input) return;
      input.value = text;
      submitInput();
    },
  });

  root.addEventListener(
    "click",
    (event) => {
      // The Voice step's « Other ways » menu drives its own <details> state:
      // a click anywhere else closes it.
      root.querySelectorAll("[data-voice-ask-more][open]").forEach((d) => {
        if (!d.contains(event.target)) d.removeAttribute("open");
      });
      // Shared "how's this?" feedback control — wires the thumbs/reasons
      // rendered in the thread (renderClipCard and the rest). Handled first
      // so the in-place thumb/chip/Send updates bail before other handlers.
      if (onFeedbackClick(event)) return;
      // Extraction-turn idea cards use the shared compact idea card
      // (renderCompactIdeaCard) — wire its data-rpanel-* hooks to chat-context
      // actions. Scoped to .extraction-turn__detail so they never collide with
      // the right-panel's own delegation. Each toggle repaints just that card.
      const ideaWhy = event.target.closest(".extraction-turn__detail [data-rpanel-idea-why-toggle]");
      if (ideaWhy) {
        event.preventDefault();
        const id = ideaWhy.dataset.rpanelIdeaWhyToggle;
        if (extractionWhyOpen.has(id)) extractionWhyOpen.delete(id);
        else extractionWhyOpen.add(id);
        repaintExtractionCard(root, session, id);
        return;
      }
      const ideaThumb = event.target.closest(".extraction-turn__detail [data-rpanel-ideas-feedback]");
      if (ideaThumb) {
        event.preventDefault();
        const id = ideaThumb.dataset.rpanelIdeasFeedback;
        const verdict = ideaThumb.dataset.verdict;
        if (extractionVerdict.get(id) === verdict) extractionVerdict.delete(id);
        else extractionVerdict.set(id, verdict);
        repaintExtractionCard(root, session, id);
        return;
      }
      const ideaMention = event.target.closest(".extraction-turn__detail [data-rpanel-mention-idea]");
      if (ideaMention) {
        const idea = findExtractionIdea(session.id, ideaMention.dataset.rpanelMentionIdea);
        if (idea) addComposerMention(session.id, idea.title);
        return;
      }
      const ideaUse = event.target.closest(".extraction-turn__detail [data-rpanel-use-idea]");
      if (ideaUse) {
        event.preventDefault();
        startIdeaDraft(session.id, ideaUse.dataset.rpanelUseIdea);
        return;
      }

      // Sidebar wizard option click — single-select advances immediately,
      // multi-select toggles the row and waits for the Submit button.
      const wizardOption = event.target.closest("[data-wizard-answer]");
      if (wizardOption) {
        event.preventDefault();
        const opts = wizardOption.closest(".analyse__options");
        if (opts?.dataset.multi !== undefined) {
          const wasSelected = wizardOption.classList.contains("is-selected");
          wizardOption.classList.toggle("is-selected", !wasSelected);
          wizardOption.setAttribute("aria-pressed", !wasSelected ? "true" : "false");
          // Keep the primary disabled until at least one row is selected.
          const submit = opts.querySelector("[data-wizard-answer-submit]");
          if (submit) submit.disabled = !opts.querySelector("[data-wizard-answer].is-selected");
        } else {
          sidebarWizard.answer(session.id, wizardOption.dataset.wizardAnswer);
        }
        return;
      }

      // Multi-select submit — collect every .is-selected in the picker and
      // hand the array to the wizard as the answer value.
      const wizardSubmitBtn = event.target.closest("[data-wizard-answer-submit]");
      if (wizardSubmitBtn) {
        event.preventDefault();
        const opts = wizardSubmitBtn.closest(".analyse__options");
        const selected = opts
          ? Array.from(opts.querySelectorAll("[data-wizard-answer].is-selected")).map((el) => el.dataset.wizardAnswer)
          : [];
        if (selected.length) sidebarWizard.answer(session.id, selected);
        return;
      }

      // Skip button — bumps the wizard to the next stage's intake (or to
      // the memorize step if this was the last stage).
      if (event.target.closest("[data-wizard-answer-skip]")) {
        event.preventDefault();
        sidebarWizard.skipStage(session.id);
        return;
      }

      // Stepper mode — per-row −/+ adjusts that row's count (and selects it).
      const inlineQuestionStep = event.target.closest("[data-inline-question-step]");
      if (inlineQuestionStep) {
        event.preventDefault();
        const delta = inlineQuestionStep.dataset.inlineQuestionStep === "inc" ? 1 : -1;
        inlineQuestion.stepBump(session.id, inlineQuestionStep.dataset.stepValue, delta);
        return;
      }
      // Stepper mode — "Generate N drafts" submits the selected row + count.
      if (event.target.closest("[data-inline-question-generate]")) {
        event.preventDefault();
        inlineQuestion.stepSubmit(session.id);
        return;
      }
      // Counter-submit — the explicit "Generate N drafts" footer button that
      // commits an inline-counter row (e.g. the repurpose scope "Same profile").
      // Reuses pick(), which passes the counter row's current count to onPick.
      const counterSubmitBtn = event.target.closest("[data-inline-question-counter-submit]");
      if (counterSubmitBtn) {
        event.preventDefault();
        inlineQuestion.pick(session.id, counterSubmitBtn.dataset.inlineQuestionCounterSubmit);
        return;
      }

      // chatSuggestions — a profile chip of a multi question answers with that
      // one profile; Both / All with every one.
      const profileOne = event.target.closest("[data-inline-question-one]");
      if (profileOne) {
        event.preventDefault();
        inlineQuestion.submitMulti(session.id, [profileOne.dataset.inlineQuestionOne]);
        return;
      }
      // The select's list: a network band checks its rows, or clears them all checked.
      const selectBand = event.target.closest("[data-inline-question-group]");
      if (selectBand) {
        event.preventDefault();
        const opts = selectBand.closest(".analyse__options");
        const rows = [...opts.querySelectorAll("[data-inline-question]")].filter(
          (r) =>
            r.dataset.group === selectBand.dataset.inlineQuestionGroup &&
            !r.disabled &&
            !r.classList.contains("is-hidden"),
        );
        const all = rows.every((r) => r.classList.contains("is-selected"));
        rows.forEach((r) => setRowSelected(r, !all));
        syncSelectList(opts);
        return;
      }
      const profileAll = event.target.closest("[data-inline-question-all]");
      if (profileAll) {
        event.preventDefault();
        inlineQuestion.submitMulti(session.id, profileAll.dataset.inlineQuestionAll.split("\n"));
        return;
      }
      // Inline single-question pick / skip / custom-submit / multi-submit.
      const inlineQuestionBtn = event.target.closest("[data-inline-question]");
      if (inlineQuestionBtn) {
        event.preventDefault();
        const opts = inlineQuestionBtn.closest(".analyse__options");
        // A counter row paired with a footer "Generate" button commits via that
        // button — its body click is inert (only the −/+ act, handled above).
        if (
          inlineQuestionBtn.classList.contains("analyse__option--counter") &&
          opts?.querySelector("[data-inline-question-counter-submit]")
        ) {
          return;
        }
        if (opts?.dataset.multi !== undefined) {
          const wasSelected = inlineQuestionBtn.classList.contains("is-selected");
          inlineQuestionBtn.classList.toggle("is-selected", !wasSelected);
          inlineQuestionBtn.setAttribute("aria-pressed", !wasSelected ? "true" : "false");
          // A post-pick row carries the DS checkbox: keep it in step.
          const box = inlineQuestionBtn.querySelector("input[type=checkbox]");
          if (box) {
            box.checked = !wasSelected;
            inlineQuestionBtn.setAttribute("aria-checked", String(!wasSelected));
          }
          // Keep the primary disabled until at least one row is selected, and
          // its count live when it names one (« Mention 2 », data-count-label).
          syncSelectList(opts);
        } else if (opts?.dataset.stepper !== undefined) {
          // Stepper mode — clicking a row selects it (the count drives the
          // generate button); it doesn't pick-and-advance.
          inlineQuestion.stepSelect(session.id, inlineQuestionBtn.dataset.inlineQuestion);
        } else if (opts?.dataset.single !== undefined) {
          // Single-select-with-confirm — highlight the row; a separate submit
          // (e.g. the top-posts "Next" button) confirms it.
          inlineQuestion.singleSelect(session.id, inlineQuestionBtn.dataset.inlineQuestion);
        } else {
          inlineQuestion.pick(session.id, inlineQuestionBtn.dataset.inlineQuestion);
        }
        return;
      }
      // Single-select-with-confirm's own primary (the posts picker): confirm
      // the highlighted row.
      if (event.target.closest("[data-inline-question-single-submit]")) {
        event.preventDefault();
        inlineQuestion.submitSingle(session.id);
        return;
      }
      const inlineQuestionSubmitBtn = event.target.closest("[data-inline-question-submit]");
      if (inlineQuestionSubmitBtn) {
        event.preventDefault();
        const opts = inlineQuestionSubmitBtn.closest(".analyse__options");
        const selected = opts
          ? Array.from(opts.querySelectorAll("[data-inline-question].is-selected")).map(
              (el) => el.dataset.inlineQuestion,
            )
          : [];
        if (selected.length) inlineQuestion.submitMulti(session.id, selected);
        return;
      }
      if (event.target.closest("[data-inline-question-skip]")) {
        event.preventDefault();
        inlineQuestion.skip(session.id);
        return;
      }
      if (event.target.closest("[data-inline-question-back]")) {
        event.preventDefault();
        inlineQuestion.back(session.id);
        return;
      }
      const inlineQuestionCustomSubmit = event.target.closest("[data-inline-question-custom-submit]");
      if (inlineQuestionCustomSubmit) {
        event.preventDefault();
        const input = inlineQuestionCustomSubmit
          .closest(".analyse__options")
          ?.querySelector("[data-inline-question-custom]");
        const value = input?.value?.trim();
        if (value) inlineQuestion.submitCustom(session.id, value);
        return;
      }

      // Choice chip click — instant pickers (msg.instant) fire the handler
      // immediately with the clicked value. Otherwise it's a visual-only
      // toggle and the user submits via the Submit button below.
      const choiceChip = event.target.closest("[data-assistant-choice]");
      if (choiceChip && choiceChip.tagName === "BUTTON") {
        event.preventDefault();
        const msgId = choiceChip.dataset.assistantChoiceMsg;
        const msg = getThread(session.id).find((m) => m.id === msgId);
        if (msg?.instant) {
          dispatchChoiceSubmit(msg, [choiceChip.dataset.assistantChoice]);
        } else {
          const wasSelected = choiceChip.classList.contains("is-selected");
          choiceChip.classList.toggle("is-selected", !wasSelected);
          choiceChip.setAttribute("aria-pressed", !wasSelected ? "true" : "false");
          // Keep the Submit disabled until at least one chip is selected.
          const bubble = choiceChip.closest(".chat-bubble");
          const submit = bubble?.querySelector("[data-assistant-choice-submit]");
          if (submit) submit.disabled = !bubble.querySelector("button.chat-bubble-choice-chip.is-selected");
        }
        return;
      }

      // "Draft them" / "Continue" submit — freeze the choice + run handler.
      const submitChoiceBtn = event.target.closest("[data-assistant-choice-submit]");
      if (submitChoiceBtn) {
        event.preventDefault();
        const msgId = submitChoiceBtn.dataset.assistantChoiceSubmit;
        const msg = getThread(session.id).find((m) => m.id === msgId);
        if (!msg) return;
        const bubble = submitChoiceBtn.closest(".chat-bubble");
        const selectedValues = bubble
          ? [...bubble.querySelectorAll("button.chat-bubble-choice-chip.is-selected")]
              .map((c) => c.dataset.assistantChoice)
              .filter(Boolean)
          : [];
        if (selectedValues.length === 0) return; // nothing selected — no-op
        dispatchChoiceSubmit(msg, selectedValues);
        return;
      }

      // The first image's look (draft-image-flow.js requireImageLook): the
      // drafts' "Pick a look" runs the first Generate an image on the batch's
      // first draft; the receipt's Undo clears the Playbook's look again.
      // FS clipFreeExplo: the drafts of a batch of clips, planned as a series.
      // genWithoutAccounts: a row of the offer to connect, or its Not now.
      const connectRow = event.target.closest("[data-connect-offer]");
      if (connectRow) {
        event.preventDefault();
        connectFromOffer(session.id, connectRow.dataset.connectOffer, connectRow.dataset.connectNetwork);
        return;
      }
      const connectDismiss = event.target.closest("[data-connect-offer-dismiss]");
      if (connectDismiss) {
        event.preventDefault();
        dismissConnectOffer(session.id, connectDismiss.dataset.connectOfferDismiss);
        return;
      }
      const series = event.target.closest("[data-plan-series]");
      if (series) {
        event.preventDefault();
        const msg = getThread(session.id).find((m) => m.id === series.dataset.planSeries);
        const ids = new Set(msg?.draftIds || []);
        const posts = getPosts(session.id).filter((p) => ids.has(p.id));
        openScheduleForPosts(session.id, posts, null, { series: true });
        return;
      }
      const lookStart = event.target.closest("[data-image-look-start]");
      if (lookStart) {
        event.preventDefault();
        focusInPanel("post", lookStart.dataset.imageLookStart);
        onPostImage(lookStart.dataset.imageLookStart);
        return;
      }
      // The newChatHero's second screen: the arrow scrolls to it; a feature
      // card with a page of its own opens it.
      if (event.target.closest("[data-hero-more]")) {
        root.querySelector("#heroFeatures")?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      if (event.target.closest("[data-hero-top]")) {
        root.querySelector(".session__assistant-thread")?.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      const featureHref = event.target.closest("[data-hero-feature-href]")?.dataset.heroFeatureHref;
      if (featureHref) {
        navigate(featureHref.replace(/^#/, ""));
        return;
      }
      // A question card of the Playbook conversation, or a suggested answer
      // under one of its questions in words (playbook-chat-flow.js).
      if (handlePbAsk(event) || handlePbSuggest(event)) return;
      // The Voice step's block: a way to add rules for the network.
      const voiceAsk = event.target.closest("[data-voice-ask]");
      if (voiceAsk) {
        event.preventDefault();
        answerVoiceAsk(session.id, voiceAsk.dataset.voiceAsk, voiceAsk.dataset.voiceChoice);
        return;
      }
      // A voice just learned in the Voice step: use it, or edit it first.
      const learnedVoice = event.target.closest("[data-voice-learned]");
      if (learnedVoice) {
        event.preventDefault();
        answerLearnedVoice(session.id, learnedVoice.dataset.voiceLearned, learnedVoice.dataset.voiceAction);
        return;
      }
      const lookUndo = event.target.closest("[data-image-look-undo]");
      if (lookUndo) {
        event.preventDefault();
        setImageLook(lookUndo.dataset.imageLookUndo, null);
        refreshThread(session.id);
        return;
      }
      const lookPlaybook = event.target.closest("[data-image-look-playbook]");
      if (lookPlaybook) {
        event.preventDefault();
        navigate(`/playbook/${lookPlaybook.dataset.imageLookPlaybook}?tab=images`);
        return;
      }

      // Connect-prompt "Connect <service>" — connect the service through the
      // store (so every connectors surface stays in sync), then retry the
      // import that triggered the prompt. The turn collapses to a confirmation.
      const connectPromptBtn = event.target.closest("[data-connect-prompt-connect]");
      if (connectPromptBtn) {
        event.preventDefault();
        const msgId = connectPromptBtn.dataset.connectPromptConnect;
        const msg = getThread(session.id).find((m) => m.id === msgId);
        if (!msg) return;
        const conn = findConnector(msg.connectorId);
        if (conn) {
          setConnectorStatus(msg.connectorId, {
            status: "connected",
            account: conn.account || "matt@archie.io",
            lastSync: "just now",
          });
        }
        markConnectPromptResolved(session.id, msgId, "connected");
        startUrlImport(msg.url, session.id);
        return;
      }

      // Failed card "Retry" — the card leaves, the job runs again.
      const failedRetry = event.target.closest("[data-failed-retry]");
      if (failedRetry) {
        event.preventDefault();
        retryFailedTurn(session.id, failedRetry.dataset.failedRetry);
        return;
      }

      // Connect-prompt "Close" — dismiss without connecting (turn is hidden).
      const connectPromptDismiss = event.target.closest("[data-connect-prompt-dismiss]");
      if (connectPromptDismiss) {
        event.preventDefault();
        markConnectPromptResolved(session.id, connectPromptDismiss.dataset.connectPromptDismiss, "dismissed");
        return;
      }

      // Stay-in-conversation policy — uploading / drafting / extracting
      // inside a chat must never redirect the user to a side panel or
      // the now-dead Content tab. We swallow the click events for these
      // legacy chips so the chip render can stay (visual signal) but
      // doesn't navigate. The data attributes are kept for analytics /
      // future re-wiring; the click is just consumed silently.
      if (event.target.closest("[data-content-view]")) {
        event.preventDefault();
        return;
      }

      // Source / idea selection + bulk + per-row "…" menu actions are all
      // dispatched by library-actions.wireLibraryActions (attached below
      // with the same abort signal) so we don't duplicate the dispatch
      // here. See library-actions.js for the full hook list.

      // "Ask" inside a source card → open the chat picker (same UX as
      // Draft Post), then show the askWhatToKnow inline question in the
      // chosen chat.
      const askBtn = event.target.closest("[data-source-ask]");
      if (askBtn) {
        event.preventDefault();
        const sourceId = askBtn.dataset.sourceAsk;
        const src = getSources(session.id).find((s) => s.id === sourceId);
        if (!src) return;
        startAskFlowFromSession(session.id, sourceId, src.filename);
        return;
      }

      // Idea-card source chips — same stay-in-conversation policy as the
      // other dead Content-tab nav above. Click consumed, no nav.
      if (event.target.closest("[data-source-open]")) {
        event.preventDefault();
        return;
      }

      // Idea-card title click → "Open idea": give the card a visual pulse
      // (dossier view is future work). Pin + more-menu behavior is
      // encapsulated inside src/components/idea-card.js.
      const openBtn = event.target.closest("[data-idea-open]");
      if (openBtn) {
        event.preventDefault();
        const card = openBtn.closest(".idea-card");
        if (card) {
          card.classList.add("is-focused");
          card.scrollIntoView({ behavior: "smooth", block: "center" });
          setTimeout(() => card.classList.remove("is-focused"), 1600);
        }
        return;
      }

      if (event.target.closest("[data-idea-generate]")) {
        event.preventDefault();
        const btn = event.target.closest("[data-idea-generate]");
        if (btn.disabled) return;
        const ideaId = btn.dataset.ideaGenerate;
        if (ideaId) {
          btn.disabled = true;
          btn.classList.add("is-pending");
          startIdeaDraft(session.id, ideaId);
        }
        return;
      }

      // --- Context tab ---
      // Edit a single section (Voice / Brief / Brand) via conversation.
      // Every context is global now — surface a confirm prompt because
      // edits propagate across every chat using the context.
      const editSection = event.target.closest("[data-edit-context-section]");
      if (editSection) {
        const section = editSection.dataset.editContextSection;
        const ctxId = readQuery().contextId || session.contextId || "";
        if (!ctxId) return;
        startEditConfirmPrompt(session, section, ctxId);
        return;
      }

      // --- Assistant panel ---
      // Empty-state starter card click — pre-fills the composer textarea
      // with the starter's prompt text. The `{{source}}` placeholder has
      // already been resolved at render time (cf. renderEmptyHero), so the
      // textarea receives clean text the user can either submit as-is or
      // tweak before sending.
      //
      // Starters can opt into a direct action instead of text injection by
      // setting `action` on the mock. The "open-video-clips" action opens the
      // Clips space, video first.
      // The new chat's « Finish your voices » starter: the Playbook's Voice tab,
      // on the first network to finish.
      const openPlaybook = event.target.closest("[data-open-playbook]");
      if (openPlaybook) {
        // `data-open-playbook-tab` (the new-chat homes): straight to one tab.
        const tab = openPlaybook.dataset.openPlaybookTab;
        navigate(`/playbook/${openPlaybook.dataset.openPlaybook}${tab ? `?tab=${tab}` : ""}`);
        return;
      }
      const finishVoices = event.target.closest("[data-finish-voices]");
      if (finishVoices) {
        navigate(
          `/playbook/${finishVoices.dataset.finishVoices}?tab=voice&voice=${finishVoices.dataset.finishVoicesNet}`,
        );
        return;
      }
      const starterBtn = event.target.closest("[data-starter]");
      if (starterBtn?.dataset.starterAction === "open-video-clips") {
        navigate("/clips");
        return;
      }
      // A workflow starter writes its prompt in the composer, sends it, then
      // runs the flow here in the chat: one step at a time, each one asked.
      if (starterBtn?.dataset.starterAction && starterBtn.dataset.starterPrompt) {
        const input = getInput();
        if (!input) return;
        const text = starterBtn.dataset.starterPrompt;
        const action = starterBtn.dataset.starterAction;
        input.value = text;
        autosizeInput(input);
        // A beat so the prompt is seen landing in the composer before it goes.
        setTimeout(() => {
          input.value = "";
          autosizeInput(input);
          postUserTurn(session.id, text);
          if (action === "open-top-posts") {
            topPostsFlow.startTopPostsInline(session.id);
            return;
          }
          // The newChatHero's « No Playbook created yet » card: the run's
          // questions, asked here as question cards (playbook-chat-flow.js).
          // Saved, the Playbook becomes this chat's, or opens to be fixed.
          // The newChatHero's « Finish your voices » card: the Voice step, for
          // each network still on the default voice, here in the chat.
          if (action === "finish-voices") {
            finishNetworkVoices(
              session.id,
              starterBtn.dataset.voicesCtx,
              (starterBtn.dataset.voicesNets || "").split(",").filter(Boolean),
            );
            return;
          }
          if (action === "create-playbook") {
            startPlaybookChat(session.id, {
              onSaved: (ctx, { open } = {}) => {
                session.contextId = ctx.id;
                if (open) return navigate(`/playbook/${ctx.id}`);
                setHashQuery(`/session/${session.id}`, { contextId: ctx.id });
              },
            });
            return;
          }
          starterUse.set(session.id, "ideas");
          postAssistantMessage(
            session.id,
            "Add your source: a file, a link, or some text. I'll pull the strongest ideas from it.",
          );
          openAddSourceModal({ currentSessionId: session.id });
        }, 500);
        return;
      }
      // Inline widget — confirm the selection → freeze the widget, then hand off
      // to the shared profiles step (skip the duplicate echo, since the frozen
      // widget already shows the picks).
      if (event.target.closest("[data-topposts-widget-confirm]")) {
        const ids = answerTopPostsWidget(session.id);
        const valid = topPostsFlow.echoRepurposePicks(session.id, ids, { echo: false });
        if (valid.length) askRepurposeProfiles(session.id, valid);
        return;
      }
      // Inline topics widget — confirm the pick → freeze the widget, then attach
      // the Topic to THIS chat and ask what to do with it (finishTopicPick).
      if (event.target.closest("[data-topics-widget-confirm]")) {
        const [topicId] = answerTopicsWidget(session.id);
        finishTopicPick(session, topicId);
        return;
      }

      // --- Batch Studio (dedicated source-intake screen) ---
      if (batchStudio.isActive(session.id)) {
        // Additional features — open the add-source modal (staged) for a link or
        // pasted text. Checked before the dropzone so a click on these buttons
        // (which sit inside the upload box) doesn't also open the file picker.
        // Staging callbacks shared across the modal's tabs — whichever tab the
        // user ends on (incl. switching to Upload), the source lands in the
        // batch's staged list instead of the global upload stream.
        const onStageFile = (file, classification) => batchStudio.addFileSource(session.id, file, classification);
        const onStageUrl = (url) => batchStudio.addUrlSource(session.id, url);
        const onStageText = (text) => batchStudio.addTextSource(session.id, text);
        if (event.target.closest("[data-batch-link]")) {
          openAddSourceModal({ tab: "url", onStageUrl, onStageText, onStageFile });
          return;
        }
        if (event.target.closest("[data-batch-paste]")) {
          openAddSourceModal({ tab: "pasteText", onStageUrl, onStageText, onStageFile });
          return;
        }
        // Click the upload box (or Browse) → OS file picker.
        if (event.target.closest("[data-batch-dropzone]")) {
          root.querySelector("[data-batch-file]")?.click();
          return;
        }
        // Remove a staged source (source-card staged-mode remove control).
        const rmBatch = event.target.closest("[data-source-remove]");
        if (rmBatch) {
          batchStudio.removeSource(session.id, rmBatch.dataset.sourceRemove);
          return;
        }
        // Pick the Playbook for the chat.
        const bPlaybook = event.target.closest("[data-batch-playbook-pick]");
        if (bPlaybook) {
          batchStudio.setContext(session.id, bPlaybook.dataset.batchPlaybookPick);
          root.querySelector("[data-batch-playbook]")?.removeAttribute("open");
          return;
        }
        // Stage a doc from a connected source (uses the connector's first doc).
        const bConn = event.target.closest("[data-batch-connector-pick]");
        if (bConn) {
          const connector = findConnector(bConn.dataset.batchConnectorPick);
          const docs = connectorDocs[connector?.id] || [];
          if (connector && docs[0]) batchStudio.addConnectorSource(session.id, connector, docs[0]);
          root.querySelector("[data-batch-connector]")?.removeAttribute("open");
          return;
        }
        // Start drafting → create a new chat bound to the chosen Playbook and
        // replay the staged sources through the classic intake on mount.
        if (event.target.closest("[data-batch-start]")) {
          startBatchChat(session);
          return;
        }
      }

      // Prompt-injection starters carry a `data-starter-prompt`. Coming-soon
      // teasers are non-interactive (no prompt, aria-disabled) — ignore clicks.
      if (starterBtn && starterBtn.dataset.starterPrompt != null) {
        const input = getInput();
        if (!input) return;
        input.value = starterBtn.dataset.starterPrompt;
        input.focus();
        // Place cursor at end so the user can edit.
        input.setSelectionRange(input.value.length, input.value.length);
        return;
      }

      if (event.target.closest("[data-assistant-send]")) {
        submitInput();
        return;
      }

      // Draft-ready status bar "Review" → animate the bar out, THEN open the
      // Drafts panel pinned to the batch (opening writes the URL hash, which can
      // re-render the route — so we defer it until the exit animation finishes).
      if (event.target.closest("[data-draft-banner-review]")) {
        const ref = draftBanners.get(session.id)?.batchId;
        draftBanners.delete(session.id);
        const open = () => openDraftsPanel({ sessionId: session.id, messageId: ref });
        animateBannerOut(root.querySelector(".session__composer-status"), open);
        return;
      }

      // Post plan strip "Switch plan" → pick which of the chat's plans is active.
      if (event.target.closest("[data-post-plan-switch]")) {
        askSwitchPostPlan(session.id);
        return;
      }

      // Ideas-ready bar "View ideas" → animate out, then open the Ideas panel.
      if (event.target.closest("[data-idea-banner-view]")) {
        ideaBanners.delete(session.id);
        animateBannerOut(root.querySelector(".session__composer-status"), () => openIdeasPanel());
        return;
      }

      // Detach the composer connector chip (×) — the next message goes back to
      // the normal assistant thread.
      if (event.target.closest("[data-composer-connector-remove]")) {
        clearActiveConnector(session.id);
        getInput()?.focus();
        return;
      }

      // Inline clip-extraction card "Open clips" button — after P0
      // unification, the CTA opens the Outputs panel (Clips tab) rather
      // than the modal; the modal is reserved for per-clip trim editing.
      // A result card (flag contentPanel) → the panel on that batch's objects.
      const contentCard = event.target.closest("[data-content-card]");
      if (contentCard) {
        event.preventDefault();
        const { contentCard: kind, contentKey: key, contentIds } = contentCard.dataset;
        focusManyInPanel(kind, contentIds ? contentIds.split(",") : [], key);
        return;
      }
      // A source echo (flag contentPanel) → that source in the panel; its
      // "N ideas" / "M clips" links → those ideas / clips.
      const sourceFocus = event.target.closest("[data-source-focus]");
      if (sourceFocus) {
        event.preventDefault();
        const id = sourceFocus.dataset.sourceFocus;
        focusManyInPanel("source", [id], `source:${id}`);
        return;
      }
      const sourceOutputs = isFlagOn("contentPanel")
        ? event.target.closest("[data-source-intake-open-ideas], [data-source-intake-open-clips]")
        : null;
      if (sourceOutputs) {
        event.preventDefault();
        event.stopPropagation();
        const id = sourceOutputs.closest("[data-intake-source]")?.dataset.intakeSource;
        const src = getStreamSources(session.id).find((s) => s.id === id);
        if (sourceOutputs.hasAttribute("data-source-intake-open-clips")) {
          focusManyInPanel(
            "clip",
            (src?.clips || []).map((c) => c.id),
            `source:${id}`,
          );
        } else {
          const ids = getIdeas(session.id)
            .filter((i) => i.sourceIds?.includes(id))
            .map((i) => i.id);
          focusManyInPanel("idea", ids, `source:${id}`);
        }
        return;
      }

      const openClipsBtn = event.target.closest("[data-clip-card-open]");
      if (openClipsBtn) {
        event.preventDefault();
        // The clips open in the Clips space, the chat keeps them.
        const src = getSources(session.id).find((s) => s.id === openClipsBtn.dataset.clipCardOpen);
        if (src) {
          import("./clips/open-in-clips.js?v=3380").then(({ openInClips }) => openInClips(session.id, src));
          return;
        }
        openClipsPanel();
        return;
      }

      // A date in a schedule plan → the schedule modal on the plan's drafts.
      const planEdit = event.target.closest("[data-schedule-plan-edit]");
      if (planEdit) {
        event.preventDefault();
        openPlanInModal(session.id, planEdit.dataset.schedulePlanEdit);
        return;
      }

      // Inline reference in Archie's message (chat-refs.js) → open that draft,
      // idea or source in the right panel.
      const chatRef = event.target.closest("[data-chat-ref]");
      if (chatRef) {
        event.preventDefault();
        const [kind, id] = chatRef.dataset.chatRef.split(/:(.*)/s);
        focusInPanel(kind, id);
        return;
      }

      // "Ideas ready" result card → open the Ideas panel (same family as the
      // clips / drafts result cards).
      const openIdeasCard = event.target.closest("[data-ideas-card-open]");
      if (openIdeasCard) {
        event.preventDefault();
        openIdeasPanel();
        return;
      }

      // "Processed · N ideas" link inside a source-intake bubble — opens
      // the Outputs panel. Same destination as the topbar Outputs pill;
      // gives users a direct path from the source they just attached to
      // the ideas extracted from it.
      const openIdeasLink = event.target.closest("[data-source-intake-open-ideas]");
      if (openIdeasLink) {
        event.preventDefault();
        event.stopPropagation();
        openIdeasPanel();
        return;
      }

      // "M clips" link inside a video source-intake bubble — opens the
      // Outputs panel on the Clips sub-tab.
      const openClipsLink = event.target.closest("[data-source-intake-open-clips]");
      if (openClipsLink) {
        event.preventDefault();
        event.stopPropagation();
        openClipsPanel();
        return;
      }

      // × on a composer mention pill — remove that source from the
      // session's composer-mentions state.
      const mentionRemove = event.target.closest("[data-composer-mention-remove]");
      if (mentionRemove) {
        event.preventDefault();
        event.stopPropagation();
        removeComposerMention(session.id, mentionRemove.dataset.composerMentionRemove);
        return;
      }

      // composerAttachments — a sent picture opens full size, with its
      // siblings of the same message to step through.
      const attachmentOpen = event.target.closest("[data-attachment-open]");
      if (attachmentOpen) {
        event.preventDefault();
        const all = [...attachmentOpen.closest(".chat-attachments").querySelectorAll("[data-attachment-open]")];
        openImageLightbox(
          all.map((el) => ({ url: el.querySelector("img").src, name: el.dataset.name })),
          all.indexOf(attachmentOpen),
        );
        return;
      }

      // composerAttachments — × on a waiting file.
      const attachmentRemove = event.target.closest("[data-composer-attachment-remove]");
      if (attachmentRemove) {
        event.preventDefault();
        removeComposerAttachment(session.id, attachmentRemove.dataset.composerAttachmentRemove);
        return;
      }

      // composerAttachments — "Attach image or PDF" opens the native picker.
      if (event.target.closest("[data-composer-attach]")) {
        event.preventDefault();
        const menu = root.querySelector("[data-assistant-attach-menu]");
        if (menu) menu.hidden = true;
        root.querySelector("[data-composer-attach-input]")?.click();
        return;
      }

      // Composer "@ Mention" toolbar button — toggles the picker popup.
      const mentionTrigger = event.target.closest("[data-composer-mention-trigger]");
      if (mentionTrigger) {
        event.preventDefault();
        event.stopPropagation();
        toggleMentionPicker(root, session.id);
        return;
      }

      // Pick a source from the picker → add as pill, close the picker,
      // return focus to the textarea so the user can keep typing.
      const pickSource = event.target.closest("[data-mention-pick-source]");
      if (pickSource) {
        event.preventDefault();
        event.stopPropagation();
        const src = getSources(session.id).find((s) => s.id === pickSource.dataset.mentionPickSource);
        if (src) addComposerMention(session.id, src.filename);
        closeMentionPicker(root);
        getInput()?.focus();
        return;
      }

      // Pick an idea from the picker → same flow as sources.
      const pickIdea = event.target.closest("[data-mention-pick-idea]");
      if (pickIdea) {
        event.preventDefault();
        event.stopPropagation();
        const idea = getIdeas(session.id).find((i) => i.id === pickIdea.dataset.mentionPickIdea);
        if (idea) addComposerMention(session.id, idea.title);
        closeMentionPicker(root);
        getInput()?.focus();
        return;
      }

      // Pick a connector from the "/" command dropdown → strip the "/"
      // trigger token, attach the connector chip (askConnector → the
      // composer-connector subscriber paints the chip), then the next
      // message routes via sendConnectorMessage() (the MCP round-trip).
      const pickConnector = event.target.closest("[data-mention-pick-connector]");
      if (pickConnector) {
        event.preventDefault();
        event.stopPropagation();
        removeSlashToken(getInput());
        askConnector(session.id, pickConnector.dataset.mentionPickConnector);
        closeMentionPicker(root);
        getInput()?.focus();
        return;
      }

      // Click anywhere outside the picker / trigger → close it. This
      // runs last so the picks above still fire when clicking a row.
      const picker = root.querySelector("[data-composer-mention-picker]");
      if (picker && !picker.hidden) {
        const insidePicker = event.target.closest("[data-composer-mention-picker]");
        const onTrigger = event.target.closest("[data-composer-mention-trigger]");
        if (!insidePicker && !onTrigger) {
          closeMentionPicker(root);
        }
      }

      // Paper-clip in the composer — toggle the dropdown menu open/closed.
      // The menu offers three scripted "Add PDF/Video/URL" quick-actions.
      if (event.target.closest("[data-assistant-attach-toggle]")) {
        event.preventDefault();
        const menu = root.querySelector("[data-assistant-attach-menu]");
        if (menu) menu.hidden = !menu.hidden;
        return;
      }

      // A connected connector in the paper-clip menu → query it live in this
      // chat (no navigation). Same flow as the right-panel "Ask".
      const attachConn = event.target.closest("[data-attach-connector]");
      if (attachConn) {
        event.preventDefault();
        const menu = root.querySelector("[data-assistant-attach-menu]");
        if (menu) menu.hidden = true;
        askConnector(session.id, attachConn.dataset.attachConnector);
        return;
      }

      // "Browse connectors" (bottom of the menu) → open the connectors gallery
      // modal scoped to this chat. This is the only place connecting is offered
      // from the composer.
      if (event.target.closest("[data-open-connectors]")) {
        event.preventDefault();
        const menu = root.querySelector("[data-assistant-attach-menu]");
        if (menu) menu.hidden = true;
        openConnectorsModal({ currentSessionId: session.id });
        return;
      }

      // Quick scripted attach items inside the paper-clip menu.
      const addSrcItem = event.target.closest("[data-add-source]");
      if (addSrcItem) {
        event.preventDefault();
        const kind = addSrcItem.dataset.addSource;
        const menu = root.querySelector("[data-assistant-attach-menu]");
        if (menu) menu.hidden = true;
        // "Top performing posts" isn't a source — it launches the repurpose flow
        // INLINE in this conversation (account Quickpicker → in-chat post-selection
        // widget → angle/scope/profile steps), never the full-screen studio.
        if (kind === "top-posts") {
          topPostsFlow.startTopPostsInline(session.id);
          return;
        }
        // Neither is a Topic — and it runs INLINE too, the same shape as top
        // posts: one Archie line and an in-thread widget of the feed's draft-ready
        // Topics, the pick attaching to THIS chat. Scoped to the CHAT'S OWN
        // Playbook — a chat keeps the brand it was created in, so there is no
        // "which Playbook" step first.
        if (kind === "topic") {
          startTopicPickerInline(session.id, session);
          return;
        }
        // URL + Paste text need the modal UI (a URL field / textarea) — open
        // the modal on the matching tab. The URL modal is where link-service
        // detection + the "connect this service first" prompt live, so adding
        // a link from the composer routes through it too. The scripted kinds
        // (pdf / video) still attach a demo source inline.
        if (kind === "text") {
          openAddSourceModal({ tab: "pasteText", currentSessionId: session.id });
        } else if (kind === "url") {
          openAddSourceModal({ tab: "url", currentSessionId: session.id });
        } else {
          startPillFromKind(root, session, kind);
        }
        return;
      }

      // A row in the hero's "Fresh topics" list — opens the article, it does not
      // choose the Topic. Reading comes before deciding, and the dialog's own
      // footer is where the deciding happens.
      // The verb ON a Fresh-topics card. Checked before the body's hook for
      // reading order only — the button is a SIBLING of the body button, so
      // closest() could never confuse the two.
      const freshUse = event.target.closest("[data-topic-use]");
      if (freshUse) {
        useTopicInChat(freshUse.dataset.topicUse);
        return;
      }

      const freshRow = event.target.closest("[data-topic-read]");
      if (freshRow) {
        openTopicArticle(freshRow.dataset.topicRead);
        return;
      }

      // Click outside the paper-clip menu → close it.
      if (!event.target.closest(".assistant-attach")) {
        const menu = root.querySelector("[data-assistant-attach-menu]");
        if (menu && !menu.hidden) menu.hidden = true;
      }
    },
    { signal },
  );

  // The Playbook conversation's question cards: their forms (a URL, an
  // answer, ticked rows) and their file inputs (playbook-chat-flow.js).
  root.addEventListener("submit", (event) => handlePbAsk(event), { signal });
  root.addEventListener("change", (event) => handlePbAsk(event), { signal });

  // composerAttachments — the picker's files, and a pasted image or PDF. A
  // pasted text has no files and goes on as before.
  root.addEventListener(
    "change",
    (event) => {
      if (!event.target.matches("[data-composer-attach-input]")) return;
      attachToComposer(session.id, Array.from(event.target.files || []));
      // Same file twice in a row must fire change again.
      event.target.value = "";
      getInput()?.focus();
    },
    { signal },
  );
  root.addEventListener(
    "paste",
    (event) => {
      if (!isFlagOn("composerAttachments") || !event.target.matches("#assistantInput")) return;
      if (revokedContextFor(session)) return;
      // A paste from a doc or a sheet carries its text AND a picture of it:
      // the text wins, as before.
      if (Array.from(event.clipboardData?.types || []).includes("text/plain")) return;
      const files = Array.from(event.clipboardData?.files || []);
      if (!files.length) return;
      event.preventDefault();
      attachToComposer(session.id, files);
    },
    { signal },
  );

  // Auto-grow the composer textarea as the user types — fires on
  // every input event (typing, paste, IME composition end, …) and
  // pegs the height to the current scrollHeight. CSS caps it via
  // max-height so the chrome can't be pushed off-screen.
  root.addEventListener(
    "input",
    (event) => {
      if (!event.target.matches("#assistantInput")) return;
      autosizeInput(event.target);
    },
    { signal },
  );

  // The in-chat selection widgets (top posts, topics) use DS radios — a native
  // single-select group — so a pick arrives as a `change` (click or keyboard).
  // Sync the store, reflect the checked row in place (no whole-thread re-render
  // → no image reload / scroll reset), and enable the confirm CTA. One helper,
  // two widgets.
  const syncWidgetRows = (widget, rowSelector, ctaSelector) => {
    widget?.querySelectorAll(rowSelector).forEach((row) => {
      row.classList.toggle("is-selected", !!row.querySelector("input[type=radio]")?.checked);
    });
    const cta = widget?.querySelector(ctaSelector);
    if (cta) cta.disabled = false;
  };
  root.addEventListener(
    "change",
    (event) => {
      const postRadio = event.target.closest("[data-topposts-widget-radio]");
      if (postRadio && !postRadio.disabled) {
        toggleTopPostsWidgetPick(session.id, postRadio.dataset.toppostsWidgetRadio);
        syncWidgetRows(
          postRadio.closest("[data-topposts-widget]"),
          ".top-posts-widget__row",
          "[data-topposts-widget-confirm]",
        );
        return;
      }
      const topicRadio = event.target.closest("[data-topics-widget-radio]");
      if (topicRadio && !topicRadio.disabled) {
        toggleTopicsWidgetPick(session.id, topicRadio.dataset.topicsWidgetRadio);
        syncWidgetRows(
          topicRadio.closest("[data-topics-widget]"),
          ".topics-widget__row",
          "[data-topics-widget-confirm]",
        );
      }
    },
    { signal },
  );

  root.addEventListener(
    "keydown",
    (event) => {
      if (!event.target.matches("#assistantInput")) return;
      // When the @mention picker is open, arrow keys / Enter / Escape
      // drive the picker instead of the textarea — same pattern as the
      // search modal. Checked first so Enter selects a mention rather
      // than submitting the message.
      const pickerEl = root.querySelector("[data-composer-mention-picker]");
      const pickerOpen = pickerEl && !pickerEl.hidden;
      if (pickerOpen) {
        if (event.key === "ArrowDown") {
          event.preventDefault();
          mentionHighlightIndex += 1;
          syncMentionHighlight(pickerEl);
          return;
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          mentionHighlightIndex -= 1;
          syncMentionHighlight(pickerEl);
          return;
        }
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          activateHighlightedMention(pickerEl);
          return;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          closeMentionPicker(root);
          return;
        }
        // Tab away — close the picker so the textarea behaves like a
        // normal input again. Don't preventDefault: focus should still
        // move to the next composer button.
        if (event.key === "Tab") {
          closeMentionPicker(root);
          return;
        }
      }
      // Cmd/Ctrl+Enter sends from anywhere in the textarea (matches Claude.ai
      // and the handoff README spec). Plain Enter (no shift, no modifier)
      // also sends — preserves the archie default. Shift+Enter newlines.
      const isCmdEnter = event.key === "Enter" && (event.metaKey || event.ctrlKey);
      const isPlainEnter =
        event.key === "Enter" && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey;
      if (isCmdEnter || isPlainEnter) {
        event.preventDefault();
        submitInput();
        return;
      }
      // Typing "@" opens the mention picker. The "@" character itself is
      // still inserted into the textarea (we don't preventDefault) — same
      // behaviour Slack / Linear use. Escape closes the picker.
      if (event.key === "@") {
        openMentionPicker(root, session.id);
        return;
      }
      // Typing "/" opens the connector command picker — but only when the
      // connectors feature is on, at least one connector is connected, and
      // the caret is at start-of-token (input empty or preceded by
      // whitespace), so "/" inside URLs/dates is left alone. The "/" char
      // itself is still inserted (no preventDefault).
      if (event.key === "/" && isFlagOn("connectors") && getConnectedConnectors().length > 0) {
        const el = event.target;
        const caret = el.selectionStart ?? el.value.length;
        const prevChar = caret > 0 ? el.value.charAt(caret - 1) : "";
        if (caret === 0 || /\s/.test(prevChar)) {
          openMentionPicker(root, session.id, "command");
        }
        return;
      }
    },
    { signal },
  );

  // Mouse hover over a picker row updates the highlight, so keyboard
  // + mouse stay in sync (mirrors search-modal.js behaviour).
  root.addEventListener(
    "mousemove",
    (event) => {
      const row = event.target.closest("[data-mention-row-index]");
      if (!row) return;
      const picker = row.closest("[data-composer-mention-picker]");
      if (!picker || picker.hidden) return;
      const idx = Number(row.dataset.mentionRowIndex);
      if (idx === mentionHighlightIndex) return;
      mentionHighlightIndex = idx;
      syncMentionHighlight(picker);
    },
    { signal },
  );

  // Content workspace: live search input + sort dropdown. These update the
  // module-level contentState and re-render just the list body so the input
  // cursor and focus are preserved.
  root.addEventListener(
    "input",
    (event) => {
      if (event.target.matches("[data-content-search]")) {
        contentState.q = event.target.value;
        rerenderContentWorkspace(root, session);
      }
      // Inline-question searchable picker — persist the query (no re-render; the
      // shared _analyse-common delegate filters rows live). Persisting means an
      // interaction-driven re-render (single-select highlight, stepper ±) keeps
      // the filter instead of snapping back to the full list.
      if (event.target.matches("[data-inline-question-search]")) {
        inlineQuestion.setSearch(session.id, event.target.value);
      }
    },
    { signal },
  );
  root.addEventListener(
    "change",
    (event) => {
      if (event.target.matches("[data-content-sort]")) {
        contentState.sort = event.target.value;
        rerenderContentWorkspace(root, session);
      }
      // Batch Studio — one or more files picked via the upload file input.
      if (event.target.matches("[data-batch-file]") && event.target.files?.length) {
        handleBatchFiles(session, event.target.files);
        event.target.value = ""; // allow re-picking the same file
      }
    },
    { signal },
  );
}
