// The chat catalogue — a section of the Admin panel (⇧D) that lists every
// element a conversation can display and every trigger that produces one, and
// plays any of them in the current chat.
//
// Two kinds of entry:
//   • a COMPONENT drops one sample turn straight into the thread (assistant.js
//     post* — the same call the real flows make);
//   • a TRIGGER runs the real path: a prompt goes through the composer's submit
//     (so the keyword routes in session.js / assistant.js decide, as if typed),
//     a flow is started with its own entry point.
// An entry whose precondition isn't met (a flag OFF, no idea yet, no video…)
// renders disabled and says why, rather than doing nothing on click.
//
// ponytail: the catalogue is a hand-kept list — a new turn variant or route has
// to be added here too, or it won't show in the menu.

import { escapeHtml, fold } from "../../utils.js?v=3214";
import { isFlagOn } from "../../feature-flags.js?v=3214";
import {
  postAssistantMessage,
  postUserTurn,
  sendMessage,
  startPending,
  finishPending,
  postSourceIntake,
  markSourceIntakeReady,
  postExtractionResult,
  postClipExtractionTurn,
  postSelectionEcho,
  postUserProfilesTurn,
  postTopPostPickTurn,
  postConnectPrompt,
  reportDraftFailure,
  GENERIC_FAILURE,
  getThread,
  refreshThread,
  postVoiceTurn,
} from "../../assistant.js?v=3214";
import { getSources, getIdeas } from "../../library.js?v=3214";
import { getPosts } from "../../posts-store.js?v=3214";
import { getTopPosts } from "../../top-posts-store.js?v=3214";
import { getConnectedProfiles, NETWORKS, profileForNetwork } from "../../social-profiles.js?v=3214";
import { extractClipsForSource, updateSourceClips } from "../../sources-stream.js?v=3214";
import { getConnectedConnectors } from "../../connectors-store.js?v=3214";
import { detectUrlService } from "../../url-services.js?v=3214";
import * as inlineQuestion from "../../inline-question.js?v=3214";
import { startTopPostsInline } from "../../top-posts-flow.js?v=3214";
import { startTopicPickerInline } from "../../topic-flow.js?v=3214";
import { askConnector } from "../../connector-ask.js?v=3214";
import { requireConnectedProfiles } from "../../connect-profiles-flow.js?v=3214";
import { startIdeaDraft, askSourceUse } from "./draft-questions.js?v=3214";
import { sessionPlaybookId } from "../../active-playbook.js?v=3214";
import { getContextById } from "../../contexts-store.js?v=3214";
import { voiceNetworks, networkVoice, adaptNetworkVoice } from "../../voice-parts.js?v=3214";
import { requireNetworkVoices, giveNetworkVoice } from "../../network-voice-flow.js?v=3214";
import { offerVoiceUpdate } from "../../components/feedback-control.js?v=3214";

// The intake sample plays the real lifecycle — loading, then ready — under a
// sample id no source owns, so intake-lifecycle leaves it alone.
function playIntake(sid, file, ms) {
  const sourceId = `gallery-intake-${Date.now().toString(36)}`;
  postSourceIntake(sid, { ...file, sourceId, status: "loading" });
  setTimeout(() => markSourceIntakeReady(sid, sourceId), ms);
}

const videoOf = (sid) => getSources(sid).find((s) => s.kind === "Video");

// Each entry: id, label, icon, hint (what it is), when(sid, session) → reason it
// can't run (or null), run(sid, session, send).
const COMPONENTS = [
  {
    id: "assistant",
    label: "Archie message",
    icon: "ap-icon-archie-official",
    hint: "A reply, with an inline reference",
    run: (sid) => {
      const idea = getIdeas(sid)[0];
      postAssistantMessage(
        sid,
        idea ? `Here's what I'd build on: [[idea:${idea.id}]].` : "Here's a plain reply from me.",
      );
    },
  },
  {
    id: "user",
    label: "Your message",
    icon: "ap-icon-user",
    hint: "A user turn, no reply",
    run: (sid) => postUserTurn(sid, "Can you make it shorter?"),
  },
  {
    id: "user-attachments",
    label: "Your message with a file",
    icon: "ap-icon-paper-clip",
    hint: "A PDF sent with the message, and my reply",
    when: () => flagOff("composerAttachments"),
    run: (sid) =>
      sendMessage(sid, "Turn this into a LinkedIn post", {
        attachments: [{ id: "att-demo", name: "Q3 roadmap.pdf", size: "1.2 MB", kind: "pdf", url: "" }],
      }),
  },
  {
    id: "thinking",
    label: "Thinking notice",
    icon: "ap-icon-sparkles",
    hint: "The reasoning pill: Thinking (its dot pulsing) for 3 seconds, then Thought for 3s — the duration only, nothing to unfold",
    run: (sid) => {
      sendMessage(sid, "Ranked the ideas by confidence and picked the most specific one.", {
        role: "system",
        variant: "mermaid",
        meta: "Thinking…",
        status: "loading",
      });
      const msg = getThread(sid).at(-1);
      msg.text = "";
      setTimeout(() => {
        msg.status = "ready";
        msg.meta = "Thought for 3s";
        refreshThread(sid);
      }, 3000);
    },
  },
  {
    id: "pending",
    label: "Working status",
    icon: "ap-icon-refresh",
    hint: "The live “Extracting” notice, for 4 seconds",
    run: (sid) => {
      const id = startPending(sid, "Finding ideas…");
      setTimeout(() => finishPending(sid, id), 4000);
    },
  },
  {
    id: "intake",
    label: "You",
    icon: "ap-icon-file--pdf",
    hint: "A file landing in the chat: Uploading for 3 seconds, then ready",
    run: (sid) => playIntake(sid, { kind: "pdf", filename: "Q3 customer interviews.pdf", size: "1.2 MB" }, 3000),
  },
  {
    id: "intake-video",
    label: "Video intake",
    icon: "ap-icon-file--video",
    hint: "A video landing in the chat: Uploading for 6 seconds, then ready",
    run: (sid) => playIntake(sid, { kind: "video", filename: "Founder keynote.mp4", size: "84 MB" }, 6000),
  },
  {
    id: "extraction",
    label: "Extracted ideas",
    icon: "ap-icon-star",
    hint: "The idea cards after an extraction",
    when: (sid) => (getIdeas(sid).length ? null : "Needs ideas in this chat"),
    run: (sid) => postExtractionResult(sid, { filename: "Sample source", ideas: getIdeas(sid).slice(0, 2) }),
  },
  {
    id: "clips",
    label: "Clip extraction",
    icon: "ap-icon-file--video",
    hint: "A video cut into clips: its stages for ~7s, then the “Clips ready” card",
    when: (sid) => (videoOf(sid) ? null : "Needs a video source"),
    // Replays the real extraction on the chat's video: its clips are dropped,
    // then re-cut through the staged ticker (the same path as "Extract & create
    // clips"), so the card walks its stages instead of landing ready.
    run: (sid) => {
      const v = videoOf(sid);
      updateSourceClips(v.id, []);
      extractClipsForSource(sid, v.id);
      postClipExtractionTurn(sid, { sourceId: v.id, filename: v.filename });
    },
  },
  {
    id: "failed",
    label: "Failed card",
    icon: "ap-icon-warning",
    hint: "A job I couldn't finish, with Retry",
    run: (sid) =>
      reportDraftFailure(sid, new Error("Sample failure"), () =>
        postAssistantMessage(sid, "That worked this time. Your drafts are in the Drafts tab."),
      ),
  },
  {
    id: "failed-generic",
    label: "Failed card, unknown action",
    icon: "ap-icon-warning",
    hint: "The backend's bare unexpected error: the title alone, then Retry",
    run: (sid) =>
      reportDraftFailure(
        sid,
        new Error("Sample failure"),
        () => postAssistantMessage(sid, "That worked this time."),
        "chat-gallery",
        GENERIC_FAILURE,
      ),
  },
  {
    id: "echo",
    label: "Selection echo",
    icon: "ap-icon-check",
    hint: "What you picked, as a card",
    run: (sid) =>
      postSelectionEcho(sid, { icon: "ap-icon-file--pdf", title: "Q2 strategy offsite notes", meta: "PDF source" }),
  },
  {
    id: "profiles",
    label: "Profiles echo",
    icon: "ap-icon-multiple-users",
    hint: "The accounts you picked",
    when: () => (getConnectedProfiles().length ? null : "Needs a connected account"),
    run: (sid) => postUserProfilesTurn(sid, getConnectedProfiles().slice(0, 2)),
  },
  {
    id: "top-post",
    label: "Top post echo",
    icon: "ap-icon-feature-analytics",
    hint: "A top post you chose to build on",
    when: () => (getTopPosts().length ? null : "No top post to show"),
    run: (sid) => {
      const { id, ...post } = getTopPosts()[0];
      postTopPostPickTurn(sid, post);
    },
  },
  {
    id: "connect",
    label: "Connect prompt",
    icon: "ap-icon-link",
    hint: "“Connect Notion first” on a pasted link",
    run: (sid) => {
      const url = "https://www.notion.so/acme/q3-roadmap";
      const svc = detectUrlService(url);
      postConnectPrompt(sid, {
        connectorId: svc.connectorId,
        connectorName: svc.name,
        logo: svc.logo,
        url,
        noun: svc.noun || "document",
      });
    },
  },

  {
    id: "quickpicker",
    label: "Quickpicker",
    icon: "ap-icon-numbered-list",
    hint: "An inline question with options",
    run: (sid) => {
      inlineQuestion.ask(sid, {
        title: "Which tone should I use?",
        subtitle: "Pick one.",
        stepLabel: "Tone",
        items: [
          { value: "Friendly", label: "Friendly" },
          { value: "Expert", label: "Expert" },
          { value: "Playful", label: "Playful" },
        ],
        customPlaceholder: "Or describe your own…",
        onPick: (v) => postUserTurn(sid, v),
        onCustom: (v) => v.trim() && postUserTurn(sid, v.trim()),
        onSkip: () => {},
        skipLabel: "Not now",
      });
    },
  },
];

const needsDrafts = (sid) => (getPosts(sid).some((p) => p.status !== "scheduled") ? null : "Needs drafts in this chat");
const needsIdeas = (sid) => (getIdeas(sid).length ? null : "Needs ideas in this chat");
const flagOff = (id) => (isFlagOn(id) ? null : `Needs the ${id} flag`);

// Typed asks — sent through the composer, so the real routing answers them.
const PROMPTS = [
  {
    id: "p-batch",
    label: "Draft a batch",
    prompt: "Draft 4 posts for LinkedIn and X",
    hint: "Reply + drafts in the panel",
    when: needsIdeas,
  },
  {
    id: "p-launch",
    label: "Plan a launch",
    prompt: "Plan a 5-day launch sequence",
    hint: "A 5-day drumbeat of drafts",
    when: needsIdeas,
  },
  {
    id: "p-compare",
    label: "Compare ideas",
    prompt: "Compare the top two ideas",
    hint: "Reply naming two ideas",
    when: needsIdeas,
  },
  {
    id: "p-strongest",
    label: "Strongest idea",
    prompt: "Which idea is the strongest?",
    hint: "Reply with one pick",
    when: needsIdeas,
  },
  {
    id: "p-source",
    label: "Ask what to add",
    prompt: "What source should I add next?",
    hint: "Reply about sources",
    when: needsIdeas,
  },
  {
    id: "p-schedule-all",
    label: "Schedule all drafts",
    prompt: "Schedule all the drafts",
    hint: "The schedule plan card",
    when: needsDrafts,
  },
  {
    id: "p-schedule-some",
    label: "Schedule some drafts",
    prompt: "Schedule some drafts",
    hint: "Which drafts? Quickpicker",
    when: needsDrafts,
  },
  {
    id: "p-delete",
    label: "Delete drafts",
    prompt: "Delete the drafts",
    hint: "The delete confirm",
    when: needsDrafts,
  },
  {
    id: "p-image",
    label: "Image for a draft",
    prompt: "Make an image for a draft",
    hint: "Which draft, then the image flow",
    when: needsDrafts,
  },
  {
    id: "p-regenerate",
    label: "Regenerate drafts",
    prompt: "Regenerate the drafts",
    hint: "Which drafts? New ones join the others",
    when: needsDrafts,
  },
  {
    id: "p-first-comment",
    label: "First comment",
    prompt: "Add a first comment to the first draft",
    hint: "The comment under the post",
    when: needsDrafts,
  },
  {
    id: "p-review",
    label: "Send for review",
    prompt: "Send these drafts to Julie for review",
    hint: "The review plan, then Send or Adjust",
    when: needsDrafts,
  },
  {
    id: "p-post-plan",
    label: "Post plan",
    prompt: "Write a post about our new pricing, no hashtags",
    hint: "Only in a chat with no source",
    // genWithoutAccounts answers this ask in the conversation: no plan to show.
    when: (sid) =>
      isFlagOn("genWithoutAccounts")
        ? "Turn the genWithoutAccounts flag off"
        : getSources(sid).length
          ? "Only in a chat with no source"
          : null,
  },
];

// Asks that rewrite a draft. Each one shows what changed:
// the card in the chat and the green status card on the draft.
const EDITS = [
  {
    id: "e-shorter",
    label: "Make it shorter",
    prompt: "Make post 1 shorter",
    hint: "Most words change: the card opens on Side by side",
  },
  {
    id: "e-warmer",
    label: "Make it warmer",
    prompt: "Make post 1 warmer",
    hint: "One sentence changes: the card opens on Changes",
  },
  {
    id: "e-emoji",
    label: "Add emojis",
    prompt: "Add emojis to post 1",
    hint: "A few words added, marked on the draft",
  },
  {
    id: "e-punchier",
    label: "Punchier hook",
    prompt: "Make the hook of post 1 punchier",
    hint: "The opening line rewritten",
  },
  { id: "e-cta", label: "Add a CTA", prompt: "Add a CTA to post 1", hint: "A call to action added or replaced" },
  {
    id: "e-all-shorter",
    label: "Make all drafts shorter",
    prompt: "Make all my drafts shorter",
    hint: "One card, a row per draft",
  },
  {
    id: "e-translate",
    label: "Translate into French",
    prompt: "Translate post 1 into French",
    hint: "Side by side, the two languages",
  },
  {
    id: "e-translate-all",
    label: "Translate all into French",
    prompt: "Translate all my drafts into French",
    hint: "The grouped card, each row side by side",
  },
].map((p) => ({ ...p, when: needsDrafts }));

// Mentions in drafts (flag draftMentions, mention-flow.js): each case the flow
// answers differently. The account directory is src/mocks/mentions.js.
const MENTIONS = [
  {
    id: "m-one",
    label: "Mention someone",
    prompt: "Mention Notion in post 1",
    hint: "A search opens on the name; you tick the account",
  },
  {
    id: "m-several",
    label: "Mention several people",
    prompt: "Mention Notion, Figma and Jordan Lee in post 1",
    hint: "One search, each name's match already ticked",
  },
  {
    id: "m-all",
    label: "Mention in every draft",
    prompt: "Mention Notion in all my drafts",
    hint: "One search per network; Instagram asks for the username",
  },
  {
    id: "m-remove",
    label: "Remove a mention",
    prompt: "Remove the mention of Notion",
    hint: "Back to the plain name",
  },
].map((p) => ({ ...p, when: (sid) => flagOff("draftMentions") || needsDrafts(sid) }));

// Drafts for a network with no account (flag genWithoutAccounts): the ask that
// names its networks, the one that names none, then the account asked at Schedule.
const noAccountOn = (nets) =>
  nets.every(profileForNetwork) ? "Untick a network in Settings › Connected networks" : null;
const NO_ACCOUNT = [
  {
    id: "na-named",
    label: "Posts for named networks",
    prompt: "Write LinkedIn and Instagram posts about our new pricing",
    hint: "I ask for a fact in words, then write for the networks you name",
    nets: ["linkedin", "instagram"],
    when: (sid) => (getSources(sid).length ? "Only in a chat with no source" : null),
  },
  {
    id: "na-pick",
    label: "Posts, no network named",
    prompt: "Write a post about our roadmap",
    hint: "I ask which networks in words, no plan and no picker",
    when: (sid) => (getSources(sid).length ? "Only in a chat with no source" : null),
  },
  {
    id: "na-schedule",
    label: "Schedule a draft with no account",
    prompt: "Schedule all the drafts",
    hint: "I ask for the account first, one network at a time",
    when: needsDrafts,
  },
].map((p) => ({
  ...p,
  when: (sid) => flagOff("genWithoutAccounts") || noAccountOn(p.nets || Object.keys(NETWORKS)) || p.when(sid),
}));

const asPrompt = (p) => ({ ...p, icon: "ap-icon-single-chat-bubble", run: (sid, session, send) => send(p.prompt) });

const FLOWS = [
  {
    id: "f-draft-idea",
    label: "Draft from an idea",
    icon: "ap-icon-pen",
    hint: "Angle, network and count questions",
    when: needsIdeas,
    run: (sid) => startIdeaDraft(sid, getIdeas(sid)[0].id),
  },
  {
    id: "f-top-posts",
    label: "Pick top posts",
    icon: "ap-icon-feature-analytics",
    hint: "The top posts widget",
    run: (sid) => startTopPostsInline(sid),
  },
  {
    id: "f-topics",
    label: "Pick from the Topic Feed",
    icon: "ap-icon-feature-listening",
    hint: "The topics widget",
    run: (sid, session) => startTopicPickerInline(sid, session),
  },
  {
    id: "f-connector",
    label: "Ask a connector",
    icon: "ap-icon-stack",
    hint: "A live source attached to the composer",
    when: () => flagOff("connectors") || (getConnectedConnectors().length ? null : "Needs a connected connector"),
    run: (sid) => askConnector(sid, getConnectedConnectors()[0].id),
  },
  {
    id: "f-video",
    label: "Source intake question",
    icon: "ap-icon-file--video",
    hint: "“What should I do with it?” — asked for every source that lands",
    when: (sid) => (videoOf(sid) ? null : "Needs a video source"),
    run: (sid) => askSourceUse(sid, [videoOf(sid).id]),
  },
  {
    id: "f-connect-account",
    label: "Connect an account",
    icon: "ap-icon-user--plus",
    hint: "Asked before a draft when none is connected",
    when: () => (getConnectedProfiles().length ? "Only with no account connected" : null),
    run: (sid) =>
      requireConnectedProfiles(sid, { onReady: () => postAssistantMessage(sid, "Connected. Back to the draft.") }),
  },
];

// A voice per network: the chat's Playbook and its networks that can have one
// (two connected accounts or more, voice-parts.js voiceNetworks).
const ctxOf = (sid) => getContextById(sessionPlaybookId(sid));
const voiceNets = (sid) => (ctxOf(sid) ? voiceNetworks(ctxOf(sid)) : []);
const needsVoiceNets = (sid) => (voiceNets(sid).length ? null : "Needs a Playbook with 2+ connected networks");
// A network never answered: no voice of its own, the default voice not chosen.
const unsetNet = (sid) =>
  voiceNets(sid).find((n) => {
    const v = networkVoice(ctxOf(sid), n);
    return v.state === "default" && !v.chosen;
  });

const VOICE = [
  {
    id: "v-ask",
    label: "Voice step before a draft",
    icon: "ap-icon-quote",
    hint: "The blocking step for a network never set: learn, adapt, document, write, or the default voice",
    when: (sid) => needsVoiceNets(sid) || (unsetNet(sid) ? null : "Every network is set. Admin › Reset network voices"),
    run: (sid) =>
      requireNetworkVoices(sid, [unsetNet(sid)], () => postAssistantMessage(sid, "Voices set. Back to the drafts.")),
  },
  {
    id: "v-give",
    label: "Give a network its own voice",
    icon: "ap-icon-quote",
    hint: "« Give X its own voice » from a draft: the same step, no default-voice answer",
    when: needsVoiceNets,
    run: (sid) => giveNetworkVoice(sid, ctxOf(sid).id, voiceNets(sid)[0]),
  },
  {
    id: "v-learned",
    label: "Voice change, in the chat",
    icon: "ap-icon-sparkles",
    hint: "What I learned for a network, shown before it's saved: Add to Voice profile or Edit",
    when: needsVoiceNets,
    run: (sid) => {
      const ctx = ctxOf(sid);
      const net = voiceNets(sid)[0];
      postVoiceTurn(sid, "voice-learned", { contextId: ctx.id, network: net, voice: adaptNetworkVoice(ctx, net) });
    },
  },
  {
    id: "v-feedback",
    label: "Feedback updates the voice",
    icon: "ap-icon-thumb-down",
    hint: "A thumbs down « Wrong tone » on a draft: the rule it would add to that network's voice",
    when: needsVoiceNets,
    run: (sid) => offerVoiceUpdate(ctxOf(sid).id, voiceNets(sid)[0], { reasons: ["wrong-tone"] }),
  },
];

const GROUPS = [
  { title: "Components", items: COMPONENTS },
  { title: "Typed asks", items: PROMPTS.map(asPrompt) },
  { title: "Edit a draft", items: EDITS.map((p) => ({ ...asPrompt(p), icon: "ap-icon-pen" })) },
  { title: "Mention someone", items: MENTIONS.map((p) => ({ ...asPrompt(p), icon: "ap-icon-at" })) },
  { title: "Without an account", items: NO_ACCOUNT.map((p) => ({ ...asPrompt(p), icon: "ap-icon-user" })) },
  { title: "Flows", items: FLOWS },
  { title: "Voice", items: VOICE },
];
const ALL = GROUPS.flatMap((g) => g.items);

// The chat the catalogue plays in: session.js registers it when it binds a
// chat (with `send`, which submits a prompt through the composer). It is live
// only while that chat is on screen.
let host = null;
export function setChatGalleryHost(h) {
  host = h;
}
const liveHost = () => (host && window.location.hash.split("?")[0] === `#/session/${host.session.id}` ? host : null);

// A section of the Admin panel (⇧D, components/admin-panel.js). It used to be
// « Admin: preview in chat », a link under the composer. Built on open, so each
// entry's availability reads the chat as it is at that moment.
export function renderChatGalleryPanel() {
  const h = liveHost();
  const body = h
    ? `
      <div class="ap-select-search chat-gallery__search">
        <i class="ap-icon-search ap-select-search-icon" aria-hidden="true"></i>
        <input type="search" class="ap-select-search-input" placeholder="Search elements and triggers…" aria-label="Search elements and triggers" data-chat-gallery-search-input />
      </div>
      <div class="chat-gallery__list">
        ${GROUPS.map(
          (g, i) =>
            `<div data-chat-gallery-section>${i ? `<div class="ap-action-dropdown-divider" role="separator"></div>` : ""}<div class="chat-gallery__group">${g.title}</div>${g.items.map((it) => renderItem(it, h.session, g.title)).join("")}</div>`,
        ).join("")}
        <p class="chat-gallery__empty" data-chat-gallery-empty hidden>No match. Try another word.</p>
      </div>`
    : `<span class="admin-menu__opt-hint">Open a chat to play its elements and triggers in it.</span>`;
  return `
    <div class="admin-menu__section chat-gallery">${body}</div>`;
}

// `group`: its title, so searching a group's name finds all its entries.
function renderItem(item, session, group = "") {
  const reason = item.when?.(session.id, session) || null;
  const search = escapeHtml(fold(`${group} ${item.label} ${item.hint} ${item.prompt || ""}`));
  return `
    <button type="button" class="ap-action-dropdown-item has-description" data-chat-gallery-item="${item.id}" data-chat-gallery-search="${search}" ${reason ? "disabled" : ""}>
      <i class="${item.icon}" aria-hidden="true"></i>
      <div class="ap-action-dropdown-item-text">
        <div class="ap-action-dropdown-item-label-container">
          <span class="ap-action-dropdown-item-label">${escapeHtml(item.label)}</span>
        </div>
        <span class="ap-action-dropdown-item-description">${escapeHtml(reason || item.hint)}</span>
      </div>
    </button>
  `;
}

// Plays one entry in the chat on screen.
export function runChatGalleryItem(id) {
  const h = liveHost();
  if (h) ALL.find((i) => i.id === id)?.run(h.session.id, h.session, h.send);
}

export function filterChatGallery(menu, query) {
  const q = fold(query.trim());
  let shown = 0;
  menu.querySelectorAll("[data-chat-gallery-section]").forEach((section) => {
    let inSection = 0;
    section.querySelectorAll("[data-chat-gallery-item]").forEach((item) => {
      item.hidden = !!q && !item.dataset.chatGallerySearch.includes(q);
      if (!item.hidden) inSection++;
    });
    section.hidden = !inSection;
    // Filtered, the groups stack without their dividers.
    const divider = section.querySelector(".ap-action-dropdown-divider");
    if (divider) divider.hidden = !!q;
    shown += inSection;
  });
  menu.querySelector("[data-chat-gallery-empty]").hidden = shown > 0;
}
