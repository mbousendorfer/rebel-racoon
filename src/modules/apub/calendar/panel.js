// APub Calendar — what opens over the page, on <body>: the side panel (a post,
// `?post=<id>`; Create post, `?post=new` prefilled by `&date=` `&profile=`
// `&media=<asset ids>`; a day, `?day=<YYYY-MM-DD>`) and the note dialog. The
// panel opens over every APub surface (screen.js calls overlay after each paint).
//
// The composer is out of the prototype: a post is written here, in a simple form
// (profile, text, date and time, media from the Library, labels). The form's
// draft lives in `form` and the panel is not rebuilt while it is open, so a
// repaint (any store change) never eats what is being typed.

import { html, raw, compactNumber, plural } from "../../../utils.js?v=3426";
import { getPath } from "../../../router.js?v=3426";
import { parseHashParams, setHashQuery } from "../../../url-state.js?v=3426";
import { getPost, getPosts } from "../../../schedule-store.js?v=3426";
import {
  getConnectedProfiles,
  getConnectedProfileById,
  networkMeta,
  networkLabel,
} from "../../../social-profiles.js?v=3426";
import { validatePost } from "../../../post-validation.js?v=3426";
import { memberName } from "../../../org.js?v=3426";
import { getContextById } from "../../../contexts-store.js?v=3426";
import { agentOf } from "../agents/catalog.js?v=3426";
import { isChatFirst, cardLink } from "../../../chat-first/model.js?v=3426";
import { getProposals } from "../state/proposals.js?v=3426";
import { isOpen } from "../agents/needs-you.js?v=3426";
import { agentAvatar, fixBlock, asPost, stripOf } from "../agents/pages.js?v=3426";
import { renderListCard } from "../../../components/post-preview.js?v=3426";
import { list as listCollection, get as getItem, notesBetween } from "../state/collections.js?v=3426";
import {
  requestOpen,
  notifyClose,
  bindOverlayDismissal,
  showOverlay,
  hideOverlay,
} from "../../../modal-coordinator.js?v=3426";
import * as D from "./dates.js?v=3426";
import { ui, readQuery, statusKey, STATUS_LABEL, ghostsIn, movesByPost, windowsByPost } from "./model.js?v=3426";
import {
  avatar,
  tone,
  profileName,
  status,
  dayPost,
  ghostCard,
  NOTE_COLORS,
  check,
  select,
  keepFocus,
} from "./view.js?v=3426";

let scrim = null;
let panel = null;
let openKey = null;
// The post form: null, or { id (null = new), profileId, text, date, time, labels, media }.
export let form = null;

// What the panel shows, from the URL.
function wanted() {
  const q = parseHashParams();
  if (q.get("post")) return `post:${q.get("post")}`;
  if (q.get("day")) return `day:${q.get("day")}`;
  return null;
}

export function overlay() {
  const key = wanted();
  if (!key) return close(false);
  if (key !== openKey) {
    openKey = key;
    form = key === "post:new" ? newForm() : null;
  }
  if (form && panel?.classList.contains("is-open") && panel.dataset.key === key) {
    // Only the menus inside the form follow a repaint; its fields stay put.
    const pops = panel.querySelector("[data-apub-cal-form-pops]");
    if (pops) keepFocus(pops, () => pops.replaceChildren(...frag(formPops())));
    const count = panel.querySelector("[data-apub-cal-count]");
    if (count) count.textContent = countText();
    return;
  }
  const fresh = !panel?.isConnected || panel.dataset.key !== key;
  mountPanel();
  panel.dataset.key = key;
  const [kind, id] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
  panel.innerHTML = kind === "day" ? dayPanel(id) : form ? formPanel() : postPanel(id);
  const [s, p] = [scrim, panel];
  requestAnimationFrame(() => {
    // A navigation may have taken this panel down in between.
    if (!p.isConnected) return;
    s.classList.add("is-open");
    p.classList.add("is-open");
    // Keyboard: into the panel when it opens or changes (the form: its text).
    if (fresh) p.querySelector("[data-apub-cal-field='text'], [data-apub-cal-close]")?.focus({ preventScroll: true });
  });
}

const frag = (markup) => {
  const t = document.createElement("template");
  t.innerHTML = markup;
  return [...t.content.childNodes];
};

function mountPanel() {
  if (panel?.isConnected) return;
  scrim = Object.assign(document.createElement("div"), { className: "apub-cal-scrim" });
  scrim.dataset.apubCalClose = "";
  panel = Object.assign(document.createElement("aside"), { className: "apub-cal-panel" });
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Post");
  document.body.append(scrim, panel);
}

// `strip`: take the panel's params out of the URL (a close by the user).
export function close(strip = true) {
  openKey = null;
  form = null;
  if (strip) {
    const q = parseHashParams();
    for (const k of ["post", "day", "profile", "media"]) q.delete(k);
    // `date` is the Calendar's period too: kept there, a prefill anywhere else.
    if (!getPath().startsWith("/calendar")) q.delete("date");
    setHashQuery(getPath(), q);
    return;
  }
  scrim?.remove();
  panel?.remove();
  scrim = panel = null;
}

export function unmountPanels() {
  scrim?.remove();
  panel?.remove();
  scrim = panel = null;
  openKey = null;
  form = null;
  closeNote();
  noteEl?.remove();
  noteBackdrop?.remove();
  noteEl = noteBackdrop = null;
}

// The head, the post sheet's (styles/components/post-sheet.css): a mark, the
// title with its meta line under it, the state, Close.
const head = (title, sub = "", side = "", mark = "") =>
  html`<header class="post-sheet__head">
    ${raw(mark)}
    <div class="post-sheet__who">
      ${raw(title)}${sub ? raw(html`<span class="post-sheet__meta">${raw(sub)}</span>`) : ""}
    </div>
    ${raw(side)}
    <button type="button" class="ap-icon-button" aria-label="Close" data-apub-cal-close>
      <i class="ap-icon-close"></i>
    </button>
  </header>`;

const infobox = (tone, icon, title, message, actions = "") =>
  html`<div class="ap-infobox ${tone}${raw(title ? " has-title" : "")}" role="status">
    <i class="${icon}" aria-hidden="true"></i>
    <div class="ap-infobox-content">
      <div class="ap-infobox-texts">
        ${title ? raw(html`<span class="ap-infobox-title">${title}</span>`) : ""}
        <span class="ap-infobox-message">${message}</span>
        ${raw(actions)}
      </div>
    </div>
  </div>`;

// validatePost reads the draft shape (text as paragraphs, carousel / clipRef).
const asDraft = (p) => ({
  network: p.network,
  text: (p.text || "").split(/\n{2,}/),
  carousel: (p.media || []).filter((m) => m.kind === "image").map((m) => m.name),
  clipRef: (p.media || []).some((m) => m.kind === "video") ? "video" : null,
});

const ORIGIN = (p) =>
  p.origin?.kind === "chat"
    ? "Written in a chat"
    : p.origin?.kind === "agent"
      ? `Proposed by ${agentOf(p.origin.agent)?.name}`
      : "Created by hand";
// FS chatFirstPosts: the chat opens scrolled to the post's card (?card=).
// Approved without a date, a post is a draft: APub's Drafts, or under FS
// chatFirstPosts (no Drafts page) its chat.
const undatedApproval = (p) =>
  ui.agents
    ? "Once approved, it waits in Drafts for a date."
    : p.origin?.kind === "chat"
      ? html`Once approved, it waits in <a class="ap-link" href="#${chatLink(p)}">its chat</a> for a date.`
      : "Once approved, it waits for a date.";
const chatLink = (p) =>
  isChatFirst() && p.origin.postId ? cardLink(p.origin.sessionId, p.origin.postId) : `/session/${p.origin.sessionId}`;
const who = (id) => agentOf(id)?.name || (id === "system" ? "Agorapulse" : memberName(id));
const HISTORY = {
  created: () => "Created",
  edited: () => "Edited",
  moved: (h) =>
    `Moved from ${D.clock(h.from)} ${D.dayShort(D.keyOf(h.from))} to ${D.clock(h.to)} ${D.dayShort(D.keyOf(h.to))}`,
  status: (h) =>
    h.from === h.to ? "Changes requested" : `${STATUS_LABEL[h.from] || h.from} → ${STATUS_LABEL[h.to] || h.to}`,
  labels: () => "Labels changed",
  duplicated: () => "Duplicated",
};

function postPanel(id) {
  const p = getPost(id);
  if (!p)
    return (
      head(`<h2 class="post-sheet__title">Post not found</h2>`) +
      `<div class="apub-cal-panel__body"><p>It was deleted.</p></div>`
    );
  const group = getPosts({ groupId: p.groupId });
  const { errors } = p.status === "published" ? { errors: [] } : validatePost(asDraft(p));
  const rejected = p.approvalRejected && [...p.history].reverse().find((h) => h.note || h.to === "unapproved");
  // Prod's approval status card, unframed under the head, with its answers.
  const approval =
    p.status === "unapproved"
      ? html`<div
          class="ap-status-card ${raw(
            p.approvalRejected ? "red" : tone(p) === "mine" ? "orange" : "tagOrange",
          )} apub-cal-panel__status"
        >
          <div class="upper">
            <i class="${p.approvalRejected ? "ap-icon-error" : "ap-icon-user"}" aria-hidden="true"></i>
            <div class="flow">
              ${p.approvalRejected ? "Changes requested by" : "Waiting for"}
              <span
                >${p.approvalRejected
                  ? who(rejected?.by)
                  : p.assigneeIds?.length
                    ? memberName(p.assigneeIds[0])
                    : "approval"}</span
              >
            </div>
          </div>
          <p>${rejected?.note || (p.when == null ? raw(undatedApproval(p)) : "It goes out once it's approved.")}</p>
          <span class="apub-cal-panel__acts">
            <button type="button" class="ap-button stroked grey" data-apub-cal-approve="${p.id}">Approve</button>
            ${group.length > 1
              ? raw(
                  html`<button type="button" class="ap-button stroked grey" data-apub-cal-approve-all="${p.id}">
                    Approve for all
                  </button>`,
                )
              : ""}
            ${p.approvalRejected
              ? ""
              : raw(
                  html`<button type="button" class="ap-button ghost grey" data-apub-cal-reject="${p.id}">
                    Request changes
                  </button>`,
                )}
          </span>
        </div>`
      : "";
  // A failed post the Guardian has a fix for: the fix, and the answers Needs you
  // gives it (Open the proposal, Retry with this fix: agents/index.js handles both).
  const fix =
    ui.agents &&
    p.status === "failed" &&
    getProposals().find((x) => x.action === "fix-failed" && x.sourcePostId === p.id && x.post && isOpen(x));
  const fixSection = fix
    ? html`<section
        class="apub-cal-fix apub-cal-card apub-cal-panel__section"
        aria-label="The fix ${agentOf(fix.agent)?.name} proposes"
      >
        <span class="apub-cal-fix__who"
          >${raw(agentAvatar(fix.agent, 24))}<span><b>${agentOf(fix.agent)?.name}</b> has a fix</span></span
        >
        ${raw(fixBlock(fix, p))}
        <span class="apub-cal-fix__acts">
          <button type="button" class="ap-button stroked grey" data-apub-ag-open="${fix.id}">Open the proposal</button>
          <button type="button" class="ap-button stroked blue" data-apub-ag-approve="${fix.id}">
            Retry with this fix
          </button>
        </span>
      </section>`
    : "";
  const rows = [
    ["When", p.when == null ? "No date" : `${D.dayLong(D.keyOf(p.when))}, ${D.clock(p.when)} (${D.tzLabel()})`],
    ["Playbook", getContextById(p.playbookId)?.name || "None"],
    ["Post type", { feed: "Post", story: "Story", reel: "Reel" }[p.format || "feed"]],
    ["Labels", p.labels?.join(", ") || "None"],
    ["Assigned to", p.assigneeIds?.map(memberName).join(", ") || "Nobody"],
    ["Created by", who(p.createdBy) || "Unknown"],
    // A post written in a chat reopens its chat (the post itself stays here).
    [
      "Origin",
      p.origin?.kind === "chat"
        ? raw(html`Written in a chat · <a class="ap-link" href="#${chatLink(p)}">Open the chat</a>`)
        : p.origin?.kind === "clips"
          ? raw(html`Written in Clips · <a class="ap-link" href="#/clips/${p.origin.videoId}">Open the video</a>`)
          : ORIGIN(p),
    ],
    ...(group.length > 1
      ? [["Group", `${group.length} posts: ${group.map((g) => profileName(g.profileId, g.network)).join(", ")}`]]
      : []),
  ];
  const others = group.filter((g) => g.id !== p.id);
  return html`${raw(
      head(
        html`<h2 class="post-sheet__title">${profileName(p.profileId, p.network)}</h2>`,
        p.when == null ? "No date" : `${D.dayLong(D.keyOf(p.when))}, ${D.clock(p.when)}`,
        html`<span class="post-sheet__state">${raw(status(p))}</span>`,
        avatar(p.profileId, p.network, 32),
      ),
    )}
    ${raw(approval)}
    <div class="apub-cal-panel__body is-sheet">
      ${errors.length || fixSection
        ? raw(
            html`<div class="post-sheet__zone">
              ${errors.length
                ? raw(
                    infobox(
                      "warning",
                      "ap-icon-warning",
                      "It can't publish as it is",
                      errors.map((e) => e.message).join(" "),
                    ),
                  )
                : ""}
              ${raw(fixSection)}
            </div>`,
          )
        : ""}
      <section class="post-sheet__post" aria-labelledby="apubCalPost">
        <div class="post-sheet__stage">
          <h3 class="post-sheet__zone-title" id="apubCalPost">The post</h3>
          ${raw(postPreview(p, others))}
        </div>
        <div class="post-sheet__below">
          <div class="post-sheet__facts-wrap">
            <dl class="post-sheet__facts">
              ${rows.map(
                ([k, v]) =>
                  html`<div>
                    <dt>${k}</dt>
                    <dd>${v}</dd>
                  </div>`,
              )}
            </dl>
          </div>
        </div>
      </section>
      ${p.metrics
        ? raw(
            html`<section class="post-sheet__zone" aria-labelledby="apubCalResults">
              <h3 class="post-sheet__zone-title" id="apubCalResults">Results</h3>
              <dl class="apub-cal-metrics">
                ${[
                  ["Impressions", p.metrics.impressions],
                  ["Engagement", p.metrics.engagement],
                  ["Clicks", p.metrics.clicks],
                ].map(
                  ([k, v]) =>
                    html`<div>
                      <dt>${k}</dt>
                      <dd>${compactNumber(v)}</dd>
                    </div>`,
                )}
              </dl>
            </section>`,
          )
        : ""}
      ${p.history?.length
        ? raw(
            html`<details class="post-sheet__history">
              <summary>
                <i class="ap-icon-chevron-right" aria-hidden="true"></i>History · ${plural(p.history.length, "change")}
              </summary>
              <ol>
                ${[...p.history]
                  .reverse()
                  .map(
                    (h) =>
                      html`<li>
                        <span>${(HISTORY[h.kind] || (() => h.kind))(h)}</span
                        ><span class="post-sheet__faint"
                          >${who(h.by)} · ${D.dayShort(D.keyOf(h.at))}, ${D.clock(h.at)}</span
                        >
                      </li>`,
                  )}
              </ol>
            </details>`,
          )
        : ""}
    </div>
    <footer class="apub-cal-panel__foot">
      <button type="button" class="ap-button ghost red apub-cal-panel__delete" data-apub-cal-delete="${p.id}">
        <i class="ap-icon-trash"></i><span>Delete</span>
      </button>
      <button type="button" class="ap-button stroked grey" data-apub-cal-duplicate="${p.id}">
        <i class="ap-icon-copy"></i><span>Duplicate</span>
      </button>
      ${p.status === "published" || p.status === "pending"
        ? ""
        : raw(
            html`<button type="button" class="ap-button primary blue" data-apub-cal-edit="${p.id}">
              <i class="ap-icon-pen"></i><span>Edit</span>
            </button>`,
          )}
    </footer>`;
}

// ── The post form ─────────────────────────────────────────────────────────
// A Library file as a post's media: its still (a video's poster) or, for an
// uploaded image, the file itself, so the preview shows it.
export const asMedia = (a) => ({
  id: a.id,
  kind: a.kind,
  name: a.name,
  src: a.thumb || (a.kind === "image" ? a.url : undefined),
  w: a.w,
  h: a.h,
});

function newForm() {
  const q = parseHashParams();
  const profiles = getConnectedProfiles();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(q.get("date") || "") ? q.get("date") : D.todayKey();
  const assets = (q.get("media") || "")
    .split(",")
    .filter(Boolean)
    .map((id) => getItem("assets", id))
    .filter(Boolean);
  return {
    id: null,
    profileId: profiles.some((p) => p.id === q.get("profile")) ? q.get("profile") : profiles[0]?.id || null,
    text: "",
    date,
    time: date === D.todayKey() ? D.timeOf(Date.now() + 3600000).replace(/:\d\d$/, ":00") : "09:00",
    labels: [],
    media: assets.map(asMedia),
  };
}

export function editForm(p) {
  form = {
    id: p.id,
    profileId: p.profileId,
    text: p.text || "",
    date: p.when == null ? D.todayKey() : D.keyOf(p.when),
    time: p.when == null ? "09:00" : D.timeOf(p.when),
    labels: [...(p.labels || [])],
    media: [...(p.media || [])],
  };
  // The open panel turns into the form: rebuilt once.
  if (panel) panel.dataset.key = "";
  overlay();
}

const formProfile = () => getConnectedProfileById(form.profileId);
const formErrors = () => {
  const net = formProfile()?.platform;
  return net ? validatePost(asDraft({ network: net, text: form.text, media: form.media })).errors : [];
};

function countText() {
  const limit = networkMeta(formProfile()?.platform)?.limit;
  return `${form.text.length}${limit ? ` of ${limit.toLocaleString("en-US")}` : ""} characters`;
}

// The parts of the form that change with a pick (menus, chips, errors), rebuilt
// on every repaint; the text field never is.
function formPops() {
  const prof = formProfile();
  const allLabels = [...new Set(getPosts().flatMap((p) => p.labels || []))].sort();
  const assets = listCollection("assets").filter((a) => !a.deletedAt);
  const errors = formErrors();
  return html` <div class="ap-form-field">
      <span class="apub-cal-form__label">Profile</span>
      ${raw(
        select(
          "pf-profile",
          "",
          prof ? `${prof.handle} · ${networkLabel(prof.platform)}` : "Pick a profile",
          getConnectedProfiles()
            .map(
              (p) =>
                html`<button
                  type="button"
                  class="ap-select-option${raw(p.id === form.profileId ? " selected" : "")}"
                  role="option"
                  aria-selected="${p.id === form.profileId}"
                  data-apub-cal-form-profile="${p.id}"
                >
                  ${raw(avatar(p.id, p.platform))}<span class="ap-select-option-text"
                    >${p.handle} · ${networkLabel(p.platform)}</span
                  >
                </button>`,
            )
            .join(""),
        ),
      )}
    </div>
    <div class="ap-form-field">
      <span class="apub-cal-form__label">Media</span>
      <div class="apub-cal-form__chips">
        ${form.media.map(
          (m) =>
            html`<span class="ap-tag grey"
              ><span>${m.name}</span
              ><button type="button" aria-label="Remove ${m.name}" data-apub-cal-form-unmedia="${m.id}">
                <i class="ap-icon-close"></i></button
            ></span>`,
        )}
        ${raw(
          select(
            "pf-media",
            "",
            "Add from Library",
            assets
              .map((a) =>
                check(
                  "data-apub-cal-form-media",
                  a.id,
                  a.name,
                  form.media.some((m) => m.id === a.id),
                ),
              )
              .join(""),
            { multi: true },
          ),
        )}
      </div>
    </div>
    <div class="ap-form-field">
      <span class="apub-cal-form__label">Labels</span>
      ${raw(
        select(
          "pf-labels",
          "",
          form.labels.length ? form.labels.join(", ") : "No label",
          allLabels.map((l) => check("data-apub-cal-form-label", l, l, form.labels.includes(l))).join(""),
          { multi: true },
        ),
      )}
    </div>
    ${errors.length ? raw(infobox("warning", "ap-icon-warning", "", errors.map((e) => e.message).join(" "))) : ""}
    <footer class="apub-cal-panel__foot">
      <button type="button" class="ap-button ghost grey" data-apub-cal-form-cancel>Cancel</button>
      <button
        type="button"
        class="ap-button stroked grey"
        data-apub-cal-form-save="draft"
        ${raw(form.text.trim() ? "" : "disabled")}
      >
        Save as draft
      </button>
      <button
        type="button"
        class="ap-button primary blue"
        data-apub-cal-form-save="schedule"
        ${raw(form.text.trim() && !errors.length && form.profileId ? "" : "disabled")}
      >
        Schedule
      </button>
    </footer>`;
}

function formPanel() {
  const editing = form.id && getPost(form.id);
  return html`${raw(head(html`<h2 class="post-sheet__title">${editing ? "Edit post" : "Create post"}</h2>`))}
    <div class="apub-cal-panel__body apub-cal-form">
      <div class="ap-form-field">
        <label for="apubCalText">Post</label>
        <div class="ap-textarea-field">
          <textarea id="apubCalText" rows="7" placeholder="What do you want to say?" data-apub-cal-field="text">
${form.text}</textarea
          >
        </div>
        <p class="apub-cal-form__count" data-apub-cal-count>${countText()}</p>
      </div>
      <div class="apub-cal-form__when">
        <div class="ap-form-field">
          <label for="apubCalDate">Date</label>
          <div class="ap-input-group">
            <input id="apubCalDate" type="date" value="${form.date}" data-apub-cal-field="date" />
          </div>
        </div>
        <div class="ap-form-field">
          <label for="apubCalTime">Time (${D.tzLabel()})</label>
          <div class="ap-input-group">
            <input id="apubCalTime" type="time" value="${form.time}" data-apub-cal-field="time" />
          </div>
        </div>
      </div>
      <div class="apub-cal-form__pops" data-apub-cal-form-pops>${raw(formPops())}</div>
    </div>`;
}

// Prod's List card (list-preview-card): the failure on top, the post as its
// network shows it, « Also on » the group's other profiles in the grey footer.
const failure = (p) =>
  p.failure
    ? html`<div class="ap-status-card red">
        <div class="upper">
          <i class="ap-icon-error" aria-hidden="true"></i>
          <div class="flow"><span>This post failed</span></div>
        </div>
        <p>${p.failure.message}</p>
      </div>`
    : "";
function postPreview(p, others = [], foot = "") {
  return renderListCard(asPost(p), {
    status: failure(p),
    strip: stripOf(p),
    foot: [
      others.length
        ? html`<span>Also on</span
            ><span class="ap-avatar-group">${others.map((g) => avatar(g.profileId, g.network))}</span>`
        : "",
      foot,
    ].join(""),
  });
}

// ── The day panel ─────────────────────────────────────────────────────────
function dayPanel(key) {
  const q = readQuery();
  const from = D.whenOf(key);
  const to = D.whenOf(D.addDays(key, 1));
  const posts = getPosts({ from, to }).filter((p) => !q.profiles || q.profiles.includes(p.profileId));
  const ghosts = ghostsIn(q, from, to);
  const notes = notesBetween(from, to);
  const opts = { moves: movesByPost(), windows: windowsByPost() };
  const items = [
    ...posts.map((p) => [p.when, dayPost(p, opts)]),
    ...ghosts.map((x) => [x.slot.when, ghostCard(x)]),
  ].sort((a, b) => a[0] - b[0]);
  const count = [posts.length && plural(posts.length, "post"), notes.length && plural(notes.length, "note")]
    .filter(Boolean)
    .join(", ");
  return html`${raw(head(html`<h2 class="post-sheet__title">${D.dayLong(key)}</h2>`, count))}
    <div class="apub-cal-panel__body apub-cal-daypanel">
      ${notes.map(
        (n) =>
          html`<button type="button" class="apub-cal-note is-${n.color} is-full" data-apub-cal-note="${n.id}">
            <span><b>${n.title}</b>${n.body ? raw(html`<br />${n.body}`) : ""}</span>
          </button>`,
      )}
      ${items.length ? items.map(([, h]) => h) : raw(html`<p class="apub-cal__hint">Nothing on this day yet.</p>`)}
    </div>
    <footer class="apub-cal-panel__foot">
      <button type="button" class="ap-button stroked grey" data-apub-cal-note-new="${key}">
        <i class="ap-icon-note--plus"></i><span>Create note</span>
      </button>
      <button type="button" class="ap-button primary blue" data-apub-cal-schedule="${key}">
        <i class="ap-icon-paper-plane"></i><span>Schedule</span>
      </button>
    </footer>`;
}

// ── The note dialog ───────────────────────────────────────────────────────
// Prod's note: title, body, one colour of ten, start and end, linked profiles.
const NOTE_ID = "apub-note";
let noteEl = null;
let noteBackdrop = null;
export let note = null; // { id (null = new), title, body, color, start, end, profileIds }

export function openNote(id, dateKey = D.todayKey()) {
  const n = id && getItem("notes", id);
  note = n
    ? {
        id,
        title: n.title,
        body: n.body,
        color: n.color,
        start: D.keyOf(n.start),
        end: D.keyOf(n.end),
        profileIds: [...n.profileIds],
      }
    : { id: null, title: "", body: "", color: "yellow", start: dateKey, end: dateKey, profileIds: [] };
  if (!noteEl) {
    noteBackdrop = Object.assign(document.createElement("div"), { className: "app-modal-backdrop" });
    noteBackdrop.hidden = true;
    noteEl = Object.assign(document.createElement("aside"), { className: "ap-dialog apub-cal-notedlg" });
    noteEl.setAttribute("role", "dialog");
    noteEl.setAttribute("aria-modal", "true");
    noteEl.setAttribute("aria-labelledby", "apubCalNoteTitle");
    document.body.append(noteBackdrop, noteEl);
    bindOverlayDismissal({ modal: noteEl, backdrop: noteBackdrop, close: closeNote });
  }
  requestOpen(NOTE_ID, closeNote);
  paintNote();
  showOverlay(noteEl, noteBackdrop);
}

function paintNote() {
  if (!noteEl || !note) return;
  noteEl.innerHTML = html`<div class="ap-dialog-header">
      <span class="ap-dialog-title" id="apubCalNoteTitle">${note.id ? "Edit note" : "Create note"}</span>
    </div>
    <button class="ap-dialog-close" type="button" aria-label="Close" data-apub-cal-note-close>
      <i class="ap-icon-close"></i>
    </button>
    <div class="ap-dialog-content apub-cal-noteform">
      <div class="ap-form-field">
        <label for="apubCalNoteT">Title</label>
        <div class="ap-input-group">
          <input id="apubCalNoteT" type="text" value="${note.title}" data-apub-cal-note-field="title" autofocus />
        </div>
      </div>
      <div class="ap-form-field">
        <label for="apubCalNoteB">Note</label>
        <div class="ap-textarea-field">
          <textarea id="apubCalNoteB" rows="3" data-apub-cal-note-field="body">${note.body}</textarea>
        </div>
      </div>
      <fieldset class="apub-cal-noteform__colors">
        <legend class="apub-cal-form__label">Colour</legend>
        ${NOTE_COLORS.map(
          (c) =>
            html`<label class="ap-radio-container"
              ><input
                type="radio"
                name="apub-cal-note-color"
                value="${c}"
                data-apub-cal-note-field="color"
                ${raw(note.color === c ? "checked" : "")}
              /><i></i
              ><span
                ><span class="apub-cal-note__dot is-${c}" aria-hidden="true"></span>${c[0].toUpperCase() +
                c.slice(1)}</span
              ></label
            >`,
        )}
      </fieldset>
      <div class="apub-cal-form__when">
        <div class="ap-form-field">
          <label for="apubCalNoteS">Starts</label>
          <div class="ap-input-group">
            <input id="apubCalNoteS" type="date" value="${note.start}" data-apub-cal-note-field="start" />
          </div>
        </div>
        <div class="ap-form-field">
          <label for="apubCalNoteE">Ends</label>
          <div class="ap-input-group">
            <input
              id="apubCalNoteE"
              type="date"
              value="${note.end}"
              min="${note.start}"
              data-apub-cal-note-field="end"
            />
          </div>
        </div>
      </div>
      <fieldset class="apub-cal-noteform__profiles">
        <legend class="apub-cal-form__label">Linked profiles (optional)</legend>
        ${getConnectedProfiles().map(
          (p) =>
            html`<label class="ap-checkbox-container"
              ><input
                type="checkbox"
                value="${p.id}"
                data-apub-cal-note-field="profile"
                ${raw(note.profileIds.includes(p.id) ? "checked" : "")}
              /><i></i><span>${p.handle} · ${networkLabel(p.platform)}</span></label
            >`,
        )}
      </fieldset>
    </div>
    <div class="ap-dialog-footer">
      ${note.id
        ? raw(
            html`<div class="ap-dialog-footer-left">
              <button type="button" class="ap-button ghost red" data-apub-cal-note-delete>Delete</button>
            </div>`,
          )
        : ""}
      <div class="ap-dialog-footer-right">
        <button type="button" class="ap-button ghost grey" data-apub-cal-note-close>Cancel</button>
        <button
          type="button"
          class="ap-button primary blue"
          data-apub-cal-note-save
          ${raw(note.title.trim() ? "" : "disabled")}
        >
          Save
        </button>
      </div>
    </div>`;
}

export function closeNote() {
  if (!noteEl?.classList.contains("open")) return;
  hideOverlay(noteEl, noteBackdrop);
  notifyClose(NOTE_ID);
  note = null;
}
