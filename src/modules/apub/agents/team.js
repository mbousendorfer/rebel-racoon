// APub (flag aPub) — the agents page (/publishing/agents), one agent's page
// (/publishing/agents/:agent) and the Activity (/publishing/activity), as HTML.
// mode: html-prototype · latitude: explore · design-guidelines 2.7.0.
//
// The pieces come from prod's agentic Inbox, the only agents prod ships
// (conversation/inbox/…/agentic-inbox): its agent card (name, status, toggle,
// one figure, three named stats, Open), its agent page (back link, title,
// status and toggle, description, stats) and its activity log (When, Agent,
// Item, Profile, Action, By, Undo). Publishing's own layer: a level per action
// (Suggest · Draft · Act), the presets, the Playbooks an agent works on, the
// limits the code enforces. Pure renders; index.js handles every data-apub-ag-*.

import { html, raw, plural, formatDayLabel, formatTimeOfDay } from "../../../utils.js?v=3426";
import { getPost } from "../../../schedule-store.js?v=3426";
import { getContexts, getContextById } from "../../../contexts-store.js?v=3426";
import { getTopicById, topicTitle } from "../../../topics-store.js?v=3426";
import { networkLabel, networkIcon, renderAvatar, getAccountById } from "../../../social-profiles.js?v=3426";
import { CURRENT_USER } from "../../../org.js?v=3426";
import { renderEmptyState } from "../../../components/empty-state.js?v=3426";
import { dsSelect } from "../../../screens/clips/shared.js?v=3426";
import { getProposals } from "../state/proposals.js?v=3426";
import { AGENTS, ACTIONS, PRESETS, GUARDRAILS, agentOf, actionOf } from "./catalog.js?v=3426";
import { isOpen, needsYouCount } from "./needs-you.js?v=3426";
import { OPEN_CARDS, isCard } from "./engine.js?v=3426";
import { getLevel, currentPreset, isOn, getScope } from "./state.js?v=3426";
import { canUndo, isMove } from "./actions.js?v=3426";
import { agentAvatar, accountAvatar, brakes, card, edited } from "./pages.js?v=3426";

const DAY = 86400000;
const recent = (now = Date.now()) => getProposals().filter((x) => x.history.at(-1).at >= now - 14 * DAY);
const free = (id) => ACTIONS.filter((a) => a.agent === id && !a.locked);
const onAct = (id) => free(id).filter((a) => getLevel(a.id) === "act").length;
// Dismissed by you, not dropped by the agent itself (the Planner drops a post in a new version).
const byYou = (x) => x.history.at(-1).by === "u-me";
// « About N more a week handled alone »: half of what you decided in 14 days on its actions now on Act.
const impact = (id) =>
  Math.round(
    recent().filter(
      (x) => x.agent === id && getLevel(x.action) === "act" && ["approved", "dismissed"].includes(x.status),
    ).length / 2,
  );

// ── The figures ──────────────────────────────────────────────────────────────
// Its open proposals, a plan counted once.
function waiting(id, now = Date.now()) {
  const open = getProposals().filter((x) => x.agent === id && isOpen(x, now));
  return new Set(open.map((x) => x.planId || x.id)).size;
}
// On its last 14 days: what you approved untouched, of what you decided; what it
// did alone; what you dismissed. « – » when there's nothing to count (prod).
function record(id) {
  const mine = recent().filter((x) => x.agent === id);
  const approved = mine.filter((x) => x.status === "approved");
  const dismissed = mine.filter((x) => x.status === "dismissed" && byYou(x)).length;
  const decided = approved.length + dismissed;
  const asIs = approved.filter((x) => !edited(x)).length;
  return {
    rate: decided ? `${Math.round((100 * asIs) / decided)}%` : "–",
    rateOf: decided ? `${asIs} of ${decided}` : "",
    alone: mine.filter((x) => x.status === "done").length,
    dismissed,
  };
}
// Since Sunday, like prod's summary.
const sunday = (now = Date.now()) => {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - d.getDay());
  return d.getTime();
};

// How far it goes alone, said as a status: off, asks you first, or acts alone.
function status(id) {
  if (!isOn(id)) return html`<span class="ap-status grey">Off</span>`;
  const n = onAct(id);
  return n
    ? html`<span class="ap-status orange">Acts alone on ${n} of ${plural(free(id).length, "action")}</span>`
    : html`<span class="ap-status grey no-dot">Asks you first</span>`;
}
// The switch's consequence is its tooltip, and its description for the keyboard.
const toggle = (a) => {
  const says = isOn(a.id)
    ? `Turn off ${a.name}. It proposes nothing new.`
    : `Turn on ${a.name}. It goes back to its levels.`;
  return html`<label class="ap-toggle-container" data-tooltip="${says}"
    ><input
      type="checkbox"
      role="switch"
      data-apub-ag-on="${a.id}"
      ${isOn(a.id) ? "checked" : ""}
      aria-label="${a.name} on"
      aria-describedby="apub-on-${a.id}"
    /><i></i><span class="apub-sr" id="apub-on-${a.id}">${says}</span></label
  >`;
};

const tabs = (on) =>
  html`<nav class="ap-tabs apub-team__tabs" aria-label="Agents">
    <div class="ap-tabs-nav">
      ${[
        ["agents", "#/publishing/agents", "Agents"],
        ["activity", "#/publishing/activity", "Activity"],
      ].map(
        ([k, href, label]) =>
          html`<a
            class="ap-tabs-tab${k === on ? " active" : ""}"
            href="${href}"
            ${k === on ? raw('aria-current="page"') : ""}
            >${label}</a
          >`,
      )}
    </div>
  </nav>`;

const empty = (icon, title, body, action = "", level = 3) =>
  renderEmptyState({
    icon: `ap-icon-${icon}`,
    title,
    body,
    actionHtml: action,
    wrapperClass: "session__empty apub-team__empty",
    level,
  });

// ── /publishing/agents ───────────────────────────────────────────────────────
const PRESET_SAYS = {
  cautious: "Cautious: low-risk actions wait for your OK. Everything else is only suggested.",
  balanced: "Balanced: low-risk actions run on their own. Everything else waits for your OK.",
  autonomous: "Autonomous: every action that isn't locked runs on its own.",
  custom: "Custom: you set each action on its agent's page.",
};
const guardrails = () =>
  `A post an agent writes and schedules alone waits ${GUARDRAILS.sendWindowMinutes} minutes so you can stop it, ${GUARDRAILS.postsPerProfilePerDay} posts per profile a day at most, Undo for ${GUARDRAILS.undoMinutes} minutes.`;

export function agents() {
  const preset = currentPreset();
  const total = AGENTS.reduce((n, a) => n + waiting(a.id), 0);
  const since = getProposals({ status: "done" }).filter((x) => x.history.at(-1).at >= sunday()).length;
  const started = getContexts().length > 0;
  const needs = needsYouCount();
  const presets = [...Object.keys(PRESETS), ...(preset === "custom" ? ["custom"] : [])];
  return html`<div class="apub-ag apub-team">
    ${raw(tabs("agents"))} ${raw(brakes())}
    <p class="apub-team__summary">
      ${started
        ? `${plural(total, "open proposal")} across your agents, ${needs} in Needs you · ${since} handled on their own since Sunday`
        : "Your agents start once you have a Playbook: they read its Topic Feed, its posts and your calendar."}
    </p>
    <section class="apub-team__presets" aria-labelledby="apub-presets">
      <div>
        <h2 id="apub-presets">How much your agents do alone</h2>
        <p>${PRESET_SAYS[preset]}</p>
        <p class="apub-team__hint">${guardrails()}</p>
      </div>
      <div class="ap-segmented-control" role="group" aria-labelledby="apub-presets">
        ${presets.map(
          (k) =>
            html`<button
              type="button"
              class="ap-segmented-control__segment${preset === k ? " ap-segmented-control__segment--selected" : ""}"
              aria-pressed="${preset === k}"
              ${raw(k === "custom" ? 'aria-disabled="true"' : `data-apub-ag-preset="${k}"`)}
            >
              <span class="ap-segmented-control__label">${k[0].toUpperCase() + k.slice(1)}</span>
            </button>`,
        )}
      </div>
    </section>
    <section class="apub-team__grid" aria-label="Publishing agents">
      ${AGENTS.map((a) => agentCard(a, started))}
    </section>
  </div>`;
}

// Prod's agent card: who, how far it goes, on or off; the one figure; three named stats; Open.
function agentCard(a, started) {
  const on = isOn(a.id);
  const r = record(a.id);
  const n = waiting(a.id);
  const stat = (label, value) =>
    html`<div>
      <dt>${label}</dt>
      <dd>${value}</dd>
    </div>`;
  return html`<article class="apub-team__card${on ? "" : " is-off"}" aria-labelledby="apub-agent-${a.id}">
    <header class="apub-team__cardhead">
      ${raw(agentAvatar(a.id, 32))}
      <h3 id="apub-agent-${a.id}">${a.name}</h3>
      ${raw(toggle(a))}
    </header>
    <div class="apub-team__state">${raw(status(a.id))}</div>
    <p class="apub-team__does">${a.does}</p>
    ${started
      ? raw(
          html`<p class="apub-team__count">
              <b>${n}</b><span>${n === 1 ? "open proposal" : "open proposals"}${on ? "" : ", still open"}</span>
            </p>
            <p class="apub-team__period">Last 14 days</p>
            <dl class="apub-team__stats">
              ${[
                stat("Approved as is", r.rate),
                stat("Done on its own", r.alone),
                stat("Dismissed by you", r.dismissed),
              ]}
            </dl>`,
        )
      : raw(html`<p class="apub-team__hint">It starts once you have a Playbook.</p>`)}
    <footer>
      <a class="ap-button stroked grey" href="#/publishing/agents/${a.id}" aria-label="Open ${a.name}"
        ><span>Open</span><i class="ap-icon-arrow-right" aria-hidden="true"></i
      ></a>
    </footer>
  </article>`;
}

// ── /publishing/agents/:agent ────────────────────────────────────────────────
const LEVELS = [
  ["suggest", "Suggest"],
  ["draft", "Draft"],
  ["act", "Act"],
];
const RISKS = [
  ["low", "Low risk"],
  ["medium", "Medium risk"],
  ["high", "High risk"],
];

export function agent(id) {
  const a = agentOf(id) || AGENTS[0];
  const on = isOn(a.id);
  const r = record(a.id);
  const open = getProposals().filter((x) => x.agent === a.id && isOpen(x, Date.now()));
  const plans = [...new Set(open.filter((x) => x.planId).map((x) => x.planId))];
  const cards = open.filter((x) => !x.planId && isCard(x));
  // A fix, a better slot, a rule: a decision, opened in its panel.
  const decisions = open.filter((x) => !x.planId && !isCard(x));
  const rows = activityRows({ agent: a.id }).slice(0, 8);
  const mine = ACTIONS.filter((x) => x.agent === a.id);
  // Its own « Always you » actions, and the ones no agent may take (agent: null).
  const locked = ACTIONS.filter((x) => x.locked && (x.agent === a.id || !x.agent));
  const n = onAct(a.id);
  return html`<div class="apub-ag apub-team apub-team--agent">
    <a class="ap-link standalone apub-team__back" href="#/publishing/agents"
      ><i class="ap-icon-arrow-left" aria-hidden="true"></i>Agents</a
    >
    ${raw(brakes())}
    <header class="apub-team__head">
      <div class="apub-team__title">
        ${raw(agentAvatar(a.id, 32))}
        <h2>${a.name}</h2>
        ${raw(status(a.id))} ${raw(toggle(a))}
      </div>
      <p>${a.does} It reads ${a.reads.charAt(0).toLowerCase()}${a.reads.slice(1)}</p>
      <dl class="apub-team__figures">
        <div>
          <dt>Open proposals</dt>
          <dd>${waiting(a.id)}</dd>
        </div>
        <div>
          <dt>Approved as is · last 14 days</dt>
          <dd>${r.rate}${r.rateOf ? raw(html`<small>${r.rateOf}</small>`) : ""}</dd>
        </div>
        <div>
          <dt>Done on its own · last 14 days</dt>
          <dd>${r.alone}</dd>
        </div>
        <div>
          <dt>Dismissed by you · last 14 days</dt>
          <dd>${r.dismissed}</dd>
        </div>
      </dl>
    </header>
    ${on
      ? ""
      : raw(
          html`<div class="ap-infobox info apub-team__off" role="status">
            <i class="ap-icon-info_fill" aria-hidden="true"></i>
            <div class="ap-infobox-content">
              <div class="ap-infobox-texts">
                <span class="ap-infobox-message"
                  >${a.name} is off: it proposes nothing new and does nothing alone. What it proposed stays in Up next,
                  and its levels wait for it.</span
                >
              </div>
            </div>
          </div>`,
        )}
    <div class="apub-team__cols">
      <div class="apub-team__main">
        ${open.length
          ? raw(
              html`<section class="apub-team__section" aria-labelledby="apub-waiting">
                <h3 id="apub-waiting">
                  Its open proposals
                  <span class="ap-counter normal grey">${plans.length + cards.length + decisions.length}</span>
                </h3>
                ${plans.map(
                  (p) =>
                    html`<p class="apub-team__plan">
                      ${raw(agentAvatar(a.id, 24))}<span
                        >The week's plan, ${plural(open.filter((x) => x.planId === p).length, "post")}</span
                      ><a class="ap-button stroked grey" href="#/publishing/plan/${p.replace("plan-", "")}"
                        >Open the plan</a
                      >
                    </p>`,
                )}
                ${decisions.map(
                  (x) =>
                    html`<p class="apub-team__plan">
                      ${raw(agentAvatar(a.id, 24))}<span
                        ><b>${actionOf(x.action)?.label}</b><br />${x.rule?.text || text(x)}</span
                      ><button type="button" class="ap-button stroked grey" data-apub-ag-open="${x.id}">Open</button>
                    </p>`,
                )}
                ${cards.length ? raw(html`<div class="apub-team__cards">${cards.map((x) => card(x))}</div>`) : ""}
              </section>`,
            )
          : ""}
        <section class="apub-team__section" aria-labelledby="apub-may">
          <h3 id="apub-may">What it may do</h3>
          ${RISKS.map(([risk, label]) => {
            const list = mine.filter((x) => !x.locked && x.risk === risk);
            return list.length
              ? html`<div class="apub-team__group">
                  <h4>${label}</h4>
                  <ul class="apub-team__rules">
                    ${list.map(rule)}
                  </ul>
                </div>`
              : "";
          })}
          ${n
            ? raw(
                html`<div class="ap-infobox info" role="status">
                  <i class="ap-icon-info_fill" aria-hidden="true"></i>
                  <div class="ap-infobox-content">
                    <div class="ap-infobox-texts">
                      <span class="ap-infobox-message"
                        >${impact(a.id) ? `About ${impact(a.id)} more a week handled alone. ` : ""}${onActSays(a)}</span
                      >
                    </div>
                  </div>
                </div>`,
              )
            : ""}
          ${locked.length
            ? raw(
                html`<div class="apub-team__group">
                  <h4><i class="ap-icon-lock-on" aria-hidden="true"></i>Always you</h4>
                  <ul class="apub-team__rules">
                    ${locked.map(
                      (x) =>
                        html`<li class="apub-team__rule">
                          <div>
                            <b>${x.label}</b>
                            <p>${x.lockReason}</p>
                          </div>
                        </li>`,
                    )}
                  </ul>
                </div>`,
              )
            : ""}
        </section>
        <section class="apub-team__section" aria-labelledby="apub-did">
          <h3 id="apub-did">What it did</h3>
          ${rows.length
            ? raw(table(rows, { agentColumn: false }))
            : raw(empty("history", "No activity yet", `What ${a.name} does shows up here.`, "", 4))}
          ${rows.length
            ? raw(
                html`<a class="ap-link standalone" href="#/publishing/activity?agent=${a.id}"
                  >See all of ${a.name}'s activity</a
                >`,
              )
            : ""}
        </section>
      </div>
      <aside class="apub-team__side">
        <section class="apub-team__section" aria-labelledby="apub-where">
          <h3 id="apub-where">Where it works</h3>
          ${raw(scope(a))}
        </section>
        <section class="apub-team__section" aria-labelledby="apub-limits">
          <h3 id="apub-limits">Limits</h3>
          <dl class="apub-team__limits">
            <div>
              <dt>Posts per profile a day</dt>
              <dd>${GUARDRAILS.postsPerProfilePerDay} at most</dd>
            </div>
            <div>
              <dt>Before a post it writes alone goes out</dt>
              <dd>${GUARDRAILS.sendWindowMinutes} minutes</dd>
            </div>
            <div>
              <dt>Undo of a post it writes alone</dt>
              <dd>${GUARDRAILS.undoMinutes} minutes</dd>
            </div>
            <div>
              <dt>Proposed posts waiting at once, every agent</dt>
              <dd>${OPEN_CARDS} at most</dd>
            </div>
          </dl>
          <p class="apub-team__hint">The same for every agent, whatever its levels.</p>
        </section>
      </aside>
    </div>
  </div>`;
}

// What its actions on Act do alone, said per kind: a post it writes, a move, a retried fix.
const MOVES = new Set(["best-slot", "clear-clash"]);
function onActSays(a) {
  const acts = free(a.id).filter((x) => getLevel(x.id) === "act");
  return [
    acts.some((x) => !MOVES.has(x.id) && x.id !== "fix-failed") &&
      `A post ${a.name} writes alone waits ${GUARDRAILS.sendWindowMinutes} minutes in Up next so you can stop it, and you can undo it for ${GUARDRAILS.undoMinutes} minutes.`,
    acts.some((x) => MOVES.has(x.id)) && `A post ${a.name} moves alone, you can move back until it goes out.`,
    acts.some((x) => x.id === "fix-failed") &&
      `A post ${a.name} fixes alone is retried 5 minutes later, and the retry can't be undone.`,
  ]
    .filter(Boolean)
    .join(" ");
}

function rule(x) {
  const level = getLevel(x.id);
  return html`<li class="apub-team__rule">
    <div>
      <b>${x.label}</b>
      <p>${x.phrases[level]}</p>
    </div>
    <div class="ap-segmented-control" role="group" aria-label="${x.label}">
      ${LEVELS.map(
        ([k, l]) =>
          html`<button
            type="button"
            class="ap-segmented-control__segment${level === k ? " ap-segmented-control__segment--selected" : ""}"
            aria-pressed="${level === k}"
            data-tooltip="${x.phrases[k]}"
            data-apub-ag-level="${x.id}"
            data-level="${k}"
          >
            <span class="ap-segmented-control__label">${l}</span>
          </button>`,
      )}
    </div>
  </li>`;
}

// The Playbooks it works on. All ticked = every Playbook, the ones you create next included.
function scope(a) {
  const pbs = getContexts();
  if (!pbs.length)
    return html`<p class="apub-team__hint">No Playbook yet. ${a.name} works on every Playbook you create.</p>`;
  const set = getScope(a.id);
  const has = (id) => !set || set.has(id);
  const last = pbs.filter((c) => has(c.id)).length === 1;
  return html`<ul class="apub-team__scope">
      ${pbs.map(
        (c) =>
          html`<li>
            <label class="ap-checkbox-container"
              ><input
                type="checkbox"
                data-apub-ag-scope="${a.id}"
                value="${c.id}"
                ${has(c.id) ? "checked" : ""}
                ${has(c.id) && last ? raw('disabled title="An agent works on one Playbook at least"') : ""}
              /><i></i><span>${c.name}</span></label
            >
          </li>`,
      )}
    </ul>
    <p class="apub-team__hint">
      ${set
        ? `Only these. A new Playbook stays out until you tick it.`
        : "Every Playbook, and the ones you create next."}${last ? " It keeps one at least." : ""}
    </p>`;
}

// ── /publishing/activity ─────────────────────────────────────────────────────
// Derived from the proposals' history (no second journal): what an agent did
// alone, what you approved, edited, dismissed, what was undone; 14 days.
export const WHAT = [
  ["all", "Everything"],
  ["done", "On its own"],
  ["approved", "Approved by you"],
  ["edited", "Edited by you"],
  ["dismissed", "Dismissed by you"],
  ["undone", "Undone"],
];
// What happened, as prod's Action column says it (a verb); who decided is the By column.
function happened(x) {
  if (x.status === "undone") return ["grey", "Undone"];
  if (x.status === "dismissed") return ["grey", byYou(x) ? "Dismissed" : "Dropped"];
  if (isMove(x)) return ["green", "Moved"];
  if (x.action === "fix-failed") return ["green", "Retried"];
  if (x.action === "voice-rule") return ["green", "Approved"];
  if (x.action === "fill-queue") return ["green", "Queued"];
  if (x.history.at(-1).note === "Taken to a chat") return ["green", "Taken to a chat"];
  const post = x.postId && getPost(x.postId);
  // The decision's verb at its time: a post it put on the calendar was scheduled, even once published.
  return ["green", !post ? "Approved" : post.status === "draft" ? "Saved as draft" : "Scheduled"];
}

const playbookOf = (x) => x.playbookId || getPost(x.postId || x.sourcePostId)?.playbookId || null;
function text(x) {
  const src = x.sourcePostId && getPost(x.sourcePostId);
  const post = x.postId && getPost(x.postId);
  if (isMove(x)) return `${x.status === "pending" ? "Move" : "Moved"}: ${src?.text || post?.text || ""}`;
  if (x.action === "fix-failed")
    return `${x.status === "pending" ? "Fix and retry" : "Fixed and retried"}: ${src?.text || x.post?.text || ""}`;
  return post?.text || x.post?.text || x.angle || x.rule?.text || actionOf(x.action)?.label || "";
}

export function activityRows({ what = "all", agent = null, pb = null, q = "" } = {}) {
  const needle = q.trim().toLowerCase();
  return recent()
    .filter((x) => ["approved", "dismissed", "done", "undone"].includes(x.status))
    .filter((x) => !agent || x.agent === agent)
    .filter((x) => !pb || playbookOf(x) === pb)
    .filter(
      (x) =>
        what === "all" || (what === "edited" ? edited(x) : x.status === what && (what !== "dismissed" || byYou(x))),
    )
    .filter((x) => {
      if (!needle) return true;
      const t = x.topicId && getTopicById(x.topicId);
      return [text(x), t && topicTitle(t), agentOf(x.agent)?.name].some((s) => s?.toLowerCase().includes(needle));
    })
    .sort((a, b) => b.history.at(-1).at - a.history.at(-1).at);
}

const dayOf = (t) => {
  const k = Math.round((new Date(new Date().toDateString()) - new Date(new Date(t).toDateString())) / DAY);
  return k === 0 ? "Today" : k === 1 ? "Yesterday" : formatDayLabel(t);
};

export function activity(f) {
  const every = activityRows();
  const rows = activityRows(f);
  const filtered = f.what !== "all" || f.agent || f.pb || f.q.trim();
  const pbs = getContexts();
  const sel = (k, label, options, current, all) =>
    dsSelect({
      label,
      valueHtml: html`${options.find(([id]) => id === current)?.[1] || all}`,
      options: [{ id: `${k}:`, label: all }, ...options.map(([id, l]) => ({ id: `${k}:${id}`, label: l }))],
      attr: "data-apub-ag-pick",
      current: `${k}:${current || ""}`,
    });
  return html`<div class="apub-ag apub-team">
    ${raw(tabs("activity"))} ${raw(brakes())}
    ${every.length
      ? raw(
          html`<div class="apub-team__bar">
              <div class="ap-input-group apub-team__search">
                <i class="ap-icon-search" aria-hidden="true"></i>
                <input
                  type="search"
                  placeholder="Search activity"
                  value="${f.q}"
                  data-apub-ag-search
                  aria-label="Search posts, Topics and agents"
                />
              </div>
              ${raw(sel("what", "Show", WHAT.slice(1), f.what === "all" ? "" : f.what, "Everything"))}
              ${raw(
                sel(
                  "agent",
                  "Agent",
                  AGENTS.map((a) => [a.id, a.name]),
                  f.agent,
                  "All agents",
                ),
              )}
              ${pbs.length > 1
                ? raw(
                    sel(
                      "pb",
                      "Playbook",
                      pbs.map((c) => [c.id, c.name]),
                      f.pb,
                      "All Playbooks",
                    ),
                  )
                : ""}
              ${filtered
                ? raw(
                    html`<button type="button" class="ap-button ghost blue" data-apub-ag-clear>
                      <i class="ap-icon-reset" aria-hidden="true"></i><span>Reset filters</span>
                    </button>`,
                  )
                : ""}
              <span class="apub-team__n">${plural(rows.length, "action")} in the last 14 days</span>
            </div>
            ${rows.length
              ? raw(table(rows))
              : raw(
                  empty(
                    "filter",
                    "No activity with these filters",
                    "Try another search, or reset the filters.",
                    html`<button type="button" class="ap-button stroked grey" data-apub-ag-clear>
                      Reset filters
                    </button>`,
                  ),
                )}`,
        )
      : raw(
          empty(
            "history",
            "No activity yet",
            "What your agents do shows up here: what you approve or dismiss, and what they do on their own.",
            "",
            2,
          ),
        )}
  </div>`;
}

// Prod's activity log, grouped by day: When, Agent, Post, What happened, Profile, By, Undo.
// The post opens: its Calendar panel when it exists, otherwise the proposal's.
function table(rows, { agentColumn = true } = {}) {
  const groups = [];
  for (const x of rows) {
    const d = dayOf(x.history.at(-1).at);
    if (groups.at(-1)?.d !== d) groups.push({ d, rows: [] });
    groups.at(-1).rows.push(x);
  }
  const cols = agentColumn ? 7 : 6;
  return html`<table class="ap-table outer-border header-background apub-team__table">
    <colgroup>
      <col class="apub-team__c-when" />
      ${agentColumn ? raw('<col class="apub-team__c-agent" />') : ""}
      <col />
      <col class="apub-team__c-what" />
      <col class="apub-team__c-profile" />
      <col class="apub-team__c-by" />
      <col class="apub-team__c-end" />
    </colgroup>
    <thead>
      <tr>
        <th scope="col">When</th>
        ${agentColumn ? raw('<th scope="col">Agent</th>') : ""}
        <th scope="col">Post</th>
        <th scope="col">What happened</th>
        <th scope="col">Profile</th>
        <th scope="col">By</th>
        <th scope="col"><span class="apub-sr">Undo</span></th>
      </tr>
    </thead>
    ${groups.map(
      (g) =>
        html`<tbody>
          <tr class="apub-team__day">
            <th colspan="${cols}" scope="rowgroup">
              ${g.d}<span class="ap-counter normal grey">${g.rows.length}</span>
            </th>
          </tr>
          ${g.rows.map((x) => row(x, agentColumn))}
        </tbody>`,
    )}
  </table>`;
}

const profName = (profileId, network) => {
  const acc = profileId && getAccountById(profileId);
  return acc ? `${acc.name} · ${networkLabel(network)}` : networkLabel(network);
};
const finalWhy = (x) =>
  x.action === "fix-failed"
    ? "A retried post can't be undone."
    : isMove(x)
      ? "The post was moved again, or it went out."
      : `Undo lasts ${GUARDRAILS.undoMinutes} minutes, and ends once the post goes out.`;

function row(x, agentColumn) {
  const last = x.history.at(-1);
  const [color, label] = happened(x);
  const t = x.topicId && getTopicById(x.topicId);
  const post = getPost(x.postId || x.sourcePostId);
  const network = post?.network || x.post?.network;
  const profileId = post?.profileId || x.slot?.profileId;
  const alone = last.by === x.agent;
  const reason = last.note || x.dismissReason;
  const a = agentOf(x.agent);
  const undoable = canUndo(x);
  const open = post ? `data-apub-ag-post="${post.id}"` : `data-apub-ag-open="${x.id}"`;
  return html`<tr>
    <td class="apub-team__when">${formatTimeOfDay(last.at)}</td>
    ${agentColumn
      ? raw(
          html`<td>
            <div class="ap-table-cell-content">
              ${raw(agentAvatar(x.agent, 24))}<span class="ap-table-cell-text">${a?.name}</span>
            </div>
          </td>`,
        )
      : ""}
    <td>
      ${raw(
        // A row with no post and no text has nothing to open: plain text, not a button.
        html`<${post || x.post?.text || x.angle ? raw(`button type="button" class="apub-team__post" ${open}`) : raw("span")}>
          <span class="ap-table-cell-text-container">
            <span class="ap-table-cell-text">${text(x)}</span>
            ${
              t
                ? raw(html`<span class="ap-table-cell-description">From the Topic: ${topicTitle(t)}</span>`)
                : getContextById(playbookOf(x))
                  ? raw(html`<span class="ap-table-cell-description">${getContextById(playbookOf(x)).name}</span>`)
                  : ""
            }
          </span>
        </${post || x.post?.text || x.angle ? raw("button") : raw("span")}>`,
      )}
    </td>
    <td>
      <div class="ap-table-cell-text-container">
        <span class="ap-status ${color}">${label}</span>
        ${edited(x) && x.status !== "done" ? raw('<span class="ap-table-cell-description">Edited by you</span>') : ""}
        ${reason ? raw(html`<span class="ap-table-cell-description">“${reason}”</span>`) : ""}
      </div>
    </td>
    <td>
      ${network
        ? raw(
            html`<span
              class="apub-team__profile"
              role="img"
              aria-label="${profName(profileId, network)}"
              data-tooltip="${profName(profileId, network)}"
              >${raw(
                profileId ? accountAvatar(profileId, network, 24) : `<i class="${networkIcon(network)}"></i>`,
              )}</span
            >`,
          )
        : "–"}
    </td>
    <td>
      <div class="ap-table-cell-content apub-team__by">
        ${raw(alone ? agentAvatar(x.agent, 16) : renderAvatar({ initials: CURRENT_USER.initials, size: 16 }))}<span
          >${alone ? "On its own" : "You"}</span
        >
      </div>
    </td>
    <td class="right">
      ${undoable
        ? raw(
            html`<button
              type="button"
              class="ap-link standalone"
              data-apub-ag-undo="${x.id}"
              aria-label="Undo: ${text(x)}"
            >
              Undo
            </button>`,
          )
        : x.status === "done"
          ? raw(
              html`<span class="apub-team__final" data-tooltip="${finalWhy(x)}"
                >Final<span class="apub-sr">: ${finalWhy(x)}</span></span
              >`,
            )
          : ""}
    </td>
  </tr>`;
}
