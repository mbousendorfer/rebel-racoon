// post-preview — prod's social post previews, one component for the whole app.
//
// Ported from platform (origin/master): content/commons/frontend/libs/
// social-network-previews/ui/post-preview/<network>-preview (the post as each
// network shows it), the Publishing wrapper (publishing-*-preview: its 500px
// card and 4px status strip), the Calendar List card (list-preview-card) and
// the Calendar hover preview (publishing-hover-post-preview, the compact view).
// PREVIEW-INSTRUCTIONS.md rules: fidelity to the network beats the DS inside the
// post body; the footer icons are decorative (no hover, no pointer); each
// network keeps its own media fit. The networks' colours are data here (NETS),
// handed to the CSS as custom properties, never tokens.
//
//   renderPostPreview(post, opts)      the post as its network shows it
//   renderListCard(post, o)            + a status card on top, its status strip,
//                                        a grey footer
//   renderCompactHead / renderCompactBody   the hover preview: the Week card
//                                        head, then a 64px thumb beside the text
//
// post = { network, text, media: [{ kind, src, w, h, name }], account: { name,
// handle, photo, initials }, when (ms | null = no date | "now"), title?, link? }
// opts.textHtml: trusted HTML for the text (a word diff); shown whole, uncut.
//
// Pure render: no store reads. The one listener is delegated on document: a
// read-more opens its own post ([data-pp-more]).

import { escapeHtml } from "../utils.js?v=3409";
import { renderAvatar } from "../social-profiles.js?v=3409";

// Each network's palette and frame (prod's gallery border, PREVIEW-INSTRUCTIONS
// literal values). ink = text, meta = secondary, link = hashtags and links.
const NETS = {
  linkedin: {
    ink: "rgba(0,0,0,.9)",
    meta: "rgba(0,0,0,.6)",
    link: "#0a66c2",
    line: "#dadde1",
    soft: "#f3f6f8",
    radius: 8,
  },
  x: { ink: "#0f1419", meta: "#536471", link: "#1d9bf0", line: "#cfd9de", radius: 16 },
  instagram: { ink: "#000", meta: "#737373", link: "#00376b", line: "#dadde1", soft: "#eaecef", radius: 8 },
  facebook: {
    ink: "#050505",
    meta: "#65676b",
    link: "#0e72d6",
    line: "#dadde1",
    dot: "#d6dae0",
    more: "#344563",
    radius: 8,
  },
  tiktok: {
    ink: "#161823",
    meta: "#73767b",
    link: "#fff",
    line: "#e3e3e4",
    accent: "#fe2c55",
    disc: "#2c2d34",
    radius: 8,
  },
  youtube: {
    ink: "#0f0f0f",
    meta: "#606060",
    link: "#065fd4",
    line: "#e5e5e5",
    soft: "#f2f2f2",
    accent: "#f00",
    radius: 12,
  },
  threads: { ink: "#000", meta: "#999", link: "#0095f6", line: "#dbdbdb", radius: 16 },
  bluesky: { ink: "#000", meta: "#405168", link: "#0f73ff", line: "#d4dbe2", icon: "#667b99", radius: 8 },
  pinterest: {
    ink: "#111",
    meta: "#767676",
    link: "#111",
    line: "#dadce0",
    accent: "#e60023",
    soft: "#e9e9e9",
    radius: 16,
  },
  google: { ink: "#1f1f1f", meta: "#5f6368", link: "#1a0dab", line: "#dadce0", radius: 8 },
};
const NETWORK_OF = { twitter: "x", "google-business": "google", gmb: "google" };
const netOf = (n) => NETWORK_OF[n] || n;
const vars = (n, extra = {}) =>
  Object.entries({ ...NETS[n], ...extra })
    .map(([k, v]) => `--pp-${k}:${typeof v === "number" ? `${v}px` : v}`)
    .join(";");

// prod's status strip colours (publishing-preview-status-bar), by state.
export const STRIP = {
  queued: "var(--ref-color-purple-60)",
  pending: "var(--ref-color-electric-blue-100)",
  scheduled: "var(--ref-color-electric-blue-100)",
  published: "var(--ref-color-green-100)",
  failed: "var(--ref-color-red-100)",
  draft: "var(--ref-color-grey-60)",
  "assigned-to-me": "var(--ref-color-orange-100)",
  "to-approve": "var(--ref-color-tag-orange-100)",
  rejected: "var(--ref-color-red-150)",
};

// ── Dates (prod's gallery formats: « MMM D at HH:mm », or « MMM D, YYYY at h:mm A »)
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG_DATE = new Set(["x", "tiktok", "youtube", "threads", "bluesky"]);
function dateText(when, n) {
  if (when === "now") return "Now";
  if (when == null) return "No scheduled date";
  const d = new Date(when);
  const day = `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  if (!LONG_DATE.has(n))
    return `${day} at ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const h = d.getHours() % 12 || 12;
  return `${day}, ${d.getFullYear()} at ${h}:${String(d.getMinutes()).padStart(2, "0")} ${d.getHours() < 12 ? "AM" : "PM"}`;
}

// ── Text: escaped, hashtags / mentions / links coloured like the network.
const markup = (t) =>
  escapeHtml(t)
    .replace(/https?:\/\/[^\s<]+/g, (u) => `<span class="pp-tag">${u}</span>`)
    .replace(/(^|[\s(])([#@][\p{L}\p{N}_.]*[\p{L}\p{N}_])/gu, '$1<span class="pp-tag">$2</span>');

// Where each network cuts the text before its read-more (preview-text.util.ts
// and each network's own rule). Returns the visible part, or null when whole.
function cutAt(n, t, hasMedia) {
  const nl = t.indexOf("\n");
  if (n === "x") return t.length > 280 ? t.slice(0, 280).trimEnd() : null;
  if (n === "instagram" || n === "tiktok") {
    const max = n === "instagram" ? 115 : 120;
    const at = nl > 0 ? Math.min(nl, max) : t.length > max ? max : -1;
    return at > 0 && at < t.length ? t.slice(0, at) : null;
  }
  if (n === "facebook") {
    if (t.length < 86) return null;
    const lines = t.split("\n");
    if (lines.length < 5) return t.length > 480 ? t.slice(0, 480) : null;
    if (lines.length === 5) return null;
    return lines.slice(0, 5).join("\n").slice(0, 480);
  }
  if (n === "linkedin") {
    // A line clamp (3 lines with media, 5 without); « …more » shows when the text
    // will overflow it: ~70 characters a line in a 552px card.
    const lines = t.split("\n").reduce((s, l) => s + Math.max(1, Math.ceil(l.length / 70)), 0);
    return lines > (hasMedia ? 3 : 5) ? t : null;
  }
  return null;
}
const MORE = { linkedin: "…more", x: "Show more", instagram: "more", facebook: "See more", tiktok: "more" };

// The text block: the cut part and the whole, a read-more between them.
function text(n, post, opts, cls = "pp-text") {
  if (opts.textHtml) return `<div class="${cls} is-open">${opts.textHtml}</div>`;
  const t = (post.text || "").trim();
  if (!t) return "";
  const lead = n === "instagram" ? `<b class="pp-name">${escapeHtml(handleOf(post, n))}</b> ` : "";
  const cut = cutAt(n, t, !!post.media?.length);
  if (cut == null) return `<div class="${cls}">${lead}<span class="pp-full">${markup(t)}</span></div>`;
  if (n === "linkedin")
    return `<div class="${cls} is-clamped${post.media?.length ? " is-3" : ""}" data-pp-text><span class="pp-full">${markup(t)}</span><button type="button" class="pp-more" data-pp-more>${MORE[n]}</button></div>`;
  return `<div class="${cls}" data-pp-text>${lead}<span class="pp-cut">${markup(cut)}</span><span class="pp-full">${markup(t)}</span>${n === "x" ? "<br />" : " "}<button type="button" class="pp-more" data-pp-more>${MORE[n]}</button></div>`;
}

if (typeof document !== "undefined" && !document.__ppMore) {
  document.__ppMore = true;
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-pp-more]");
    if (!b) return;
    e.stopPropagation();
    b.closest("[data-pp-text]")?.classList.add("is-open");
  });
}

// ── Identity
const handleOf = (post, n) => {
  const a = post.account || {};
  const h = (a.handle || a.name || "").replace(/^@/, "");
  return ["instagram", "tiktok", "threads"].includes(n) ? h.replace(/\s+/g, "").toLowerCase() : h;
};
const avatar = (post, size, n) =>
  renderAvatar({ photo: post.account?.photo, initials: post.account?.initials, network: n, size });
const icon = (name, cls = "") => `<i class="ap-icon-${name}${cls ? ` ${cls}` : ""}" aria-hidden="true"></i>`;
const footer = (n, items) =>
  `<footer class="pp-foot pp-foot--${n}" aria-hidden="true">${items
    .map((it) =>
      it === "|"
        ? '<span class="pp-push"></span>'
        : `<span class="pp-act">${icon(it[0])}${it[1] ? `<span>${it[1]}</span>` : ""}</span>`,
    )
    .join("")}</footer>`;

// ── Media
const ratio = (m) => (m?.w && m?.h ? m.w / m.h : 1);
const img = (m, cls = "") =>
  m?.src
    ? `<img class="pp-img${cls ? ` ${cls}` : ""}" src="${escapeHtml(m.src)}" alt="" loading="lazy" />`
    : `<span class="pp-missing${cls ? ` ${cls}` : ""}">${icon("image")}</span>`;
// A video in the prototype is its still with prod's play mark: no file to play.
const still = (m, cls = "") =>
  `${img(m, cls)}${m?.kind === "video" ? `<span class="pp-play">${icon("play_fill")}</span>` : ""}`;

// Facebook's getDisposition (mosaic-disposition.util), LinkedIn uses the same.
function disposition(ms) {
  const r = ms.map(ratio);
  if (ms.length === 2) {
    if (r[0] === 1 || r[1] === 1) return "square";
    return r[0] > 1 && r[1] > 1 ? "landscape" : "portrait";
  }
  if (Math.abs(r[0] - 1) < 0.05) return "square";
  return r[0] <= 0.95 ? "portrait" : "landscape";
}
function mosaic(ms) {
  const count = Math.min(ms.length, 4);
  const d = disposition(ms);
  const top =
    count === 2 && d === "square" ? "calc(50% - 1.5px)" : count === 3 && d === "square" ? "calc(33.33% - 2px)" : "100%";
  const tiles = ms
    .slice(0, 4)
    .map(
      (m, i) =>
        `<span class="pp-tile">${still(m)}${i === 3 && ms.length > 4 ? `<span class="pp-plus">+${ms.length - 3}</span>` : ""}</span>`,
    )
    .join("");
  return `<div class="pp-mosaic" style="padding-top:${top}"><div class="pp-mosaic__grid is-${count}-${d}">${tiles}</div></div>`;
}
// Instagram, Pinterest: several media are a carousel, the first one showing.
const carousel = (ms, box) =>
  `<div class="pp-carousel" style="aspect-ratio:${box}">${still(ms[0])}${
    ms.length > 1 ? `<span class="pp-carousel__next">${icon("chevron-right")}</span>` : ""
  }</div>${ms.length > 1 ? `<span class="pp-dots">${ms.map((_, i) => `<i${i ? "" : ' class="is-on"'}></i>`).join("")}</span>` : ""}`;
const clamp = (r, lo, hi) => Math.min(hi, Math.max(lo, r));

// ── The networks ───────────────────────────────────────────────────────────
const NETWORK = {
  linkedin(post, o) {
    const ms = post.media || [];
    const m = ms[0];
    const media = !ms.length
      ? ""
      : ms.length > 1
        ? mosaic(ms)
        : m.kind === "video" && ratio(m) < 1
          ? `<div class="pp-li__portrait">${still(m)}</div>`
          : ratio(m) < 0.8
            ? `<div class="pp-li__tall">${still(m)}</div>`
            : `<div class="pp-li__one">${still(m)}</div>`;
    return `<header class="pp-head">${avatar(post, 48, o.badge && "linkedin")}<span class="pp-about"><b class="pp-name">${escapeHtml(post.account?.name || "")}</b><span class="pp-meta">${dateText(post.when, "linkedin")}<span class="pp-dot">·</span>${icon("web")}</span></span>${icon("more", "pp-menu")}</header>
      ${text("linkedin", post, o)}${media ? `<div class="pp-media">${media}</div>` : ""}
      ${footer("linkedin", [
        ["ns-linkedin_like", "Like"],
        ["ns-linkedin_comment", "Comment"],
        ["ns-linkedin_repost", "Repost"],
        ["ns-linkedin_share", "Send"],
      ])}`;
  },
  x(post, o) {
    const ms = post.media || [];
    const one = ms.length === 1;
    const wide = one && ratio(ms[0]) > 1 / 0.56;
    const media = !ms.length
      ? ""
      : one
        ? ms[0].kind === "video" && ratio(ms[0]) < 1
          ? `<div class="pp-x__box is-square">${still(ms[0])}</div>`
          : wide
            ? `<div class="pp-x__wide">${still(ms[0])}</div>`
            : `<div class="pp-x__box">${still(ms[0])}</div>`
        : `<div class="pp-x__box"><div class="pp-x__grid is-${Math.min(ms.length, 4)}">${ms
            .slice(0, 4)
            .map((m) => `<span class="pp-tile">${still(m)}</span>`)
            .join("")}</div></div>`;
    return `<div class="pp-x__tweet"><span class="pp-x__gutter">${avatar(post, 40, o.badge && "x")}</span><div class="pp-x__main">
      <header class="pp-head"><span class="pp-about"><b class="pp-name">${escapeHtml(post.account?.name || "")}</b><span class="pp-meta">@${escapeHtml(handleOf(post, "x"))}</span><span class="pp-meta">•</span><span class="pp-meta">${dateText(post.when, "x")}</span></span>${icon("more", "pp-menu")}</header>
      ${text("x", post, o)}${media ? `<div class="pp-media">${media}</div>` : ""}
      ${footer("x", [["ns-x_comment"], ["ns-x_repost"], ["ns-x_like"], ["ns-x_view"], ["ns-x_bookmark"], ["ns-x_share"]])}
    </div></div>`;
  },
  instagram(post, o) {
    const ms = post.media || [];
    const box = clamp(ratio(ms[0]), 0.8, 1.91);
    const media = !ms.length
      ? ""
      : ms.length > 1
        ? carousel(ms, box)
        : `<div class="pp-ig__one" style="aspect-ratio:${box}">${still(ms[0])}</div>`;
    return `<header class="pp-head">${avatar(post, 32, o.badge && "instagram")}<span class="pp-about"><b class="pp-name">${escapeHtml(handleOf(post, "instagram"))}</b><span class="pp-dot">·</span><span class="pp-meta">${dateText(post.when, "instagram")}</span></span>${icon("more", "pp-menu")}</header>
      ${media ? `<div class="pp-media">${media}</div>` : ""}
      <div class="pp-ig__foot">${footer("instagram", [["ns-instagram_like"], ["ns-instagram_comment"], ["ns-instagram_repost"], ["ns-instagram_share"], "|", ["ns-instagram_bookmark"]])}
      ${text("instagram", post, o)}</div>`;
  },
  facebook(post, o) {
    const ms = post.media || [];
    const t = (post.text || "").trim();
    const big = !ms.length && t.length <= 85 && !/\p{Extended_Pictographic}/u.test(t) && !o.textHtml;
    const m = ms[0];
    const media = !ms.length
      ? ""
      : ms.length > 1
        ? mosaic(ms)
        : m.kind === "video" && ratio(m) < 1
          ? `<div class="pp-fb__portrait">${still(m)}</div>`
          : `<div class="pp-fb__one${ratio(m) < 1 ? " is-portrait" : ""}">${still(m)}</div>`;
    return `<header class="pp-head">${avatar(post, 40, o.badge && "facebook")}<span class="pp-about"><b class="pp-name">${escapeHtml(post.account?.name || "")}</b><span class="pp-meta">${dateText(post.when, "facebook")}<span class="pp-fb__dot"></span>${icon("web")}</span></span>${icon("more", "pp-menu")}</header>
      <div class="pp-fb__content${big ? " is-big" : ""}">${text("facebook", post, o)}</div>
      ${media ? `<div class="pp-media">${media}</div>` : ""}
      ${footer("facebook", [["ns-facebook_like"], ["ns-facebook_comment"], ["ns-facebook_share"]])}`;
  },
  tiktok(post, o) {
    const ms = post.media || [];
    const name = `<span class="pp-tt__line"><b class="pp-name">${escapeHtml(handleOf(post, "tiktok"))}</b><span class="pp-meta">${dateText(post.when, "tiktok")}</span></span>`;
    if (!ms.length)
      return `<div class="pp-tt__card">${avatar(post, 40, o.badge && "tiktok")}<div>${name}${text("tiktok", post, o)}</div></div>`;
    return `<div class="pp-tt__stage">${still(ms[0], "is-contain")}
      <span class="pp-tt__top">${icon("ns-facebook-reel_sound")}<span class="pp-push"></span>${icon("more")}${icon("maximize")}</span>
      <span class="pp-tt__rail" aria-hidden="true"><span class="pp-tt__me">${avatar(post, 36)}<span class="pp-tt__follow">${icon("plus")}</span></span>${icon("ns-tiktok_like")}${icon("ns-tiktok_comment")}${icon("bookmark_fill")}${icon("ns-tiktok_share")}<span class="pp-tt__disc">${avatar(post, 32)}</span></span>
      <div class="pp-tt__caption">${name}${text("tiktok", post, o)}<span class="pp-tt__sound">${icon("ns-tiktok_melody")}original sound - ${escapeHtml(handleOf(post, "tiktok"))}</span></div>
      <span class="pp-tt__seek"></span></div>`;
  },
  youtube(post, o) {
    const ms = post.media || [];
    const t = (post.text || "").trim();
    const title = post.title || t.split("\n")[0];
    const desc = post.title ? t : t.split("\n").slice(1).join("\n").trim();
    return `${ms.length ? `<div class="pp-yt__player">${still(ms[0], "is-cover")}<span class="pp-yt__controls">${icon("play")}${icon("ns-facebook-reel_sound")}<span>0:00 / ${clock(ms[0].durationSec)}</span><span class="pp-push"></span>${icon("closed-captions")}${icon("cog")}${icon("maximize")}</span></div>` : ""}
      <div class="pp-yt__meta"><h4 class="pp-yt__title">${o.textHtml ? o.textHtml : escapeHtml(title)}</h4>
      <div class="pp-yt__channel"><span class="pp-yt__who">${avatar(post, 36, o.badge && "youtube")}<b class="pp-name">${escapeHtml(post.account?.name || "")}</b></span>
      <span class="pp-yt__acts" aria-hidden="true"><span class="pp-yt__pill">${icon("thumb-up")}<i class="pp-yt__div"></i>${icon("thumb-down")}</span><span class="pp-yt__pill">${icon("share")}Share</span><span class="pp-yt__pill">${icon("bookmark")}Save</span><span class="pp-yt__pill">${icon("more")}</span></span></div>
      <div class="pp-yt__desc"><b>${dateText(post.when, "youtube")}</b>${desc && !o.textHtml ? `<p>${markup(desc)}</p>` : ""}</div></div>`;
  },
  threads(post, o) {
    return `<div class="pp-th"><span class="pp-th__avatar">${avatar(post, 40, o.badge && "threads")}</span><div class="pp-th__main">
      <header class="pp-head"><b class="pp-name">${escapeHtml(handleOf(post, "threads"))}</b><span class="pp-meta">${dateText(post.when, "threads")}</span>${icon("more", "pp-menu")}</header>
      ${text("threads", post, o)}${gridMedia(post.media)}
      ${footer("threads", [["ns-threads_like"], ["ns-threads_comment"], ["ns-threads_republish"], ["ns-threads_share"]])}</div></div>`;
  },
  bluesky(post, o) {
    const ms = post.media || [];
    const media = !ms.length ? "" : ms.length === 1 ? `<div class="pp-bs__one">${still(ms[0])}</div>` : mosaicX(ms);
    return `<div class="pp-th pp-bs"><span class="pp-th__avatar">${avatar(post, 40, o.badge && "bluesky")}</span><div class="pp-th__main">
      <header class="pp-head"><b class="pp-name">${escapeHtml(post.account?.name || "")}</b><span class="pp-meta">@${escapeHtml(handleOf(post, "bluesky"))}</span><span class="pp-meta">·</span><span class="pp-meta">${dateText(post.when, "bluesky")}</span></header>
      ${text("bluesky", post, o)}${media ? `<div class="pp-media">${media}</div>` : ""}
      ${footer("bluesky", [["ns-bluesky_comment"], ["ns-bluesky_republish"], ["ns-bluesky_like"], "|", ["bookmark"], ["ns-facebook_share"], ["ns-bluesky_more"]])}</div></div>`;
  },
  pinterest(post, o) {
    const ms = post.media || [];
    const domain = (post.link || "").replace(/^https?:\/\//, "").split("/")[0];
    return `<header class="pp-head">${avatar(post, 40, o.badge && "pinterest")}<span class="pp-about"><b class="pp-name">${escapeHtml(handleOf(post, "pinterest"))}</b><span class="pp-meta">${dateText(post.when, "pinterest")}</span></span></header>
      ${ms.length ? `<div class="pp-media">${ms.length > 1 ? carousel(ms, ratio(ms[0])) : `<div class="pp-pin__one">${still(ms[0])}</div>`}</div>` : ""}
      <div class="pp-pin__foot"><div class="pp-pin__row">${footer("pinterest", [["ns-pinterest_like"], ["ns-pinterest_share"], ["ns-pinterest_more"]])}<span class="pp-pin__save">Save</span></div>
      ${domain ? `<span class="pp-meta">${escapeHtml(domain)}</span>` : ""}${post.title ? `<span class="pp-pin__title">${escapeHtml(post.title)}</span>` : ""}
      ${o.textHtml ? `<div class="pp-pin__desc">${o.textHtml}</div>` : post.text ? `<div class="pp-pin__desc">${escapeHtml(post.text)}</div>` : ""}
      <span class="pp-pin__who">${avatar(post, 56, o.badge && "pinterest")}<b>${escapeHtml(post.account?.name || "")}</b><span class="pp-pin__follow">Follow</span></span></div>`;
  },
  google(post, o) {
    const ms = post.media || [];
    return `<header class="pp-head">${avatar(post, 40, o.badge && "google")}<span class="pp-about"><b class="pp-name">${escapeHtml(post.account?.name || "")}</b><span class="pp-meta">${dateText(post.when, "google")}</span></span>${icon("more", "pp-menu is-vertical")}</header>
      ${ms.length ? `<div class="pp-media"><div class="pp-gg__one" style="aspect-ratio:${clamp(ratio(ms[0]), 0.8, 1.91)}">${still(ms[0])}</div></div>` : ""}
      ${text("google", post, o)}
      <footer class="pp-gg__foot"><span class="pp-tag">Learn more</span><span class="pp-push"></span>${icon("upload")}</footer>`;
  },
};
const clock = (sec = 0) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}`;
// Threads: one media at its ratio, two side by side, three and more in a row.
function gridMedia(ms = []) {
  if (!ms.length) return "";
  const r = ms.map((m) => clamp(ratio(m), 3 / 4, 4 / 3));
  if (ms.length === 1)
    return `<div class="pp-media"><div class="pp-th__one" style="aspect-ratio:${ratio(ms[0])}">${still(ms[0])}</div></div>`;
  if (ms.length === 2)
    return `<div class="pp-media"><div class="pp-th__two" style="aspect-ratio:${r[0] + r[1]};grid-template-columns:${r[0]}fr ${r[1]}fr">${ms.map((m) => `<span class="pp-tile">${still(m)}</span>`).join("")}</div></div>`;
  return `<div class="pp-media"><div class="pp-th__row">${ms.map((m, i) => `<span class="pp-tile" style="aspect-ratio:${r[i]}">${still(m)}</span>`).join("")}</div></div>`;
}
// Bluesky's 2–4 photo grid (X's layout).
const mosaicX = (ms) =>
  `<div class="pp-x__box pp-bs__grid"><div class="pp-x__grid is-${Math.min(ms.length, 4)}">${ms
    .slice(0, 4)
    .map((m) => `<span class="pp-tile">${still(m)}</span>`)
    .join("")}</div></div>`;

// ── Public renders ─────────────────────────────────────────────────────────

/** The post as its network shows it. opts: { frame: "gallery" | "publishing" | "none", badge, textHtml } */
export function renderPostPreview(post, opts = {}) {
  const n = netOf(post.network);
  const render = NETWORK[n];
  // No network yet (a draft just created): no network's frame to borrow, its text or « No text ».
  if (!render)
    return `<article class="pp pp--unknown">${text("linkedin", post, opts) || `<p class="pp-none">No text</p>`}</article>`;
  const frame = opts.frame || "publishing";
  const border =
    frame === "none"
      ? { line: "transparent", radius: 0 }
      : frame === "publishing"
        ? { line: "#eaecef", radius: 10 }
        : {};
  return `<article class="pp pp--${n}" style="${vars(n, border)}" aria-label="Preview on ${escapeHtml(LABEL[n] || n)}">${render(post, { badge: opts.badge !== false, ...opts })}</article>`;
}
const LABEL = {
  linkedin: "LinkedIn",
  x: "X",
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  youtube: "YouTube",
  threads: "Threads",
  bluesky: "Bluesky",
  pinterest: "Pinterest",
  google: "Google Business Profile",
};

/** prod's Calendar List card: a status card on top (trusted HTML), the preview
 *  unframed with its strip, a grey footer (trusted HTML) when there is one. */
export function renderListCard(post, { status = "", foot = "", strip = null, cls = "", ...opts } = {}) {
  return `<article class="pp-list${cls ? ` ${cls}` : ""}">${status}<div class="pp-pub">${strip ? `<span class="pp-strip" style="background:${STRIP[strip] || "transparent"}"></span>` : ""}${renderPostPreview(post, { frame: "none", ...opts })}</div>${foot ? `<footer class="pp-list__foot">${foot}</footer>` : ""}</article>`;
}

/** prod's hover preview (the compact view), its body: a 64px still beside three
 *  lines of text, « +N » for more media. Spans only: it may sit inside a button. */
export function renderCompactBody(post) {
  const ms = post.media || [];
  const t = escapeHtml((post.text || "").trim());
  const body = ms.length
    ? `<span class="pp-compact__row"><span class="pp-compact__thumb">${img(ms[0])}${ms.length > 1 ? `<span class="pp-compact__more">+${ms.length - 1}</span>` : ""}</span>${t ? `<span class="pp-compact__text">${t}</span>` : '<span class="pp-compact__none">no text in post</span>'}</span>`
    : `<span class="pp-compact__text">${t}</span>`;
  return `<span class="pp-compact__content">${body}</span>`;
}
/** The compact view's head alone: the account, its network badge, the time. */
export function renderCompactHead(post, { strip = null, time = null } = {}) {
  return compactHead(post, strip, time);
}
function compactHead(post, strip, time) {
  const n = netOf(post.network);
  const when = time ?? (post.when == null ? "No date" : timeOf(post.when));
  return `<span class="pp-compact__head">${strip ? `<span class="pp-compact__bar" style="--pp-bar:${STRIP[strip]}"></span>` : ""}${avatar(post, 24, n)}<b class="pp-compact__who">${escapeHtml(post.account?.name || "")}</b><span class="pp-compact__time">${escapeHtml(when)}</span></span>`;
}
const timeOf = (when) => {
  const d = new Date(when);
  const h = d.getHours() % 12 || 12;
  const m = d.getMinutes();
  return `${h}${m ? `:${String(m).padStart(2, "0")}` : ""}${d.getHours() < 12 ? "am" : "pm"}`;
};
