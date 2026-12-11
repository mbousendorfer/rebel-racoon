// APub (flag aPub) — the five publishing agents and their actions. CONFIG, like
// topics-catalog.js: it ships in every user mode, a first-time user included.
// Agents are global (like the Inbox's), not one per Playbook.
//
// An action: the agent it belongs to, its risk (low · medium · high, read by the
// presets), its default level (suggest · draft · act), `needsYou` when it lands
// in Needs you rather than in Up next's lanes, `locked` + `lockReason` for an
// « Always you » action, and one sentence per level, in the agent's first person.

export const AGENTS = Object.freeze([
  {
    id: "planner",
    name: "Planner",
    icon: "ap-icon-calendar",
    does: "Builds the week's plan for the empty days.",
    reads:
      "The calendar's empty days, the Topics to review that no other card cites, your notes, Library and each Playbook's cadence.",
  },
  {
    id: "trends",
    name: "Trends",
    icon: "ap-icon-data-increase",
    does: "Turns trending Topics into posts on a slot.",
    reads: "The Trending Topics of each Playbook's Topic Feed.",
  },
  {
    // Placeholder name (P1).
    id: "curator",
    name: "Curator",
    icon: "ap-icon-bookmark",
    does: "Turns Topics to review into posts to write.",
    reads: "The Topics to review of each Playbook's Topic Feed.",
  },
  {
    id: "recycler",
    name: "Recycler",
    icon: "ap-icon-repost",
    does: "Brings back what worked, and fills your queues.",
    reads: "Your Published posts and their metrics, and your queues.",
  },
  {
    id: "guardian",
    name: "Guardian",
    icon: "ap-icon-flag",
    does: "Fixes failures, finds better slots, holds the brake.",
    reads: "Failed posts, the calendar and each network's best time.",
  },
]);

const say = (suggest, draft, act) => ({ suggest, draft, act });

export const ACTIONS = Object.freeze([
  {
    id: "plan-week",
    agent: "planner",
    label: "Plan the week's empty days",
    risk: "medium",
    level: "draft",
    needsYou: true,
    phrases: say(
      "I tell you which days are empty and what could fill them.",
      "I write the week's plan; nothing goes in the calendar until you approve it.",
      "I schedule the plan myself; each post waits 10 minutes before it goes out.",
    ),
  },
  {
    id: "post-trend",
    agent: "trends",
    label: "Write a post on a trending Topic",
    risk: "medium",
    level: "draft",
    phrases: say(
      "I point you to the trend and the angle.",
      "I write the post and put it on a slot; you schedule it.",
      "I schedule it myself; it waits 10 minutes before it goes out.",
    ),
  },
  {
    id: "voice-rule",
    agent: "trends",
    label: "Propose a rule for a voice",
    risk: "high",
    level: "suggest",
    needsYou: true,
    locked: true,
    lockReason: "Your Playbook changes only when you say so.",
    phrases: say("When you make the same choice twice, I ask whether it should be a rule.", null, null),
  },
  {
    id: "post-topic",
    agent: "curator",
    label: "Suggest a post from a Topic to review",
    risk: "medium",
    level: "suggest",
    phrases: say(
      "I give you the angle; you write it, or ask me to.",
      "I write the post; you pick its slot.",
      "I write it and schedule it at the best time; it waits 10 minutes before it goes out.",
    ),
  },
  {
    id: "republish",
    agent: "recycler",
    label: "Republish a top post",
    risk: "medium",
    level: "draft",
    phrases: say(
      "I tell you which post is worth another run.",
      "I prepare the republish on a slot; you schedule it.",
      "I republish it myself, once a week at most; it waits 10 minutes before it goes out.",
    ),
  },
  {
    id: "rewrite-top",
    agent: "recycler",
    label: "Rewrite a top post with a new angle",
    risk: "medium",
    level: "draft",
    phrases: say(
      "I suggest the new angle.",
      "I write it; it lands in Up next to approve.",
      "I schedule the rewrite myself; it waits 10 minutes before it goes out.",
    ),
  },
  {
    id: "fill-queue",
    agent: "recycler",
    label: "Fill evergreen queue slots",
    risk: "low",
    level: "act",
    phrases: say(
      "I tell you which queue slots are empty.",
      "I pick a post for each empty slot; you confirm.",
      "I fill the empty slots of the next 14 days from the queue's own content.",
    ),
  },
  {
    id: "fix-failed",
    agent: "guardian",
    label: "Retry a failed post with a safe fix",
    risk: "low",
    level: "draft",
    needsYou: true,
    phrases: say(
      "I tell you why it failed.",
      "I prepare the fix; you retry.",
      "I fix it and retry myself, and tell you what I changed.",
    ),
  },
  {
    id: "best-slot",
    agent: "guardian",
    label: "Move a post to a better slot",
    risk: "low",
    level: "draft",
    needsYou: true,
    phrases: say(
      "I tell you when it would do better.",
      "I propose the new time; you move it.",
      "I move it myself, and you can undo it.",
    ),
  },
  {
    id: "clear-clash",
    agent: "guardian",
    label: "Move a post off a clash on the same profile",
    risk: "low",
    level: "act",
    phrases: say(
      "I tell you when two posts sit too close on a profile.",
      "I propose a new time; you move it.",
      "I move it to the profile's best time, and you can undo it.",
    ),
  },
  {
    id: "name-competitor",
    agent: null,
    label: "Publish anything that names a competitor",
    risk: "high",
    level: "suggest",
    locked: true,
    lockReason: "Naming a competitor in public is always your call.",
    phrases: say("I never publish it myself.", null, null),
  },
]);

// Atlas's presets, by risk. « Always you » actions don't move.
export const PRESETS = Object.freeze({
  cautious: { low: "draft", medium: "suggest", high: "suggest" },
  balanced: { low: "act", medium: "draft", high: "draft" },
  autonomous: { low: "act", medium: "act", high: "act" },
});

// The guardrails the code enforces, whatever the levels.
export const GUARDRAILS = Object.freeze({ postsPerProfilePerDay: 3, sendWindowMinutes: 10, undoMinutes: 30 });

export const agentOf = (id) => AGENTS.find((a) => a.id === id) || null;
export const actionOf = (id) => ACTIONS.find((a) => a.id === id) || null;
