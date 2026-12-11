// APub (flag aPub) — the agents' engine: what each of the five agents would
// propose, from plain data. Pure and deterministic: no store, no DOM, no clock
// (`world.now` is the clock), so `npm run check:apub` runs it in node on the seed.
// run.js builds the world from the stores and writes what comes out.
//
// world = {
//   now,
//   topics     [{ ...a Topic, playbookId (its feed's), trending, toReview }]
//              (never an ignored one: the adapter drops them),
//   posts      the publishing store's posts,
//   proposals  every proposal, any status,
//   notes, assets   collections.js,
//   levels     { actionId: suggest · draft · act },
//   optimal    { network: { dow (sunday-first), hours } } + fallback,
//   cadence    { playbookId: dow list (sunday-first) },
// }
// Each agent returns proposal fields (addProposal's input), never more than its
// `limit`. A Topic or a post cited by any proposal, whatever its status, is never
// cited again: it is how an agent that acted alone keeps its Topics without
// touching them (markUsed is the human's, in actions.js).

import { actionOf, GUARDRAILS } from "./catalog.js?v=3287";
import { compactNumber } from "../../../utils.js?v=3287";

const H = 3600000;
const DAY = 24 * H;
export const OPEN_CARDS = 8;
const GOING_OUT = new Set(["scheduled", "queued", "unapproved", "pending"]);
// A proposal that moves or fixes a post takes no extra place in the day.
const ADDS_POST = (x) => !["best-slot", "clear-clash", "fix-failed", "voice-rule"].includes(x.action);

export const isOpen = (x, now) =>
  x.status === "pending" || (x.status === "snoozed" && x.snoozedUntil != null && x.snoozedUntil <= now);
export const isCard = (x) => !actionOf(x.action)?.needsYou;
// A locked action never leaves Suggest.
export function levelOf(levels, actionId) {
  const a = actionOf(actionId);
  return a?.locked ? "suggest" : levels?.[actionId] || a?.level || "suggest";
}

const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
const goesOut = (p) => p.when != null && GOING_OUT.has(p.status) && !p.approvalRejected;
export const localDay = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const firstSentence = (s = "") => (s.match(/^.*?[.!?](\s|$)/)?.[0] || s).trim();

// What takes a place on a profile: posts that go out, and open proposals on a slot.
function placesOn(world, profileId) {
  return [
    ...world.posts.filter((p) => p.profileId === profileId && goesOut(p)).map((p) => p.when),
    ...world.proposals
      .filter((x) => isOpen(x, world.now) && ADDS_POST(x) && x.slot?.profileId === profileId && x.slot.when != null)
      .map((x) => x.slot.when),
  ];
}
export const loadOn = (world, profileId, ts) => placesOn(world, profileId).filter((w) => sameDay(w, ts)).length;

// The profile's best time with room: a best day and hour of its network, at least
// an hour from now, under 3 posts that day, an hour from any other post on it.
export function slotFor(world, { profileId, network }, from = world.now + H, days = 14) {
  const map = world.optimal[network] || world.optimal.fallback;
  const places = placesOn(world, profileId);
  for (let i = 0; i < days; i++) {
    const d = new Date(from);
    d.setDate(d.getDate() + i);
    if (!map.dow.includes(d.getDay())) continue;
    const that = places.filter((w) => sameDay(w, d.getTime()));
    if (that.length >= GUARDRAILS.postsPerProfilePerDay) continue;
    for (const h of [...map.hours].sort((a, b) => a - b)) {
      d.setHours(h, 0, 0, 0);
      const when = d.getTime();
      if (when >= from && that.every((w) => Math.abs(w - when) >= H)) return when;
    }
  }
  return null;
}

// The profiles a Playbook publishes on: the ones its own posts went to, busiest
// first. Never the other way round (a profile has no Playbook).
export function profilesOf(world, playbookId) {
  const n = new Map();
  for (const p of world.posts)
    if (p.playbookId === playbookId && p.profileId) {
      const k = `${p.profileId}|${p.network}`;
      n.set(k, (n.get(k) || 0) + 1);
    }
  return [...n]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([k]) => ({ profileId: k.split("|")[0], network: k.split("|")[1] }));
}

export const cited = (world) =>
  new Set(world.proposals.flatMap((x) => [x.topicId, x.sourcePostId, x.sourceAssetId, x.sourceNoteId]).filter(Boolean));

// ── What a Topic gives: figures, a post, an angle ───────────────────────────
function topicWhy(t) {
  const top = [...(t.posts || [])].sort((a, b) => b.likes - a.likes)[0];
  return [
    top && { value: compactNumber(top.likes), label: `likes on ${top.author?.name || "the top"} post in this Topic` },
    { value: String((t.posts || []).length), label: "posts in the Topic" },
  ].filter(Boolean);
}
const title = (t) => t.article?.title || t.headline || "";
export const topicPost = (t) => {
  const take = firstSentence(t.summary);
  return `${title(t)}.\n\nWhat we take from it: ${take.charAt(0).toLowerCase()}${take.slice(1)}`;
};
const topicAngle = (t) => firstSentence((t.article?.paragraphs || []).at(-1) || t.relevance);

const P = (network, text, extra = {}) => ({ network, text, format: "feed", media: [], labels: [], ...extra });

function base(world, agent, action, playbookId, fields) {
  return {
    agent,
    action,
    playbookId,
    level: levelOf(world.levels, action),
    createdAt: world.now,
    confidence: 0.7,
    ...fields,
  };
}

// ── The five agents ─────────────────────────────────────────────────────────
// Trends: a Trending Topic to review → a post, written, on its Playbook's best slot.
export function trends(world, limit = 1) {
  const used = cited(world);
  const out = [];
  for (const t of world.topics.filter((x) => x.trending && x.toReview && !used.has(x.id))) {
    if (out.length >= limit) break;
    const profile = profilesOf(world, t.playbookId).find((p) => slotFor(world, p) != null);
    if (!profile) continue;
    const when = slotFor(world, profile);
    out.push(
      base(world, "trends", "post-trend", t.playbookId, {
        topicId: t.id,
        slot: { when, profileId: profile.profileId },
        post: P(profile.network, topicPost(t)),
        why: topicWhy(t),
        confidence: 0.74,
        goodUntil: world.now + 2 * DAY,
      }),
    );
  }
  return out;
}

// Curator: a Topic to review, not Trending → a post to write: its angle, no slot.
export function curator(world, limit = 1) {
  const used = cited(world);
  return world.topics
    .filter((x) => x.toReview && !x.trending && !used.has(x.id))
    .filter((t) => profilesOf(world, t.playbookId).length)
    .slice(0, limit)
    .map((t) =>
      base(world, "curator", "post-topic", t.playbookId, {
        topicId: t.id,
        post: P(profilesOf(world, t.playbookId)[0].network, null),
        angle: topicAngle(t),
        why: topicWhy(t),
        confidence: 0.6,
      }),
    );
}

// Recycler: a Published post at 1.5× its network's median reach, out 14 days or
// more → republish it on its profile's best slot.
export function recycler(world, limit = 1) {
  const used = cited(world);
  const published = world.posts.filter((p) => p.status === "published" && p.metrics?.impressions && p.playbookId);
  const median = (net) => {
    const v = published
      .filter((p) => p.network === net)
      .map((p) => p.metrics.impressions)
      .sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)];
  };
  return published
    .filter(
      (p) => p.when <= world.now - 14 * DAY && !used.has(p.id) && p.metrics.impressions >= 1.5 * median(p.network),
    )
    .sort((a, b) => b.metrics.impressions - a.metrics.impressions || a.id.localeCompare(b.id))
    .map((p) => ({ p, when: slotFor(world, p) }))
    .filter((c) => c.when != null)
    .slice(0, limit)
    .map(({ p, when }) =>
      base(world, "recycler", "republish", p.playbookId, {
        sourcePostId: p.id,
        slot: { when, profileId: p.profileId },
        post: P(p.network, p.text, { media: p.media || [], labels: p.labels || [] }),
        why: [
          { value: compactNumber(p.metrics.impressions), label: "impressions the first time" },
          { value: `${(p.metrics.impressions / median(p.network)).toFixed(1)}×`, label: `your ${p.network} median` },
          { value: `${Math.round((world.now - p.when) / DAY)} days`, label: "since it went out" },
        ],
        confidence: 0.72,
      }),
    );
}

// Guardian: a failed post → a safe fix; two posts an hour apart on one profile →
// the later one to the profile's next best time.
export function guardian(world) {
  const used = cited(world);
  const fixes = world.posts
    .filter((p) => p.status === "failed" && p.playbookId && !used.has(p.id))
    .map((p) => {
      const msg = p.failure?.message || "";
      const asset =
        /image or a video/i.test(msg) &&
        world.assets.find((a) => !a.deletedAt && a.kind === "image" && a.labels.some((l) => p.labels?.includes(l)));
      const dup = /duplicate/i.test(msg);
      const text = dup ? `${firstSentence(p.text).replace(/[.!?]$/, "")}, said differently: ${p.text}` : p.text;
      return base(world, "guardian", "fix-failed", p.playbookId, {
        sourcePostId: p.id,
        sourceAssetId: asset?.id || null,
        post: P(p.network, text, {
          media: asset ? [{ id: asset.id, kind: asset.kind, name: asset.name }] : p.media || [],
          labels: p.labels || [],
        }),
        why: asset
          ? [{ value: "1", label: `image with the same label in Library: ${asset.name}` }]
          : dup
            ? [{ value: "1", label: "opening line changed, so the network no longer sees a duplicate" }]
            : [{ value: "0", label: "changes: I retry it as it was" }],
        confidence: asset || dup ? 0.85 : 0.5,
      });
    });
  const clashes = [];
  const outs = world.posts
    .filter((p) => goesOut(p) && p.when > world.now && p.playbookId)
    .sort((a, b) => a.when - b.when);
  for (const p of outs) {
    if (used.has(p.id) || clashes.some((c) => c.sourcePostId === p.id)) continue;
    const before = outs.find((o) => o !== p && o.profileId === p.profileId && o.when <= p.when && p.when - o.when < H);
    if (!before) continue;
    const rest = { ...world, posts: world.posts.filter((o) => o.id !== p.id) };
    const when = slotFor(rest, p, p.when + H, 3);
    if (when == null) continue;
    clashes.push(
      base(world, "guardian", "clear-clash", p.playbookId, {
        sourcePostId: p.id,
        slot: { when, profileId: p.profileId },
        why: [
          { value: `${Math.round((p.when - before.when) / 60000)} min`, label: "from another post on this profile" },
        ],
        confidence: 0.8,
      }),
    );
  }
  return [...fixes, ...clashes];
}

// Planner: the week of `weekStart` (a Monday, 00:00). A day of the Playbook's
// cadence where one of its profiles has fewer than 2 posts is empty; each takes,
// in this order, a Topic to review no proposal cites, a note of that day, an asset
// no post uses. Two posts a day at most; republishing is never in the plan.
export function planner(world, weekStart, playbookId, version = 1) {
  const used = cited(world);
  const topics = world.topics.filter(
    (t) => t.playbookId === playbookId && t.toReview && !t.trending && !used.has(t.id),
  );
  const usedMedia = new Set(world.posts.flatMap((p) => (p.media || []).map((m) => m.id)));
  const assets = world.assets.filter(
    (a) => !a.deletedAt && !used.has(a.id) && !usedMedia.has(a.id) && a.kind === "image",
  );
  const days = world.cadence[playbookId] || [1, 2, 3, 4, 5];
  const planId = `plan-${localDay(weekStart)}`;
  const out = [];
  let w = world;
  for (let i = 0; i < 7; i++) {
    const day = weekStart + i * DAY;
    if (day < world.now || !days.includes(new Date(day).getDay())) continue;
    let n = 0;
    for (const profile of profilesOf(world, playbookId)) {
      if (n >= 2 || loadOn(w, profile.profileId, day) >= 2) continue;
      const when = slotFor(w, profile, Math.max(day, world.now + H), 1);
      if (when == null || !sameDay(when, day)) continue;
      const note = world.notes.find(
        (x) => x.start <= when && x.end >= day && !used.has(x.id) && !out.some((o) => o.sourceNoteId === x.id),
      );
      const t = topics.find((x) => !out.some((o) => o.topicId === x.id));
      const a = !t && !note && assets.find((x) => !out.some((o) => o.sourceAssetId === x.id));
      if (!t && !note && !a) continue;
      const text = t
        ? topicPost(t)
        : note
          ? `${note.title}: ${firstSentence(note.body)}`
          : `From the archive: ${a.name.replace(/\.\w+$/, "").replace(/-/g, " ")}.`;
      const x = base(world, "planner", "plan-week", playbookId, {
        topicId: t?.id || null,
        sourceNoteId: !t && note ? note.id : null,
        sourceAssetId: a ? a.id : null,
        planId,
        planVersion: version,
        slot: { when, profileId: profile.profileId },
        post: P(profile.network, text, a ? { media: [{ id: a.id, kind: a.kind, name: a.name }] } : {}),
        why: t
          ? [{ value: "To review", label: "in your Topic Feed, no card uses it" }]
          : note
            ? [{ value: "1", label: `calendar note that day: ${note.title}` }]
            : [{ value: "0", label: `times ${a.name} was posted` }],
      });
      out.push(x);
      w = { ...w, proposals: [...w.proposals, { ...x, status: "pending" }] };
      n++;
    }
  }
  return out;
}

// Every agent once, in the order of Up next's urgency, within the caps: 8 open
// cards, 3 posts per profile per day (slotFor), one plan per week.
export function run(world) {
  let w = world;
  const out = [];
  const cards = () => w.proposals.filter((x) => isOpen(x, w.now) && isCard(x)).length;
  const take = (list) => {
    for (const x of list) {
      if (isCard(x) && cards() >= OPEN_CARDS) continue;
      out.push(x);
      w = { ...w, proposals: [...w.proposals, { ...x, status: "pending" }] };
    }
  };
  take(guardian(w));
  take(trends(w));
  take(recycler(w));
  take(curator(w));
  return out;
}
