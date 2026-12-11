// APub (flag aPub) — the Calendar (/calendar?view=&date=). Owned by P3a, with
// the post panel: `?post=<id>` (a post) or `?post=new` (Create post, the same
// panel empty; `&date=`, `&profile=`, `&media=<asset ids>` prefill it) opens over
// any APub surface from overlay().
//
// Foundation skeleton: the week of `?date=` (today by default), its notes, its
// posts by day, and the agentic slots with the hooks of ../hooks.js, so the
// agents can wire them before the real Calendar lands.

import { html, raw, formatDayLabel, formatTimeOfDay } from "../../../utils.js?v=3272";
import { getPosts, dayKey } from "../../../schedule-store.js?v=3272";
import { getProposals } from "../state/proposals.js?v=3272";
import { notesBetween } from "../state/collections.js?v=3272";
import { agentOf } from "../agents/catalog.js?v=3272";
import { HOOKS } from "../hooks.js?v=3272";

// Rejected = unapproved + approvalRejected; To approve = unapproved.
const STATUS = {
  draft: "Draft",
  scheduled: "Scheduled",
  queued: "Queued",
  unapproved: "To approve",
  pending: "Publishing",
  published: "Published",
  failed: "Failed",
};
const statusOf = (p) => (p.approvalRejected ? "Rejected" : STATUS[p.status]);

function weekOf(dateKey) {
  const d = dateKey ? new Date(`${dateKey}T00:00`) : new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + i).getTime());
}

function postRow(p, moves) {
  const move = moves.get(p.id);
  const by = move && agentOf(move.agent)?.name;
  const from = move?.history.find((h) => h.from != null)?.from;
  return html`<li ${raw(move ? `${HOOKS.moved}="${move.id}" data-apub-from="${from ?? ""}"` : "")}>
    ${formatTimeOfDay(p.when)} · ${p.network} · ${statusOf(p)} · ${p.text}
    ${move ? raw(html`<span>Moved by ${by}${from ? ` from ${formatTimeOfDay(from)}` : ""}</span>`) : ""}
  </li>`;
}

const ghostRow = (x) =>
  html`<li ${raw(`${HOOKS.proposal}="${x.id}"${x.planId ? ` ${HOOKS.plan}="${x.planId}"` : ""}`)}>
    ${formatTimeOfDay(x.slot.when)} · ${x.post?.network} ·
    ${x.planId ? "To approve, in the week's plan" : `Proposed by ${agentOf(x.agent)?.name}`} · ${x.post?.text}
  </li>`;

export function render(target, ctx) {
  const days = weekOf(ctx.query.get("date"));
  const from = days[0];
  const to = days[6] + 86400000;
  const posts = getPosts({ from, to });
  const ghosts = getProposals({ from, to, status: "pending" }).filter((x) => x.level === "draft" && x.post);
  // A move an agent made alone, shown on the post it moved.
  const moves = new Map(
    getProposals({ status: "done" })
      .filter((x) => x.sourcePostId && ["best-slot", "clear-clash"].includes(x.action))
      .map((x) => [x.sourcePostId, x]),
  );
  const now = Date.now();
  target.innerHTML = html`<div class="apub-cal">
    <p>${formatDayLabel(from)} to ${formatDayLabel(days[6])}</p>
    ${notesBetween(from, to).map((n) => html`<p>Note · ${n.title} (${n.color})</p>`)}
    ${days.map((day) => {
      const key = dayKey(day);
      return html`<section class="apub-cal__day">
        <h2>${formatDayLabel(day)}</h2>
        <ul>
          ${key === dayKey(now) ? raw(html`<li ${raw(`${HOOKS.now}="${now}"`)}>Now ${formatTimeOfDay(now)}</li>`) : ""}
          ${posts.filter((p) => dayKey(p.when) === key).map((p) => postRow(p, moves))}
          ${ghosts.filter((x) => dayKey(x.slot.when) === key).map(ghostRow)}
        </ul>
      </section>`;
    })}
  </div>`;
}
