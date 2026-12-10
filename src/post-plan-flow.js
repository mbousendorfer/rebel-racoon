// post-plan-flow — writing a post when the chat has no source (prod
// `content-studio-convo`: update_post_brief → confirm_post_brief → drafts).
//
// "Write a post about our new pricing" in a chat with nothing in it used to hit
// "I don't have any sources in this chat yet". Now I plan it with you instead:
//   1. who it's for (Playbook audiences, or your words)
//   2. one fact to build it on (or none — then I say I'll stay general)
//   3. the post plan card: what I'll assume, what I won't invent, what you
//      asked me to leave out — and "Write drafts from this plan?"
//   4. the accounts (requireConnectedProfiles first), then the drafts.
// The plan lives in post-plan-store (one chat, possibly several plans); the
// composer's status slot shows the active one and its stage.

import {
  postAssistantMessage,
  postUserTurn,
  postUserProfilesTurn,
  postPostPlan,
  startPending,
  finishPending,
  postActivity,
  postDraftResult,
  GENERATION_TOOLS,
} from "./assistant.js?v=3202";
import * as inlineQuestion from "./inline-question.js?v=3202";
import { addPostDraft } from "./posts-store.js?v=3202";
import { getSessionById } from "./sessions-store.js?v=3202";
import { getContextById } from "./contexts-store.js?v=3202";
import { playbookForNewWork } from "./active-playbook.js?v=3202";
import { draftDestinations, buildConnectedProfileItems, networksNamedIn } from "./social-profiles.js?v=3202";
import { isFlagOn } from "./feature-flags.js?v=3202";
import { requireConnectedProfiles } from "./connect-profiles-flow.js?v=3202";
import { requireNetworkVoices } from "./network-voice-flow.js?v=3202";
import { createPlan, updatePlan, getPlans } from "./post-plan-store.js?v=3202";

// "write / draft / create a post about X" — the ask this flow answers. The
// topic is everything after "about".
const PLAN_ASK = /\b(?:write|draft|create|make)\b[^.?!]*?\b(?:post|posts|draft|drafts)\b[^.?!]*?\b(?:about|on)\s+(.+)/i;

// What you asked me to leave out, read off the ask ("no hashtags", "without
// emoji", "skip the link").
const LEAVE_OUT = [
  ["Hashtags", /\b(no|without|skip|drop)\b[^.]*\bhashtags?\b/i],
  ["Emoji", /\b(no|without|skip|drop)\b[^.]*\bemojis?\b/i],
  ["A link", /\b(no|without|skip|drop)\b[^.]*\blinks?\b/i],
  ["A call to action", /\b(no|without|skip|drop)\b[^.]*\b(cta|call to action)\b/i],
];

// genWithoutAccounts: "a post on Instagram about pricing" names its network
// before the topic, so "on <network>" isn't where the topic starts.
const PLAN_ASK_NETWORKS =
  /\b(?:write|draft|create|make)\b[^.?!]*?\b(?:post|posts|draft|drafts)\b[^.?!]*?\b(?:about|on(?!\s+(?:linkedin|instagram|facebook|tiktok|youtube|twitter|x)\b))\s+(.+)/i;

// { topic, head }: `head` is the ask up to its topic, where the networks to
// write for are named ("a post about Instagram growth" names none).
function matchPlanAsk(text) {
  const str = String(text || "");
  const m = str.match(isFlagOn("genWithoutAccounts") ? PLAN_ASK_NETWORKS : PLAN_ASK);
  if (!m) return null;
  const topic = m[1]
    .replace(/\b(no|without|skip|drop)\b.*$/i, "")
    .replace(/[,;:.!?\s]+$/, "")
    .trim();
  return topic ? { topic, head: str.slice(0, m.index + m[0].length - m[1].length) } : null;
}

// The networks a new-post ask names, [] when it isn't one, names none, or
// points at a draft that exists ("make the LinkedIn post about pricing shorter").
export function planAskNetworks(text) {
  const head = matchPlanAsk(text)?.head || "";
  return /\b(the|it|them|these|this|that)\b/i.test(head) ? [] : networksNamedIn(head);
}

function playbookFor(sessionId) {
  const session = getSessionById(sessionId);
  return session?.contextId ? getContextById(session.contextId) : playbookForNewWork();
}

// Entry point — the session's router calls it with the typed ask.
export function startPostPlan(sessionId, text) {
  const topic = matchPlanAsk(text)?.topic;
  if (!topic) return false;
  const leftOut = LEAVE_OUT.filter(([, re]) => re.test(text)).map(([label]) => label);
  postUserTurn(sessionId, text);
  const networks = isFlagOn("genWithoutAccounts") ? planAskNetworks(text) : [];
  const plan = createPlan(sessionId, { topic, leftOut, networks });
  postAssistantMessage(sessionId, `I'll plan this post about ${topic}. Two questions first, so I write from facts.`);
  askAudience(sessionId, plan.id);
  return true;
}

function askAudience(sessionId, planId) {
  const ctx = playbookFor(sessionId);
  const audiences = (Array.isArray(ctx?.audience) ? ctx.audience : ctx?.audience ? [ctx.audience] : [])
    .map((a) => (typeof a === "string" ? a : a?.label || a?.name || ""))
    .filter(Boolean)
    .slice(0, 4);
  const items = (audiences.length ? audiences : ["Customers", "Prospects", "People in your industry"]).map((label) => ({
    value: label,
    label,
  }));
  const answer = (audience) => {
    const a = String(audience || "").trim();
    if (!a) return;
    postUserTurn(sessionId, a);
    updatePlan(sessionId, planId, { audience: a });
    askFact(sessionId, planId);
  };
  inlineQuestion.ask(sessionId, {
    title: "Who is it for?",
    stepLabel: "Post plan · Audience",
    items,
    customPlaceholder: "Or say who, in your words",
    onPick: answer,
    onCustom: answer,
    skipLabel: "Skip",
    // A Skip is procedural — not echoed (copy-principles §8.3).
    onSkip: () => askFact(sessionId, planId),
  });
}

function askFact(sessionId, planId) {
  inlineQuestion.ask(sessionId, {
    title: "What's one fact I should build it on?",
    subtitle: "A number, a date, a name, a price: anything real.",
    stepLabel: "Post plan · Fact",
    items: [],
    customPlaceholder: "e.g. Plans start at $29 a month from Monday",
    onCustom: (text) => {
      const fact = String(text || "").trim();
      if (!fact) return;
      postUserTurn(sessionId, fact);
      const plan = getPlans(sessionId).find((p) => p.id === planId);
      updatePlan(sessionId, planId, { facts: [...(plan?.facts || []), fact] });
      showPlan(sessionId, planId);
    },
    skipLabel: "I don't have one",
    onBack: () => askAudience(sessionId, planId),
    onSkip: () => {
      postUserTurn(sessionId, "I don't have one");
      showPlan(sessionId, planId);
    },
  });
}

// The recap card, then the go. What I assume is always said; what's missing is
// what I won't make up.
function showPlan(sessionId, planId) {
  const plan = getPlans(sessionId).find((p) => p.id === planId);
  if (!plan) return;
  const ctx = playbookFor(sessionId);
  const assumptions = [
    plan.audience ? `It's for ${plan.audience}` : "It's for your Playbook's main audience",
    `It sounds like ${ctx?.name || "your Playbook"}`,
    "Each network gets its usual length",
  ];
  const missing = [];
  if (!plan.facts.length) missing.push("A concrete fact or number: I'll keep it general instead");
  missing.push("A date or a link: I'll leave a placeholder");
  updatePlan(sessionId, planId, {
    assumptions,
    missing,
    generic: plan.facts.length === 0,
    stage: "ready",
  });
  postActivity(sessionId, ["update_post_brief"]);
  const cardId = postPostPlan(sessionId, { planId });
  inlineQuestion.ask(sessionId, {
    onCard: cardId,
    title: "Write drafts from this plan?",
    subtitle: `${plan.perProfile} draft${plan.perProfile === 1 ? "" : "s"} per ${isFlagOn("genWithoutAccounts") ? "network" : "account"}.`,
    stepLabel: "Post plan",
    items: [],
    actions: [
      { value: "adjust", label: "Adjust plan", stroked: true },
      { value: "write", label: "Write drafts", primary: true, icon: "ap-icon-sparkles" },
    ],
    skipLabel: "Not now",
    onPick: (value) => {
      if (value === "adjust") {
        updatePlan(sessionId, planId, { stage: "planning" });
        askAudience(sessionId, planId);
        return;
      }
      // genWithoutAccounts: I write for the network, account or not.
      if (isFlagOn("genWithoutAccounts")) return askAccounts(sessionId, planId);
      requireConnectedProfiles(sessionId, {
        stepLabel: "Account",
        onReady: () => askAccounts(sessionId, planId),
      });
    },
    onSkip: () => postAssistantMessage(sessionId, "Okay, the plan stays here. Say the word when you want the drafts."),
  });
}

function askAccounts(sessionId, planId) {
  // The networks the ask named are the answer: nothing to pick.
  const named = getPlans(sessionId).find((p) => p.id === planId)?.networks || [];
  if (named.length) {
    const picked = draftDestinations(named);
    return requireNetworkVoices(
      sessionId,
      picked.map((a) => a.platform),
      () => writeFromPlan(sessionId, planId, picked),
    );
  }
  const connected = draftDestinations();
  if (connected.length === 1) return writeFromPlan(sessionId, planId, connected);
  inlineQuestion.ask(sessionId, {
    // Nothing connected (genWithoutAccounts): the rows are networks.
    title: connected.some((a) => !a.noAccount)
      ? "Which accounts should I write for?"
      : "Which networks should I write for?",
    stepLabel: "Accounts",
    multi: true,
    items: buildConnectedProfileItems({ requirePosts: false, profiles: connected }),
    submitLabel: "Write drafts",
    onPick: (ids) => {
      const picked = connected.filter((a) => [].concat(ids).includes(a.id));
      if (!picked.length) return;
      postUserProfilesTurn(sessionId, picked);
      requireNetworkVoices(
        sessionId,
        picked.map((a) => a.platform),
        () => writeFromPlan(sessionId, planId, picked),
      );
    },
    onSkip: () => {},
  });
}

function writeFromPlan(sessionId, planId, accounts) {
  const plan = getPlans(sessionId).find((p) => p.id === planId);
  if (!plan) return;
  updatePlan(sessionId, planId, { stage: "writing" });
  const total = accounts.length * plan.perProfile;
  const pendingId = startPending(sessionId, `Writing ${total} draft${total === 1 ? "" : "s"}…`, GENERATION_TOOLS);
  setTimeout(() => {
    finishPending(sessionId, pendingId);
    const fact = plan.facts[0];
    const openers = [
      `${capitalize(plan.topic)} — here's what changes for you.`,
      `We've been working on ${plan.topic}. Here's the short version.`,
      `Three things to know about ${plan.topic}.`,
    ];
    const drafts = [];
    accounts.forEach((account) => {
      for (let i = 0; i < plan.perProfile; i += 1) {
        const d = addPostDraft(sessionId, {
          network: account.platform,
          text: [openers[(drafts.length + i) % openers.length], fact || "More on what it means for you, soon."],
          hashtags: [],
        });
        d.generationContext = {
          kind: "idea",
          headline: { icon: "ap-icon-file--text", text: `Post plan · ${plan.topic}` },
          source: {
            icon: "ap-icon-file--text",
            label: "Post plan",
            detail:
              [plan.audience && `For ${plan.audience}`, fact && `Built on: ${fact}`].filter(Boolean).join(" · ") ||
              "No fact given, kept general",
          },
        };
        drafts.push(d);
      }
    });
    updatePlan(sessionId, planId, { stage: "written" });
    postDraftResult(sessionId, { ideaTitle: plan.topic, drafts });
  }, 6000);
}

function capitalize(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}
