// APub (flag aPub) — the agents' pages as HTML: Up next (+ Needs you), the week's
// plan, the agents, the Activity, and the proposal panel. Pure renders of the
// stores and of `ui` (index.js's view state); every gesture is a data-apub-ag-*
// attribute that index.js handles.

import { html, raw, formatDayLabel, formatTimeOfDay, plural } from "../../../utils.js?v=3296";
import { getPost, getPosts } from "../../../schedule-store.js?v=3296";
import { getTopicById, topicTitle, countToReview } from "../../../topics-store.js?v=3296";
import { getFeedForPlaybook } from "../../../topic-feeds-store.js?v=3296";
import { getContexts, getContextById } from "../../../contexts-store.js?v=3296";
import { networkLabel, networkIcon } from "../../../social-profiles.js?v=3296";
import { renderTopicArticle } from "../../../topic-article.js?v=3296";
import { renderEmptyState } from "../../../components/empty-state.js?v=3296";
import { getProposals, getProposal } from "../state/proposals.js?v=3296";
import { get as getCollection } from "../state/collections.js?v=3296";
import { AGENTS, ACTIONS, PRESETS, GUARDRAILS, agentOf, actionOf } from "./catalog.js?v=3296";
import { needsYou, lanes, isOpen } from "./needs-you.js?v=3296";
import { getLevel, currentPreset, isPaused, getAlert, holdReason } from "./state.js?v=3296";
import { ANGLES, STOP_REASONS, PLAN_CHANGES, planItems, canUndo, isMove } from "./actions.js?v=3296";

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
const agentChip = (id) => {
  const a = agentOf(id);
  return a
    ? html`<span class="apub-ag__agent"><i class="${a.icon}" aria-hidden="true"></i>${a.name}</span>`
    : html`<span class="apub-ag__agent">You</span>`;
};
const net = (network) =>
  html`<span class="apub-ag__net"
    ><i class="${networkIcon(network)}" aria-hidden="true"></i>${networkLabel(network)}</span
  >`;
const figures = (why) =>
  html`<ul class="apub-ag__why">
    ${why.map((w) => html`<li><b>${w.value}</b> ${w.label}</li>`)}
  </ul>`;
const topicLine = (id) => {
  const t = id && getTopicById(id);
  return t
    ? html`<p class="apub-ag__topic">
        <i class="ap-icon-bookmark" aria-hidden="true"></i>From the topic: ${topicTitle(t)}
      </p>`
    : "";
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
      <header class="apub-ag__head">
        <a class="ap-link" href="#/publishing"><i class="ap-icon-chevron-left" aria-hidden="true"></i> Up next</a>
      </header>
      ${raw(brakes())}${raw(needsCard(queue, ui))}
    </div>`;
  return html`<div class="apub-ag">
    ${raw(brakes())}
    <section class="apub-ag__summary">
      <p class="apub-ag__lede">
        ${alone.length
          ? raw(
              html`Since yesterday, your agents did ${plural(alone.length, "thing")} on their own.
                <button type="button" class="ap-link" data-apub-ag-see aria-expanded="${String(!!ui.see)}">
                  ${ui.see ? "Hide them" : "See them"}
                </button>`,
            )
          : "Since yesterday, your agents did nothing on their own."}
      </p>
      ${ui.see
        ? raw(
            html`<ul class="apub-ag__alone">
              ${alone.map(activityRow)}
            </ul>`,
          )
        : ""}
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
    </section>
    <section class="apub-ag__section" aria-labelledby="apub-needs">
      <header class="apub-ag__head">
        <h2 id="apub-needs">Needs you <span class="apub-ag__count">${queue.length}</span></h2>
        ${queue.length ? raw(html`<a class="ap-link" href="#/publishing?needs=1">Full screen</a>`) : ""}
      </header>
      ${raw(needsCard(queue, ui))}
    </section>
    <section class="apub-ag__section" aria-labelledby="apub-ready">
      <header class="apub-ag__head">
        <h2 id="apub-ready">Ready to schedule <span class="apub-ag__count">${ready.length}</span></h2>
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
        <h2 id="apub-write">From your Topic Feed <span class="apub-ag__count">${toWrite.length}</span></h2>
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

// A proposed post, in a lane.
function card(x) {
  const toWrite = x.post?.text == null;
  return html`<article class="apub-ag__card" data-apub-ag-open="${x.id}" tabindex="0">
    <div class="apub-ag__card-meta">
      ${raw(agentChip(x.agent))} ${raw(net(x.post.network))}
      <span>${toWrite ? pbName(x.playbookId) : at(x.slot?.when)}</span>
    </div>
    ${toWrite
      ? raw(html`<p class="apub-ag__angle"><span>Angle</span> ${x.angle}</p>`)
      : raw(html`<p class="apub-ag__text">${x.post.text}</p>`)}
    ${raw(topicLine(x.topicId))}
    ${x.why[0] ? raw(html`<p class="apub-ag__fig"><b>${x.why[0].value}</b> ${x.why[0].label}</p>`) : ""}
    <div class="apub-ag__actions">
      ${toWrite
        ? raw(
            html`<button type="button" class="ap-button primary orange" data-apub-ag-write="${x.id}">
              <i class="ap-icon-sparkles" aria-hidden="true"></i><span>Write it</span>
            </button>`,
          )
        : raw(
            html`<button type="button" class="ap-button primary blue" data-apub-ag-approve="${x.id}">Schedule</button>`,
          )}
    </div>
  </article>`;
}

// ── Needs you: one card at a time ────────────────────────────────────────────
function needsCard(queue, ui) {
  if (!queue.length)
    return empty(
      "rounded-check",
      "You're caught up",
      "When an agent needs a decision, it waits here, most urgent first.",
    );
  const i = Math.min(ui.needs, queue.length - 1);
  const x = queue[i];
  const d = decision(x);
  const nav = html`<span class="apub-ag__pager">
    <span><b>${i + 1}</b> of ${queue.length}</span>
    <button
      type="button"
      class="ap-icon-button transparent"
      data-apub-ag-step="-1"
      aria-label="Previous (K)"
      ${queue.length < 2 ? "disabled" : ""}
    >
      <i class="ap-icon-chevron-left"></i>
    </button>
    <button
      type="button"
      class="ap-icon-button transparent"
      data-apub-ag-step="1"
      aria-label="Next (J)"
      ${queue.length < 2 ? "disabled" : ""}
    >
      <i class="ap-icon-chevron-right"></i>
    </button>
  </span>`;
  return html`<article class="apub-ag__decision" aria-live="polite">
    <header class="apub-ag__card-meta">
      ${raw(agentChip(x.agent))}<span>${pbName(x.playbookId)}</span>${raw(nav)}
    </header>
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
      <button type="button" class="ap-button transparent grey" data-apub-ag-why aria-expanded="${String(!!ui.why)}">
        Why?
      </button>
      ${d.others.length
        ? raw(
            html`<button
              type="button"
              class="ap-button stroked grey"
              data-apub-ag-others
              aria-expanded="${String(!!ui.others)}"
            >
              <span>Other ways</span><i class="ap-icon-chevron-${ui.others ? "up" : "down"}"></i>
            </button>`,
          )
        : ""}
      <button type="button" class="ap-button primary blue" ${raw(d.primary.attr)}>${d.primary.label}</button>
    </div>
    ${ui.others && d.others.length
      ? raw(
          html`<div class="apub-ag__others">
            ${d.others.map(
              (o) => html`<button type="button" class="ap-filter-chip" ${raw(o.attr)}>${o.label}</button>`,
            )}
          </div>`,
        )
      : ""}
    <p class="apub-ag__keys">J next · K previous · A: ${d.primary.label}</p>
  </article>`;
}

// One decision per kind: a title, what to see, the visible answer and the others.
export function decision(x) {
  const post = x.postId && getPost(x.postId);
  const src = x.sourcePostId && getPost(x.sourcePostId);
  if (x.status === "done" && post) {
    return {
      title: `Going out at ${formatTimeOfDay(post.when)}: ${networkLabel(post.network)}`,
      body: html`<p class="apub-ag__text">${post.text}</p>
        <p class="apub-ag__hint">It goes out at ${formatTimeOfDay(post.when)} unless you stop it.</p>`,
      primary: { label: "Let it go out", attr: `data-apub-ag-letgo="${post.id}"` },
      others: STOP_REASONS.map((r) => ({
        label: `Stop: ${r.toLowerCase()}`,
        attr: `data-apub-ag-stop="${post.id}" data-reason="${r}"`,
      })),
    };
  }
  if (x.action === "fix-failed")
    return {
      title: `${networkLabel(src?.network)} post failed`,
      body: html`<p class="apub-ag__failure">${src?.failure?.message || "It failed."}</p>
        <p class="apub-ag__hint">The fix I'd retry:</p>
        <p class="apub-ag__text">${x.post.text}</p>
        ${x.post.media.length
          ? raw(
              html`<p class="apub-ag__media">
                <i class="ap-icon-image" aria-hidden="true"></i>${x.post.media.map((m) => m.name).join(", ")}
              </p>`,
            )
          : ""}`,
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
      body: html`<p class="apub-ag__text">${src?.text}</p>
        <p class="apub-ag__hint">Now at ${at(src?.when)} on ${networkLabel(src?.network)}.</p>`,
      primary: { label: "Move it", attr: `data-apub-ag-approve="${x.id}"` },
      others: [
        {
          label: `Keep it at ${formatTimeOfDay(src?.when)}`,
          attr: `data-apub-ag-dismiss="${x.id}" data-reason="Kept its time"`,
        },
      ],
    };
  if (x.action === "voice-rule")
    return {
      title: `Add this to your ${networkLabel(x.rule.network)} voice?`,
      body: html`<p class="apub-ag__text">${x.rule.text}</p>
        <p class="apub-ag__hint">Your Playbook changes only when you add it there.</p>`,
      primary: { label: `Open ${networkLabel(x.rule.network)} voice`, attr: `data-apub-ag-approve="${x.id}"` },
      others: [{ label: "Keep my voice as it is", attr: `data-apub-ag-dismiss="${x.id}" data-reason="Not a rule"` }],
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
    body: html`<p class="apub-ag__text">${x.post?.text || x.angle || ""}</p>`,
    primary: { label: "Open", attr: `data-apub-ag-open="${x.id}"` },
    others: [],
  };
}

// ── The week's plan ──────────────────────────────────────────────────────────
export function plan(week, ui) {
  const planId = `plan-${week}`;
  const items = planItems(planId);
  const start = weekOfKey(week);
  const head = html`<header class="apub-ag__head">
    <a class="ap-link" href="#/publishing"><i class="ap-icon-chevron-left" aria-hidden="true"></i> Up next</a>
  </header>`;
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
    <section class="apub-ag__summary">
      <h2>Week of ${formatDayLabel(start)}</h2>
      <p>
        ${raw(agentChip("planner"))} ${v > 1 ? `Version ${v} · ` : ""}${plural(pending.length, "post")} on
        ${plural(nets.size, "network")}, for ${plural(days.length, "empty day")}
      </p>
    </section>
    <section class="apub-ag__section apub-ag__impact">
      <h3>What changes if you approve now</h3>
      <ul>
        <li><b>${ticked.length}</b> posts go in the calendar as Scheduled</li>
        <li><b>${usedTopics}</b> Topics are marked Used in your Topic Feed</li>
        <li><b>${pending.length - ticked.length}</b> unticked posts are dropped</li>
      </ul>
      ${v > 1 && changed.length
        ? raw(
            html`<p class="apub-ag__hint">
              What changed in v${v}: ${plural(changed.length, "post")} rewritten or moved, shown under each post.
            </p>`,
          )
        : ""}
    </section>
    ${days.map((d) => {
      const list = pending.filter((x) => new Date(x.slot.when).toDateString() === d);
      return html`<section class="apub-ag__day">
        <h3>${formatDayLabel(list[0].slot.when)}</h3>
        <ul>
          ${list.map((x) => planRow(x, !ui.unticked.has(x.id)))}
        </ul>
      </section>`;
    })}
    <footer class="apub-ag__planbar">
      <span>${ticked.length} of ${pending.length} posts selected</span>
      <div class="apub-ag__actions">
        <button type="button" class="ap-button transparent grey" data-apub-ag-reject="${planId}">Reject</button>
        <button
          type="button"
          class="ap-button stroked grey"
          data-apub-ag-changes
          aria-expanded="${String(!!ui.changes)}"
        >
          <span>Request changes</span><i class="ap-icon-chevron-${ui.changes ? "up" : "down"}"></i>
        </button>
        <button
          type="button"
          class="ap-button primary blue"
          data-apub-ag-approveplan="${planId}"
          ${ticked.length ? "" : "disabled"}
        >
          Approve plan (${ticked.length} of ${pending.length})
        </button>
      </div>
      ${ui.changes
        ? raw(
            html`<div class="apub-ag__others">
              ${PLAN_CHANGES.map(
                (c) =>
                  html`<button
                    type="button"
                    class="ap-filter-chip"
                    data-apub-ag-planchange="${c.id}"
                    data-plan="${planId}"
                  >
                    ${c.label}
                  </button>`,
              )}
            </div>`,
          )
        : ""}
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
    <div>
      <div class="apub-ag__card-meta">
        ${formatTimeOfDay(x.slot.when)} ${raw(net(x.post.network))} ${from ? raw(html`<span>${from}</span>`) : ""}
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
  return html`<div class="apub-ag apub-ag--agents">
    ${raw(brakes())}
    <section class="apub-ag__summary apub-ag__controls">
      <div>
        <h2>How much your agents do alone</h2>
        <div class="ap-segmented-control" role="radiogroup" aria-label="Preset">
          ${Object.keys(PRESETS).map(
            (k) =>
              html`<button
                type="button"
                class="ap-segmented-control__segment${preset === k ? " ap-segmented-control__segment--selected" : ""}"
                role="radio"
                aria-checked="${preset === k}"
                data-apub-ag-preset="${k}"
              >
                <span class="ap-segmented-control__label">${k[0].toUpperCase() + k.slice(1)}</span>
              </button>`,
          )}
        </div>
        <p class="apub-ag__hint">
          ${preset === "custom" ? "A custom mix: each action has its own level. " : ""}${more
            ? `About ${more} more a week handled alone.`
            : ""}
          Anything published alone waits ${GUARDRAILS.sendWindowMinutes} minutes, ${GUARDRAILS.postsPerProfilePerDay}
          posts per profile a day at most, Undo for ${GUARDRAILS.undoMinutes} minutes.
        </p>
      </div>
      ${isPaused()
        ? ""
        : raw(
            html`<button type="button" class="ap-button stroked grey" data-apub-ag-pause>
              <i class="ap-icon-pause" aria-hidden="true"></i><span>Pause all publishing</span>
            </button>`,
          )}
    </section>
    <div class="apub-ag__split">
      <nav class="apub-ag__list" aria-label="Publishing agents">
        ${AGENTS.map(
          (a) =>
            html`<a
              class="apub-ag__listitem${a.id === agent.id ? " is-active" : ""}"
              href="#/publishing/agents/${a.id}"
              ${a.id === agent.id ? raw('aria-current="page"') : ""}
            >
              <i class="${a.icon}" aria-hidden="true"></i>
              <span><b>${a.name}</b><small>${a.does}</small></span>
            </a>`,
        )}
      </nav>
      <section class="apub-ag__detail">
        <h2>${agent.name}</h2>
        <p>${agent.does} ${agent.reads}</p>
        <h3>Last 14 days</h3>
        <dl class="apub-ag__counters">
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
        <h3>What it may do</h3>
        <ul class="apub-ag__rules">
          ${ACTIONS.filter((x) => x.agent === agent.id).map(actionRow)}
        </ul>
        <p><a class="ap-link" href="#/publishing/activity?agent=${agent.id}">See ${agent.name}'s activity</a></p>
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
  ["dismissed", "Rejected"],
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
    html`<button type="button" class="ap-filter-chip${cur ? " blue" : ""}" aria-pressed="${cur}" ${raw(attr)}>
      ${l}
    </button>`;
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
  approved: ["blue", "Approved by you"],
  dismissed: ["grey", "Rejected"],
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
export function panel(id, ui) {
  const x = getProposal(id);
  if (!x) return null;
  const open = isOpen(x);
  const t = x.topicId && getTopicById(x.topicId);
  const src = x.sourcePostId && getPost(x.sourcePostId);
  const toWrite = x.post && x.post.text == null;
  const d = !x.post || x.planId ? decision(x) : null;
  const primary = !open
    ? ""
    : toWrite
      ? html`<button type="button" class="ap-button primary orange" data-apub-ag-write="${x.id}">
          <i class="ap-icon-sparkles" aria-hidden="true"></i><span>Write it</span>
        </button>`
      : d
        ? html`<button type="button" class="ap-button primary blue" ${raw(d.primary.attr)}>${d.primary.label}</button>`
        : html`<button type="button" class="ap-button primary blue" data-apub-ag-approve="${x.id}">
            ${x.slot ? "Schedule" : "Save as draft"}
          </button>`;
  return html`<header class="apub-ag-panel__head">
      <span class="apub-ag-panel__title">
        ${raw(agentChip(x.agent))}
        <span>${pbName(x.playbookId)}</span>
      </span>
      <button type="button" class="ap-icon-button transparent" data-apub-ag-close aria-label="Close">
        <i class="ap-icon-close"></i>
      </button>
    </header>
    <div class="apub-ag-panel__body">
      ${!open
        ? raw(html`<p class="ap-status ${STATUS[x.status]?.[0] || "grey"}">${STATUS[x.status]?.[1] || "Not now"}</p>`)
        : ""}
      ${x.post
        ? raw(
            html`<section class="apub-ag-panel__post">
              <div class="apub-ag__card-meta">
                ${raw(net(x.post.network))}<span>${at(x.slot?.when)}</span> ${x.goodUntil
                  ? raw(html`<span>Good until ${formatDayLabel(x.goodUntil)}</span>`)
                  : ""}
              </div>
              ${toWrite
                ? raw(html`<p class="apub-ag__angle"><span>Angle</span> ${x.angle}</p>`)
                : raw(
                    html`<div class="ap-textarea-field">
                      <textarea
                        class="apub-ag-panel__text"
                        rows="6"
                        aria-label="Post text"
                        data-apub-ag-text="${x.id}"
                        ${open ? "" : "readonly"}
                      >
${ui.draft ?? x.post.text}</textarea
                      >
                    </div>`,
                  )}
              ${x.post.media?.length
                ? raw(
                    html`<p class="apub-ag__media">
                      <i class="ap-icon-image" aria-hidden="true"></i>${x.post.media.map((m) => m.name).join(", ")}
                    </p>`,
                  )
                : ""}
            </section>`,
          )
        : raw(
            html`<section>
              <h3>${d.title}</h3>
              ${raw(d.body)}
            </section>`,
          )}
      ${src && x.action === "fix-failed"
        ? raw(html`<p class="apub-ag__failure">${src.failure?.message || ""}</p>`)
        : ""}
      <section>
        <h3>Why I suggest this</h3>
        ${raw(figures(x.why))}
      </section>
      ${t
        ? raw(
            html`<section class="apub-ag-panel__topic">
              <h3>From the topic</h3>
              ${ui.article ? "" : raw(html`<p>${topicTitle(t)}</p>`)}
              <button type="button" class="ap-link" data-apub-ag-article aria-expanded="${String(!!ui.article)}">
                ${ui.article ? "Hide the article" : "Read the article"}
              </button>
              ${ui.article ? raw(renderTopicArticle(t, { withPosts: false, headerOpts: { withMenu: false } })) : ""}
            </section>`,
          )
        : ""}
      ${open && x.post && !toWrite
        ? raw(
            html`<section>
              <h3>Change it</h3>
              <div class="apub-ag__others">
                ${ANGLES.map(
                  (g) =>
                    html`<button type="button" class="ap-filter-chip" data-apub-ag-angle="${g.id}" data-id="${x.id}">
                      ${g.label}
                    </button>`,
                )}
              </div>
              <div class="apub-ag-panel__ask">
                <div class="ap-input-group">
                  <input type="text" placeholder="Ask for changes" aria-label="Ask for changes" data-apub-ag-askinput />
                </div>
                <button type="button" class="ap-button stroked grey" data-apub-ag-ask="${x.id}">Ask</button>
              </div>
              ${ui.message ? raw(html`<p class="apub-ag__hint" role="status">${ui.message}</p>`) : ""}
            </section>`,
          )
        : ""}
      ${ui.dismissing === x.id
        ? raw(
            html`<section>
              <h3>Dismiss: why?</h3>
              <div class="apub-ag__others">
                ${DISMISS.map(
                  (r) =>
                    html`<button type="button" class="ap-filter-chip" data-apub-ag-dismiss="${x.id}" data-reason="${r}">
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
    </div>
    ${open
      ? raw(
          html`<footer class="apub-ag-panel__foot">
            <button type="button" class="ap-button transparent grey" data-apub-ag-snooze="${x.id}">Not now</button>
            <button type="button" class="ap-button stroked grey" data-apub-ag-dismissask="${x.id}">Dismiss</button>
            ${t && !x.planId
              ? raw(
                  html`<button type="button" class="ap-button stroked grey" data-apub-ag-chat="${x.id}">
                    Write it in a chat
                  </button>`,
                )
              : ""}
            ${x.slot && !toWrite && !d
              ? raw(
                  html`<button type="button" class="ap-button stroked grey" data-apub-ag-draft="${x.id}">
                    Save as draft
                  </button>`,
                )
              : ""}
            ${raw(primary)}
          </footer>`,
        )
      : ""}`;
}
