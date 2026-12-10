// post-chat-flow — a post asked for in a chat with no source, answered in the
// conversation (flag genWithoutAccounts; OFF, post-plan-flow.js plans it).
//
// "Write LinkedIn and Instagram posts about our new pricing": I answer in
// words and ask what I need the same way, you answer in the composer, and I
// write. No plan card, no picker, and no account needed: a network with none
// connected gets its drafts too (draftDestinations), the account is asked when
// they're scheduled.
//   1. the networks, asked only when the ask named none
//   2. a fact to build on, or none (then I keep it general). One question at a
//      time, and never what the Playbook holds (the audience, the tone): prod's
//      rule for its model.
//   3. the drafts, one per network (prod's default when no number is given).

import {
  postAssistantMessage,
  postUserTurn,
  startPending,
  finishPending,
  postDraftResult,
  GENERATION_TOOLS,
} from "./assistant.js?v=3228";
import { addPostDraft } from "./posts-store.js?v=3228";
import { draftDestinations, networksNamedIn, networkLabel } from "./social-profiles.js?v=3228";
import { requireNetworkVoices } from "./network-voice-flow.js?v=3228";
import { matchPlanAsk, planAskNetworks } from "./post-plan-flow.js?v=3228";
import { waitForText } from "./playbook-chat-flow.js?v=3228";

// A beat before I speak, the way a reply lands.
const say = (sessionId, text) => window.setTimeout(() => postAssistantMessage(sessionId, text), 600);

// Entry point — the session's router calls it with the typed ask.
export function startPostChat(sessionId, text) {
  const topic = matchPlanAsk(text)?.topic;
  if (!topic) return false;
  postUserTurn(sessionId, text);
  const networks = planAskNetworks(text);
  if (networks.length) askFact(sessionId, { topic, networks }, "Happy to. ");
  else askNetworks(sessionId, { topic }, "Happy to. Which networks should I write it for?");
  return true;
}

// ponytail: the answers are read with two regexes (the networks named, a bare
// "no"); a model reads them for real.
// A message that is its own ask, not an answer to mine: it goes to the router.
// ponytail: a verb list; a model tells an answer from a new ask.
const isNewAsk = (text) =>
  !!matchPlanAsk(text) ||
  /^\s*(schedule|delete|regenerate|rewrite|translate|mention|remove|send|compare|plan|draft|write|make|add)\b/i.test(
    text,
  );

// Asked twice at most: a second reply that names no network lets go of the question.
function askNetworks(sessionId, ask, question, again = false) {
  say(sessionId, question);
  waitForText(
    sessionId,
    (reply) => {
      const networks = networksNamedIn(reply);
      if (!networks.length) {
        return askNetworks(sessionId, ask, "Which ones? LinkedIn, X, Instagram, Facebook, TikTok or YouTube.", true);
      }
      askFact(sessionId, { ...ask, networks });
    },
    (reply) => !isNewAsk(reply) && (!again || networksNamedIn(reply).length > 0),
  );
}

function askFact(sessionId, ask, lead = "") {
  say(
    sessionId,
    `${lead}Is there a fact I should build it on: a number, a date, a price? If there isn't, say so and I'll keep it general.`,
  );
  waitForText(
    sessionId,
    (reply) => {
      const said = String(reply || "").trim();
      const fact = /^(no|none|nope|nothing|not really|i don'?t|there isn'?t|go)\b/i.test(said) ? "" : said;
      const destinations = draftDestinations(ask.networks);
      // Every network gets its voice before a word is written.
      requireNetworkVoices(
        sessionId,
        destinations.map((d) => d.platform),
        () => write(sessionId, ask.topic, fact, destinations),
      );
    },
    (reply) => !isNewAsk(reply),
  );
}

function write(sessionId, topic, fact, destinations) {
  const n = destinations.length;
  const pendingId = startPending(sessionId, `Writing ${n} draft${n === 1 ? "" : "s"}…`, GENERATION_TOOLS);
  window.setTimeout(() => {
    finishPending(sessionId, pendingId);
    const drafts = destinations.map((d) => {
      const draft = addPostDraft(sessionId, {
        network: d.platform,
        // Nothing invented: with no fact, the draft says less.
        text: [`${topic[0].toUpperCase()}${topic.slice(1)}: here's what changes for you.`, fact].filter(Boolean),
        hashtags: [],
      });
      draft.generationContext = {
        kind: "idea",
        headline: { icon: "ap-icon-single-chat-bubble", text: `Your ask · ${topic}` },
        source: {
          icon: "ap-icon-single-chat-bubble",
          label: "Your ask",
          detail: fact ? `Built on: ${fact}` : "No fact given, kept general",
        },
      };
      return draft;
    });
    const where = new Intl.ListFormat("en").format(destinations.map((d) => networkLabel(d.platform)));
    postAssistantMessage(
      sessionId,
      `Here ${n === 1 ? "is a draft" : `are ${n} drafts`} for ${where}${fact ? "" : ", kept general since I had no fact to build on"}.`,
    );
    postDraftResult(sessionId, { ideaTitle: topic, drafts });
  }, 6000);
}
