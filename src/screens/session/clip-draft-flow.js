// ── Draft from clips — quick picker (ratio → subtitles → accounts) ──
//
// Triggered by a clip-card "Draft" button (a single clip) or the Clips-panel
// footer CTA (several selected clips). Each step is the inline-question picker
// and every pick is echoed as a user turn. The flow asks once for an export
// ratio, then a subtitle style, then the target account(s), and finally
// generates one post draft per (clip × account) — each carrying the chosen
// ratio + subtitle style + a back-reference to its source clip — then posts a
// "N drafts to review" result card.
//
// `entries` is [{ clip, sourceName, sourceId }] — one per selected clip.
//
// Lives in its own module rather than in the 5.5k-line session screen so the
// right panel (the only external caller) imports just this flow instead of the
// whole screen.

import { FORMATS, clipFormatItems } from "../../clip-formats.js?v=3223";
import { CLIP_SUBTITLE_ITEMS, CLIP_SUBTITLE_LABEL } from "../../clip-subtitles.js?v=3223";
import {
  draftDestinations,
  buildConnectedProfileItems,
  PROFILE_SEARCH_THRESHOLD,
} from "../../social-profiles.js?v=3223";
import { requireConnectedProfiles } from "../../connect-profiles-flow.js?v=3223";
import { requireNetworkVoices } from "../../network-voice-flow.js?v=3223";
import {
  postUserTurn,
  postUserProfilesTurn,
  postSelectionEcho,
  postDraftResult,
  postSeriesOffer,
  setGreeting,
  startPending,
  finishPending,
  GENERATION_TOOLS,
} from "../../assistant.js?v=3223";
import * as inlineQuestion from "../../inline-question.js?v=3223";
import { addPostDraft } from "../../posts-store.js?v=3223";
import { isFlagOn } from "../../feature-flags.js?v=3223";

// The generationContext a clip-derived draft carries — the "why this draft
// exists" header shown on the post card.
function clipContext(clip, sourceName) {
  return {
    kind: "clip",
    headline: { icon: "ap-icon-video", text: `Clip · ${clip.title}` },
    source: {
      icon: "ap-icon-file--video",
      label: sourceName || "Video source",
      detail: clip.summary || "",
    },
  };
}

export function startClipDraftFlow(sessionId, entries) {
  const list = Array.isArray(entries) ? entries : entries ? [entries] : [];
  if (!list.length) return;
  // Echo the picked clip(s) as a selection card before the format question.
  const first = list[0];
  postSelectionEcho(sessionId, {
    icon: "ap-icon-file--video",
    title: list.length === 1 ? first.clip?.title || "Clip" : `${list.length} clips`,
    meta: first.sourceName ? `Clip · ${first.sourceName}` : "Video clip",
  });
  askClipFormat(sessionId, list);
}

// From the Clips space's Write posts: the clips come with their format and
// subtitles, chosen in the space, so the flow asks only for the accounts.
export function startClipDraftFromSpace(sessionId, { entries, format, style }) {
  if (!entries?.length) return;
  const n = entries.length;
  setGreeting(
    sessionId,
    `Hi. ${n === 1 ? "Your clip from" : `Your ${n} clips from`} "${entries[0].sourceName.replace(/\.[a-z0-9]+$/i, "")}" ${n === 1 ? "is" : "are"} here, in the look you set in Clips. Pick the accounts and I'll write the drafts.`,
  );
  postSelectionEcho(sessionId, {
    icon: "ap-icon-file--video",
    title: entries.length === 1 ? entries[0].clip.title : `${entries.length} clips`,
    meta: `${entries.length === 1 ? "Clip" : "Clips"} · ${entries[0].sourceName}`,
  });
  askClipAccounts(sessionId, entries, format, style);
}

// Step 1 — which aspect ratio? All export formats are offered as visual
// proportion tiles (the target accounts aren't picked yet, so we don't filter
// by network). Items come from clip-formats.clipFormatItems().
function askClipFormat(sessionId, entries) {
  inlineQuestion.ask(sessionId, {
    // A step of the clip run the user started: it keeps the composer's place (chatSuggestions).
    blocking: true,
    title: "Which format should the clips use?",
    stepLabel: "Format",
    skipLabel: "Cancel",
    variant: "cards",
    items: clipFormatItems(),
    onPick: (formatId) => {
      const fmt = FORMATS[formatId];
      postUserTurn(sessionId, fmt ? `${fmt.tag} · ${fmt.label}` : formatId);
      askClipSubtitle(sessionId, entries, formatId);
    },
    onSkip: () => {},
  });
}

// Step 2 — which subtitle style? (AI-generated, burned into the video.) Shown
// as a 2-column card grid, each card CSS-rendering the style on a "MAKE IT POP"
// mock; the pick echoes back as a selection card.
function askClipSubtitle(sessionId, entries, format) {
  inlineQuestion.ask(sessionId, {
    // A step of the clip run the user started: it keeps the composer's place (chatSuggestions).
    blocking: true,
    title: "Which subtitle style should I use?",
    subtitle: "I'll write the subtitles and add them to the video.",
    stepLabel: "Subtitles",
    variant: "cards",
    // Fixed 3×3 grid — "No subtitles" is the first card (see CLIP_SUBTITLE_ITEMS).
    cardCols: 3,
    items: CLIP_SUBTITLE_ITEMS,
    onPick: (style) => {
      postSelectionEcho(sessionId, {
        icon: "ap-icon-closed-captions",
        title: CLIP_SUBTITLE_LABEL[style] || style,
        meta: style === "none" ? "No subtitles" : "Subtitle style",
      });
      askClipAccounts(sessionId, entries, format, style);
    },
    onBack: () => askClipFormat(sessionId, entries),
  });
}

// Step 3 — which account(s)? Multi-select, the clips' own networks preselected.
function askClipAccounts(sessionId, entries, format, style) {
  // Nothing connected (skipConnectProfiles) → ask for the connection in this
  // step's own slot, keeping Back pointing at the subtitle step, then re-enter.
  // (genWithoutAccounts: never empty, a network with no account is a row.)
  if (draftDestinations().length === 0) {
    requireConnectedProfiles(sessionId, {
      stepLabel: "Accounts",
      onBack: () => askClipSubtitle(sessionId, entries, format),
      onReady: () => askClipAccounts(sessionId, entries, format, style),
    });
    return;
  }
  const connected = draftDestinations();
  const clipNets = new Set(entries.map((e) => e.clip.network));
  const preset = connected.filter((a) => clipNets.has(a.platform)).map((a) => a.id);
  // Destination picker (not an analysis step) — every connected account is a
  // valid target, so don't gate on post history.
  const clipProfileItems = buildConnectedProfileItems({ requirePosts: false, profiles: connected });
  inlineQuestion.ask(sessionId, {
    // A step of the clip run the user started: it keeps the composer's place (chatSuggestions).
    blocking: true,
    // Nothing connected (genWithoutAccounts): the rows are networks.
    title: connected.some((a) => !a.noAccount)
      ? "Which accounts should I draft for?"
      : "Which networks should I draft for?",
    subtitle: "Pick one or more.",
    stepLabel: "Accounts",
    skipLabel: "Cancel",
    multi: true,
    defaultSelected: preset,
    submitLabel: "Write drafts",
    // A long list of destinations gets a live search box to narrow it down.
    searchable: clipProfileItems.length > PROFILE_SEARCH_THRESHOLD,
    searchPlaceholder: "Search accounts by name, handle, or network…",
    items: clipProfileItems,
    onPick: (ids) => {
      const accounts = (Array.isArray(ids) ? ids : [ids])
        .map((id) => connected.find((a) => a.id === id))
        .filter(Boolean);
      if (accounts.length === 0) return;
      // Echo the picked profiles via the canonical renderProfileTag — pass
      // the raw socialAccounts entries straight through.
      postUserProfilesTurn(sessionId, accounts);
      requireNetworkVoices(
        sessionId,
        accounts.map((a) => a.platform),
        () => generateClipDrafts(sessionId, entries, accounts, format, style),
      );
    },
    onBack: () => askClipSubtitle(sessionId, entries, format),
    onSkip: () => {},
  });
}

// Generate one post draft per (clip × account), then post the result card.
// Each draft's clipRef carries sourceId + clipId so the post can later open
// the source clip in the Clips space's editor.
function generateClipDrafts(sessionId, entries, accounts, format, style) {
  const pendingId = startPending(sessionId, "Generating post drafts…", GENERATION_TOOLS);
  setTimeout(() => {
    finishPending(sessionId, pendingId);
    const drafts = [];
    entries.forEach((entry, i) => {
      const { clip, sourceName, sourceId } = entry;
      // A clip from the Clips space brings its own look; the chat's asked one otherwise.
      const look = { format: entry.format || format, style: entry.style || style };
      for (const a of accounts) {
        const d = addPostDraft(sessionId, {
          network: a.platform,
          text: [clip.title, clip.summary].filter(Boolean),
          hashtags: (clip.tags || []).map((t) => `#${t}`),
          // index / total: its place in the batch, what a series is planned on.
          clipRef: {
            start: clip.start,
            end: clip.end,
            sourceName,
            hue: clip.hue,
            sourceId,
            clipId: clip.id,
            videoUrl: clip.videoUrl,
            index: i,
            total: entries.length,
          },
          format: look.format,
          subtitleStyle: look.style === "none" ? null : look.style,
        });
        d.generationContext = clipContext(clip, sourceName);
        drafts.push(d);
      }
    });
    const title = entries.length === 1 ? entries[0].clip.title : `${entries.length} clips`;
    postDraftResult(sessionId, { ideaTitle: title, drafts });
    if (isFlagOn("clipFreeExplo") && entries.length > 1)
      postSeriesOffer(sessionId, { draftIds: drafts.map((d) => d.id) });
  }, 1600);
}
