// The store-coupled half of the thread: renderThread walks the session's turns
// and dispatches each to its renderer, and the turns that must read a store
// (extraction results, clip extraction, top posts / topics widgets, the connect
// prompt) render here. The pure, dependency-free turns stay in thread-turns.js.
// Moved out of session.js, unchanged.

import { sessionPlaybookId } from "../../active-playbook.js?v=3409";
import {
  renderExtractingNotice,
  renderSourceIntakeTurn,
  renderChoiceTurn,
  renderSystemNotice,
  renderMessageBubble,
  renderNotice,
  renderResultCard,
  renderFailedTurn,
} from "./thread-turns.js?v=3409";
import { getSources as getStreamSources } from "../../sources-stream.js?v=3409";
import { renderTopPostEcho, renderTopPostsWidget } from "../../components/top-post-card.js?v=3409";
import { getTopPost } from "../../top-posts-store.js?v=3409";
import { getTopicById } from "../../topics-store.js?v=3409";
import { renderTopicsWidget } from "../../components/topic-card.js?v=3409";
import {
  renderProfileEchoCard,
  networkLabel,
  networkIcon,
  profileForNetwork,
  renderAvatar,
} from "../../social-profiles.js?v=3409";
import { escapeHtml, formatDayLabel, formatTimeOfDay, plural } from "../../utils.js?v=3409";
import { getIdeas } from "../../library.js?v=3409";
import { renderRefs, resolveRef } from "../../chat-refs.js?v=3409";
import { renderCompactIdeaCard } from "../../components/idea-card-compact.js?v=3409";
import { getThread, toolName, toolDescription } from "../../assistant.js?v=3409";
import { getPlans } from "../../post-plan-store.js?v=3409";
import { getPosts } from "../../posts-store.js?v=3409";
import { isFlagOn } from "../../feature-flags.js?v=3409";
import { CURRENT_USER } from "../../org.js?v=3409";
import { getContextById } from "../../contexts-store.js?v=3409";
import { needsImageLook } from "../../modules/image-studio/index.js?v=3409";
import { getFocusKey } from "../../components/right-panel.js?v=3409";
import { revisionSummary, revisionGroupSummary } from "../../draft-rewrite.js?v=3409";
import { learnedVoiceHtml, voiceAskHtml } from "../../components/voice-intro-modal.js?v=3409";
import { cardActionsFor } from "../../inline-question.js?v=3409";
import { renderDraftTurn, renderThreadTurn, renderRevisionEcho } from "../../chat-first/thread-cards.js?v=3409";
import { renderScheduleTurn } from "../../chat-first/schedule-turn.js?v=3409";

// Flag contentPanel — every result in the thread is a card that opens the side
// panel on its own objects (data-content-card="kind:key:ids"), and stays
// .is-active while the panel shows them. Claude's artifact card, in short.
const contentCards = () => isFlagOn("contentPanel");
function contentCard({ kind, key, ids, title, sub, cta, icon }) {
  return renderResultCard({
    state: "ready",
    icon,
    title,
    sub,
    cta: { label: cta },
    active: getFocusKey() === key,
    dataAttr: `data-content-card="${escapeHtml(kind)}" data-content-key="${escapeHtml(key)}" data-content-ids="${escapeHtml(ids.join(","))}"`,
  });
}

export function renderThread(messages, sessionId) {
  const turns = messages.map((m) => [m, renderTurn(m, sessionId)]);
  return renderTwoSides(turns);
}

// ─── The thread in two sides ────────────────────────────────────────────────
// Figma "Conversation styles" § E. An avatar column, mirrored: Archie's disc
// on the left, yours on the right, each on the first line of its turn, the
// content beside it — one content edge per side, whatever the turn (text,
// card, status). No name: the side and the avatar say who. The time shows
// on hover, in the outer gutter. Consecutive turns of one side share one
// avatar; the others keep its column empty.
const clock = (ts) => (ts ? formatTimeOfDay(ts) : "");

function renderTwoSides(turns) {
  const tpl = document.createElement("template");
  const mark = (working) =>
    `<span class="e-turn__mark" aria-hidden="true">${
      working
        ? `<span class="archie-loader" role="status" aria-label="Working"></span>`
        : `<i class="ap-icon-archie-official"></i>`
    }</span>`;
  const you = `<span class="ap-avatar size-24" aria-hidden="true"><span class="ap-avatar-initials">${escapeHtml(CURRENT_USER.initials)}</span></span>`;
  const items = [];
  // A long job still running on a video (clips, ideas) is not a turn: as in
  // prod (ap-clip-processing-card, projected after the messages), its card
  // stays at the very end of the thread, below the latest message, with no
  // avatar — its own loader says it works. Once ready it is a turn again,
  // moved to the end of the thread (postClipExtractionTurn, assistant.js).
  const trailing = [];
  let head = null; // the item that carries the avatar of Archie's current run
  for (const [m, html] of turns) {
    tpl.innerHTML = html.trim();
    const el = tpl.content.firstElementChild;
    if (!el) continue;
    if (el.matches(".chat-turn--clip-extraction") && el.querySelector(".drafts-card--pending")) {
      trailing.push(el.outerHTML);
      continue;
    }
    const side = el.matches(".chat-turn--user") ? "user" : "ai";
    el.querySelectorAll(":scope > .chat-turn-avatar, :scope > .chat-turn-role").forEach((n) => n.remove());
    const prev = items.at(-1);
    const status = side === "ai" ? el.querySelector(".assistant-notice__toggle, .extracting-notice") : null;
    // While Archie works (a pending result card, a working status) his avatar
    // is the loader — the run's ONE avatar, wherever the work sits in the run.
    const working = side === "ai" && !!el.querySelector(".drafts-card--pending, .ap-status.is-working");
    // A side goes on: one avatar per run. Archie's status lines in a row
    // stack 8px apart; text after anything continues the run; a status after
    // his text starts a new step with its own avatar. Your turns in a row
    // (a file, then your words) share yours the same way.
    const stack = side === "ai" && prev?.side === "ai" && status && prev.status;
    const cont = prev?.side === side && (side === "user" || !status);
    const item = { side, el, status, stack, cont, working, time: clock(m.createdAt) };
    if (side === "ai" && !stack && !cont) head = item;
    if (side === "ai" && working && head) head.working = true;
    items.push(item);
  }
  const turn = (cls, avatar, body, time = "") =>
    `<div class="e-turn ${cls}"><span class="e-turn__avatar">${time ? `<span class="e-turn__time">${time}</span>` : ""}${avatar}</span><div class="e-turn__content">${body}</div></div>`;
  return items
    .map((it) => {
      const avatar = it.stack || it.cont ? "" : it.side === "user" ? you : mark(it.working);
      const cls = `e-turn--${it.side}${it.stack ? " e-turn--stack" : it.cont ? " e-turn--cont" : ""}`;
      return turn(cls, avatar, it.el.outerHTML, it.time);
    })
    .concat(trailing.map((html) => turn("e-turn--trailing", "", html)))
    .join("");
}

// Where each avatar stands, against what its turn opens with: a one-line
// element (a status, your source, a line of text, a one-line bubble) gets
// the avatar centred on it; anything taller (a card, a bubble or text that
// wraps, an infobox) gets it on its top edge. Whether a bubble wraps is
// only known once laid out, so it is measured — on every change in the
// screen and every resize — and handed to the CSS as --e-lead. The time
// lives in the avatar's column and follows it.
function alignTurnAvatars(scope) {
  for (const turn of scope.querySelectorAll(".e-turn")) {
    const content = turn.querySelector(":scope > .e-turn__content");
    let box = content?.firstElementChild;
    if (box?.matches(".chat-turn")) box = box.firstElementChild ?? box;
    if (box?.matches("details")) box = box.querySelector(":scope > summary") ?? box;
    if (!box) continue;
    const cs = getComputedStyle(box);
    const r = box.getBoundingClientRect();
    const frame = ["paddingTop", "paddingBottom", "borderTopWidth", "borderBottomWidth"].reduce(
      (n, k) => n + parseFloat(cs[k]),
      0,
    );
    const oneLine = r.height - frame < 1.5 * (parseFloat(cs.lineHeight) || 18);
    const top = r.top - content.getBoundingClientRect().top;
    turn.style.setProperty("--e-lead", `${Math.round(oneLine ? top + r.height / 2 - 12 : top)}px`);
  }
}

export function watchTurnAvatars(root) {
  let pending = false;
  let live = true;
  const schedule = () => {
    if (pending) return;
    pending = true;
    queueMicrotask(() => {
      pending = false;
      if (live) alignTurnAvatars(root);
    });
  };
  const mutations = new MutationObserver(schedule);
  mutations.observe(root, { childList: true, subtree: true, characterData: true });
  const resizes = new ResizeObserver(schedule);
  resizes.observe(root);
  document.fonts?.ready.then(schedule);
  schedule();
  return () => {
    live = false;
    mutations.disconnect();
    resizes.disconnect();
  };
}

function renderTurn(message, sessionId) {
  // Hidden placeholders (pre-reply AI bubbles) don't render.
  if (message.hidden) return "";

  // A suggestion the user wrote past (chatSuggestions): one muted line on
  // their side, just before their message (prod's `suggestion_skipped`).
  if (message.role === "user" && message.variant === "question-closed") {
    return `<div class="chat-turn chat-turn--user"><p class="question-closed">${escapeHtml(message.text)}</p></div>`;
  }

  // Pending marker — renders the inline "Extracting" notice while loading,
  // disappears once the caller flips status to "ready". Figma 25:1413.
  if (message.role === "pending") {
    if (message.status !== "loading") return "";
    return renderExtractingNotice(message.meta);
  }

  // Right-aligned "Source intake" turn — Figma 25:1127 / 25:1131.
  if (message.role === "source-intake") {
    const source = message.sourceId ? getStreamSources(sessionId).find((s) => s.id === message.sourceId) : null;
    return renderSourceIntakeTurn(message, source, {
      focusable: contentCards(),
      active: getFocusKey() === `source:${message.sourceId}`,
    });
  }

  // AI extraction result — Figma 25:1053.
  if (message.role === "assistant" && message.variant === "extraction") {
    return renderExtractionTurn(message, sessionId);
  }

  // Draft result — intentionally NOT rendered inline. Drafts can finish at any
  // time (incl. while the user is doing something else), so a card here would
  // interleave the conversation unpredictably. The message is kept in the thread
  // only as the batch anchor for the Drafts panel; "ready" is surfaced via a
  // toast + the persistent topbar Drafts count (see the offThread subscription).
  // The one exception: the LAST batch of a chat whose Playbook has no image
  // look yet carries a line offering to pick one — derived, so it is gone the
  // moment a look exists, from here or from the Playbook.
  if (message.role === "assistant" && message.variant === "draft") {
    // FS chatFirstPosts: the drafts themselves, one card each (chat-first/thread-cards.js).
    if (isFlagOn("chatFirstPosts"))
      return renderDraftTurn(message, sessionId) + renderImageLookNudge(message, sessionId);
    return (contentCards() ? renderDraftsCardTurn(message) : "") + renderImageLookNudge(message, sessionId);
  }

  // FS chatFirstPosts: its own turns, each to the module that owns it.
  if (message.variant?.startsWith("cfp-")) {
    if (!isFlagOn("chatFirstPosts")) return "";
    return message.variant.startsWith("cfp-schedule")
      ? renderScheduleTurn(message, sessionId)
      : renderThreadTurn(message, sessionId);
  }

  if (message.role === "assistant" && message.variant === "connect-offer") {
    return renderConnectOffer(message);
  }

  if (message.role === "assistant" && message.variant === "series-offer") {
    return renderSeriesOffer(message, sessionId);
  }

  // FS chatFirstPosts: the reply to an edit carries the post it changed.
  if (
    message.role === "assistant" &&
    (message.variant === "revision" || message.variant === "revision-group") &&
    isFlagOn("chatFirstPosts")
  )
    return renderRevisionEcho(message, sessionId);

  if (message.role === "assistant" && message.variant === "revision") {
    return renderRevisionTurn(message, sessionId);
  }

  if (message.role === "assistant" && message.variant === "revision-group") {
    return renderRevisionGroupTurn(message, sessionId);
  }

  if (message.role === "assistant" && message.variant === "image-look-set") {
    return renderImageLookSetTurn(message);
  }

  if (message.role === "assistant" && message.variant === "voice-ask") {
    return renderMessageBubble({
      role: "assistant",
      text: voiceAskHtml(getContextById(message.contextId), message.network, message),
    });
  }
  if (message.role === "assistant" && message.variant === "voice-learned") {
    return renderVoiceLearnedTurn(message);
  }
  if (message.role === "assistant" && message.variant === "playbook-learned") {
    return renderPlaybookLearnedTurn(message);
  }
  if (message.role === "assistant" && message.variant === "pb-ask") {
    return renderPbAskTurn(message);
  }
  // A source being read in the Playbook conversation: the working pill while
  // it runs (« Reading lemonde.fr… »), then « Read lemonde.fr · 6s ».
  if (message.role === "assistant" && message.variant === "pb-reading") {
    return renderNotice({
      variant: "mermaid",
      label: `${escapeHtml(message.label || "")}${message.loading ? "…" : ""}`,
      loading: !!message.loading,
      showChevron: false,
      open: false,
    });
  }
  if (message.role === "assistant" && message.variant === "pb-say") {
    return renderPbSayTurn(message);
  }

  // Clip extraction — pending spinner pill that flips to a ready card with
  // an "Open clips" action once the background extraction completes.
  if (message.role === "assistant" && message.variant === "clip-extraction") {
    return renderClipExtractionTurn(message, sessionId);
  }

  // Idea extraction (Flow A — "Extract themes"). Same chrome as clip
  // extraction; flips to a "Themes ready · panel updated" notice when
  // injectIdeasForSource lands.
  if (message.role === "assistant" && message.variant === "idea-extraction") {
    return renderIdeaExtractionTurn(message, sessionId);
  }

  // Profiles echo — right-aligned avatar (+ network badge) + handle chips,
  // used when the user picks which account(s) to draft a clip for.
  if (message.role === "user" && message.variant === "profiles") {
    return renderProfilesTurn(message);
  }

  if (message.role === "user" && message.variant === "top-post-pick") {
    return `
      <div class="chat-turn chat-turn--user">
        <span class="chat-turn-role">You</span>
        ${renderTopPostEcho(message.post)}
      </div>
    `;
  }

  // Inline "top posts" selection widget — the Add-menu flow's in-chat board.
  if (message.role === "assistant" && message.variant === "top-posts-widget") {
    return renderTopPostsWidgetTurn(message);
  }

  // Inline "topics" selection widget — the Add menu's "Pick from the Topic Feed".
  if (message.role === "assistant" && message.variant === "topics-widget") {
    return renderTopicsWidgetTurn(message);
  }

  if (message.role === "assistant" && message.variant === "activity") {
    return renderActivityTurn(message);
  }

  if (message.role === "assistant" && message.variant === "failed") {
    return renderFailedTurn(message);
  }

  if (message.role === "assistant" && message.variant === "schedule-plan") {
    return renderSchedulePlanTurn(message, sessionId);
  }

  if (message.role === "assistant" && message.variant === "post-plan") {
    return renderPostPlanTurn(message, sessionId);
  }

  if (message.role === "user" && message.variant === "selection-echo") {
    return renderSelectionEchoTurn(message.echo);
  }

  // Channel-picker choice turn — chip row + "Draft them" button.
  if (message.role === "assistant-choice") {
    return renderChoiceTurn(message);
  }

  // Drafting / system notices — mermaid status pill + optional detail body.
  if (message.role === "system") {
    return renderSystemNotice(message);
  }

  // "Connect this service first" prompt — shown when a pasted link points to a
  // connector-backed service that isn't connected yet.
  if (message.role === "connect-prompt") {
    return renderConnectPromptTurn(message);
  }

  // Archie's `[[post:id]]` / `[[idea:id]]` / `[[source:id]]` tokens become inline
  // references here — the store-coupled half — so thread-turns.js stays pure.
  if (message.role === "assistant") {
    return renderMessageBubble({ ...message, text: renderRefs(message.text, sessionId) });
  }
  return renderMessageBubble(message);
}

// The tools a step ran, as the prod thread shows them (chat-thread.component
// toActivityGroup): running → the current tool's name + "…"; done → one tool
// "Name · 1.6s" unfolding its description, several "Ran 3 tools · 3.0s"
// unfolding one row per tool (toolbox glyph, name, duration).
function renderActivityTurn(message) {
  const tools = message.tools || [];
  // Whole seconds, and nothing at all for an instant step ("Set Publishing
  // Accounts", not "… · 0.0s") — the prod's tenths read as noise here.
  const sec = (ms) => Math.round(ms / 1000);
  const dur = (ms) => (sec(ms) > 0 ? ` · ${sec(ms)}s` : "");
  // The pill is a status like any other; what it unfolds — the tool calls —
  // has its own look (assistant-notice__tools, a small card of rows).
  if (message.status === "loading") {
    return renderNotice({
      variant: "mermaid",
      label: `${escapeHtml(toolName(tools[0].tool))}…`,
      loading: true,
      showChevron: false,
      open: false,
    });
  }
  const totalMs = tools.reduce((s, t) => s + (t.ms || 0), 0);
  if (tools.length === 1) {
    return renderNotice({
      variant: "mermaid",
      label: `${escapeHtml(toolName(tools[0].tool, true))}${dur(totalMs)}`,
      open: false,
      bodyHtml: `<div class="assistant-notice__detail">${escapeHtml(toolDescription(tools[0].tool))}</div>`,
    });
  }
  // One row per tool, each on its own line of the card. How long it took is
  // DRAWN, not only written: a bar scaled to the longest tool of the run, so
  // the heavy step stands out; an instant one shows no bar and no time.
  const longest = Math.max(...tools.map((t) => t.ms || 0), 1);
  const rows = tools
    .map((t) => {
      const ms = t.ms || 0;
      const instant = ms < 500;
      return `<li class="assistant-notice__tool${instant ? " is-instant" : ""}">
        <i class="ap-icon-toolbox" aria-hidden="true"></i>
        <span class="assistant-notice__tool-name">${escapeHtml(toolName(t.tool, true))}</span>
        <span class="assistant-notice__tool-bar" aria-hidden="true"><span style="width: ${instant ? 0 : Math.round((ms / longest) * 100)}%"></span></span>
        <span class="assistant-notice__tool-duration">${instant ? "" : `${sec(ms)}s`}</span>
      </li>`;
    })
    .join("");
  return renderNotice({
    variant: "mermaid",
    label: `${tools.length} step${tools.length === 1 ? "" : "s"}${dur(totalMs)}`,
    open: false,
    bodyHtml: `<ul class="assistant-notice__detail assistant-notice__tools">${rows}</ul>`,
  });
}

// Inline "top posts" selection widget turn — an AI-side turn hosting the
// interactive multi-select card (renderTopPostsWidget). Resolves the post ids to
// live winners each render; selection + answered state live on the turn message.
function renderTopPostsWidgetTurn(message) {
  const posts = (message.postIds || []).map(getTopPost).filter(Boolean);
  return `
    <div class="chat-turn chat-turn--ai">
      <i class="ap-icon-archie-official chat-turn-avatar" aria-hidden="true"></i>
      ${renderTopPostsWidget({
        network: message.network,
        posts,
        selected: message.selected || [],
        answered: message.status === "answered",
        group: message.id,
      })}
    </div>
  `;
}

// Inline "topics" selection widget turn — the AI-side turn hosting the
// single-select Topic cards (renderTopicsWidget). Resolves the Topic ids to live
// Topics each render, so one that left the feed drops out; selection + answered
// state live on the turn message, exactly like the top-posts widget.
function renderTopicsWidgetTurn(message) {
  const topics = (message.topicIds || []).map(getTopicById).filter(Boolean);
  return `
    <div class="chat-turn chat-turn--ai">
      <i class="ap-icon-archie-official chat-turn-avatar" aria-hidden="true"></i>
      ${renderTopicsWidget({
        topics,
        selected: message.selected || [],
        answered: message.status === "answered",
        group: message.id,
      })}
    </div>
  `;
}

// Visual echo of the selected profiles — a right-aligned wrap of cards, each
// styled like every other selection echo in the thread (rounded navy-tint card,
// avatar + two lines: profile NAME, then the @handle / "Platform · Kind").
// Canonical renderer: social-profiles.renderProfileEchoCard. The payload is the
// raw socialAccounts entries picked in the accounts step.
function renderProfilesTurn(message) {
  const chips = (message.profiles || [])
    .map((account) => renderProfileEchoCard(account, { network: account?.platform }))
    .join("");
  return `
    <div class="chat-turn chat-turn--user">
      <span class="chat-turn-role">You</span>
      <div class="chat-profiles">${chips}</div>
    </div>
  `;
}

// "Want an image on these?" — under the chat's last batch of drafts, while its
// Playbook has no image look (draft-image-flow.js requireImageLook). Pick a
// look runs the first Generate an image on the batch's first draft, so the
// answer lands as an image straight away.
function renderImageLookNudge(message, sessionId) {
  const brandId = sessionPlaybookId(sessionId);
  const first = message.drafts?.[0]?.id;
  if (!first || !needsImageLook(brandId)) return "";
  const last = getThread(sessionId).findLast((m) => m.variant === "draft");
  if (last?.id !== message.id) return "";
  return renderMessageBubble({
    role: "assistant",
    text: `Want an image on these? Pick a look once and I'll add one to any draft in a click.
      <button type="button" class="ap-link" data-image-look-start="${escapeHtml(first)}">Pick a look</button>`,
  });
}

// FS clipFreeExplo — after drafts from two or more clips: I offer to plan them
// as a series (one clip a day, in the video's order). Derived: once they are
// scheduled (they leave the chat's drafts), the offer is gone.
function renderSeriesOffer(message, sessionId) {
  if (!isFlagOn("clipFreeExplo")) return "";
  const ids = new Set(message.draftIds || []);
  const posts = getPosts(sessionId).filter((p) => ids.has(p.id) && p.clipRef);
  const clips = new Set(posts.map((p) => p.clipRef.clipId)).size;
  if (clips < 2) return "";
  return renderMessageBubble({
    role: "assistant",
    text: `These ${clips} clips can go out as a series: one clip a day, in the video's order, each clip's accounts on the same day.
      <button type="button" class="ap-link" data-plan-series="${escapeHtml(message.id)}">Plan as a series</button>`,
  });
}

// genWithoutAccounts — the offer to connect, one row per network: « LinkedIn
// account » and Connect, or the account once it's connected (from here or at
// Schedule). Not now while a row is left; folded, the sentence alone.
function renderConnectOffer(message) {
  if (!isFlagOn("genWithoutAccounts")) return "";
  const nets = message.networks || [];
  const names = new Intl.ListFormat("en").format(nets.map(networkLabel));
  const one = nets.length === 1;
  const ready = message.total === 1 ? "your draft is" : "your drafts are";
  const id = escapeHtml(message.id);
  const rows = nets.map((n) => {
    const account = profileForNetwork(n);
    const label = escapeHtml(networkLabel(n));
    return account
      ? `<li class="connect-offer__row">
          ${renderAvatar({ photo: account.photo, initials: account.initials, network: n })}
          <span class="connect-offer__name">${escapeHtml(account.name || account.handle)}</span>
          <span class="connect-offer__done"><i class="ap-icon-check" aria-hidden="true"></i>Connected</span>
        </li>`
      : `<li class="connect-offer__row">
          <span class="connect-offer__glyph" aria-hidden="true"><i class="${networkIcon(n)}"></i></span>
          <span class="connect-offer__name">${label} account</span>
          <button type="button" class="ap-button stroked grey" data-connect-offer="${id}" data-connect-network="${escapeHtml(n)}" aria-label="Connect a ${label} account">Connect</button>
        </li>`;
  });
  const left = nets.some((n) => !profileForNetwork(n));
  const body = message.dismissed
    ? ""
    : `<ul class="connect-offer">${rows.join("")}</ul>${
        left
          ? `<div class="connect-offer__actions">
              <button type="button" class="ap-button ghost grey" data-connect-offer-dismiss="${id}">Not now</button>
            </div>`
          : ""
      }`;
  return renderMessageBubble({
    role: "assistant",
    text: `${escapeHtml(names)} ${one ? "has" : "have"} no account yet. Connect ${one ? "it" : "them"} now and ${ready} ready to schedule.
      ${body}`,
  });
}

// The look just set — a receipt with Undo, and where to change it. It reads the
// Playbook: a look changed or undone since shows as such, not as still set.
function renderImageLookSetTurn(message) {
  const ctx = getContextById(message.contextId);
  const label = escapeHtml(message.label);
  const brand = escapeHtml(ctx?.brandName || ctx?.name || "this Brand");
  const isSet = ctx?.defaultLook?.kind === "style" && ctx.defaultLook.id === message.styleId;
  const playbook = `<button type="button" class="ap-link" data-image-look-playbook="${escapeHtml(message.contextId)}">the Playbook</button>`;
  return renderMessageBubble({
    role: "assistant",
    text: isSet
      ? `Done. ${brand}'s images start from <strong>${label}</strong> now. Change it any time in ${playbook}.
        <button type="button" class="ap-link" data-image-look-undo="${escapeHtml(message.contextId)}">Undo</button>`
      : ctx?.defaultLook?.kind
        ? `${brand}'s images start from another look now. It changed in ${playbook}.`
        : `${brand}'s images no longer start from ${label}. I'll ask the next time you generate one.`,
  });
}

// What Archie learned for a network in the Voice step — not saved yet: what it
// changes from the default voice, then the answer the flow waits for — use it,
// or edit it in the Playbook (network-voice-flow.js answerLearnedVoice).
function renderVoiceLearnedTurn(message) {
  const ctx = getContextById(message.contextId);
  const label = escapeHtml(networkLabel(message.network));
  const id = escapeHtml(message.id);
  const ask = message.resolved
    ? `<a class="ap-link" href="#/playbook/${escapeHtml(message.contextId)}?tab=voice&amp;voice=${escapeHtml(message.network)}">See ${label} in your Voice profile</a>`
    : `Add them and I'll write with them, or edit them first.
      <div class="voice-learned__actions">
        <button type="button" class="ap-button stroked grey" data-voice-learned="${id}" data-voice-action="edit">Edit in the Playbook</button>
        <button type="button" class="ap-button primary blue" data-voice-learned="${id}" data-voice-action="use">Add to Voice profile</button>
      </div>`;
  return renderMessageBubble({
    role: "assistant",
    text: `Here's what I'd add to your Voice profile for ${label}.
      ${learnedVoiceHtml(ctx, message.network, message.voice, { pending: !message.resolved })}
      ${ask}`,
  });
}

// What the Playbook conversation learned (playbook-chat-flow.js, flag
// newChatHero), in prod's playbook-proposal-card shape: a butter head (the
// step, the Playbook), a white body of labelled rows, and the answer under
// the card — ghost grey, then primary blue; answered, a green check and the
// choice. Its buttons go through handlePbAsk ([data-pb-ask] / [data-pb-act]).
function renderPlaybookLearnedTurn(message) {
  const e = escapeHtml;
  const rows = (message.rows || [])
    .map(
      (r) => `<div class="pb-proposal__row">
        <dt>${e(r.label)}</dt>
        <dd>${r.list ? r.list.map((t) => `<span>${e(t)}</span>`).join("") : e(r.text || "")}</dd>
      </div>`,
    )
    .join("");
  const answer = message.resolved
    ? `<span class="pb-proposal__status"><i class="ap-icon-rounded-check_fill pb-proposal__done" aria-hidden="true"></i>${e(message.answer || "")}</span>`
    : message.actions?.length
      ? `<div class="pb-proposal__actions">${message.actions
          .map(
            (a) =>
              `<button type="button" class="ap-button ${a.primary ? "primary blue" : "ghost grey"}" data-pb-act="${e(a.value)}"><span>${e(a.label)}</span></button>`,
          )
          .join("")}</div>`
      : "";
  return renderMessageBubble({
    role: "assistant",
    text: `${message.intro ? e(message.intro) : ""}
      <div class="pb-proposal-wrap" data-pb-ask="${e(message.id)}">
        <div class="pb-proposal" role="group" aria-label="${e(message.title || "")}">
          <div class="pb-proposal__head">
            <span class="pb-proposal__title">${e(message.title || "")}</span>
            ${message.caption ? `<span class="pb-proposal__caption">${e(message.caption)}</span>` : ""}
          </div>
          ${rows ? `<div class="pb-proposal__content"><dl class="pb-proposal__rows">${rows}</dl></div>` : ""}
        </div>
        ${answer}
      </div>`,
  });
}

// A question in words of the Playbook conversation (playbook-chat-flow.js):
// Archie's sentence, then a few likely answers as blue tags — a click sends
// one (handlePbSuggest). Once the
// question is answered, only the sentence stays.
function renderPbSayTurn(message) {
  const e = escapeHtml;
  // Blue tags in a wrapping row (the interactive colour; one line per answer
  // took too much room — asked: « des genre de tags, en blue … pas 1 ligne par
  // élément »).
  const list =
    !message.resolved && message.suggestions?.length
      ? `<ul class="pb-suggests" aria-label="Suggested answers">${message.suggestions
          .map(
            (sug) =>
              `<li><button type="button" class="ap-filter-chip blue" data-pb-suggest="${e(sug.value)}" title="Send this answer">${e(sug.label)}</button></li>`,
          )
          .join("")}</ul>`
      : "";
  return renderMessageBubble({
    role: "assistant",
    text: `<div data-pb-say="${e(message.id)}">${e(message.text || "")}${list}</div>`,
  });
}

// A question card of the Playbook conversation (playbook-chat-flow.js, flag
// newChatHero), in Archie's turn: the question, « 2 of 5 », then the run's own
// controls — its option rows (.welcome-flow__option), its URL field. A
// question in words is no card: a sentence, answered in the composer. Events are delegated to handlePbAsk by session.js. Answered, it folds
// to the question and the answer.
function renderPbAskTurn(message) {
  const a = message.ask || {};
  const e = escapeHtml;
  const head = `<header class="pb-ask__head">
      <span class="pb-ask__title">${e(a.title || "")}</span>
      ${a.step ? `<span class="pb-ask__step">${e(a.step)}</span>` : ""}
    </header>`;
  if (message.resolved) {
    return renderMessageBubble({
      role: "assistant",
      text: `<div class="pb-ask is-resolved">${head}${
        message.answer
          ? `<p class="pb-ask__answer"><i class="ap-icon-check" aria-hidden="true"></i><span>${e(message.answer)}</span></p>`
          : ""
      }</div>`,
    });
  }
  const glyph = (it) =>
    it.imgSrc
      ? `<span class="welcome-flow__glyph"><img src="${e(it.imgSrc)}" alt="" /></span>`
      : it.icon
        ? `<span class="welcome-flow__glyph is-icon"><i class="${e(it.icon)}" aria-hidden="true"></i></span>`
        : "";
  const text = (it) => `<span class="welcome-flow__option-text">
      <span class="welcome-flow__option-title">${e(it.title || "")}</span>
      ${it.desc ? `<span class="welcome-flow__option-desc">${e(it.desc)}</span>` : ""}
    </span>`;
  const rows = (a.items || [])
    .map((it) =>
      a.kind === "checks"
        ? `<li><label class="welcome-flow__option">
            <span class="ap-checkbox-container"><input type="checkbox" name="answer" value="${e(it.value)}" /><i></i></span>
            ${glyph(it)}${text(it)}
          </label></li>`
        : `<li><button type="button" class="welcome-flow__option" data-pb-pick="${e(it.value)}">
            ${glyph(it)}${text(it)}<i class="ap-icon-arrow-right welcome-flow__option-add" aria-hidden="true"></i>
          </button></li>`,
    )
    .join("");
  const list = rows ? `<ul class="welcome-flow__options pb-ask__options">${rows}</ul>` : "";
  const back = a.back
    ? `<button type="button" class="ap-button ghost grey" data-pb-act="back"><i class="ap-icon-arrow-left"></i><span>Back</span></button>`
    : "";
  const skip = a.skipLabel
    ? `<button type="button" class="ap-button ghost grey" data-pb-act="skip"><span>${e(a.skipLabel)}</span></button>`
    : "";
  const primary = (attrs) =>
    `<button ${attrs} class="ap-button primary ${a.tone === "orange" ? "orange" : "blue"} pb-ask__primary"><span>${e(a.submitLabel || "Continue")}</span></button>`;
  const actions = (main = "") =>
    back || skip || main ? `<div class="pb-ask__actions">${back}${skip}${main}</div>` : "";
  let body = "";
  if (a.kind === "url") {
    body = `<form class="welcome-flow__url pb-ask__url" novalidate>
        <div class="ap-input-group welcome-flow__url-field">
          <i class="ap-icon-link" aria-hidden="true"></i>
          <input type="text" name="answer" placeholder="${e(a.placeholder || "")}" aria-label="${e(a.title || "")}" autocomplete="url" />
        </div>
        ${primary('type="submit"')}
      </form>
      ${a.orLabel ? `<p class="pb-ask__or">${e(a.orLabel)}</p>` : ""}${list}${actions()}`;
  } else if (a.kind === "checks") {
    body = `<form class="pb-ask__form" novalidate>${list}${actions(primary('type="submit"'))}</form>`;
  } else if (a.kind === "file") {
    body = `<div class="pb-ask__file">
        <button type="button" class="ap-button stroked grey" data-pb-act="files"><i class="ap-icon-upload"></i><span>${e(a.fileLabel || "Choose files")}</span></button>
        <input type="file" hidden data-pb-file accept="${e(a.accept || "")}" ${a.multiple ? "multiple" : ""} />
      </div>${actions()}`;
  } else {
    body = `${list}${actions()}`;
  }
  return renderMessageBubble({
    role: "assistant",
    text: `<div class="pb-ask" data-pb-ask="${e(message.id)}">
        ${head}
        ${a.subtitle ? `<p class="pb-ask__sub">${e(a.subtitle)}</p>` : ""}
        ${body}
      </div>`,
  });
}

// Generic "you picked this object" echo — icon + title + meta chip. Posted via
// assistant.postSelectionEcho when the user selects a source / idea / clip / …
// so the pick stays visible in the thread.
function renderSelectionEchoTurn(echo) {
  if (!echo) return "";
  return `
    <div class="chat-turn chat-turn--user">
      <span class="chat-turn-role">You</span>
      <div class="selection-echo">
        <span class="selection-echo__icon"><i class="${escapeHtml(echo.icon || "ap-icon-file")}" aria-hidden="true"></i></span>
        <span class="selection-echo__body">
          <span class="selection-echo__title">${escapeHtml(echo.title || "")}</span>
          ${echo.meta ? `<span class="selection-echo__meta">${escapeHtml(echo.meta)}</span>` : ""}
        </span>
      </div>
    </div>
  `;
}

// "Connect this service first" prompt — Archie can't import a pasted link
// because its backing connector (Slite, Notion, …) isn't connected. Renders an
// AI turn with the explanation + a Connect (logo-branded) / Close action row.
// The Connect click delegate connects the service and retries the import; the
// turn then collapses to a one-line confirmation.
function renderConnectPromptTurn(message) {
  if (message.status === "dismissed") return "";

  // Resolved — a standalone success status (green wash + filled check), not an
  // AI chat reply. Mirrors the connect-card so the request → success reads as
  // one coherent block.
  if (message.status === "connected") {
    return `
      <div class="connect-status" role="status">
        <i class="ap-icon-rounded-check_fill connect-status__icon" aria-hidden="true"></i>
        <p class="connect-status__text">
          <strong>${escapeHtml(message.connectorName)} connected.</strong> Reading your ${escapeHtml(message.noun)} now.
        </p>
      </div>
    `;
  }

  // Standalone connection card (not a chat bubble) — reused for any "connect a
  // service" or "grant an authorization" request. Header = connector logo tile
  // + name + a state pill; one supporting line; primary Connect + ghost Cancel.
  // The connector logo sits in a white rounded tile so a single-colour brand
  // mark always reads on a light surface. Falls back to the Archie sparkle.
  const name = escapeHtml(message.connectorName);
  const logo = message.logo
    ? `<img src="${escapeHtml(message.logo)}" alt="" />`
    : `<i class="ap-icon-archie-official" aria-hidden="true"></i>`;
  return `
    <div class="connect-card" role="group" aria-label="Connect ${name}">
      <div class="connect-card__head">
        <span class="connect-card__logo" aria-hidden="true">${logo}</span>
        <div class="connect-card__heading">
          <span class="connect-card__title">${name}</span>
          <span class="connect-card__sub">Connect ${name} so I can read this ${escapeHtml(
            message.noun,
          )}. I'll retry on my own.</span>
        </div>
        <span class="ap-status grey no-dot connect-card__state">Not connected</span>
      </div>
      <div class="connect-card__actions">
        <button type="button" class="ap-button primary blue" data-connect-prompt-connect="${escapeHtml(message.id)}">
          Connect ${name}
        </button>
        <button type="button" class="ap-button ghost grey" data-connect-prompt-dismiss="${escapeHtml(message.id)}">
          Cancel
        </button>
      </div>
    </div>
  `;
}

// Inline "Extracting" notice (Figma 25:1413) — mermaid status pill + small
// blue spinner, sits in the thread while a source extraction is in flight.
// Wrapped in role=status + aria-label so screen readers announce that
// extraction is running (the bare "Extracting" pill is meaningless out
// of context).
// Per-idea interaction state for the extraction-turn cards (the shared compact
// idea card is a pure renderer, so the consumer owns this). Toggled by the
// data-rpanel-* handlers in bindSession, which then repaint the single card.
export const extractionVerdict = new Map();

// ideaId → 'up' | 'down'
export const extractionWhyOpen = new Set();

// A drafts batch as one card: how many, on which networks (icon + name).
function renderDraftsCardTurn(message) {
  const drafts = message.drafts || [];
  const count = message.count ?? drafts.length;
  if (!count) return "";
  const networks = [...new Set(drafts.map((d) => d.network).filter(Boolean))];
  return `
    <div class="chat-turn chat-turn--ai chat-turn--clip-extraction">
      ${contentCard({
        kind: "post",
        key: `drafts:${message.id}`,
        ids: drafts.map((d) => d.id),
        icon: "ap-icon-pen",
        title: `${plural(count, "draft")} to review`,
        sub: networks
          .map(
            (n) =>
              `<span class="drafts-card__network"><i class="${networkIcon(n)}" aria-hidden="true"></i>${escapeHtml(networkLabel(n))}</span>`,
          )
          .join(""),
        cta: "Open drafts",
      })}
    </div>
  `;
}

// "What changed": my sentence naming the change, and only
// that, its subject a link to what I rewrote — the draft (a chat-ref) or « your
// N drafts » — that opens the panel on it and scrolls there. The change itself
// is read, undone and closed on the draft. A diff card, then a recap card, were
// tried in the thread and removed (2026-11-03).
const SUBJECT = "\u0001"; // survives escapeHtml, swapped for the link after

function renderRevisionTurn(message, sessionId) {
  const link = renderRefs(`[[post:${message.postId}]]`, sessionId);
  return renderMessageBubble({
    role: "assistant",
    // A sentence ending on the link drops its period: the label already ends on « … ».
    text: escapeHtml(revisionSummary(message.intent, message.before, message.after, SUBJECT))
      .replace(`${SUBJECT}.`, SUBJECT)
      .replace(SUBJECT, link),
  });
}

function renderRevisionGroupTurn(message, sessionId) {
  const ids = message.items.map((i) => i.postId);
  const link = `<button type="button" class="chat-ref" data-content-card="post" data-content-ids="${escapeHtml(ids.join(","))}">your ${ids.length} drafts</button>`;
  return renderMessageBubble({
    role: "assistant",
    text: escapeHtml(revisionGroupSummary(message.intent, message.items, SUBJECT)).replace(SUBJECT, link),
  });
}

function renderExtractionTurn(message, sessionId) {
  const count = message.count ?? (message.ideas ? message.ideas.length : 0);
  if (contentCards() && message.status !== "loading" && count) {
    return `
      <div class="chat-turn chat-turn--ai chat-turn--extraction">
        ${contentCard({
          kind: "idea",
          key: `ideas:${message.id}`,
          ids: (message.ideas || []).map((i) => i.id),
          title: `${plural(count, "idea")} ready`,
          sub: `From <span class="drafts-card__sub-quote">${escapeHtml(message.filename || "your source")}</span>`,
          cta: "Open ideas",
        })}
      </div>
    `;
  }
  // Render the EXACT shared idea card (renderCompactIdeaCard) used by the
  // right-panel Ideas mode + the standalone Ideas page — feedback + Mention +
  // Draft. The thread message only carries {id,title,body}, so resolve the full
  // idea (kind / Source / rationale) from the library by id, like the panel does.
  const sources = sessionId ? getStreamSources(sessionId) : [];
  const byId = new Map((sessionId ? getIdeas(sessionId) : []).map((i) => [i.id, i]));
  const cards = (message.ideas || [])
    .map((m) => {
      const idea = byId.get(m.id) || m;
      return renderCompactIdeaCard(idea, sources, {
        verdict: extractionVerdict.get(idea.id) || null,
        whyOpen: extractionWhyOpen.has(idea.id),
        showMention: true,
      });
    })
    .join("");
  return `
    <div class="chat-turn chat-turn--ai chat-turn--extraction">
      ${renderNotice({
        variant: "mermaid",
        label: `Extracted ${count} idea${count === 1 ? "" : "s"}`,
        open: message.open !== false,
        loading: message.status === "loading",
        bodyHtml: `
          <div class="extraction-turn__detail">
            <div class="extraction-turn__analyzed-row">
              <strong>Analyzed</strong>
              <span>${message.filename}</span>
            </div>
            ${cards}
          </div>
        `,
      })}
    </div>
  `;
}

// Resolve an extraction-turn idea by id (library first, then any extraction
// turn in the thread) so the card handlers can read its title / data.
export function findExtractionIdea(sessionId, ideaId) {
  const fromLib = getIdeas(sessionId).find((i) => i.id === ideaId);
  if (fromLib) return fromLib;
  for (const m of getThread(sessionId)) {
    if (m.variant === "extraction" && Array.isArray(m.ideas)) {
      const hit = m.ideas.find((i) => i.id === ideaId);
      if (hit) return hit;
    }
  }
  return null;
}

// Re-render a single extraction-turn idea card in place (after a feedback / Why
// toggle) so the rest of the thread + scroll position stay put.
export function repaintExtractionCard(root, session, ideaId) {
  const idea = findExtractionIdea(session.id, ideaId);
  const article = root.querySelector(`.extraction-turn__detail [data-idea-id="${ideaId}"]`);
  if (!idea || !article) return;
  const tmp = document.createElement("div");
  tmp.innerHTML = renderCompactIdeaCard(idea, getStreamSources(session.id), {
    verdict: extractionVerdict.get(ideaId) || null,
    whyOpen: extractionWhyOpen.has(ideaId),
    showMention: true,
  });
  const fresh = tmp.firstElementChild;
  if (fresh) article.replaceWith(fresh);
}

// Channel-picker choice turn — chips toggle on click, "Draft them" submits.
// Network → icon mapping — used both in the Drafts summary card network row
// and (later) by the Drafts work-surface in Lot 4. Keep the slug list aligned
// with mocks.socialAccounts so the visual surfaces never miss a network.
// Pending → ready clip-extraction card. The turn carries only the sourceId
// and filename; the renderer reads the live source from sources-stream, so the
// same turn naturally flips state when extractClipsForSource lands its result
// (the session view subscribes to subscribeSources, repainting the thread).
function renderClipExtractionTurn(message, sessionId) {
  const source = getStreamSources(sessionId).find((s) => s.id === message.sourceId);
  const filename = escapeHtml(source?.filename || message.filename || "your video");

  // Source was removed (e.g. user deleted it from /sources) — degrade to a
  // muted "unavailable" card rather than leave a broken CTA.
  if (!source) {
    return `
      <div class="chat-turn chat-turn--ai chat-turn--clip-extraction">
        ${renderResultCard({
          state: "unavailable",
          icon: "ap-icon-file--video",
          title: "Clips no longer available",
          sub: `${filename} was removed from this chat's sources.`,
        })}
      </div>
    `;
  }

  const clipsCount = Array.isArray(source.clips) ? source.clips.length : 0;
  const isReady = source.clipExtractionStatus === "ready" || clipsCount > 0;

  if (!isReady) {
    // Live stage label from the extraction ticker (sources-stream); falls back
    // to a generic line before the first tick lands.
    const stage = source.clipStage || "Cutting your clips…";
    return `
      <div class="chat-turn chat-turn--ai chat-turn--clip-extraction">
        ${renderResultCard({
          state: "pending",
          busyLabel: stage,
          title: stage,
          sub: "You can keep chatting.",
        })}
      </div>
    `;
  }

  const titleLabel = clipsCount === 1 ? "1 clip to review" : `${clipsCount} clips to review`;
  if (contentCards()) {
    return `
      <div class="chat-turn chat-turn--ai chat-turn--clip-extraction">
        ${contentCard({
          kind: "clip",
          key: `clips:${source.id}`,
          ids: source.clips.map((c) => c.id),
          icon: "ap-icon-video",
          title: titleLabel,
          sub: `From <span class="drafts-card__sub-quote">${filename}</span>`,
          cta: "Open clips",
        })}
      </div>
    `;
  }
  return `
    <div class="chat-turn chat-turn--ai chat-turn--clip-extraction">
      ${renderResultCard({
        state: "ready",
        icon: "ap-icon-video",
        title: titleLabel,
        sub: `From <span class="drafts-card__sub-quote">${filename}</span>`,
        cta: { label: "Open clips" },
        dataAttr: `data-clip-card-open="${source.id}"`,
      })}
    </div>
  `;
}

// Pending → ready idea-extraction notice for the "Extract themes" branch.
// Uses the shared renderResultCard so "ideas ready", "clips ready" and
// "drafts to review" all read as one result-card family.
function renderIdeaExtractionTurn(message, sessionId) {
  const source = getStreamSources(sessionId).find((s) => s.id === message.sourceId);
  const filename = escapeHtml(source?.filename || message.filename || "your video");

  if (message.status === "loading") {
    return `
      <div class="chat-turn chat-turn--ai chat-turn--clip-extraction">
        ${renderResultCard({
          state: "pending",
          busyLabel: "Finding ideas",
          title: `Finding ideas in ${filename}…`,
          sub: "About 15s. You can keep chatting.",
        })}
      </div>
    `;
  }

  // Source removed before the user opened the ready card — degrade rather
  // than crash on source.id.
  if (!source) {
    return `
      <div class="chat-turn chat-turn--ai chat-turn--clip-extraction">
        ${renderResultCard({
          state: "unavailable",
          icon: "ap-icon-file--video",
          title: "Ideas no longer available",
          sub: `${filename} was removed from this chat's sources.`,
        })}
      </div>
    `;
  }

  if (contentCards()) {
    const ids = getIdeas(sessionId)
      .filter((i) => i.sourceIds?.includes(source.id))
      .map((i) => i.id);
    return `
      <div class="chat-turn chat-turn--ai chat-turn--clip-extraction">
        ${contentCard({
          kind: "idea",
          key: `ideas:${message.id}`,
          ids,
          title: ids.length ? `${plural(ids.length, "idea")} ready` : "Ideas ready",
          sub: `From <span class="drafts-card__sub-quote">${filename}</span>`,
          cta: "Open ideas",
        })}
      </div>
    `;
  }
  return `
    <div class="chat-turn chat-turn--ai chat-turn--clip-extraction">
      ${renderResultCard({
        state: "ready",
        title: "Ideas ready",
        sub: `From <span class="drafts-card__sub-quote">${filename}</span>`,
        cta: { label: "Open ideas" },
        dataAttr: `data-ideas-card-open="${source.id}"`,
      })}
    </div>
  `;
}

// The post plan recap (post-plan-flow.js) — read live from post-plan-store, so
// its stage follows the plan. Three lists in the prod's order: what I'll
// assume, what I won't invent because it wasn't given, what you asked me to
// leave out (only when there is something). A plan without a single fact gets
// the prod's "likely generic" warning.
const PLAN_STAGE_LABEL = {
  planning: "Planning",
  ready: "Ready",
  writing: "Writing",
  written: "Drafts written",
};

// The open question a plan card answers (chatSuggestions): its buttons in the
// card's footer, stroked grey then the primary, as the Quickpicker draws them.
function planCardButtons(sessionId, messageId) {
  const actions = cardActionsFor(sessionId, messageId);
  if (!actions?.length) return "";
  const btn = (a) =>
    `<button type="button" class="ap-button ${a.primary ? `primary ${a.tone || "blue"}` : "stroked grey"}" data-inline-question="${escapeHtml(a.value)}">${a.icon ? `<i class="${a.icon}" aria-hidden="true"></i>` : ""}<span>${escapeHtml(a.label)}</span></button>`;
  return `<span class="plan-card__actions">${actions.map(btn).join("")}</span>`;
}

function renderPostPlanTurn(message, sessionId) {
  const plan = getPlans(sessionId).find((p) => p.id === message.planId);
  if (!plan) return "";
  const list = (title, items) =>
    items.length
      ? `<div class="post-plan__section">
          <span class="post-plan__heading">${title}</span>
          <ul class="post-plan__list">${items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>
        </div>`
      : "";
  const generic = plan.generic
    ? `<div class="ap-infobox warning">
        <i class="ap-icon-warning_fill" aria-hidden="true"></i>
        <div class="ap-infobox-content">
          <div class="ap-infobox-texts">
            <span class="ap-infobox-message">With no fact to build on, these drafts will likely read generic. Add one and I'll use it.</span>
          </div>
        </div>
      </div>`
    : "";
  const tone = plan.stage === "written" ? "green" : plan.stage === "writing" ? "orange" : "grey";
  return `
    <div class="chat-turn chat-turn--ai">
      <i class="ap-icon-archie-official chat-turn-avatar" aria-hidden="true"></i>
      <div class="chat-bubble chat-bubble--ai">
        <div class="chat-bubble-text">Here's the post plan (${plan.perProfile} drafts per account).</div>
        <div class="post-plan">
          <div class="post-plan__head">
            <span class="post-plan__titles">
              <span class="post-plan__topic">${escapeHtml(plan.topic.charAt(0).toUpperCase() + plan.topic.slice(1))}</span>
              <span class="post-plan__kind">Post plan</span>
            </span>
            <span class="ap-status ${tone}">${PLAN_STAGE_LABEL[plan.stage] || ""}</span>
          </div>
          <div class="post-plan__body">
            ${plan.facts.length ? list("Built on", plan.facts) : ""}
            ${list("I'll assume this", plan.assumptions)}
            ${list("Not given yet, so I won't invent it", plan.missing)}
            ${list("Left out, as you asked", plan.leftOut)}
            ${generic}
          </div>
          ${(() => {
            const buttons = planCardButtons(sessionId, message.id);
            return buttons ? `<div class="plan-card__foot">${buttons}</div>` : "";
          })()}
        </div>
      </div>
    </div>
  `;
}

// "Schedule all the drafts" — my plan, readable at a glance: one row per draft,
// sorted by date, the draft on the left (network glyph + its reference), its
// date on the right in a column that reads top to bottom. A row whose draft has
// left the store (scheduled) keeps its label as plain text.
function renderSchedulePlanTurn(message, sessionId) {
  const time = formatTimeOfDay;
  // Until it's scheduled, a date is the quick way into the schedule modal.
  const editable = message.status !== "scheduled";
  const rows = message.rows
    .map((r) => {
      const live = resolveRef("post", r.postId, sessionId);
      const what = live ? renderRefs(`[[post:${r.postId}]]`, sessionId) : escapeHtml(r.label);
      return `
        <li class="schedule-plan__row">
          <span class="schedule-plan__what">
            <i class="${networkIcon(r.network)} schedule-plan__network" title="${escapeHtml(networkLabel(r.network))}" aria-label="${escapeHtml(networkLabel(r.network))}"></i>
            <span class="schedule-plan__label">${what}</span>
          </span>
          ${
            editable
              ? `<button type="button" class="schedule-plan__when schedule-plan__when--edit" data-schedule-plan-edit="${message.id}" aria-label="Change date or time: ${formatDayLabel(r.when)}, ${time(r.when)}" data-tooltip="Change date or time">
                  <span class="schedule-plan__day">${formatDayLabel(r.when)}</span>
                  <span class="schedule-plan__time">${time(r.when)}</span>
                  <i class="ap-icon-pen schedule-plan__edit" aria-hidden="true"></i>
                </button>`
              : `<span class="schedule-plan__when">
                  <span class="schedule-plan__day">${formatDayLabel(r.when)}</span>
                  <span class="schedule-plan__time">${time(r.when)}</span>
                </span>`
          }
        </li>`;
    })
    .join("");
  const state =
    message.status === "scheduled"
      ? `<span class="schedule-plan__state"><i class="ap-icon-check" aria-hidden="true"></i>Scheduled</span>`
      : message.status === "dismissed"
        ? `<span class="schedule-plan__state schedule-plan__state--muted">Not scheduled</span>`
        : "";
  return `
    <div class="chat-turn chat-turn--ai">
      <i class="ap-icon-archie-official chat-turn-avatar" aria-hidden="true"></i>
      <div class="chat-bubble chat-bubble--ai">
        <div class="chat-bubble-text">${renderRefs(message.text, sessionId)}</div>
        <div class="schedule-plan">
          <ol class="schedule-plan__list">${rows}</ol>
          <div class="schedule-plan__foot plan-card__foot"><span>${message.summary}</span>${state}${planCardButtons(sessionId, message.id)}</div>
        </div>
      </div>
    </div>
  `;
}
