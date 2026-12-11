// APub (flag aPub) — the agents' pages as HTML: Up next (+ Needs you), the week's
// plan, the agents, the Activity, and the proposal panel. Pure renders of the
// stores and of `ui` (index.js's view state); every gesture is a data-apub-ag-*
// attribute that index.js handles.

import { html, raw, formatDayLabel, formatTimeOfDay, plural } from "../../../utils.js?v=3322";
import { getPost, getPosts } from "../../../schedule-store.js?v=3322";
import { getTopicById, topicTitle, countToReview } from "../../../topics-store.js?v=3322";
import { getFeedForPlaybook } from "../../../topic-feeds-store.js?v=3322";
import { getContexts, getContextById } from "../../../contexts-store.js?v=3322";
import { networkLabel, networkIcon, getAccountById, renderAvatar } from "../../../social-profiles.js?v=3322";
import { renderTopicArticle } from "../../../topic-article.js?v=3322";
import { renderEmptyState } from "../../../components/empty-state.js?v=3322";
import { diffWords, diffParagraphs, hasChanges } from "../../../word-diff.js?v=3322";
import { getProposals, getProposal } from "../state/proposals.js?v=3322";
import { get as getCollection } from "../state/collections.js?v=3322";
import { AGENTS, ACTIONS, PRESETS, GUARDRAILS, agentOf, actionOf } from "./catalog.js?v=3322";
import { needsYou, lanes, isOpen } from "./needs-you.js?v=3322";
import { getLevel, currentPreset, isPaused, getAlert, holdReason } from "./state.js?v=3322";
import { ANGLES, STOP_REASONS, PLAN_CHANGES, planItems, canUndo, isMove } from "./actions.js?v=3322";

const DAY = 86400000;
const at = (ts) => (ts == null ? "No slot yet" : `${formatDayLabel(ts)}, ${formatTimeOfDay(ts)}`);
const pbName = (id) => getContextById(id)?.name || "No Playbook";
const DISMISS = ["Off-brand", "Not timely", "Already covered"];

export function weekStart(ts = Date.now()) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}
const weekOfKey = (key) => weekStart(new Date(`${key}T12:00`).getTime());

// ── Pieces ───────────────────────────────────────────────────────────────────
// An agent is a face, not a word: its icon on an orange-10 disc (orange = what an
// agent does), at 16 (a mark), 24 (a card) or 32 (a decision, a panel). The
// Calendar's marks use it too.
export const agentAvatar = (id, size = 24) => {
  const a = agentOf(id);
  return html`<span class="apub-agent is-${size}" title="${a?.name || "You"}" aria-hidden="true"
    ><i class="${a?.icon || "ap-icon-user"}"></i
  ></span>`;
};
const agentChip = (id) => {
  const a = agentOf(id);
  return html`<span class="apub-ag__agent">${raw(agentAvatar(id, 16))}${a ? a.name : "You"}</span>`;
};
// Who an agent wrote for: the account, or the network when it has none.
const handle = (profileId, network) => getAccountById(profileId)?.handle || networkLabel(network);
const net = (network) =>
  html`<span class="apub-ag__net"
    ><i class="${networkIcon(network)}" aria-hidden="true"></i>${networkLabel(network)}</span
  >`;
const figures = (why) =>
  html`<ul class="apub-ag__why">
    ${why.map((w) => html`<li><b>${w.value}</b> ${w.label}</li>`)}
  </ul>`;
// The Topic a post comes from: a source, named.
const topicLine = (id) => {
  const t = id && getTopicById(id);
  return t
    ? html`<p class="apub-ag__topic">
        <i class="ap-icon-antenna" aria-hidden="true"></i
        ><span><span class="apub-ag__topic-k">From the Topic</span> ${topicTitle(t)}</span>
      </p>`
    : "";
};
const mediaLine = (media) =>
  media?.length
    ? html`<p class="apub-ag__media">
        <i class="ap-icon-image" aria-hidden="true"></i><span>${media.map((m) => m.name).join(", ")}</span>
      </p>`
    : "";
// Prod's social post preview (content/commons/…/social-network-previews/ui/post-preview),
// one chrome for every network in DS tokens: the account with its network badge,
// its date line, the text, the media. `body` is trusted HTML (the word diff);
// `when` left undefined drops the date line.
const accountAvatar = (profileId, network, size) => {
  const a = getAccountById(profileId);
  return renderAvatar({ photo: a?.photo, initials: a?.initials, network, size });
};
const postHead = (profileId, network, when, extra = "") =>
  html`<div class="apub-ag-post__head">
    ${raw(accountAvatar(profileId, network, 40))}
    <span class="apub-ag-post__who"
      ><b>${handle(profileId, network)}</b>${when !== undefined
        ? raw(html`<span>${at(when)}${raw(extra)}</span>`)
        : ""}</span
    >
  </div>`;
function preview({ profileId, network, when, text = "", body = null, media = null, cls = "" }) {
  return html`<div class="apub-ag-post ${cls}">
    ${raw(postHead(profileId, network, when))}
    ${body != null
      ? raw(`<div class="apub-ag-post__text">${body}</div>`)
      : raw(html`<p class="apub-ag-post__text">${text}</p>`)}
    ${raw(mediaLine(media))}
  </div>`;
}
// A failed post: prod's status card on top of its preview (the Calendar's post
// panel), the preview only when the text changed (the word diff marks it).
const failedPost = (x, src, c) =>
  html`<div class="apub-ag-postcard is-old">
    <div class="ap-status-card red">
      <div class="upper">
        <i class="ap-icon-error" aria-hidden="true"></i>
        <div class="flow"><span>This post failed</span></div>
      </div>
      <p>${src?.failure?.message || "It failed."}</p>
    </div>
    ${c
      ? raw(
          preview({
            profileId: src?.profileId,
            network: src?.network || x.post?.network,
            when: src?.when,
            body: c.before,
          }),
        )
      : ""}
  </div>`;
// Needs you on a failure: the failed post beside the fix, each named.
function fixCompare(x, src) {
  const c = textChange(x, src);
  return html`<div class="apub-ag__compare${c ? "" : " is-stacked"}">
    <div class="apub-ag__side">
      ${c ? raw('<span class="apub-ag__fix-k">The text that failed</span>') : ""} ${raw(failedPost(x, src, c))}
    </div>
    <div class="apub-ag__side">
      <span class="apub-ag__fix-k">The fix I'd retry</span>
      <div class="apub-ag-postcard">
        ${raw(
          preview({
            profileId: src?.profileId,
            network: x.post.network,
            body: c ? c.after : null,
            text: x.post.text,
            media: x.post.media,
          }),
        )}
      </div>
    </div>
  </div>`;
}

// A fix beside the text it replaces, in the draft's word diff (word-diff.js): the
// failed text with its removed words struck, the fix with its new words marked.
// Only while the post still failed (a retried post holds the fix's text), only
// when the words changed, and unmarked when most of them did: a rewrite reads
// better as two plain texts than as one long strike-through.
const paras = (t) => String(t || "").split(/\n{2,}/);
const plain = (t) => paras(t).map((p) => html`<p class="apub-ag__text">${p}</p>`);
function textChange(x, src) {
  if (src?.status !== "failed" || !src.text || !x.post?.text) return null;
  const runs = diffWords(paras(src.text), paras(x.post.text));
  if (!hasChanges(runs)) return null;
  const count = (type) => runs.filter((r) => r.type === type).reduce((n, r) => n + r.tokens.length, 0);
  const marked = count("eq") >= count("del");
  const view = (v, t) => (marked ? diffParagraphs(runs, v).map((p) => `<p class="apub-ag__text">${p}</p>`) : plain(t));
  return { before: view("before", src.text).join(""), after: view("after", x.post.text).join("") };
}
function failedText(x, src) {
  const c = textChange(x, src);
  return c
    ? html`<div class="apub-ag__fix is-old">
        <span class="apub-ag__fix-k">The text that failed</span>
        ${raw(c.before)}
      </div>`
    : "";
}
// `withOld: false` where the failed text is already on screen (the post panel's preview).
export function fixBlock(x, src, { withOld = true } = {}) {
  const c = textChange(x, src);
  return html`${raw(withOld ? failedText(x, src) : "")}
    <div class="apub-ag__fix">
      <span class="apub-ag__fix-k">The fix I'd retry</span>
      ${raw(c ? c.after : html`<p class="apub-ag__text">${x.post.text}</p>`)} ${raw(mediaLine(x.post.media))}
    </div>`;
}

// A DS action dropdown under its button. `ui.menu` says which one is open, so a
// repaint keeps it open; a click outside or Escape closes it (index.js).
// `icon`: an icon button (⋯) instead of a labelled one. `up`: it opens above (a footer).
const menu = (id, ui, { label, cls = "stroked grey", icon = null, items, up = false }) => {
  const open = ui.menu === id;
  return html`<span class="apub-ag-menu">
    ${icon
      ? raw(
          html`<button
            type="button"
            class="ap-icon-button stroked"
            data-apub-ag-menu="${id}"
            aria-label="${label}"
            title="${label}"
            aria-haspopup="menu"
            aria-expanded="${String(open)}"
          >
            <i class="${icon}" aria-hidden="true"></i>
          </button>`,
        )
      : raw(
          html`<button
            type="button"
            class="ap-button ${cls}"
            data-apub-ag-menu="${id}"
            aria-haspopup="menu"
            aria-expanded="${String(open)}"
          >
            <span>${label}</span><i class="ap-icon-chevron-${open ? "up" : "down"}" aria-hidden="true"></i>
          </button>`,
        )}
    ${open
      ? raw(
          html`<div class="ap-action-dropdown apub-ag-menu__list${up ? " is-up" : ""}" role="menu">
            ${items.map(
              (it) =>
                html`<button type="button" class="ap-action-dropdown-item" role="menuitem" ${raw(it.attr)}>
                  <span class="ap-action-dropdown-item-label">${it.label}</span>
                </button>`,
            )}
          </div>`,
        )
      : ""}
  </span>`;
};
const notice = (title, message, actions = "") =>
  html`<div class="ap-infobox warning has-title apub-ag__notice" role="status">
    <i class="ap-icon-warning_fill" aria-hidden="true"></i>
    <div class="ap-infobox-content">
      <div class="ap-infobox-texts">
        <span class="ap-infobox-title">${title}</span>
        <span class="ap-infobox-message">${message}</span>
      </div>
      ${raw(actions)}
    </div>
  </div>`;
const empty = (icon, title, body, action = "") =>
  renderEmptyState({
    icon: `ap-icon-${icon}`,
    title,
    body,
    actionHtml: action,
    wrapperClass: "session__empty apub-ag__empty",
    level: 3,
  });
// Pause all and the critical alert, said once, on every agents page and the Calendar.
export function brakes() {
  const alert = getAlert();
  return [
    isPaused() &&
      notice(
        onHold() ? `You paused all publishing: ${plural(onHold(), "post")} on hold` : "You paused all publishing",
        "My agents keep planning and drafting. Nothing goes out until you resume it.",
        html`<button type="button" class="ap-button stroked grey" data-apub-ag-resume>Resume all now</button>`,
      ),
    alert &&
      notice(
        "Nothing goes out alone while the Inbox has a critical alert",
        `${alert.text} What my agents would publish alone waits for you.`,
        html`<button type="button" class="ap-button stroked grey" data-apub-ag-alert-clear>It's handled</button>`,
      ),
  ]
    .filter(Boolean)
    .join("");
}
// Every post the Calendar marks On hold, not just tomorrow's: the count and the marks agree.
const onHold = () => getPosts({ from: Date.now(), status: ["scheduled", "queued"] }).filter(holdReason).length;

// ── Up next ──────────────────────────────────────────────────────────────────
function aloneSince(now = Date.now()) {
  return getProposals({ status: "done" }).filter((x) => x.level === "act" && x.history.at(-1).at >= now - DAY);
}

// The Needs you card shown: the one you were reading while it is still there (the
// demo clock or a decision elsewhere re-sorts the queue), else the same place.
export function needsIndex(queue, ui) {
  const i = ui.needsId ? queue.findIndex((x) => x.id === ui.needsId) : -1;
  return i >= 0 ? i : Math.max(0, Math.min(ui.needs, queue.length - 1));
}

export function upNext(ui) {
  const from = weekStart();
  const to = from + 7 * DAY;
  const published = getPosts({ from, to, status: "published" }).length;
  const scheduled = getPosts({ from, to, status: ["scheduled", "queued"] }).length;
  const toReview = getContexts().reduce((n, c) => n + countToReview(getFeedForPlaybook(c.id)?.id), 0);
  const alone = aloneSince();
  const queue = needsYou();
  const { ready, toWrite } = lanes();
  if (ui.full)
    return html`<div class="apub-ag apub-ag--full">
      <a class="ap-link standalone apub-ag__back" href="#/publishing"
        ><i class="ap-icon-chevron-left" aria-hidden="true"></i><span>Up next</span></a
      >
      ${raw(brakes())}${raw(needsSection(queue, ui))}
    </div>`;
  const offer = [
    ready.length && `${plural(ready.length, "post")} written and ready to schedule`,
    toWrite.length && `${plural(toWrite.length, "post")} to write from your Topic Feed`,
  ].filter(Boolean);
  return html`<div class="apub-ag">
    ${raw(brakes())}
    <section class="apub-ag__overview" aria-label="This week">
      <div class="apub-ag__since">
        <p class="apub-ag__lede">
          ${offer.length ? `Your agents have ${offer.join(", and ")}.` : "Your agents have nothing to propose yet."}
        </p>
        <p class="apub-ag__sub">
          ${alone.length
            ? raw(
                html`Since yesterday, they did ${plural(alone.length, "thing")} on their own.
                  <button type="button" class="ap-link" data-apub-ag-see aria-expanded="${String(!!ui.see)}">
                    ${ui.see ? "Hide them" : "See them"}
                  </button>`,
              )
            : "Since yesterday, they did nothing on their own."}
        </p>
      </div>
      <dl class="apub-ag__counters">
        <div>
          <dt>Published this week</dt>
          <dd>${published}</dd>
        </div>
        <div>
          <dt>Scheduled this week</dt>
          <dd>${scheduled}</dd>
        </div>
        <div>
          <dt>Topics to review in your Topic Feed</dt>
          <dd>${toReview}</dd>
        </div>
      </dl>
      ${ui.see
        ? raw(
            html`<ul class="apub-ag__alone">
              ${alone.map(activityRow)}
            </ul>`,
          )
        : ""}
    </section>
    ${raw(needsSection(queue, ui))}
    <section class="apub-ag__section" aria-labelledby="apub-ready">
      <header class="apub-ag__head">
        <h2 id="apub-ready">Ready to schedule</h2>
        <span class="ap-counter normal grey">${ready.length}</span>
        <span class="apub-ag__hint">Written and on a slot. Nothing goes out until you schedule it.</span>
      </header>
      ${ready.length
        ? raw(html`<div class="apub-ag__grid">${ready.map(card)}</div>`)
        : raw(
            empty(
              "rounded-check",
              "Nothing written is waiting",
              "When an agent writes a post on a slot, it lands here.",
            ),
          )}
    </section>
    <section class="apub-ag__section" aria-labelledby="apub-write">
      <header class="apub-ag__head">
        <h2 id="apub-write">From your Topic Feed</h2>
        <span class="ap-counter normal grey">${toWrite.length}</span>
        <span class="apub-ag__hint">Posts to write: the angle, no slot yet.</span>
      </header>
      ${toWrite.length
        ? raw(html`<div class="apub-ag__grid">${toWrite.map(card)}</div>`)
        : raw(
            empty(
              "bookmark",
              "No Topic to turn into a post",
              "Curator reads your Topics to review and proposes the ones worth a post.",
            ),
          )}
    </section>
  </div>`;
}

// A proposed post, in a lane: who proposes it (the head), the post as it will
// read on the network (prod's preview) or its angle, where it comes from, one
// named figure, and the one answer.
function card(x) {
  const toWrite = x.post?.text == null;
  const a = agentOf(x.agent);
  const fig = x.why[0];
  return html`<article
    class="apub-ag__card"
    data-apub-ag-open="${x.id}"
    tabindex="0"
    aria-label="Proposed by ${a?.name}: ${toWrite ? x.angle : x.post.text}"
  >
    <header class="apub-ag__card-head">
      ${raw(agentAvatar(x.agent))}
      <span class="apub-ag__who"><b>${a?.name}</b><span>${pbName(x.playbookId)}</span></span>
    </header>
    <div class="apub-ag__card-body">
      ${toWrite
        ? raw(
            html`<div class="apub-ag__angle">
              <span class="apub-ag__slot"
                ><i class="${networkIcon(x.post.network)}" aria-hidden="true"></i>${networkLabel(x.post.network)} · No
                slot yet</span
              >
              <h3>${x.angle}</h3>
            </div>`,
          )
        : raw(
            preview({
              profileId: x.slot?.profileId,
              network: x.post.network,
              when: x.slot?.when ?? null,
              text: x.post.text,
              media: x.post.media,
              cls: "is-clamped",
            }),
          )}
      ${raw(topicLine(x.topicId))}
      ${fig ? raw(html`<p class="apub-ag__fig"><b>${fig.value}</b> <span>${fig.label}</span></p>`) : ""}
    </div>
    <footer class="apub-ag__card-foot">
      ${toWrite
        ? raw(
            html`<button type="button" class="ap-button primary orange" data-apub-ag-write="${x.id}">
              <i class="ap-icon-sparkles" aria-hidden="true"></i><span>Write it</span>
            </button>`,
          )
        : raw(
            html`<button type="button" class="ap-button primary blue" data-apub-ag-approve="${x.id}">Schedule</button>`,
          )}
    </footer>
  </article>`;
}

// ── Needs you: one card at a time ────────────────────────────────────────────
function needsSection(queue, ui) {
  const i = queue.length ? needsIndex(queue, ui) : 0;
  // The card on screen is pinned: a more urgent decision arriving meanwhile
  // only grows the count, it never takes the place of the one you read.
  ui.needs = i;
  ui.needsId = queue[i]?.id || null;
  const pager = queue.length
    ? html`<span class="apub-ag__pager">
        <span><b>${i + 1}</b> of ${queue.length}</span>
        <button
          type="button"
          class="ap-icon-button transparent"
          data-apub-ag-step="-1"
          aria-label="Previous"
          title="Previous (K)"
          aria-keyshortcuts="K"
          ${queue.length < 2 ? "disabled" : ""}
        >
          <i class="ap-icon-chevron-left"></i>
        </button>
        <button
          type="button"
          class="ap-icon-button transparent"
          data-apub-ag-step="1"
          aria-label="Next"
          title="Next (J)"
          aria-keyshortcuts="J"
          ${queue.length < 2 ? "disabled" : ""}
        >
          <i class="ap-icon-chevron-right"></i>
        </button>
      </span>`
    : "";
  return html`<section class="apub-ag__needs" aria-labelledby="apub-needs">
    <header class="apub-ag__needs-head">
      <h2 id="apub-needs">Needs you</h2>
      ${queue.length ? raw(html`<span class="ap-counter normal grey">${queue.length}</span>`) : ""}
      ${queue.length > 1 ? raw(html`<span class="apub-ag__hint">Most urgent first</span>`) : ""} ${raw(pager)}
      ${queue.length && !ui.full
        ? raw(html`<a class="ap-link standalone" href="#/publishing?needs=1">Full screen</a>`)
        : ""}
    </header>
    ${raw(needsCard(queue, i, ui))}
  </section>`;
}

function needsCard(queue, i, ui) {
  if (!queue.length)
    return empty(
      "rounded-check",
      "You're caught up",
      "When an agent needs a decision, it waits here, most urgent first.",
    );
  const x = queue[i];
  const d = decision(x);
  const a = agentOf(x.agent);
  return html`<article class="apub-ag__decision" aria-live="polite" data-apub-ag-current="${x.id}">
    ${raw(agentAvatar(x.agent, 32))}
    <div class="apub-ag__decision-body">
      <p class="apub-ag__who"><b>${a?.name || "You"}</b><span>${pbName(x.playbookId)}</span></p>
      <h3>${d.title}</h3>
      ${raw(d.body)}
      ${ui.why
        ? raw(
            html`<div class="apub-ag__whybox">
              <h4>Why I ask</h4>
              ${raw(figures(x.why))}
            </div>`,
          )
        : ""}
      <div class="apub-ag__actions">
        <button
          type="button"
          class="ap-button transparent grey apub-ag__whybtn"
          data-apub-ag-why
          aria-expanded="${String(!!ui.why)}"
        >
          <span>${ui.why ? "Hide why" : "Why?"}</span
          ><i class="ap-icon-chevron-${ui.why ? "up" : "down"}" aria-hidden="true"></i>
        </button>
        ${d.others.length
          ? raw(menu("others", ui, { label: "Other ways", items: d.others }))
          : d.secondary
            ? raw(
                html`<button type="button" class="ap-button stroked grey" ${raw(d.secondary.attr)}>
                  ${d.secondary.label}
                </button>`,
              )
            : ""}
        ${d.primary.items
          ? raw(menu("primary", ui, { label: d.primary.label, cls: "primary blue", items: d.primary.items }))
          : raw(
              html`<button type="button" class="ap-button primary blue" ${raw(d.primary.attr)}>
                ${d.primary.label}
              </button>`,
            )}
      </div>
    </div>
  </article>`;
}

// One decision per kind: a title, what to see, the visible answer (a button, or
// a menu when the answer needs its reason), a secondary one, the others.
export function decision(x) {
  const post = x.postId && getPost(x.postId);
  const src = x.sourcePostId && getPost(x.sourcePostId);
  if (x.status === "done" && post) {
    return {
      title: `Going out at ${formatTimeOfDay(post.when)} on ${networkLabel(post.network)}`,
      body: html`<div class="apub-ag-postcard">
          ${raw(
            preview({
              profileId: post.profileId,
              network: post.network,
              when: post.when,
              text: post.text,
              media: post.media,
            }),
          )}
        </div>
        <p class="apub-ag__hint">It goes out at ${formatTimeOfDay(post.when)} unless you stop it.</p>`,
      primary: {
        label: "Stop",
        items: STOP_REASONS.map((r) => ({
          label: `Stop: ${r.toLowerCase()}`,
          attr: `data-apub-ag-stop="${post.id}" data-reason="${r}"`,
        })),
      },
      secondary: { label: "Let it go out", attr: `data-apub-ag-letgo="${post.id}"` },
      others: [],
    };
  }
  if (x.action === "fix-failed")
    return {
      title: `The ${networkLabel(src?.network)} post failed`,
      body: fixCompare(x, src),
      primary: { label: "Retry with this fix", attr: `data-apub-ag-approve="${x.id}"` },
      others: [
        { label: "Open the proposal", attr: `data-apub-ag-open="${x.id}"` },
        ...DISMISS.map((r) => ({
          label: `Dismiss: ${r.toLowerCase()}`,
          attr: `data-apub-ag-dismiss="${x.id}" data-reason="${r}"`,
        })),
      ],
    };
  if (isMove(x))
    return {
      title: `Move it to ${at(x.slot.when)}?`,
      body: html`<div class="apub-ag-postcard">
          ${raw(
            preview({
              profileId: src?.profileId,
              network: src?.network,
              when: src?.when,
              text: src?.text,
              media: src?.media,
            }),
          )}
        </div>
        <p class="apub-ag__hint">Now at ${at(src?.when)} on ${networkLabel(src?.network)}.</p>`,
      primary: { label: "Move it", attr: `data-apub-ag-approve="${x.id}"` },
      secondary: {
        label: `Keep it at ${formatTimeOfDay(src?.when)}`,
        attr: `data-apub-ag-dismiss="${x.id}" data-reason="Kept its time"`,
      },
      others: [],
    };
  if (x.action === "voice-rule")
    return {
      title: `Add this to your ${networkLabel(x.rule.network)} voice?`,
      body: html`<p class="apub-ag__quote">${x.rule.text}</p>
        <p class="apub-ag__hint">Your Playbook changes only when you add it there.</p>`,
      primary: { label: `Open ${networkLabel(x.rule.network)} voice`, attr: `data-apub-ag-approve="${x.id}"` },
      secondary: { label: "Keep my voice as it is", attr: `data-apub-ag-dismiss="${x.id}" data-reason="Not a rule"` },
      others: [],
    };
  if (x.planId) {
    const items = planItems(x.planId).filter((p) => p.status === "pending");
    const nets = new Set(items.map((p) => p.post.network)).size;
    return {
      title: `The plan for the week of ${formatDayLabel(weekOfKey(x.planId.replace("plan-", "")))}`,
      body: html`<p class="apub-ag__hint">
        ${plural(items.length, "post")} on ${plural(nets, "network")}, for the empty days. One decision, a tick per
        post.
      </p>`,
      primary: { label: "Review the plan", attr: `data-apub-ag-plan="${x.planId.replace("plan-", "")}"` },
      others: [],
    };
  }
  return {
    title: actionOf(x.action)?.label || x.action,
    body: html`<p class="apub-ag__quote">${x.post?.text || x.angle || ""}</p>`,
    primary: { label: "Open", attr: `data-apub-ag-open="${x.id}"` },
    others: [],
  };
}
// ── The week's plan ──────────────────────────────────────────────────────────
export function plan(week, ui) {
  const planId = `plan-${week}`;
  const items = planItems(planId);
  const start = weekOfKey(week);
  const head = html`<a class="ap-link standalone apub-ag__back" href="#/publishing"
    ><i class="ap-icon-chevron-left" aria-hidden="true"></i><span>Up next</span></a
  >`;
  if (!items.length)
    return html`<div class="apub-ag">
      ${raw(brakes())}${raw(head)}${raw(
        empty(
          "calendar",
          `No plan for the week of ${formatDayLabel(start)}`,
          "Planner fills the empty days of the week from your Topics to review, your notes and Library.",
          html`<button type="button" class="ap-button primary orange" data-apub-ag-newplan="${week}">
            <i class="ap-icon-sparkles" aria-hidden="true"></i><span>Ask Planner for a plan</span>
          </button>`,
        ),
      )}
    </div>`;
  const pending = items.filter((x) => x.status === "pending");
  if (!pending.length) {
    const ok = items.filter((x) => x.status === "approved").length;
    return html`<div class="apub-ag">
      ${raw(brakes())}${raw(head)}${raw(
        ok
          ? empty(
              "rounded-check",
              `You approved ${ok} of ${items.length} posts`,
              "They're in the calendar. The ones you unticked are in the Activity.",
              html`<a class="ap-button stroked grey" href="#/calendar?date=${week}">Open the calendar</a>`,
            )
          : empty(
              "close",
              "You rejected this plan",
              "Nothing went in the calendar.",
              html`<button type="button" class="ap-button primary orange" data-apub-ag-newplan="${week}">
                <i class="ap-icon-sparkles" aria-hidden="true"></i><span>Ask Planner for a new plan</span>
              </button>`,
            ),
      )}
    </div>`;
  }
  const ticked = pending.filter((x) => !ui.unticked.has(x.id));
  const nets = new Set(pending.map((x) => x.post.network));
  const days = [...new Set(pending.map((x) => new Date(x.slot.when).toDateString()))];
  const usedTopics = ticked.filter((x) => x.topicId).length;
  const v = pending[0].planVersion;
  const changed = pending.filter((x) => x.previous);
  return html`<div class="apub-ag apub-ag--plan">
    ${raw(brakes())} ${raw(head)}
    <section class="apub-ag__planhead">
      ${raw(agentAvatar("planner", 32))}
      <div>
        <h2>Planner's plan for the week of ${formatDayLabel(start)}${v > 1 ? ` · v${v}` : ""}</h2>
        <p class="apub-ag__hint">
          ${plural(pending.length, "post")} on ${plural(nets.size, "network")}, for ${plural(days.length, "empty day")}.
          One decision: untick what you don't want.
        </p>
      </div>
    </section>
    <div class="ap-infobox info has-title apub-ag__impact">
      <i class="ap-icon-info_fill" aria-hidden="true"></i>
      <div class="ap-infobox-content">
        <div class="ap-infobox-texts">
          <span class="ap-infobox-title">What changes if you approve now</span>
          <span class="ap-infobox-message">
            <b>${ticked.length}</b> posts go in the calendar as Scheduled, <b>${usedTopics}</b> Topics are marked Used
            in your Topic Feed, <b>${pending.length - ticked.length}</b> unticked posts are dropped.
            ${v > 1 && changed.length
              ? `What changed in v${v}: ${plural(changed.length, "post")} rewritten or moved, shown under each post.`
              : ""}
          </span>
        </div>
      </div>
    </div>
    <div class="apub-ag__days">
      ${days.map((d) => {
        const list = pending.filter((x) => new Date(x.slot.when).toDateString() === d);
        return html`<section class="apub-ag__day">
          <h3>${formatDayLabel(list[0].slot.when)} <span class="ap-counter normal grey">${list.length}</span></h3>
          <ul>
            ${list.map((x) => planRow(x, !ui.unticked.has(x.id)))}
          </ul>
        </section>`;
      })}
    </div>
    <footer class="apub-ag__planbar">
      <span><b>${ticked.length} of ${pending.length}</b> posts selected</span>
      <div class="apub-ag__actions">
        <button type="button" class="ap-button transparent grey" data-apub-ag-reject="${planId}">Reject</button>
        ${raw(
          menu("changes", ui, {
            label: "Request changes",
            up: true,
            items: PLAN_CHANGES.map((c) => ({
              label: c.label,
              attr: `data-apub-ag-planchange="${c.id}" data-plan="${planId}"`,
            })),
          }),
        )}
        <button
          type="button"
          class="ap-button primary blue"
          data-apub-ag-approveplan="${planId}"
          ${ticked.length ? "" : "disabled"}
        >
          Approve plan (${ticked.length} of ${pending.length})
        </button>
      </div>
    </footer>
  </div>`;
}

function planRow(x, on) {
  const t = x.topicId && getTopicById(x.topicId);
  const note = x.sourceNoteId && getCollection("notes", x.sourceNoteId);
  const asset = x.sourceAssetId && getCollection("assets", x.sourceAssetId);
  const from = t ? `Topic: ${topicTitle(t)}` : note ? `Note: ${note.title}` : asset ? `Library: ${asset.name}` : "";
  return html`<li class="apub-ag__planrow">
    <label class="apub-ag__tick">
      <span class="ap-checkbox-container"
        ><input
          type="checkbox"
          data-apub-ag-tick="${x.id}"
          ${on ? "checked" : ""}
          aria-label="Keep this post in the plan" /><i></i
      ></span>
    </label>
    <span class="apub-ag__planwhen">${formatTimeOfDay(x.slot.when)}</span>
    ${raw(accountAvatar(x.slot.profileId, x.post.network, 32))}
    <div>
      <div class="apub-ag__card-meta">
        <b>${handle(x.slot.profileId, x.post.network)}</b> ${from ? raw(html`<span>${from}</span>`) : ""}
      </div>
      <p class="apub-ag__text">${x.post.text}</p>
      ${x.previous
        ? raw(
            html`<p class="apub-ag__diff">
              Was${x.previous.when !== x.slot.when ? ` at ${formatTimeOfDay(x.previous.when)}` : ""}${x.previous
                .text !== x.post.text
                ? `: ${x.previous.text}`
                : ""}
            </p>`,
          )
        : ""}
    </div>
  </li>`;
}

// ── The agents ───────────────────────────────────────────────────────────────
const LEVELS = [
  ["suggest", "Suggest"],
  ["draft", "Draft"],
  ["act", "Act"],
];
const recent = (now = Date.now()) => getProposals().filter((x) => x.history.at(-1).at >= now - 14 * DAY);

// « About N more a week handled alone »: what you decided in 14 days on actions now on Act.
function impact() {
  const n = recent().filter((x) => getLevel(x.action) === "act" && ["approved", "dismissed"].includes(x.status)).length;
  return Math.round(n / 2);
}

export function agents(selected) {
  const agent = agentOf(selected) || AGENTS[0];
  const preset = currentPreset();
  const mine = recent().filter((x) => x.agent === agent.id);
  const count = (fn) => mine.filter(fn).length;
  const more = impact();
  const presets = [...Object.keys(PRESETS), ...(preset === "custom" ? ["custom"] : [])];
  const onAct = (id) => {
    const acts = ACTIONS.filter((x) => x.agent === id && !x.locked);
    return `Acts alone on ${acts.filter((x) => getLevel(x.id) === "act").length} of ${plural(acts.length, "action")}`;
  };
  return html`<div class="apub-ag apub-ag--agents">
    ${raw(brakes())}
    <section class="apub-ag__presets">
      <div>
        <h2>How much your agents do alone</h2>
        <p class="apub-ag__hint">
          ${preset === "custom" ? "A custom mix: each action has its own level. " : ""}${more
            ? `About ${more} more a week handled alone. `
            : ""}Anything
          published alone waits ${GUARDRAILS.sendWindowMinutes} minutes, ${GUARDRAILS.postsPerProfilePerDay} posts per
          profile a day at most, Undo for ${GUARDRAILS.undoMinutes} minutes.
        </p>
      </div>
      <div class="ap-segmented-control" role="radiogroup" aria-label="Preset">
        ${presets.map(
          (k) =>
            html`<button
              type="button"
              class="ap-segmented-control__segment${preset === k ? " ap-segmented-control__segment--selected" : ""}"
              role="radio"
              aria-checked="${preset === k}"
              ${raw(k === "custom" ? "" : `data-apub-ag-preset="${k}"`)}
            >
              <span class="ap-segmented-control__label">${k[0].toUpperCase() + k.slice(1)}</span>
            </button>`,
        )}
      </div>
    </section>
    <div class="apub-ag__split">
      <nav class="apub-ag__list" aria-label="Publishing agents">
        ${AGENTS.map((a) => {
          const n = recent().filter((x) => x.agent === a.id).length;
          return html`<a
            class="apub-ag__listitem${a.id === agent.id ? " is-active" : ""}"
            href="#/publishing/agents/${a.id}"
            ${a.id === agent.id ? raw('aria-current="page"') : ""}
          >
            ${raw(agentAvatar(a.id, 32))}
            <span
              ><b>${a.name}</b><span>${a.does}</span
              ><small>${n ? `${plural(n, "proposal")} in 14 days` : "Nothing yet"} · ${onAct(a.id)}</small></span
            >
          </a>`;
        })}
      </nav>
      <section class="apub-ag__detail" aria-labelledby="apub-agent">
        <header class="apub-ag__detail-head">
          ${raw(agentAvatar(agent.id, 32))}
          <div>
            <h2 id="apub-agent">${agent.name}</h2>
            <p>${agent.does} ${agent.reads}</p>
          </div>
        </header>
        <div class="apub-ag__record">
          <h3>Last 14 days</h3>
          <dl class="apub-ag__counters is-row">
            <div>
              <dt>Proposed</dt>
              <dd>${count((x) => x.history[0].kind === "proposed")}</dd>
            </div>
            <div>
              <dt>Approved by you</dt>
              <dd>${count((x) => x.status === "approved")}</dd>
            </div>
            <div>
              <dt>Done alone</dt>
              <dd>${count((x) => x.status === "done")}</dd>
            </div>
            <div>
              <dt>Dismissed by you</dt>
              <dd>${count((x) => x.status === "dismissed")}</dd>
            </div>
            <div>
              <dt>Undone</dt>
              <dd>${count((x) => x.status === "undone")}</dd>
            </div>
          </dl>
        </div>
        <h3>What it may do</h3>
        <ul class="apub-ag__rules">
          ${ACTIONS.filter((x) => x.agent === agent.id).map(actionRow)}
        </ul>
        <a class="ap-link standalone" href="#/publishing/activity?agent=${agent.id}">See ${agent.name}'s activity</a>
      </section>
    </div>
  </div>`;
}

function actionRow(a) {
  const level = getLevel(a.id);
  return html`<li class="apub-ag__rule">
    <div>
      <b>${a.label}</b>
      <span class="apub-ag__hint">${a.risk[0].toUpperCase() + a.risk.slice(1)} risk</span>
      <p>${a.locked ? a.lockReason : a.phrases[level]}</p>
    </div>
    ${a.locked
      ? raw(
          html`<span class="ap-status grey no-dot"><i class="ap-icon-lock-on" aria-hidden="true"></i>Always you</span>`,
        )
      : raw(
          html`<div class="ap-segmented-control" role="radiogroup" aria-label="${a.label}">
            ${LEVELS.map(
              ([k, l]) =>
                html`<button
                  type="button"
                  class="ap-segmented-control__segment${level === k ? " ap-segmented-control__segment--selected" : ""}"
                  role="radio"
                  aria-checked="${level === k}"
                  data-apub-ag-level="${a.id}"
                  data-level="${k}"
                >
                  <span class="ap-segmented-control__label">${l}</span>
                </button>`,
            )}
          </div>`,
        )}
  </li>`;
}

// ── Activity ─────────────────────────────────────────────────────────────────
export const FILTERS = [
  ["all", "All"],
  ["done", "Done"],
  ["approved", "Approved by you"],
  ["edited", "Edited by you"],
  ["dismissed", "Dismissed by you"],
  ["undone", "Undone"],
];
const edited = (x) => x.history.some((h) => h.by === "u-me" && ["edited", "changes-requested"].includes(h.kind));

export function activity(filter = "all", agent = null) {
  const rows = recent()
    .filter((x) => ["approved", "dismissed", "done", "undone"].includes(x.status))
    .filter((x) => !agent || x.agent === agent)
    .filter((x) => filter === "all" || (filter === "edited" ? edited(x) : x.status === filter))
    .sort((a, b) => b.history.at(-1).at - a.history.at(-1).at);
  const chip = ([, l], attr, cur) =>
    html`<button type="button" class="ap-filter-chip" aria-pressed="${cur}" ${raw(attr)}>${l}</button>`;
  return html`<div class="apub-ag">
    ${raw(brakes())}
    <div class="apub-ag__filters" role="group" aria-label="What happened">
      ${FILTERS.map((f) => chip(f, `data-apub-ag-filter="${f[0]}"`, filter === f[0]))}
    </div>
    <div class="apub-ag__filters" role="group" aria-label="Agent">
      ${raw(chip(["", "Every agent"], 'data-apub-ag-agentfilter=""', !agent))}
      ${AGENTS.map((a) => chip([a.id, a.name], `data-apub-ag-agentfilter="${a.id}"`, agent === a.id))}
    </div>
    ${rows.length
      ? raw(
          html`<ul class="apub-ag__activity">
            ${rows.map(activityRow)}
          </ul>`,
        )
      : raw(empty("history", "Nothing here in the last 14 days", "Try another filter."))}
  </div>`;
}

const STATUS = {
  done: ["green", "Done"],
  approved: ["green", "Approved by you"],
  dismissed: ["grey", "Dismissed by you"],
  undone: ["grey", "Undone"],
};
function subject(x) {
  const src = x.sourcePostId && getPost(x.sourcePostId);
  const post = x.postId && getPost(x.postId);
  if (isMove(x)) return `Moved ${networkLabel(src?.network || "")} post: ${src?.text || ""}`;
  if (x.action === "fix-failed") return `Fixed and retried: ${src?.text || x.post?.text || ""}`;
  return post?.text || x.post?.text || x.angle || x.rule?.text || actionOf(x.action)?.label;
}
function activityRow(x) {
  const last = x.history.at(-1);
  const [color, label] = STATUS[x.status] || ["grey", x.status];
  const t = x.topicId && getTopicById(x.topicId);
  const alone = last.by === x.agent;
  return html`<li class="apub-ag__arow">
    <span class="apub-ag__when">${formatDayLabel(last.at)}, ${formatTimeOfDay(last.at)}</span>
    <div>
      <div class="apub-ag__card-meta">
        ${raw(agentChip(x.agent))}
        <span class="ap-status ${color}">${label}</span>
        ${edited(x) && x.status !== "done" ? raw('<span class="ap-status grey no-dot">Edited by you</span>') : ""}
        <span>${alone ? "On its own" : "You"}</span>
      </div>
      <p class="apub-ag__text">${subject(x)}</p>
      ${t ? raw(html`<p class="apub-ag__topic">From the topic: ${topicTitle(t)}</p>`) : ""}
      ${last.note || x.dismissReason ? raw(html`<p class="apub-ag__hint">${last.note || x.dismissReason}</p>`) : ""}
    </div>
    ${canUndo(x)
      ? raw(html`<button type="button" class="ap-button stroked grey" data-apub-ag-undo="${x.id}">Undo</button>`)
      : ""}
  </li>`;
}

// ── The proposal panel (?proposal=) ───────────────────────────────────────────
// The post as it will go out, why, where it comes from; « Ask for changes » opens
// the angles and the field. The footer: one answer, Ask for changes, the rest in ⋯.
export function panel(id, p, ui) {
  const x = getProposal(id);
  if (!x) return null;
  const open = isOpen(x);
  const a = agentOf(x.agent);
  const t = x.topicId && getTopicById(x.topicId);
  const src = x.sourcePostId && getPost(x.sourcePostId);
  const toWrite = x.post && x.post.text == null;
  const d = !x.post || x.planId ? decision(x) : null;
  const canChange = open && x.post && !toWrite;
  const primary = !open
    ? ""
    : toWrite
      ? html`<button type="button" class="ap-button primary orange" data-apub-ag-write="${x.id}">
          <i class="ap-icon-sparkles" aria-hidden="true"></i><span>Write it</span>
        </button>`
      : d
        ? d.primary.items
          ? menu("primary", ui, { label: d.primary.label, cls: "primary blue", items: d.primary.items, up: true })
          : html`<button type="button" class="ap-button primary blue" ${raw(d.primary.attr)}>
              ${d.primary.label}
            </button>`
        : html`<button type="button" class="ap-button primary blue" data-apub-ag-approve="${x.id}">
            ${x.action === "fix-failed" ? "Retry with this fix" : x.slot ? "Schedule" : "Save as draft"}
          </button>`;
  const more = [
    { label: "Not now", attr: `data-apub-ag-snooze="${x.id}"` },
    { label: "Dismiss: why?", attr: `data-apub-ag-dismissask="${x.id}"` },
    t && !x.planId && { label: "Write it in a chat", attr: `data-apub-ag-chat="${x.id}"` },
    x.slot && !toWrite && !d && { label: "Save as draft", attr: `data-apub-ag-draft="${x.id}"` },
  ].filter(Boolean);
  const card = "apub-cal-card apub-cal-panel__section";
  const c = src && x.action === "fix-failed" && x.post ? textChange(x, src) : null;
  return html`<header class="apub-ag-panel__head">
      ${raw(agentAvatar(x.agent, 32))}
      <span class="apub-ag-panel__title">
        <b>${a ? `Proposed by ${a.name}` : "Proposed post"}</b>
        <span>${pbName(x.playbookId)}</span>
      </span>
      ${!open
        ? raw(
            html`<span class="ap-status ${STATUS[x.status]?.[0] || "grey"}"
              >${STATUS[x.status]?.[1] || "Not now"}</span
            >`,
          )
        : ""}
      <button type="button" class="ap-icon-button transparent" data-apub-ag-close aria-label="Close">
        <i class="ap-icon-close"></i>
      </button>
    </header>
    <div class="apub-ag-panel__body">
      ${src && x.action === "fix-failed" && x.post
        ? raw(
            html`<section class="apub-ag-panel__failed" aria-label="The text that failed">
              ${c ? raw('<span class="apub-ag__fix-k">The text that failed</span>') : ""} ${raw(failedPost(x, src, c))}
            </section>`,
          )
        : ""}
      ${x.post
        ? raw(
            html`<section class="apub-cal-card apub-ag-panel__post" aria-label="The post">
              ${toWrite
                ? raw(
                    html`<div class="apub-ag-panel__angle">
                      <span class="apub-ag__slot"
                        ><i class="${networkIcon(x.post.network)}" aria-hidden="true"></i>${networkLabel(
                          x.post.network,
                        )}
                        · No slot yet</span
                      >
                      <span class="apub-ag__fix-k">The angle</span>
                      <h3>${x.angle}</h3>
                    </div>`,
                  )
                : raw(
                    html`${raw(
                        postHead(
                          x.slot?.profileId || src?.profileId,
                          x.post.network,
                          x.action === "fix-failed" ? undefined : (x.slot?.when ?? null),
                          x.goodUntil ? html` · Good until ${formatDayLabel(x.goodUntil)}` : "",
                        ),
                      )}
                      <div class="ap-textarea-field">
                        <textarea
                          class="apub-ag-panel__text"
                          rows="7"
                          aria-label="Post text"
                          data-apub-ag-text="${x.id}"
                          ${open ? "" : "readonly"}
                        >
${p.draft ?? x.post.text}</textarea
                        >
                      </div>`,
                  )}
              ${raw(mediaLine(x.post.media))}
              ${p.message ? raw(html`<p class="apub-ag__hint" role="status">${p.message}</p>`) : ""}
            </section>`,
          )
        : raw(
            html`<section class="${card}">
              <h3>${d.title}</h3>
              ${raw(d.body)}
            </section>`,
          )}
      ${canChange && p.asking
        ? raw(
            html`<section class="${card}" aria-label="Ask for changes">
              <h3>Ask for changes</h3>
              <div class="apub-ag-panel__angles">
                ${ANGLES.map(
                  (g) =>
                    html`<button
                      type="button"
                      class="ap-button stroked grey"
                      data-apub-ag-angle="${g.id}"
                      data-id="${x.id}"
                    >
                      ${g.label}
                    </button>`,
                )}
              </div>
              <div class="apub-ag-panel__askrow">
                <div class="ap-input-group">
                  <input
                    type="text"
                    placeholder="Or say what to change"
                    aria-label="What to change"
                    data-apub-ag-askinput
                  />
                </div>
                <button type="button" class="ap-button stroked grey" data-apub-ag-ask="${x.id}">Ask</button>
              </div>
            </section>`,
          )
        : ""}
      ${p.dismissing === x.id
        ? raw(
            html`<section class="${card}">
              <h3>Dismiss: why?</h3>
              <div class="apub-ag-panel__angles">
                ${DISMISS.map(
                  (r) =>
                    html`<button
                      type="button"
                      class="ap-button stroked grey"
                      data-apub-ag-dismiss="${x.id}"
                      data-reason="${r}"
                    >
                      ${r}
                    </button>`,
                )}
              </div>
              <p class="apub-ag__hint">
                Your answer is about this proposal; the Topic stays as it is in your Topic Feed.
              </p>
            </section>`,
          )
        : ""}
      <section class="${card}">
        <h3>Why I suggest this</h3>
        ${raw(figures(x.why))}
      </section>
      ${t
        ? raw(
            html`<section class="${card} apub-ag-panel__topic">
              <h3>From the Topic</h3>
              ${p.article ? "" : raw(html`<p>${topicTitle(t)}</p>`)}
              <button
                type="button"
                class="ap-link standalone"
                data-apub-ag-article
                aria-expanded="${String(!!p.article)}"
              >
                ${p.article ? "Hide the article" : "Read the article"}
              </button>
              ${p.article ? raw(renderTopicArticle(t, { withPosts: false, headerOpts: { withMenu: false } })) : ""}
            </section>`,
          )
        : ""}
    </div>
    ${open
      ? raw(
          html`<footer class="apub-ag-panel__foot">
            ${raw(menu("more", ui, { label: "More answers", icon: "ap-icon-more", items: more, up: true }))}
            ${canChange
              ? raw(
                  html`<button
                    type="button"
                    class="ap-button stroked grey"
                    data-apub-ag-askopen
                    aria-expanded="${String(!!p.asking)}"
                  >
                    Ask for changes
                  </button>`,
                )
              : ""}
            ${raw(primary)}
          </footer>`,
        )
      : ""}`;
}
