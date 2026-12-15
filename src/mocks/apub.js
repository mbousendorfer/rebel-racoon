// APub — Agentic Publishing (flag aPub): the seed of Publishing.
// Seed data only: no network, no randomness. Re-exported by ../mocks.js.
// Self-contained: Topics, Playbooks, profiles, sessions and members are cited by
// id (mocks/topics.js, mocks/playbooks.js, mocks/social.js, mocks/sessions.js,
// org.js), never imported.
//
// Relative to now, like mocks/schedule.js: six weeks of posts, from three weeks
// back to two weeks ahead. A post's status follows the clock (before now:
// published; after: scheduled), so a Published post is never in the future.
// The two failures and the post being published sit at a fixed distance from now.
//
// The rule that keeps Up next consistent (docs/prompts/apub.md, « Direction
// retenue »): a proposal card and the week's plan never share a post, a Topic or a
// published post. Cards and plan cite real seeded Topics, in the state each agent
// reads (Trends: Trending; Curator and Planner: To review). Checked by
// `npm run check:apub`.

const NOW = Date.now();
const H = 3600000;
const DAY = 24 * H;

function dayAt(offset, hour, minute = 0) {
  const d = new Date(NOW);
  d.setDate(d.getDate() + offset);
  d.setHours(hour, minute, 0, 0);
  return d.getTime();
}
// Monday = 0. `week` 0 is this week, 1 the next one.
const TODAY_DOW = (new Date(NOW).getDay() + 6) % 7;
const wk = (week, dow, hour, minute = 0) => dayAt(week * 7 + dow - TODAY_DOW, hour, minute);
const dateKey = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
// The week the Planner plans: next week, keyed by its Monday (/publishing/plan/:week).
const APUB_PLAN_WEEK = dateKey(wk(1, 0, 12));
const LAST_WEEK = dateKey(wk(0, 0, 12));

const NET = { li: "linkedin", x: "x", ig: "instagram", "fb-page": "facebook", tt: "tiktok", yt: "youtube" };

// ── Library: folders (4 levels at most) and assets ────────────────────────
export const APUB_FOLDERS = [
  { id: "fold-brand", name: "Brand", parentId: null },
  { id: "fold-logos", name: "Logos", parentId: "fold-brand" },
  { id: "fold-launches", name: "Launches", parentId: null },
  { id: "fold-q2", name: "Q2 launch", parentId: "fold-launches" },
  { id: "fold-desk", name: "Desk tour", parentId: "fold-q2" },
  { id: "fold-raw", name: "Raw footage", parentId: "fold-desk" },
  { id: "fold-customers", name: "Customers", parentId: null },
  { id: "fold-riverside", name: "Riverside", parentId: "fold-customers" },
  { id: "fold-noba", name: "Noba spring drop", parentId: null },
];

const A = (id, name, kind, folderId, labels, createdBy, daysAgo, extra = {}) => ({
  id,
  name,
  kind,
  folderId,
  labels,
  createdBy,
  createdAt: NOW - daysAgo * DAY,
  deletedAt: null,
  ...extra,
});
export const APUB_ASSETS = [
  A("asset-logo-color", "northwind-logo-color.png", "image", "fold-logos", ["Brand"], "u-lea", 120),
  A("asset-logo-white", "northwind-logo-white.png", "image", "fold-logos", ["Brand"], "u-lea", 120),
  A("asset-logo-icon", "northwind-icon.png", "image", "fold-logos", ["Brand"], "u-lea", 120),
  A("asset-brand-grid", "brand-grid.jpg", "image", "fold-brand", ["Brand"], "u-lea", 90),
  A("asset-team-photo", "team-offsite.jpg", "image", "fold-brand", ["Team"], "u-sam", 40),
  A("asset-launch-hero", "q2-launch-hero.jpg", "image", "fold-q2", ["Launch"], "u-me", 30),
  A("asset-launch-plan", "one-page-launch-plan.png", "image", "fold-q2", ["Launch"], "u-me", 28),
  A("asset-launch-teaser", "q2-teaser.mp4", "video", "fold-q2", ["Launch"], "u-nina", 26, { durationSec: 42 }),
  A("asset-checklist", "launch-checklist.png", "image", "fold-q2", ["Launch"], "u-me", 25),
  A("asset-desk-overhead", "desk-overhead.jpg", "image", "fold-desk", ["Launch"], "u-sam", 12),
  A("asset-desk-wall", "desk-wall.jpg", "image", "fold-desk", ["Launch"], "u-sam", 12),
  A("asset-desk-tour", "desk-tour.mp4", "video", "fold-desk", ["Launch"], "u-sam", 11, { durationSec: 58 }),
  A("asset-raw-1", "desk-raw-01.mp4", "video", "fold-raw", [], "u-sam", 12, { durationSec: 312 }),
  A("asset-raw-2", "desk-raw-02.mp4", "video", "fold-raw", [], "u-sam", 12, { durationSec: 248 }),
  A("asset-raw-3", "desk-raw-03.mp4", "video", "fold-raw", [], "u-sam", 12, { durationSec: 191 }),
  A("asset-riverside-1", "riverside-team.jpg", "image", "fold-riverside", ["Customer story"], "u-priya", 20),
  A("asset-riverside-2", "riverside-dashboard.png", "image", "fold-riverside", ["Customer story"], "u-priya", 20),
  A("asset-riverside-3", "riverside-interview.mp4", "video", "fold-riverside", ["Customer story"], "u-priya", 19, {
    durationSec: 96,
  }),
  A("asset-quote-card", "customer-quote-card.png", "image", "fold-customers", ["Customer story"], "u-priya", 33),
  A("asset-brightline", "brightline-office.jpg", "image", "fold-customers", ["Customer story"], "u-ines", 8),
  A("asset-noba-1", "noba-plum-coat.jpg", "image", "fold-noba", ["Spring drop"], "u-yuki", 6),
  A("asset-noba-2", "noba-earth-knit.jpg", "image", "fold-noba", ["Spring drop"], "u-yuki", 6),
  A("asset-noba-3", "noba-lookbook.mp4", "video", "fold-noba", ["Spring drop"], "u-yuki", 5, { durationSec: 30 }),
  A("asset-noba-4", "noba-members-hour.png", "image", "fold-noba", ["Spring drop"], "u-yuki", 4),
  A("asset-webinar", "webinar-banner.png", "image", null, ["Webinar"], "u-me", 9),
  A("asset-changelog", "changelog-december.png", "image", null, [], "u-jonas", 3),
  A("asset-agents-demo", "agents-demo.mp4", "video", null, [], "u-jonas", 7, { durationSec: 74 }),
  A("asset-founder-talk", "founder-keynote.mp4", "video", null, [], "u-marc", 15, { durationSec: 420 }),
  A("asset-pricing", "pricing-page-before-after.png", "image", null, [], "u-me", 18),
  A("asset-old-banner", "old-banner.jpg", "image", "fold-brand", [], "u-tom", 70, { deletedAt: NOW - 3 * DAY }),
];
// What a post's preview shows of each media: a still and its real size (a
// video is its poster). The assets carry it too, as `thumb` (below).
const U = "https://images.unsplash.com/";
const STILL = {
  "asset-brand-grid": ["photo-1561070791-2526d30994b5", 1080, 1080],
  "asset-team-photo": ["photo-1522071820081-009f0129c71c", 1600, 900],
  "asset-launch-hero": ["photo-1552664730-d307ca884978", 1600, 900],
  "asset-launch-plan": ["photo-1542744173-8e7e53415bb0", 1200, 627],
  "asset-launch-teaser": ["photo-1531482615713-2afd69097998", 1080, 1920],
  "asset-checklist": ["photo-1551288049-bebda4e38f71", 1080, 1080],
  "asset-desk-overhead": ["photo-1513506003901-1e6a229e2d15", 1080, 1080],
  "asset-desk-wall": ["photo-1507146426996-ef05306b995a", 1080, 1350],
  "asset-desk-tour": ["photo-1517245386807-bb43f82c33c4", 1080, 1920],
  "asset-riverside-1": ["photo-1600880292203-757bb62b4baf", 1600, 900],
  "asset-riverside-2": ["photo-1551288049-bebda4e38f71", 1200, 800],
  "asset-riverside-3": ["photo-1522071820081-009f0129c71c", 1920, 1080],
  "asset-quote-card": ["photo-1548199973-03cce0bbc87b", 1080, 1080],
  "asset-brightline": ["photo-1517245386807-bb43f82c33c4", 1200, 800],
  "asset-noba-1": ["photo-1587300003388-59208cc962cb", 1080, 1350],
  "asset-noba-2": ["photo-1518717758536-85ae29035b6d", 1080, 1080],
  "asset-noba-3": ["photo-1548199973-03cce0bbc87b", 1080, 1920],
  "asset-noba-4": ["photo-1555597673-b21d5c935865", 1080, 1080],
  "asset-webinar": ["photo-1552664730-d307ca884978", 1200, 627],
  "asset-changelog": ["photo-1551288049-bebda4e38f71", 1200, 675],
  "asset-agents-demo": ["photo-1531482615713-2afd69097998", 1080, 1920],
  "asset-founder-talk": ["photo-1542744173-8e7e53415bb0", 1920, 1080],
  "asset-pricing": ["photo-1600880292203-757bb62b4baf", 1200, 675],
  "asset-old-banner": ["photo-1513506003901-1e6a229e2d15", 1500, 500],
};
const still = (id) => {
  const s = STILL[id];
  if (!s) return {};
  const [photo, w, h] = s;
  const k = Math.min(1, 800 / Math.max(w, h));
  return { src: `${U}${photo}?auto=format&fit=crop&w=${Math.round(w * k)}&h=${Math.round(h * k)}&q=70`, w, h };
};
const media = (...ids) =>
  ids.map((id) => {
    const a = APUB_ASSETS.find((x) => x.id === id);
    return { id, kind: a.kind, name: a.name, ...still(id) };
  });
// The Library's tiles show the same still (`thumb`, a video's poster); `url`
// stays the file itself, which only an upload has (an object URL).
for (const a of APUB_ASSETS) {
  const s = still(a.id);
  if (s.src) Object.assign(a, { thumb: s.src, w: s.w, h: s.h });
}

// ── Drafts categories ──────────────────────────────────────────────────────
export const APUB_CATEGORIES = [
  { id: "cat-evergreen", name: "Evergreen" },
  { id: "cat-launch", name: "Launch ideas" },
  { id: "cat-customers", name: "Customer stories" },
];

// ── Queues ─────────────────────────────────────────────────────────────────
// Slots are a weekday (Monday = 0) and an hour; a queued post goes out at the
// next free slot of its queue. `skipIfPublishedDays`: prod's « Skip an item if
// it has already been published in the » last N days (1–7, 14 or 31). `color`:
// one of prod's queue colours, a hex.
export const APUB_QUEUES = [
  {
    id: "queue-evergreen",
    name: "Evergreen",
    color: "#45B854",
    profileIds: ["x"],
    slots: [
      { dow: 1, time: "11:00" },
      { dow: 6, time: "11:00" },
    ],
    paused: false,
    position: "bottom",
    skipIfPublishedDays: 31,
  },
  {
    id: "queue-customers",
    name: "Customer wins",
    color: "#61A4E4",
    profileIds: ["li"],
    slots: [{ dow: 2, time: "15:00" }],
    paused: true,
    position: "bottom",
    skipIfPublishedDays: 14,
  },
];

// ── Notes ──────────────────────────────────────────────────────────────────
// Prod's ten colours: yellow, purple, pink, red, blue, green, orange, mint, cyan, grey.
export const APUB_NOTES = [
  {
    id: "note-webinar",
    title: "Webinar day",
    body: "Launch webinar at 10:30am, Léa and Jonas on stage.",
    color: "purple",
    start: wk(1, 3, 0),
    end: wk(1, 3, 23, 59),
    profileIds: [],
  },
  {
    id: "note-spring-drop",
    title: "Noba spring drop",
    body: "Members get an hour's head start on Friday.",
    color: "pink",
    start: wk(1, 4, 0),
    end: wk(1, 6, 23, 59),
    profileIds: ["ig", "fb-page"],
  },
  {
    id: "note-offsite",
    title: "Team offsite",
    body: "Nobody on the inbox Thursday afternoon.",
    color: "yellow",
    start: wk(-1, 3, 0),
    end: wk(-1, 4, 23, 59),
    profileIds: [],
  },
  {
    id: "note-freeze",
    title: "Year-end freeze",
    body: "Nothing promotional from the 24th.",
    color: "grey",
    start: wk(2, 3, 0),
    end: wk(2, 6, 23, 59),
    profileIds: [],
  },
];

// ── Posts ──────────────────────────────────────────────────────────────────
// One template week: a weekday, a time, a profile and its Playbook. The texts
// cycle per Playbook.
const TEMPLATE = [
  [0, 8, 30, "li", "ctx-acme", "Launch"],
  [1, 12, 0, "x", "ctx-acme", null],
  [2, 9, 30, "ig", "ctx-noba", "Spring drop"],
  [3, 18, 30, "li", "ctx-customer", "Customer story"],
  [4, 13, 0, "fb-page", "ctx-noba", null],
  [5, 11, 0, "tt", "ctx-agorapulse", null],
  [6, 10, 0, "yt", "ctx-founder-voice", null],
];
const TEXTS = {
  "ctx-acme": [
    "Three launches, one page each. Here is the template we use.",
    "Our one-page launch plan, the whole thing, in one image.",
    "What a launch week looks like from the inside.",
    "We wrote the launch post before we wrote the feature. It kept us honest.",
    "The launch checklist got shorter every quarter. This is what survived.",
    "Nobody reads the launch video. Everybody reads the changelog.",
  ],
  "ctx-noba": [
    "Plum and warm earth: the two colours of the drop, worn together.",
    "Less impulse, more value: the capsule is twelve pieces, no more.",
    "From summer to autumn in three layers.",
    "The members' hour is back for the spring drop.",
  ],
  "ctx-customer": [
    "How Riverside cut onboarding to two days.",
    "Brightline shipped a quarter of work without a status meeting.",
    "The customer story we almost didn't publish.",
    "Ten minutes a day: what Riverside's support lead stopped doing.",
  ],
  "ctx-agorapulse": [
    "Your social inbox, sorted before your first coffee.",
    "Bluesky in five minutes: what to post first.",
    "We asked an AI about ourselves. Here is what it got wrong.",
  ],
  "ctx-founder-voice": [
    "What I'd cut from your retro doc.",
    "The keynote cuts are more instructive than the keynote.",
    "One weekly operating signal, and why it's enough.",
  ],
};
const MEDIA_FOR = {
  ig: ["asset-noba-1", "asset-noba-2", "asset-noba-4"],
  tt: ["asset-agents-demo"],
  yt: ["asset-founder-talk"],
};
const PROFILE_FORMAT = { ig: "feed", tt: "reel", yt: "feed" };
const creators = ["u-me", "u-lea", "u-sam", "u-nina", "u-priya"];

let seq = 0;
const textCursor = {};
function post(id, when, profileId, playbookId, fields = {}) {
  seq += 1;
  const pool = TEXTS[playbookId] || [""];
  const n = (textCursor[playbookId] = (textCursor[playbookId] ?? -1) + 1);
  const status = fields.status || (when != null && when < NOW ? "published" : "scheduled");
  const m = MEDIA_FOR[profileId];
  return {
    id,
    groupId: id,
    profileId,
    network: NET[profileId],
    playbookId,
    status,
    when,
    text: pool[n % pool.length],
    media: m ? media(m[seq % m.length]) : [],
    format: PROFILE_FORMAT[profileId] || "feed",
    labels: [],
    categoryId: null,
    queueId: null,
    assigneeIds: [],
    createdBy: creators[seq % creators.length],
    origin: { kind: "manual" },
    failure: null,
    approvalRejected: false,
    // Published: the figures the Recycler reads, always named.
    metrics:
      status === "published"
        ? {
            impressions: 380 + ((seq * 337) % 2400),
            engagement: 12 + ((seq * 53) % 140),
            clicks: 4 + ((seq * 29) % 90),
          }
        : null,
    history: [{ at: (when ?? NOW) - 3 * DAY, kind: "created", by: creators[seq % creators.length] }],
    ...fields,
  };
}

const posts = [];
for (const [tag, week] of [
  ["m3", -3],
  ["m2", -2],
  ["m1", -1],
  ["w0", 0],
  ["p2", 2],
]) {
  for (const [dow, h, m, profile, pb, label] of TEMPLATE) {
    posts.push(post(`apost-${tag}-${dow}`, wk(week, dow, h, m), profile, pb, label ? { labels: [label] } : {}));
  }
}

const patch = (id, fields) =>
  Object.assign(
    posts.find((p) => p.id === id),
    fields,
  );
// The Recycler's best post: 1.9× the X median.
patch("apost-m2-1", {
  text: "Our one-page launch plan, the whole thing, in one image.",
  media: media("asset-launch-plan"),
  metrics: { impressions: 3100, engagement: 214, clicks: 167 },
});
// Paid content: boosted after it went out (the Calendar's « Boosted » tag, the Content type filter).
patch("apost-w0-4", { paid: true });
patch("apost-w0-0", { paid: true });
// Posts the agents wrote, approved by you (the activity below cites them).
patch("apost-m1-0", { origin: { kind: "agent", agent: "trends", proposalId: "prop-h-trend-acme4" } });
patch("apost-m2-0", { origin: { kind: "agent", agent: "curator", proposalId: "prop-h-cur-acme7" } });
patch("apost-m2-5", { origin: { kind: "agent", agent: "curator", proposalId: "prop-h-cur-br31" } });
patch("apost-m1-4", {
  history: [
    { at: wk(-1, 4, 13), kind: "status", by: "system", from: "scheduled", to: "failed" },
    { at: wk(-1, 4, 13, 20), kind: "status", by: "guardian", from: "failed", to: "published" },
  ],
});
// A group: one post per profile, the same launch on three networks.
patch("apost-w0-2", { groupId: "group-launch-w0", labels: ["Launch"] });
posts.push(
  post("apost-w0-2b", wk(0, 2, 9, 30), "li", "ctx-acme", {
    groupId: "group-launch-w0",
    text: "The Q2 launch is live: one page, no video, everything you need.",
    labels: ["Launch"],
  }),
  post("apost-w0-2c", wk(0, 2, 9, 30), "x", "ctx-acme", {
    groupId: "group-launch-w0",
    text: "Q2 is live. One page, no video.",
    labels: ["Launch"],
  }),
);

// Two failures, with prod's kind of reason, and one post going out now.
posts.push(
  post("apost-failed-ig", NOW - 3 * H, "ig", "ctx-acme", {
    status: "failed",
    text: "Behind the desk: how we plan a launch week.",
    media: [],
    labels: ["Launch"],
    failure: { message: "Instagram needs an image or a video. This post has neither.", at: NOW - 3 * H },
    metrics: null,
  }),
  post("apost-failed-x", NOW - 27 * H, "x", "ctx-acme", {
    status: "failed",
    text: "Nobody reads the launch video. Everybody reads the changelog.",
    failure: {
      message: "X refused this post as a duplicate: the same text went out on this account on Tuesday.",
      at: NOW - 27 * H,
    },
    metrics: null,
  }),
  post("apost-pending", NOW - 60000, "li", "ctx-founder-voice", { status: "pending", metrics: null }),
);

// Next week: what is already there. The Planner plans around it.
posts.push(
  post("apost-p1-mon-am", wk(1, 0, 8, 30), "li", "ctx-acme", { labels: ["Launch"] }),
  post("apost-p1-mon-pm", wk(1, 0, 18, 30), "li", "ctx-acme"),
  post("apost-p1-noba-chat", wk(1, 0, 13, 0), "fb-page", "ctx-noba", {
    text: "Spring drop, Friday 10am. Members get an hour's head start: the link goes out Thursday night.",
    labels: ["Spring drop"],
    origin: { kind: "chat", sessionId: "s-noba-drop", postId: "post-noba-3" },
  }),
  // Moved by Guardian from 12:00 to 08:30, on its own (prop-h-clash-riverside).
  post("apost-p1-riverside", wk(1, 1, 8, 30), "li", "ctx-customer", {
    text: "How Riverside cut onboarding to two days.",
    labels: ["Customer story"],
    media: media("asset-riverside-1"),
    origin: { kind: "chat", sessionId: "s-riverside", postId: "post-riv-1" },
    history: [
      { at: NOW - 6 * DAY, kind: "created", by: "u-priya" },
      { at: NOW - 2 * DAY, kind: "moved", by: "guardian", from: wk(1, 1, 12), to: wk(1, 1, 8, 30) },
    ],
  }),
  // The post the Riverside one clashed with at 12:00.
  post("apost-p1-tue-li", wk(1, 1, 12, 30), "li", "ctx-acme"),
  // Guardian proposes 09:00 instead (prop-best-slot-brightline).
  post("apost-p1-brightline", wk(1, 4, 12, 0), "li", "ctx-customer", {
    text: "Customer story: the week Brightline shipped without a meeting.",
    labels: ["Customer story"],
    media: media("asset-brightline"),
  }),
  post("apost-p1-approve", wk(1, 2, 10, 0), "fb-page", "ctx-noba", {
    status: "unapproved",
    text: "Plum and warm earth: the spring drop lands Friday.",
    labels: ["Spring drop"],
    assigneeIds: ["u-sam"],
  }),
  // Queued: the Evergreen queue (X, Tue and Sun 11:00), Customer wins (paused).
  post("apost-q-tue", wk(1, 1, 11, 0), "x", "ctx-acme", {
    status: "queued",
    queueId: "queue-evergreen",
    text: "Three things we'd cut from any launch doc.",
    labels: ["Evergreen"],
  }),
  // Filled by Recycler on its own (prop-h-fill-sun).
  post("apost-q-sun", wk(1, 6, 11, 0), "x", "ctx-acme", {
    status: "queued",
    queueId: "queue-evergreen",
    text: "Sunday reads: three launch notes worth stealing.",
    labels: ["Evergreen"],
    origin: { kind: "agent", agent: "recycler", proposalId: "prop-h-fill-sun" },
  }),
  post("apost-q-wed", wk(1, 2, 15, 0), "li", "ctx-customer", {
    status: "queued",
    queueId: "queue-customers",
    text: "Ten minutes a day: what Riverside's support lead stopped doing.",
    labels: ["Customer story"],
  }),
  post("apost-q-p2", wk(2, 1, 11, 0), "x", "ctx-acme", {
    status: "queued",
    queueId: "queue-evergreen",
    text: "The launch checklist got shorter every quarter. This is what survived.",
    labels: ["Evergreen"],
  }),
  post("apost-p2-approve", wk(2, 1, 8, 30), "li", "ctx-acme", {
    status: "unapproved",
    text: "We wrote the launch post before we wrote the feature. It kept us honest.",
    assigneeIds: ["u-lea"],
  }),
  // Rejected = unapproved + approvalRejected.
  post("apost-p2-rejected", wk(2, 3, 12, 0), "x", "ctx-acme", {
    status: "unapproved",
    approvalRejected: true,
    text: "Every launch should sound like this one. Here's why ours did.",
    assigneeIds: ["u-jonas"],
    history: [
      { at: NOW - 2 * DAY, kind: "created", by: "u-me" },
      {
        at: NOW - DAY,
        kind: "status",
        by: "u-jonas",
        from: "unapproved",
        to: "unapproved",
        note: "Too salesy for X. Lead with the number.",
      },
    ],
  }),
);

// Drafts: no date, a category. One came back from the send window (stopped).
const draft = (id, playbookId, profileId, categoryId, text, fields = {}) =>
  post(id, null, profileId, playbookId, { status: "draft", categoryId, text, metrics: null, ...fields });
posts.push(
  draft("adraft-1", "ctx-acme", "li", "cat-evergreen", "The three questions we ask before any launch.", {
    labels: ["Evergreen"],
  }),
  draft("adraft-2", "ctx-acme", "x", "cat-evergreen", "A launch is a promise with a date on it."),
  draft("adraft-3", "ctx-acme", "li", "cat-launch", "What we learned shipping Q2 without a launch video.", {
    origin: { kind: "chat", sessionId: "s-acme-launch", postId: "post-acme-3" },
  }),
  draft("adraft-4", "ctx-acme", "ig", "cat-launch", "Desk tour, part two: the wall after launch day.", {
    media: media("asset-desk-wall"),
    labels: ["Launch"],
  }),
  draft("adraft-5", "ctx-acme", "x", "cat-launch", "Three launches, one page each, revisited.", {
    origin: { kind: "agent", agent: "recycler", proposalId: "prop-h-republish-stopped" },
    history: [
      { at: NOW - 5 * DAY, kind: "created", by: "recycler" },
      { at: NOW - 4 * DAY, kind: "status", by: "u-me", from: "scheduled", to: "draft", note: "Stopped: wrong time" },
    ],
  }),
  draft("adraft-6", "ctx-customer", "li", "cat-customers", "Riverside, six months on: the number that moved.", {
    labels: ["Customer story"],
    origin: { kind: "chat", sessionId: "s-riverside", postId: "post-riv-3" },
  }),
  draft("adraft-7", "ctx-customer", "fb-page", "cat-customers", "Meet the team that answers in under ten minutes."),
  draft("adraft-8", "ctx-noba", "ig", "cat-customers", "Styled by you: three members, one coat.", {
    media: media("asset-noba-1", "asset-noba-2"),
    format: "feed",
  }),
);

export const APUB_POSTS = posts;

// ── Proposals ──────────────────────────────────────────────────────────────
// What the five agents propose (src/modules/apub/state/proposals.js has the
// shape). Open: Up next's cards (6, at most 8), Needs you (2 fixes, a better
// slot, a voice rule, the plan). Resolved: the last 14 days of activity.
const prop = (id, agent, action, playbookId, fields) => ({
  id,
  agent,
  action,
  playbookId,
  topicId: null,
  sourcePostId: null,
  sourceAssetId: null,
  sourceNoteId: null,
  planId: null,
  planVersion: null,
  postId: null,
  slot: null,
  post: null,
  angle: null,
  rule: null,
  why: [],
  confidence: 0.7,
  level: "draft",
  status: "pending",
  createdAt: NOW - 2 * H,
  goodUntil: null,
  snoozedUntil: null,
  dismissReason: null,
  ...fields,
  history: fields.history || [{ at: fields.createdAt ?? NOW - 2 * H, kind: "proposed", by: agent }],
});
const P = (network, text, extra = {}) => ({ network, text, format: "feed", media: [], labels: [], ...extra });

const cards = [
  // Ready to schedule (Draft level): written, on a slot, a ghost in the calendar.
  prop("prop-trend-acme1", "trends", "post-trend", "ctx-acme", {
    topicId: "topic-acme-1",
    slot: { when: wk(1, 1, 18, 30), profileId: "li" },
    post: P(
      "linkedin",
      "We cut our own roadmap in half last week. No launch video, no redesign: just the note we sent the team. Here it is, unedited, and what it changed in how we plan the next quarter.",
    ),
    why: [
      { value: "4.2×", label: "Linear's median engagement rate, for that plain-text note" },
      { value: "1", label: "LinkedIn post planned that Tuesday, at 8:30am" },
      { value: "6:30pm", label: "LinkedIn's best time for Northwind Studio" },
    ],
    confidence: 0.78,
    goodUntil: wk(1, 2, 23, 59),
  }),
  prop("prop-trend-br27", "trends", "post-trend", "ctx-agorapulse", {
    topicId: "br-27",
    slot: { when: wk(1, 3, 12, 0), profileId: "li" },
    post: P(
      "linkedin",
      "Everyone is shipping an agent. Here is the one job ours took off a social manager's plate this month, with the hours it gave back.",
    ),
    why: [
      { value: "14", label: "posts on agents in 48 hours" },
      { value: "3", label: "of them from your competitors" },
      { value: "0", label: "say which task the agent removes" },
    ],
    confidence: 0.71,
    goodUntil: wk(1, 4, 23, 59),
  }),
  prop("prop-recycle-plan", "recycler", "republish", "ctx-acme", {
    sourcePostId: "apost-m2-1",
    slot: { when: dayAt(1, 9, 10), profileId: "x" },
    post: P("x", "One page launch plan, revisited: what we cut this time, and the one section we added back.", {
      media: media("asset-launch-plan"),
    }),
    why: [
      { value: "3.1k", label: "impressions the first time" },
      { value: "1.9×", label: "your X median" },
      { value: "19 days", label: "since it went out" },
    ],
    confidence: 0.74,
  }),
  // From your Topic Feed (Suggest level): a post to write, its angle, no slot.
  prop("prop-cur-acme6", "curator", "post-topic", "ctx-acme", {
    topicId: "topic-acme-6",
    level: "suggest",
    post: P("linkedin", null),
    angle: "We stopped drawing funnels too. Here is what replaced them.",
    why: [
      { value: "6", label: "weeks of her posts without a funnel" },
      { value: "410", label: "reposts on the last one" },
    ],
    confidence: 0.62,
  }),
  prop("prop-cur-acme14", "curator", "post-topic", "ctx-acme", {
    topicId: "topic-acme-14",
    level: "suggest",
    post: P("x", null),
    angle: "We ran our launch message through it: the three versions.",
    why: [
      { value: "620", label: "reposts of the thread" },
      { value: "0", label: "of your posts on message testing" },
    ],
    confidence: 0.58,
  }),
  prop("prop-cur-acme9", "curator", "post-topic", "ctx-acme", {
    topicId: "topic-acme-9",
    level: "suggest",
    post: P("linkedin", null),
    angle: "Our customer stories count hours too. Here is the one that didn't.",
    why: [
      { value: "5", label: "of Notion's last customer stories count hours" },
      { value: "0", label: "of them mention headcount" },
    ],
    confidence: 0.6,
  }),
];

const needsYou = [
  prop("prop-fix-ig", "guardian", "fix-failed", "ctx-acme", {
    sourcePostId: "apost-failed-ig",
    sourceAssetId: "asset-desk-overhead",
    post: P("instagram", "Behind the desk: how we plan a launch week.", { media: media("asset-desk-overhead") }),
    why: [
      { value: "1", label: "image from the same shoot in Library: desk-overhead.jpg" },
      { value: "0", label: "other change to the post" },
    ],
    confidence: 0.9,
    createdAt: NOW - 3 * H + 5 * 60000,
  }),
  prop("prop-fix-x", "guardian", "fix-failed", "ctx-acme", {
    sourcePostId: "apost-failed-x",
    post: P("x", "The changelog is the launch. Nobody reads the video; everybody reads this."),
    why: [
      { value: "1", label: "opening line changed, so X no longer sees a duplicate" },
      { value: "2 days", label: "since the same text went out" },
    ],
    confidence: 0.82,
    createdAt: NOW - 27 * H + 10 * 60000,
  }),
  prop("prop-best-slot-brightline", "guardian", "best-slot", "ctx-customer", {
    sourcePostId: "apost-p1-brightline",
    slot: { when: wk(1, 4, 9, 0), profileId: "li" },
    why: [
      { value: "9am", label: "LinkedIn's best time for Customer stories" },
      { value: "2.3×", label: "the reach of your 9am customer stories against noon" },
    ],
    confidence: 0.76,
  }),
  // Never written in silence: a rule is proposed, the Playbook changes on your yes.
  prop("prop-rule-shorter", "trends", "voice-rule", "ctx-acme", {
    rule: { network: "linkedin", text: "Keep LinkedIn posts under 600 characters." },
    why: [{ value: "2", label: "times you chose Shorter on a LinkedIn proposal this month" }],
    confidence: 0.66,
    createdAt: NOW - DAY,
  }),
];

// The Planner's plan for next week: the empty days, from Topics To review no card
// uses, a note, Library and the cadence. One decision, a tick per post.
const PLAN_ID = `plan-${APUB_PLAN_WEEK}`;
const plan = [
  [
    "topic-acme-2",
    null,
    null,
    1,
    16,
    0,
    "x",
    "Templates are onboarding. Here are the three we ship with, and the one we deleted.",
  ],
  [null, "asset-desk-tour", null, 2, 9, 30, "ig", "Desk tour: the wall where launches get planned."],
  ["topic-acme-3", null, null, 2, 17, 0, "x", "Thread: five things a launch page should never say."],
  [null, null, "note-webinar", 3, 8, 30, "li", "Webinar day: what we'll show, live in two hours."],
  ["topic-acme-11", null, null, 3, 18, 0, "ig", "Carousel: why we stopped offering demos, in four slides."],
  ["topic-acme-15", null, null, 4, 16, 30, "li", "Our docs became the system of record. Here is what changed."],
  [null, null, null, 4, 17, 0, "x", "Friday question: which launch asset did you skip this quarter?"],
  ["topic-acme-17", null, null, 5, 10, 0, "li", "We dropped the feature table from our pricing page too."],
  ["topic-acme-21", null, null, 6, 10, 0, "li", "Our community pages outrank our product pages. Good."],
].map(([topicId, sourceAssetId, sourceNoteId, dow, h, m, profileId, text], i) =>
  prop(`prop-plan-${i + 1}`, "planner", "plan-week", "ctx-acme", {
    topicId,
    sourceAssetId,
    sourceNoteId,
    planId: PLAN_ID,
    planVersion: 1,
    slot: { when: wk(1, dow, h, m), profileId },
    post: P(NET[profileId], text, sourceAssetId ? { media: media(sourceAssetId) } : {}),
    why: topicId
      ? [{ value: "To review", label: "in your Topic Feed, no card uses it" }]
      : sourceAssetId
        ? [{ value: "0", label: "times desk-tour.mp4 was posted" }]
        : sourceNoteId
          ? [{ value: "1", label: "calendar note that day: Webinar day" }]
          : [{ value: "0", label: "X posts that Friday" }],
    confidence: 0.7,
    createdAt: NOW - 5 * H,
  }),
);

// The last 14 days: what the agents did alone, what you approved, edited,
// dismissed or undid.
const done = (agent, at, by, kind = "done") => [
  { at: at - H, kind: "proposed", by: agent },
  { at, kind, by },
];
const history = [
  prop("prop-h-clash-riverside", "guardian", "clear-clash", "ctx-customer", {
    level: "act",
    status: "done",
    sourcePostId: "apost-p1-riverside",
    postId: "apost-p1-riverside",
    slot: { when: wk(1, 1, 8, 30), profileId: "li" },
    why: [
      { value: "30 min", label: "from another LinkedIn post, at 12:30pm" },
      { value: "8:30am", label: "LinkedIn's best time for Customer stories" },
    ],
    createdAt: NOW - 2 * DAY,
    history: [
      { at: NOW - 2 * DAY, kind: "proposed", by: "guardian" },
      { at: NOW - 2 * DAY, kind: "done", by: "guardian", from: wk(1, 1, 12), to: wk(1, 1, 8, 30) },
    ],
  }),
  prop("prop-h-fill-sun", "recycler", "fill-queue", "ctx-acme", {
    level: "act",
    status: "done",
    postId: "apost-q-sun",
    slot: { when: wk(1, 6, 11), profileId: "x" },
    why: [{ value: "1", label: "empty Evergreen slot in the next 14 days" }],
    createdAt: NOW - DAY,
    history: done("recycler", NOW - DAY, "recycler"),
  }),
  prop("prop-h-trend-acme4", "trends", "post-trend", "ctx-acme", {
    status: "approved",
    topicId: "topic-acme-4",
    postId: "apost-m1-0",
    createdAt: NOW - 7 * DAY,
    history: done("trends", NOW - 6 * DAY, "u-me", "approved"),
  }),
  prop("prop-h-cur-acme7", "curator", "post-topic", "ctx-acme", {
    level: "suggest",
    status: "approved",
    topicId: "topic-acme-7",
    postId: "apost-m2-0",
    createdAt: NOW - 10 * DAY,
    history: [
      { at: NOW - 10 * DAY, kind: "proposed", by: "curator" },
      { at: NOW - 9 * DAY, kind: "edited", by: "u-me" },
      { at: NOW - 9 * DAY, kind: "approved", by: "u-me" },
    ],
  }),
  prop("prop-h-cur-br31", "curator", "post-topic", "ctx-agorapulse", {
    level: "suggest",
    status: "approved",
    topicId: "br-31",
    postId: "apost-m2-5",
    createdAt: NOW - 13 * DAY,
    history: done("curator", NOW - 12 * DAY, "u-me", "approved"),
  }),
  prop("prop-h-cur-acme5", "curator", "post-topic", "ctx-acme", {
    level: "suggest",
    status: "dismissed",
    topicId: "topic-acme-5",
    dismissReason: "Not timely",
    createdAt: NOW - 11 * DAY,
    history: done("curator", NOW - 10 * DAY, "u-me", "dismissed"),
  }),
  prop("prop-h-republish-m3", "recycler", "republish", "ctx-acme", {
    status: "dismissed",
    sourcePostId: "apost-m3-1",
    dismissReason: "Already covered",
    createdAt: NOW - 5 * DAY,
    history: done("recycler", NOW - 4 * DAY, "u-me", "dismissed"),
  }),
  prop("prop-h-republish-stopped", "recycler", "republish", "ctx-acme", {
    level: "act",
    status: "undone",
    sourcePostId: "apost-m3-0",
    postId: "adraft-5",
    createdAt: NOW - 5 * DAY,
    history: [
      { at: NOW - 5 * DAY, kind: "done", by: "recycler" },
      { at: NOW - 4 * DAY, kind: "undone", by: "u-me", note: "Stopped: wrong time" },
    ],
  }),
  prop("prop-h-slot-undone", "guardian", "best-slot", "ctx-noba", {
    level: "act",
    status: "undone",
    sourcePostId: "apost-m1-2",
    createdAt: NOW - 9 * DAY,
    history: [
      { at: NOW - 9 * DAY, kind: "done", by: "guardian" },
      { at: NOW - 8 * DAY, kind: "undone", by: "u-me" },
    ],
  }),
  prop("prop-h-fix-noba", "guardian", "fix-failed", "ctx-noba", {
    level: "act",
    status: "done",
    sourcePostId: "apost-m1-4",
    postId: "apost-m1-4",
    why: [{ value: "1", label: "link shortened: Facebook refused the tracking parameters" }],
    createdAt: NOW - 6 * DAY,
    history: done("guardian", wk(-1, 4, 13, 20), "guardian"),
  }),
  prop("prop-h-fill-1", "recycler", "fill-queue", "ctx-acme", {
    level: "act",
    status: "done",
    createdAt: NOW - 8 * DAY,
    history: done("recycler", NOW - 8 * DAY, "recycler"),
  }),
  prop("prop-h-fill-2", "recycler", "fill-queue", "ctx-acme", {
    level: "act",
    status: "done",
    createdAt: NOW - 13 * DAY,
    history: done("recycler", NOW - 13 * DAY, "recycler"),
  }),
  // Last week's plan: v2 after Request changes, 2 posts approved, 1 unticked.
  ...[
    ["apost-w0-3", "approved"],
    ["apost-w0-4", "approved"],
    [null, "dismissed"],
  ].map(([postId, status], i) =>
    prop(`prop-h-plan-${i + 1}`, "planner", "plan-week", "ctx-acme", {
      status,
      planId: `plan-${LAST_WEEK}`,
      planVersion: 2,
      postId,
      createdAt: NOW - 12 * DAY,
      history: [
        { at: NOW - 12 * DAY, kind: "proposed", by: "planner" },
        { at: NOW - 12 * DAY + H, kind: "changes-requested", by: "u-me" },
        { at: NOW - 11 * DAY, kind: status, by: "u-me" },
      ],
    }),
  ),
];

export const APUB_PROPOSALS = [...needsYou, ...cards, ...plan, ...history];
