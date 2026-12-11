// A new chat's hero: the greeting, the composer on the pixel field, example
// requests, what's missing, and a second screen of what I can do.

import { getContextById, getContexts } from "../../contexts-store.js?v=3296";
import { html, raw, escapeHtml } from "../../utils.js?v=3296";
import { isNewStartOn } from "../../feature-flags.js?v=3296";
import { voicesToFinish } from "../../voice-parts.js?v=3296";
import { networkLabel } from "../../social-profiles.js?v=3296";
import { parseHashParams } from "../../url-state.js?v=3296";
import { renderAsks, renderDoors, renderNewStart, starterAttrs } from "./new-start.js?v=3296";

// Composer "Add" menu — "Connected sources" is a nested submenu (Codex-style
// "Modules d'extension ▸" flyout), not a first-level list. The flyout lists the
// connected connectors as live sources you can query in chat (logo + name →
// ask), and the only place to connect new ones — "Browse connectors" — sits at
// the very bottom of that flyout.
// ── The composer's way into the Topic Feed ─────────────────────────────────
// A flat row in the Add menu, above the connectors submenu. Not a submenu of its
// own: ADS ships no nested dropdown, and this is one destination, not a set. No
// divider before it — it sits directly under "Top performing posts" as one more
// source to pull in, not a separate group.
export function renderTopicPickerRow() {
  return `
    <button type="button" class="ap-action-dropdown-item" data-add-source="topic" role="menuitem">
      <i class="ap-icon-antenna"></i>
      <div class="ap-action-dropdown-item-text">
        <div class="ap-action-dropdown-item-label-container">
          <span class="ap-action-dropdown-item-label">Pick from the Topic Feed</span>
        </div>
      </div>
    </button>
  `;
}

// Empty-state hero — shown inside the assistant thread region when the user
// hasn't sent a first message yet. Context: the composer picker, inside it.
export function renderEmptyHero(_sessionId, composerMarkup = "", session = null) {
  // Flag newStart4: no Playbook yet → the page that introduces Archie, the
  // composer inside it, under the turns.
  if (isNewStartOn() && !getContexts().length) return renderNewStart(composerMarkup);
  // The wordmark + sub-line, the composer on the grey pixel field of the other
  // empty states, New Start's example requests under it, then its two doors
  // (the Playbook one only while there is none). No workflows nor Topics: both
  // went on 2026-11-27 (asked: « supprimes ça », « pareil, ça vire ça »). Baked
  // in on 2026-12-08 (flag newChatHero, released).
  return html`
    <div class="empty-chat empty-chat--rows" data-empty-chat>
      <!-- Two screens (2026-11-27, asked: « ce bloc … sur un "deuxième"
             écran … avec une discrète flèche en bas de l'écran, qui
             "scrollerait" sur un nouveau panneau, qui aurait des cards et
             expliquerait les diverses features d'Archie »): the first holds
             the composer, the requests and what's missing, the height of the
             thread; the second, below, what I can do. -->
      <section class="empty-chat__screen">
        ${raw(playbookReadyBlock(session))}
        <span class="empty-chat__logo" role="img" aria-label="Archie">
          <img class="empty-chat__logo-word empty-chat__logo-word--a" src="assets/logos/archie-wordmark.svg" alt="" />
          <img class="empty-chat__logo-mono" src="assets/logos/archie-mono.svg" alt="" />
          <img
            class="empty-chat__logo-word empty-chat__logo-word--b"
            src="assets/logos/archie-alt-wordmark.svg"
            alt=""
          />
        </span>
        <div class="empty-chat__sub">${heroSub()}</div>
        <div class="empty-chat__lead">
          <!-- The other empty states' grey pixel field, masked into the
                 ground, on both sides of the composer. -->
          <span class="empty-chat__dots" aria-hidden="true"></span>
          ${raw(composerMarkup)}
        </div>
        ${raw(renderAsks("empty-chat__asks"))} ${raw(heroWarning(session))}
        <button type="button" class="empty-chat__more" data-hero-more>
          <span class="empty-chat__more-label">See what I can do</span>
          <i class="ap-icon-chevron-down" aria-hidden="true"></i>
        </button>
      </section>
      ${raw(renderFeatures())}
    </div>
  `;
}

// The hero's second screen: what I can do, one card per feature, in the clips
// door's shape (a stage that shows it, a title, a line, the way in). Each way
// in is the feature's own: a starter run in this chat, or its page.
function renderFeatures() {
  const card = ({ attrs, stage, title, desc, go }) => `
    <button type="button" class="ns-door hero-feature" ${attrs}>
      <span class="ns-door__stage hero-feature__stage" aria-hidden="true">${stage}</span>
      <span class="ns-door__title">${title}</span>
      <span class="ns-door__desc">${desc}</span>
      <span class="ap-link standalone ns-door__go">${go}<i class="ap-icon-arrow-right" aria-hidden="true"></i></span>
    </button>`;
  const sheet = (icon, lines = 3) =>
    `<span class="hero-feature__sheet"><i class="${icon}"></i>${"<b></b>".repeat(lines)}</span>`;
  const cards = [
    card({
      attrs: starterAttrs("open-batch"),
      stage: `<span class="hero-feature__file"><i class="ap-icon-file--pdf"></i>Q3 report.pdf</span>
        <i class="ap-icon-arrow-right hero-feature__arrow"></i>
        <span class="hero-feature__stack">${sheet("ap-icon-linkedin-official")}${sheet("ap-icon-x-official")}${sheet("ap-icon-instagram-official")}</span>`,
      title: "Write a batch from a source",
      desc: "Give me an article, a PDF, or a page. I'll pull the strongest ideas and draft a set of posts across your networks.",
      go: "Try it with a source",
    }),
    renderDoors({ brand: false })
      .replace(/^\s*<div class="ns-doors">/, "")
      .replace(/<\/div>\s*$/, ""),
    card({
      attrs: starterAttrs("open-top-posts"),
      stage: `<span class="hero-feature__post">${sheet("ap-icon-linkedin-official", 2)}<span class="ap-status green no-dot">Top post · 1.2k reactions</span></span>
        <i class="ap-icon-arrow-right hero-feature__arrow"></i>
        <span class="hero-feature__stack">${sheet("ap-icon-linkedin-official")}${sheet("ap-icon-instagram-official")}</span>`,
      title: "Repurpose a top post",
      desc: "Pick one of your best-performing posts. I'll find what made it work and turn it into fresh drafts.",
      go: "Pick a top post",
    }),
    card({
      attrs: `data-hero-feature-href="#/topics"`,
      stage: `<span class="hero-feature__topics">
          <span class="hero-feature__topic"><span class="ap-status orange no-dot">Trending</span><b></b><b></b></span>
          <span class="hero-feature__topic"><span class="ap-status grey no-dot">Competitors</span><b></b><b></b></span>
        </span>`,
      title: "Find what to post about",
      desc: "I follow your industry, your competitors, and the people you watch. Then I bring you Topics worth a post.",
      go: "Open Topic Feed",
    }),
  ].join("");
  return `
    <section class="empty-chat__features" id="heroFeatures" aria-labelledby="heroFeaturesTitle">
      <button type="button" class="empty-chat__more empty-chat__more--up" data-hero-top>
        <i class="ap-icon-chevron-up" aria-hidden="true"></i>
        <span class="empty-chat__more-label">Back to chat</span>
      </button>
      <h2 class="empty-chat__features-title" id="heroFeaturesTitle">What I can do</h2>
      <p class="empty-chat__features-lede">Pick one to start, or tell me what you need.</p>
      <div class="ns-doors hero-features">${cards}</div>
    </section>`;
}

// What's missing before my drafts can sound like the Brand, in the hero (flag
// newChatHero): no Playbook yet, or networks still on the default voice. A
// warning, not a use case (asked 2026-11-27: « cette boite, elle ressemble
// actuellement à un use case, ça a la même tête que "faire un clip" … comme un
// warning. Là, la landing est vraiment bruyante »): one slim row, a still
// picture of a post marked with the warning glyph, what's missing in a line,
// and the way to fix it — the conversation in this chat. It replaced a door
// with an animated stage, the clips door's twin.
function heroWarning(session) {
  const ctx = session?.contextId ? getContextById(session.contextId) : null;
  if (!getContexts().length) {
    return warningRow({
      attrs: `data-starter="create-playbook" data-starter-action="create-playbook" data-starter-prompt="Help me create my Playbook"`,
      title: "No Playbook yet",
      text: "Your posts will sound generic until I learn your Brand: your voice, your audience, your look.",
      go: "Create my Playbook",
    });
  }
  const nets = voicesToFinish(ctx);
  if (!nets.length) return "";
  const names = nets.map(networkLabel);
  const list =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(", ")}${names.length > 2 ? "," : ""} and ${names.at(-1)}`;
  return warningRow({
    attrs: `data-starter="finish-voices" data-starter-action="finish-voices" data-starter-prompt="Help me finish my voices" data-voices-ctx="${escapeHtml(ctx.id)}" data-voices-nets="${escapeHtml(nets.join(","))}"`,
    title: "Finish your voices",
    text: `${list} still ${nets.length === 1 ? "uses" : "use"} your default voice, so ${nets.length === 1 ? "its" : "their"} drafts may miss what works there.`,
    go: nets.length === 1 ? "Add its voice" : "Add their voices",
  });
}

function warningRow({ attrs, title, text, go }) {
  return `
    <button type="button" class="hero-warning" ${attrs}>
      <span class="hero-warning__art" aria-hidden="true">
        <span class="hero-warning__post"><b></b><b></b><b></b></span>
        <i class="ap-icon-warning_fill hero-warning__badge"></i>
      </span>
      <span class="hero-warning__text">
        <span class="hero-warning__title">${escapeHtml(title)}</span>
        <span class="hero-warning__desc">${escapeHtml(text)}</span>
      </span>
      <span class="ap-link standalone hero-warning__go">${escapeHtml(go)}<i class="ap-icon-arrow-right" aria-hidden="true"></i></span>
    </button>`;
}

// The first chat after the run (`?welcome=1`, set by its « Draft my first
// post »): at the very top, the Playbook is ready and the first step (2026-10-29,
// asked: « un genre de bloc d'onboarding … tout en haut de la conversation »).
// The hero goes with the first message, the block with it.
function playbookReadyBlock(session) {
  if (parseHashParams().get("welcome") !== "1") return "";
  const ctx = session?.contextId ? getContextById(session.contextId) : null;
  if (!ctx) return "";
  // A DS infobox, not a card (asked: « celui du haut devrait peut-être être une
  // infobox »): it's news, the cards below are things to do.
  return `
    <div class="ap-infobox success has-title empty-chat__ready" role="status">
      <i class="ap-icon-rounded-check_fill" aria-hidden="true"></i>
      <div class="ap-infobox-content">
        <div class="ap-infobox-texts">
          <span class="ap-infobox-title">Your Playbook is ready</span>
          <span class="ap-infobox-message">Tell me what to post, or drop a link or a file. I'll draft it in your voice.</span>
          <button type="button" class="ap-link" data-open-playbook="${ctx.id}">Open my Playbook</button>
        </div>
      </div>
    </div>`;
}

function heroSub() {
  return "Drop a source and I'll turn it into drafts ready to schedule, all in this chat.";
}
