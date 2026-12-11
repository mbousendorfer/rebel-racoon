// APub (flag aPub) — the agents' surfaces: Up next (/publishing, ?needs=1), the
// week's plan (/publishing/plan/:week), the agents (/publishing/agents[/:agent])
// and their Activity (/publishing/activity). Owned by P3c.
//
// Foundation skeleton: each page lists its real data, nothing more. The handler
// contract is in ../screen.js; the gestures on the Calendar's agentic slots
// arrive in onHook (../hooks.js); the proposal panel (?proposal=<id>) opens over
// any APub surface from overlay().

import { html, raw, formatDayLabel, formatTimeOfDay } from "../../../utils.js?v=3272";
import { getPost, getPosts, dayKey } from "../../../schedule-store.js?v=3272";
import { getTopicById, topicTitle, countToReview } from "../../../topics-store.js?v=3272";
import { getFeedForPlaybook } from "../../../topic-feeds-store.js?v=3272";
import { getContexts, getContextById } from "../../../contexts-store.js?v=3272";
import { getProposals } from "../state/proposals.js?v=3272";
import { AGENTS, ACTIONS, agentOf, actionOf } from "./catalog.js?v=3272";
import { needsYou, lanes } from "./needs-you.js?v=3272";

const when = (ts) => (ts == null ? "No slot" : `${formatDayLabel(ts)}, ${formatTimeOfDay(ts)}`);

// What a proposal is about, in one line: the post, the angle, the rule, or the
// post it fixes or moves.
function subject(p) {
  return p.post?.text || p.angle || p.rule?.text || (p.sourcePostId && getPost(p.sourcePostId)?.text) || p.action;
}

function row(p) {
  const topic = p.topicId && getTopicById(p.topicId);
  return html`<li class="apub-ag__row" data-apub-ag-proposal="${p.id}">
    <b>${agentOf(p.agent)?.name || "You"}</b> · ${subject(p)}
    ${p.planId ? raw(html`<a href="#/publishing/plan/${p.planId.replace("plan-", "")}">Open the plan</a>`) : ""}
    <span class="apub-ag__meta"
      >${actionOf(p.action)?.label} · ${p.level} · ${when(p.slot?.when)} ·
      ${getContextById(p.playbookId)?.name || p.playbookId}${topic ? ` · Topic: ${topicTitle(topic)}` : ""}</span
    >
  </li>`;
}

const list = (title, items) =>
  html`<section class="apub-ag__section">
    <h2>${title} (${items.length})</h2>
    <ul>
      ${items.map(row)}
    </ul>
  </section>`;

function weekBounds(now = new Date()) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const from = d.getTime();
  d.setDate(d.getDate() + 7);
  return { from, to: d.getTime() };
}

function upNext() {
  const { from, to } = weekBounds();
  const published = getPosts({ from, to, status: "published" }).length;
  const scheduled = getPosts({ from, to, status: ["scheduled", "queued"] }).length;
  const toReview = getContexts().reduce((n, c) => n + countToReview(getFeedForPlaybook(c.id)?.id), 0);
  const { ready, toWrite } = lanes();
  return html`<div class="apub-ag">
    <p>
      Published this week: <b>${published}</b> · Scheduled this week: <b>${scheduled}</b> · Topic Feed:
      <b>${toReview}</b> Topics to review
    </p>
    ${raw(list("Needs you", needsYou()))} ${raw(list("Ready to schedule", ready))}
    ${raw(list("From your Topic Feed", toWrite))}
  </div>`;
}

function plan(week) {
  const items = getProposals({ planId: `plan-${week}` }).sort((a, b) => a.slot.when - b.slot.when);
  const days = [...new Set(items.map((p) => dayKey(p.slot.when)))];
  return html`<div class="apub-ag">
    <p>
      ${items.length ? `Planner's plan, v${items[0].planVersion}: ${items.length} posts` : "No plan for this week."}
    </p>
    ${days.map((d) =>
      list(
        formatDayLabel(items.find((p) => dayKey(p.slot.when) === d).slot.when),
        items.filter((p) => dayKey(p.slot.when) === d),
      ),
    )}
  </div>`;
}

function agents(selected) {
  const agent = agentOf(selected) || AGENTS[0];
  return html`<div class="apub-ag">
    <ul>
      ${AGENTS.map(
        (a) =>
          html`<li>
            <a href="#/publishing/agents/${a.id}">${a.name}</a>${a.id === agent.id ? " (open)" : ""}: ${a.does}
          </li>`,
      )}
    </ul>
    <section class="apub-ag__section">
      <h2>${agent.name}</h2>
      <p>${agent.reads}</p>
      <ul>
        ${ACTIONS.filter((x) => x.agent === agent.id).map(
          (x) => html`<li>${x.label}: ${x.locked ? "Always you" : x.level} (${x.risk} risk)</li>`,
        )}
      </ul>
    </section>
  </div>`;
}

function activity() {
  const rows = getProposals({ status: ["approved", "dismissed", "done", "undone"] }).sort(
    (a, b) => b.history.at(-1).at - a.history.at(-1).at,
  );
  return html`<div class="apub-ag">${raw(list("Last 14 days", rows))}</div>`;
}

export function render(target, ctx) {
  const page = { upnext: upNext, plan: () => plan(ctx.params.week), agents: () => agents(ctx.params.agent) }[
    ctx.surface
  ];
  target.innerHTML = (page || activity)();
}
