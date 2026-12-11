// The "connect an account first" step, shared by every chat flow that drafts
// FOR a social account.
//
// Playbook creation never asks which profile will publish, so a user can reach
// a draft flow with nothing connected.
// Rather than dead-ending ("connect one in Settings", a page that no longer
// exists), the flow REPLACES its "pick an account" step with this one, in the
// same slot, and resumes where it left off once an account lands.
//
// Public API:
//   requireConnectedProfiles(sessionId, { stepLabel, onReady, onBack })
//
// onReady() runs IMMEDIATELY when at least one account is connected — which is
// always the case with the flag off, so this module is a no-op there. That
// single short-circuit is why callers can wrap unconditionally.

import { sessionPlaybookId } from "./active-playbook.js?v=3317";
import * as inlineQuestion from "./inline-question.js?v=3317";
import { postAssistantMessage, postUserProfilesTurn, postConnectOffer, getThread } from "./assistant.js?v=3317";
import {
  getConnectedProfiles,
  getConnectableNetworks,
  normalizeNetwork,
  profileForNetwork,
  networkLabel,
} from "./social-profiles.js?v=3317";
import { isFlagOn } from "./feature-flags.js?v=3317";
import { getContextById } from "./contexts-store.js?v=3317";
import { playbookNetworks } from "./voice-parts.js?v=3317";
import { open as openConnectAccountModal } from "./components/connect-account-modal.js?v=3317";

// The connect step's cards — one per NETWORK, laid out like Agorapulse's own
// "Add new social profiles" grid: the network's full-colour glyph, its name,
// and what you connect on it ("Pages", "Professional accounts"). That is the
// product's real unit here — you don't pick from accounts you already have, you
// pick a network and its dialog hands one back.
// Exported because the Clips space offers the same grid.
// `first`: the networks to lead with, in order — the Playbook's,
// its main one first.
export function connectableNetworkCards({ first = [] } = {}) {
  const rank = (platform) => {
    const i = first.indexOf(normalizeNetwork(platform));
    return i < 0 ? first.length : i;
  };
  const nets = [...getConnectableNetworks()].sort((a, b) => rank(a.platform) - rank(b.platform));
  return nets.map((net) => ({
    value: net.platform,
    label: net.label,
    caption: net.kinds,
    // Trusted markup — the glyph is a DS icon class, not user content.
    preview: net.icon ? `<span class="connect-card__glyph"><i class="${net.icon}" aria-hidden="true"></i></span>` : "",
  }));
}

// The accounts a network hands back, for the dialog that confirms them.
export function accountIdsForNetwork(platform) {
  const net = getConnectableNetworks().find((n) => n.platform === platform);
  return net ? net.accounts.map((a) => a.id) : [];
}

export function requireConnectedProfiles(sessionId, { stepLabel = "Account", onReady, onBack } = {}) {
  if (getConnectedProfiles().length > 0) {
    if (typeof onReady === "function") onReady();
    return;
  }

  const ctx = getContextById(sessionPlaybookId(sessionId));
  const items = connectableNetworkCards({ first: playbookNetworks(ctx) });
  if (!items.length) {
    // Nothing connected and nothing left to connect — say so rather than
    // showing an empty picker.
    postAssistantMessage(
      sessionId,
      "I can't find a social account to write for. Add one in Agorapulse, then try again.",
    );
    return;
  }

  postAssistantMessage(
    sessionId,
    "I need a social account before I can write a draft: it sets the format and the length. Once it's in, I'll pick up where we left off.",
  );
  inlineQuestion.ask(sessionId, {
    title: "Connect an account to continue",
    subtitle: "Nothing publishes yet. This only lets me write and schedule for it.",
    stepLabel,
    variant: "cards",
    cardCols: 4,
    items,
    skipLabel: "Cancel",
    onPick: (platform) => {
      // Picking a network opens its dialog — the consent beat. Cancelling it
      // leaves the grid standing, exactly like backing out of an OAuth screen.
      openConnectAccountModal({
        network: platform,
        preselected: accountIdsForNetwork(platform),
        onConfirm: (accounts) => {
          if (!accounts.length) return;
          inlineQuestion.exit(sessionId);
          postUserProfilesTurn(sessionId, accounts);
          if (typeof onReady === "function") onReady();
        },
        // Backing out of the dialog puts the grid back, not a dead end.
        onDismiss: () => requireConnectedProfiles(sessionId, { stepLabel, onReady, onBack }),
      });
    },
    onBack: typeof onBack === "function" ? onBack : undefined,
    onSkip: () => {},
  });
}

// genWithoutAccounts: drafts just written for a network with no account. I
// offer, in the thread, one row per network (« LinkedIn account » · Connect):
// a turn that stays live (variant connect-offer, thread-render.js), never a
// gate. Each row connects its own network; Not now folds the offer and
// Schedule / Assign still ask (requireAccountFor). A network already offered in
// this chat and still unconnected isn't offered again: its row still works.
export function offerAccounts(sessionId, drafts) {
  if (!isFlagOn("genWithoutAccounts")) return;
  const connectable = new Set(getConnectableNetworks().map((n) => n.platform));
  const pending = new Set(
    getThread(sessionId)
      .filter((m) => m.variant === "connect-offer" && !m.dismissed)
      .flatMap((m) => m.networks),
  );
  const counts = {};
  for (const d of drafts) {
    const n = normalizeNetwork(d.network);
    if (connectable.has(n) && !profileForNetwork(n) && !pending.has(n)) counts[n] = (counts[n] || 0) + 1;
  }
  const networks = Object.keys(counts);
  if (networks.length) postConnectOffer(sessionId, { networks, counts, total: drafts.length });
}

// A row's Connect: its network's dialog, then I say it's done (the row shows
// the account once the thread repaints).
export function connectFromOffer(sessionId, messageId, network) {
  const msg = getThread(sessionId).find((m) => m.id === messageId);
  if (!msg) return;
  const label = networkLabel(network);
  const n = msg.counts?.[network] || 1;
  openConnectAccountModal({
    network,
    preselected: accountIdsForNetwork(network),
    lead: `Your ${label} ${n === 1 ? "draft" : "drafts"} will publish on this account.`,
    onConfirm: (accounts) => {
      if (!accounts.length) return;
      postAssistantMessage(
        sessionId,
        `Connected. Your ${label} ${n === 1 ? "draft is" : "drafts are"} ready to schedule.`,
      );
    },
  });
}

// Not now: the offer folds to its sentence, the rows go.
export function dismissConnectOffer(sessionId, messageId) {
  const msg = getThread(sessionId).find((m) => m.id === messageId);
  if (!msg || msg.dismissed) return;
  msg.dismissed = true;
  postAssistantMessage(sessionId, `Okay. I'll ask when you schedule ${msg.total === 1 ? "it" : "them"}.`);
}
