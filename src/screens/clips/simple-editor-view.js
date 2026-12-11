// FS clipFreeExplo — the markup of the simple clip editor (simple-editor.js
// owns the state and the events; everything here is a pure function of it).
// The rule (Matt, v5 « une seule maison pour les actions »): the transcript,
// the time dock and the preview only SELECT; every command lives in the right
// panel, whose header names the selection; the file lives in the top bar.

import { escapeHtml, plural } from "../../utils.js?v=3308";
import { LAYOUTS, MIN_SEG_MS, twoBlockedReason, cameraName, segmentAt, resolve } from "../../clip-framing.js?v=3308";
import { fmtMs, RATIO_IDS, bestFor, formatLabel, ratioOf, presetLabel, dsSelect } from "./shared.js?v=3308";
import * as ce from "../../caption-editor.js?v=3308";

// m:ss.s for a range edge or a word.
const fmtS = (ms) => {
  const s = Math.max(0, ms) / 1000;
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
};
const initials = (name) =>
  name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
const kbd = (k) => `<kbd>${k}</kbd>`;
const btn = (act, label, cls = "ghost grey", extra = "") =>
  `<button type="button" class="ap-button ${cls}" data-se="${act}" ${extra}><span>${label}</span></button>`;
// A row of actions. One that opens on a ghost button is pulled back by the
// button's padding, so its label sits on the same left edge as the rest.
const btns = (...items) => {
  const list = items.filter(Boolean);
  if (!list.length) return "";
  return `<div class="cse-btns${list[0].includes('"ap-button ghost') ? " cse-btns--flush" : ""}">${list.join("")}</div>`;
};

// ── Top bar: the file ───────────────────────────────────────────────

export function topbarLeftHTML(S) {
  const clips = S.video.clips;
  const i = clips.findIndex((c) => c.id === S.clip.id);
  const nav = (dir, k, label) =>
    `<button type="button" class="ap-icon-button transparent grey" data-se-goto="${clips[k]?.id || ""}" aria-label="${label}" data-tooltip="${label}" ${clips[k] ? "" : "disabled"}><i class="ap-icon-chevron-${dir}" aria-hidden="true"></i></button>`;

  return `<button type="button" class="ap-icon-button transparent grey" data-se="back" aria-label="Back to the video" data-tooltip="Back to the video"><i class="ap-icon-arrow-left" aria-hidden="true"></i></button>
    <canvas class="cse-thumb" data-se-thumb width="72" height="72" aria-hidden="true"></canvas>
    <div class="cse-ttl"><b data-se-title>${escapeHtml(S.w.title)}</b><span>${escapeHtml(S.video.name.replace(/\.[a-z0-9]+$/i, "").replace(" — ", " · "))}</span></div>
    <button type="button" class="ap-icon-button transparent grey" data-se="rename" aria-label="Rename clip" data-tooltip="Rename clip"><i class="ap-icon-pen" aria-hidden="true"></i></button>
    ${clips.length > 1 && i >= 0 ? `<div class="cse-pager" role="group" aria-label="Clips of this video">${nav("left", i - 1, "Previous clip")}<span>Clip ${i + 1} of ${clips.length}</span>${nav("right", i + 1, "Next clip")}</div>` : ""}`;
}

export function topbarRightHTML(S) {
  const saved = !S.dirty && S.changed;
  return `<div class="cse-top-acts">
    <div class="cse-top-grp">
      <button type="button" class="ap-button ghost grey" data-se="undo" data-tooltip="⌘Z" ${S.undo.length ? "" : "disabled"}><span>Undo</span></button>
      <button type="button" class="ap-button ghost grey" data-se="redo" data-tooltip="⇧⌘Z" ${S.redo.length ? "" : "disabled"}><span>Redo</span></button>
    </div>
    <button type="button" class="ap-button primary blue" data-se="save" data-tooltip="⌘S" ${S.dirty ? "" : "disabled"}>${saved ? `<i class="ap-icon-check" aria-hidden="true"></i><span>Saved</span>` : "<span>Save changes</span>"}</button>
  </div>`;
}

// ── Shell ───────────────────────────────────────────────────────────

export function shellHTML() {
  const handles = ["nw", "n", "ne", "e", "se", "s", "sw", "w"]
    .map((d) => `<span class="cap-ed-handle cap-ed-handle--${d}" data-ce-resize="${d}"></span>`)
    .join("");
  return `<div class="cse" data-se-root>
    <div class="ap-tabs cse-narrow"><div class="ap-tabs-nav" role="tablist" aria-label="Side panel">
      <button type="button" class="ap-tabs-tab active" role="tab" aria-selected="true" data-se-pane="edit">Edit</button>
      <button type="button" class="ap-tabs-tab" role="tab" aria-selected="false" data-se-pane="transcript">Transcript</button>
    </div></div>
    <section class="cse-tx" aria-label="Transcript">
      <header class="cse-tx-hd"><b>Transcript</b><span data-se-tx-meta></span></header>
      <div class="cse-tx-bd" data-se-transcript tabindex="0" aria-label="Transcript. Arrow keys pick a word, Shift extends, Enter fixes it"></div>
      <footer class="cse-legend" data-se-legend hidden></footer>
    </section>
    <section class="cse-stage" data-se-stage aria-label="Preview">
      <div class="cse-src" data-se-src-wrap>
        <small>Source · drag a window to reframe</small>
        <div class="cse-169" data-se-source>
          <video class="cse-video" data-se-video playsinline preload="auto" muted></video>
          <canvas class="cse-overlay" data-se-overlay></canvas>
        </div>
      </div>
      <div class="cse-src cse-src--out" data-se-out-wrap>
        <small class="cse-out-lbl">Output</small>
        <div class="cse-out" data-ce-stage data-se-output>
          <canvas class="cse-out-canvas" data-se-out></canvas>
          <div class="cap-ed__deadzones" data-ce-deadzones></div>
          <div class="cse-texts" data-se-texts data-ce-no-toggle></div>
          <div class="cap-ed-box" data-ce-box></div>
          <div class="cap-ed-frame" data-ce-frame>${handles}</div>
          <div class="cse-state" data-se-state hidden></div>
        </div>
      </div>
    </section>
    <aside class="cse-pn" data-se-panel aria-label="Edit"></aside>
    <section class="cse-dock" aria-label="Time">
      <div class="cse-tp">
        <div class="cse-clock"><b data-se-now>0:00</b><span data-se-len></span></div>
        <button type="button" class="ap-icon-button transparent grey" data-se="back5" aria-label="Back 5 seconds" data-tooltip="Back 5 s · J"><i class="ap-icon-rotate-left" aria-hidden="true"></i></button>
        <button type="button" class="cse-play" data-se="play" aria-label="Play" data-tooltip="Play / pause · Space"><i class="ap-icon-play" aria-hidden="true" data-se-play-icon></i></button>
        <button type="button" class="ap-icon-button transparent grey" data-se="fwd5" aria-label="Forward 5 seconds" data-tooltip="Forward 5 s · L"><i class="ap-icon-rotate-right" aria-hidden="true"></i></button>
      </div>
      <div class="cse-ruler" data-se-ruler aria-hidden="true"></div>
      <div class="cse-track" data-se-track>
        <div class="cse-film" data-se-film></div>
        <canvas class="cse-wave" data-se-wave aria-hidden="true"></canvas>
        <div class="cse-marks" data-se-marks></div>
        <div class="cse-head" data-se-head></div>
      </div>
    </section>
  </div>`;
}

// ── Transcript ──────────────────────────────────────────────────────

// Every word of the window, by speaker turn; what lies outside the clip
// reads faded, between the two blue edges.
export function transcriptHTML(S, info) {
  const { startMs: s, endMs: e } = S.w;
  const zone = (w) => (w.end <= s ? 0 : w.start >= e ? 2 : 1);
  const sel = S.sel?.kind === "words" ? [Math.min(S.sel.a, S.sel.b), Math.max(S.sel.a, S.sel.b)] : null;
  const names = S.speakers;
  let html = "";
  let open = false;
  let prev = null;
  const close = () => {
    if (open) html += `</div></div>`;
    open = false;
  };
  S.words.forEach((w, i) => {
    const z = zone(w);
    if (prev && z !== zone(prev)) {
      close();
      html +=
        z === 1
          ? `<div class="cse-edge">Clip starts</div>`
          : z === 2 && zone(prev) === 1
            ? `<div class="cse-edge cse-edge--end">Clip ends</div>`
            : "";
    } else if (!prev && z === 1) html += `<div class="cse-edge">Clip starts</div>`;
    if (!open || w.spk !== prev.spk) {
      close();
      const name = names[w.spk] || "Speaker";
      html += `<div class="cse-turn${z === 1 ? "" : " is-ctx"}"><span class="ap-avatar cse-av" aria-hidden="true"><span class="ap-avatar-initials">${initials(name)}</span></span>
        <div class="cse-who"><b>${escapeHtml(name.split(" ")[0])}</b>${z === 1 ? `<span>${fmtMs(w.start - s)}</span>` : ""}</div><div class="cse-say">`;
      open = true;
    }
    const gap = info.pauses.get(i);
    if (gap) {
      const cut = info.isCutMs((gap.start + gap.end) / 2);
      const hid = S.pauseHidden.includes(gap.start);
      const on = S.sel?.kind === "pause" && S.sel.i === i;
      html += `<button type="button" class="cse-pause${cut ? " is-cut" : ""}${hid ? " is-hidden" : ""}${on ? " is-sel" : ""}" data-se-pause="${i}" aria-label="${(gap.dur / 1000).toFixed(1)} second pause${cut ? ", cut" : hid ? ", hidden from subtitles" : ""}">${(gap.dur / 1000).toFixed(1)}s</button> `;
    }
    const cut = info.isCut(w);
    const cls = [
      "cse-w",
      cut && "is-cut",
      !cut && z === 1 && info.fillers.has(i) && "is-filler",
      w.removed && "is-hidden",
      w.mark && `is-mark-${w.mark}`,
      sel && i >= sel[0] && i <= sel[1] && "is-sel",
    ]
      .filter(Boolean)
      .join(" ");
    html += `<span class="${cls}" data-se-word="${i}">${escapeHtml(w.text)}</span> `;
    if (i === S.words.length - 1 && z === 1) {
      close();
      html += `<div class="cse-edge cse-edge--end">Clip ends</div>`;
    }
    prev = w;
  });
  close();
  return html;
}

// ── Panel ───────────────────────────────────────────────────────────

const ic = (n) => `<i class="ap-icon-${n} cse-ic" aria-hidden="true"></i>`;

// One recipe row: icon, title, its value made visible, the chevron every row
// opens by (a row's own control sits before it); opened in place. A value the
// open body already shows is left out (pass sub = "").
function row(S, id, icon, title, sub, { right = null, body = "" } = {}) {
  const open = S.open.has(id);
  return `<div class="cse-row${open ? " is-open" : ""}" data-se-row="${id}">
    <button type="button" class="cse-row-hd" data-se-toggle="${id}" aria-expanded="${open}">
      ${ic(icon)}<span class="cse-rt"><b>${title}</b>${sub ? `<span class="cse-sub">${sub}</span>` : ""}</span><i class="ap-icon-chevron-right cse-chev" aria-hidden="true"></i>
    </button>${right ? `<span class="cse-row-right">${right}</span>` : ""}
    ${open ? `<div class="cse-open">${body}</div>` : ""}
  </div>`;
}

const sec = (title, body) => `<div class="cse-sec">${title ? `<h4>${title}</h4>` : ""}${body}</div>`;

function trimRow(S) {
  const { from, to } = S.range;
  const L = (S.w.startMs - from) / (to - from);
  const W = (S.w.endMs - S.w.startMs) / (to - from);
  const mini = `<span class="cse-mini" aria-hidden="true"><i style="left:${L * 100}%;width:${Math.max(2, W * 100)}%"></i></span>`;
  const field = (which, ms) =>
    `<label class="cse-tfield"><span>${which === "start" ? "Starts at" : "Ends at"}</span><span class="ap-input-group"><input type="text" data-se-time="${which}" value="${fmtS(ms)}" aria-label="${which === "start" ? "Clip start in the video" : "Clip end in the video"}" spellcheck="false" /></span></label>`;
  // One row is open at a time: with Trim open, the track shows the handles.
  const note = "Drag the handles on the track to trim, or past the faded edges to bring back more of the video.";
  return row(
    S,
    "trim",
    "lenghten",
    "Trim",
    S.open.has("trim")
      ? ""
      : `${mini}<span class="cse-q">${fmtMs(S.w.startMs)} – ${fmtMs(S.w.endMs)} in the video</span>`,
    {
      body: `<div class="cse-tfields">${field("start", S.w.startMs)}${field("end", S.w.endMs)}</div>
      ${btns(btn("in-here", "Start at the playhead", "stroked grey"), btn("out-here", "End at the playhead", "stroked grey"))}
      <p class="cse-note">${note}</p>
      ${S.w.startMs !== S.origin.startMs || S.w.endMs !== S.origin.endMs ? btns(btn("trim-reset", "Back to my pick")) : ""}`,
    },
  );
}

function cleanupRow(S, info) {
  const f = info.fillerList.filter((x) => !x.cut).length;
  const p = info.pauseList.filter((x) => !x.cut).length;
  const anyCut = info.fillerList.some((x) => x.cut) || info.pauseList.some((x) => x.cut);
  const anyHidden = S.words.some((w) => w.removed) || S.pauseHidden.length;
  const sub =
    f + p && S.open.has("clean")
      ? ""
      : f + p
        ? `${f ? `<span class="ap-tag grey mini">${plural(f, "filler")}</span>` : ""}${p ? `<span class="ap-tag grey mini">${plural(p, "pause")}</span>` : ""}`
        : `<span class="cse-q">${anyCut ? "Cleaned up" : "Nothing to clean up"}</span>`;
  const r = S.receipt;
  const receipt = r
    ? `<div class="ap-infobox success" role="status"><i class="ap-icon-rounded-check_fill" aria-hidden="true"></i><div class="ap-infobox-content"><div class="ap-infobox-texts"><span class="ap-infobox-message">${escapeHtml(r.text)}. <button type="button" class="ap-link" data-se="undo-receipt">Undo</button></span></div></div></div>`
    : "";
  return row(S, "clean", "shorten", "Speech cleanup", sub, {
    // Cut and Hide answer the same question: same weight, same left edge.
    body: `${receipt}
      ${btns(
        f ? btn("cut-fillers", `Cut ${plural(f, "filler")}`, "stroked grey") : "",
        p ? btn("cut-pauses", `Cut ${plural(p, "pause")}`, "stroked grey") : "",
        f + p ? btn("hide-all", "Hide all from subtitles", "stroked grey") : "",
      )}
      ${anyCut || anyHidden ? btns(btn("restore-all", "Restore all")) : ""}
      <p class="cse-note">Cut removes them from the clip. Hide keeps the sound and drops them from the subtitles.</p>`,
  });
}

function hookRow(S) {
  const hook = S.w.texts.find((t) => t.hook);
  const ideas = [...new Set([S.clip.hook, ...(S.clip.hookIdeas || [])].filter(Boolean))];
  if (hook && !ideas.includes(hook.text)) ideas.unshift(hook.text);
  return row(
    S,
    "hook",
    "quote",
    "Hook",
    // Open, the checked take already says the hook.
    hook && S.open.has("hook")
      ? ""
      : hook
        ? `<span class="cse-q" title="${escapeHtml(hook.text)}">“${escapeHtml(hook.text)}”</span>`
        : `<span class="cse-q">No hook on screen</span>`,
    {
      body: hook
        ? `${hooksHTML(ideas, hook.text)}${btns(btn("sel-hook", "Edit on screen", "stroked grey"), btn("hook-off", "Remove the hook"))}`
        : btns(btn("hook-on", "Add a hook", "stroked grey")),
    },
  );
}

function hooksHTML(ideas, current) {
  return `<div class="cse-hooks" role="radiogroup" aria-label="Hook">${ideas
    .map(
      (h) =>
        `<label class="ap-radio-card card"><input type="radio" name="cse-hook" value="${escapeHtml(h)}" data-se-hook ${h === current ? "checked" : ""} /><div><span>${escapeHtml(h)}</span></div></label>`,
    )
    .join("")}</div>`;
}

// The subtitles: the engine's own Presets / Font / Effects (caption-editor
// renders into [data-ce-tabpanel]), the safe area, where the style comes from.
function subtitlesBody(S) {
  const dz = S.deadZones;
  const DZ = [
    { id: "none", label: "No guide" },
    { id: "tiktok", label: "TikTok zones" },
    { id: "reels", label: "Reels zones" },
    { id: "shorts", label: "Shorts zones" },
  ];
  return `${ce.tabsHTML()}<div class="cse-cap-panel" data-ce-tabpanel></div>
    ${sec(
      "Safe area",
      `${dsSelect({ label: "Guide", valueHtml: escapeHtml(DZ.find((o) => o.id === dz)?.label || "No guide"), options: DZ, attr: "data-se-dz", current: dz, ariaLabel: "Safe area guide" })}<p class="cse-note">Where the app's buttons cover the video. A guide only, never rendered.</p>`,
    )}
    <div class="cse-capsrc">${
      S.capOwn
        ? `<span>This clip's own style</span>${btn("cap-video", "Use the video's style")}`
        : `<span>The video's style</span>`
    }</div>`;
}

function subsRow(S) {
  const st = S.cap;
  const off = st.presetId === "none";
  const sw = off
    ? ""
    : `<span class="cse-sw"><span class="cap-ed-preset__sample cap-ed-preview-${escapeHtml(st.presetId)}">POST<mark>ING</mark></span></span>`;
  return row(
    S,
    "subs",
    "closed-captions",
    "Subtitles",
    `${sw}<span class="cse-q">${escapeHtml(presetLabel(st.presetId))} · ${S.capOwn ? "this clip's style" : "the video's style"}</span>`,
    {
      body: subtitlesBody(S),
    },
  );
}

// The framing of one part: what it is (Framing when the clip is one part,
// else « Part 2 of 3 »), the four layouts as DS radios each saying what it
// does, then its commands. Split works at the playhead, so it is disabled
// (with why) when the playhead sits on a part's edge.
const LAYOUT_COPY = {
  AUTO: ["Auto", "I switch the layout as the shot changes"],
  ONE: ["One speaker", "One person fills the frame"],
  TWO: ["Two speakers", "Both people, one above the other"],
  FIT: ["Fit", "The whole frame, on a blurred fill"],
};
// Split cuts the part under the playhead, never closer than MIN_SEG_MS to its
// edges. syncTime() patches the button as the playhead moves.
export const SPLIT_WHY = "Move the playhead away from the part's edges";
export function splitState(S) {
  const at = segmentAt(S.w.segments, S.t);
  return {
    ok: S.t - at.startMs >= MIN_SEG_MS && at.endMs - S.t >= MIN_SEG_MS,
    label: `Split at ${fmtS(S.t - S.w.startMs)}`,
  };
}
function partHTML(S, seg, { named = true } = {}) {
  const i = S.w.segments.indexOf(seg);
  const n = S.w.segments.length;
  const r = ratioOf(S.w.ratioId);
  const blocked = twoBlockedReason(S.ctx, seg, r);
  const sp = splitState(S);
  const opt = (id) => {
    const dis = id === "TWO" && blocked;
    const [label, desc] = LAYOUT_COPY[id];
    return `<label class="cse-lay${dis ? " is-dis" : ""}">
      <span class="ap-radio-container"><input type="radio" name="se-layout" data-se-layout="${id}" ${seg.layout === id ? "checked" : ""} ${dis ? "disabled" : ""} /></span>
      <span class="cse-lay-t"><span>${label}</span><span class="cse-note">${desc}</span>${dis ? `<span class="cse-note">${escapeHtml(blocked)}.</span>` : ""}</span>
    </label>`;
  };
  const edited = seg.origin === "USER" ? `<span class="ap-tag grey">Edited</span>` : "";
  return `<div class="cse-fr">
    <div class="cse-part-hd">${named ? `<b>${n > 1 ? `Part ${i + 1} of ${n}` : "Framing"}</b>` : ""}${n > 1 || !named ? edited : ""}<span>${fmtS(seg.startMs - S.w.startMs)} – ${fmtS(seg.endMs - S.w.startMs)} · ${escapeHtml(cameraName(seg.camera))}</span></div>
    <p class="cse-note">${n > 1 ? "Pick a part on the track. Drag its window on the source to reframe." : "Drag the window on the source to reframe."}</p>
    <div class="cse-lays" role="radiogroup" aria-label="Framing of this part">${LAYOUTS.map((l) => opt(l.id)).join("")}</div>
    ${btns(
      seg.layout === "TWO" ? btn("swap", "Swap top and bottom", "stroked grey") : "",
      btn("split", sp.label, "stroked grey", sp.ok ? "" : "disabled"),
      i > 0 ? btn("merge-prev", `Merge with part ${i}`, "stroked grey") : "",
      i < n - 1 ? btn("merge-next", `Merge with part ${i + 2}`, "stroked grey") : "",
    )}
    <p class="cse-note" data-se-split-why ${sp.ok ? "hidden" : ""}>${SPLIT_WHY} to split it.</p>
    ${btns(
      seg.origin === "USER" ? btn("reset-seg", "Reset this part") : "",
      S.w.segments.some((x) => x.origin === "USER") ? btn("reset-all", "Reset all parts") : "",
    )}
  </div>`;
}

// The clip's format: five shapes, the name and its networks said once, under
// them, for the one picked.
function ratiosHTML(S) {
  const shape = (id) => {
    const r = ratioOf(id);
    const h = r < 1 ? 18 : Math.round(18 / r);
    const w = r < 1 ? Math.round(18 * r) : 18;
    return `<span class="cse-gbox"><span class="cse-g" style="width:${w}px;height:${h}px"></span></span>`;
  };
  return `<div class="cse-fmt">
    <div class="cse-ratios" role="radiogroup" aria-label="Format">${RATIO_IDS.map(
      (id) =>
        `<button type="button" role="radio" aria-checked="${id === S.w.ratioId}" class="cse-ratio${id === S.w.ratioId ? " is-on" : ""}" data-se-ratio="${id}" aria-label="${escapeHtml(formatLabel(id))}">${shape(id)}<span>${id}</span></button>`,
    ).join("")}</div>
    <p class="cse-best"><span>${escapeHtml(formatLabel(S.w.ratioId))}</span>${bestFor(S.w.ratioId)}</p>
  </div>`;
}

function formatRow(S) {
  const seg = S.sel?.kind === "seg" ? S.w.segments.find((x) => x.id === S.sel.id) : segmentAt(S.w.segments, S.t);
  // What the output really shows here (a Two falls back to Fit off portrait).
  const kind = resolve(S.ctx, seg, Math.max(seg.startMs, Math.min(seg.endMs - 1, S.t)), ratioOf(S.w.ratioId)).kind;
  const layout = { one: "One speaker", two: "Two speakers", fit: "Fit" }[kind];
  return row(
    S,
    "format",
    "cropper",
    "Format",
    S.open.has("format")
      ? ""
      : `<span class="cse-rg" style="aspect-ratio:${ratioOf(S.w.ratioId)}"></span><span class="cse-q">${escapeHtml(formatLabel(S.w.ratioId))} · ${plural(S.w.segments.length, "part")}${S.w.segments.some((x) => x.origin === "USER") ? " · Edited" : ` · ${escapeHtml(layout)}`}</span>`,
    {
      body: `${ratiosHTML(S)}${partHTML(S, seg)}`,
    },
  );
}

function textRow(S) {
  const list = S.w.texts.filter((t) => !t.hook);
  return row(
    S,
    "text",
    "alt-text",
    "Text",
    `<span class="cse-q">${list.length ? plural(list.length, "text") + " on screen" : "No text on screen"}</span>`,
    {
      body: `${list.length ? `<div class="cse-list">${list.map((t) => `<button type="button" class="cse-li" data-se-text-pick="${t.id}"><span class="cse-q" title="${escapeHtml(t.text)}">${escapeHtml(t.text)}</span><span class="cse-li-t">${fmtS(t.startMs)} – ${fmtS(t.endMs)}</span></button>`).join("")}</div>` : ""}
      ${btns(btn("add-title", "Add the clip title", "stroked grey"), btn("add-text", "Add text"))}`,
    },
  );
}

function teaserRow(S) {
  const tz = S.w.teaser;
  const toggle = `<label class="ap-toggle-container"><input type="checkbox" aria-label="Open with a teaser" data-se-teaser ${tz.on ? "checked" : ""} /><i></i></label>`;
  return row(
    S,
    "teaser",
    "history",
    "Teaser",
    `<span class="cse-q">${tz.on ? "Opens with" : "Suggested"} ${fmtS(tz.startMs)} – ${fmtS(tz.endMs)}</span>`,
    {
      right: toggle,
      body: `<p class="cse-note">The clip opens on a few seconds from later in it, then plays from the start.</p>
      ${btns(btn("teaser-play", "Play the teaser", "stroked grey"))}
      ${btns(btn("teaser-start", "Start at the playhead", "stroked grey"), btn("teaser-end", "End at the playhead", "stroked grey"))}`,
    },
  );
}

function clipHeadHTML(S, info) {
  const cuts = S.w.cuts.length;
  // What it is and what was done to it; where it sits in the video is Trim's.
  return `<div class="cse-pn-hd">
    <div class="cse-pn-t"><b>This clip</b><span class="cse-dur"><b>${fmtMs(info.net)}</b> plays${cuts ? ` · ${plural(cuts, "cut")}` : ""}</span></div></div>`;
}

function selHead(S, label, title, big = false) {
  return `<div class="cse-pn-hd">
    <div class="cse-pn-t"><span class="cse-pn-k">${label}</span><b class="${big ? "cse-word" : ""}">${title}</b></div>
    ${kbd("Esc")}<button type="button" class="ap-icon-button transparent grey" data-se="deselect" aria-label="Back to the clip" data-tooltip="Back to the clip"><i class="ap-icon-close" aria-hidden="true"></i></button></div>`;
}

function wordsPanel(S, info) {
  const a = Math.min(S.sel.a, S.sel.b);
  const b = Math.max(S.sel.a, S.sel.b);
  const ws = S.words.slice(a, b + 1);
  const text = ws.map((w) => w.text).join(" ");
  const allCut = ws.every((w) => info.isCut(w));
  const anyCut = ws.some((w) => info.isCut(w));
  const hidden = ws.every((w) => w.removed);
  const filler = ws.every((w, k) => info.fillers.has(a + k));
  const kind = filler ? "Filler" : ws.length > 1 ? plural(ws.length, "word") : "Word";
  const inClip = ws[0].start < S.w.endMs && ws.at(-1).end > S.w.startMs;
  const mark = ws.every((w) => w.mark === ws[0].mark) ? ws[0].mark || "" : null;
  const st = S.cap;
  const sw = (v, label, color) =>
    `<label class="cse-swatch"><span class="ap-radio-container"><input type="radio" name="cse-mark" value="${v}" data-se-mark ${mark === v ? "checked" : ""} /></span>${color ? `<span class="cse-c" style="background:${escapeHtml(color)}"></span>` : ""}${label}</label>`;
  const name = S.speakers[ws[0].spk] || "Speaker";
  return `${selHead(S, `${kind} · ${fmtS(ws[0].start - S.w.startMs)} – ${fmtS(ws.at(-1).end - S.w.startMs)} · ${escapeHtml(name.split(" ")[0])}`, `“${escapeHtml(text.length > 60 ? `${text.slice(0, 58)}…` : text)}”`, true)}
    <div class="cse-pn-bd">
      ${
        inClip
          ? sec(
              "Remove it",
              `${
                anyCut
                  ? btns(
                      btn("restore-words", "Restore", "primary blue"),
                      allCut ? "" : btn("cut-words", "Cut the rest", "stroked grey"),
                    )
                  : btns(btn("cut-words", "Cut from clip", "primary blue"), kbd("Delete"))
              }
              ${btns(btn("hide-words", hidden ? "Show in subtitles" : "Hide from subtitles", "stroked grey"), kbd("H"))}`,
            )
          : sec(
              "Outside the clip",
              `<p class="cse-note">These words are before or after the clip. Start or end the clip on them to bring them in.</p>`,
            )
      }
      ${
        ws.length === 1
          ? sec(
              "Fix the word",
              `<span class="ap-input-group"><input type="text" data-se-fix="${a}" value="${escapeHtml(ws[0].text)}" aria-label="Fix the word" spellcheck="false" /></span><p class="cse-note">Enter saves. Double-click any word to fix it in place.</p>`,
            )
          : ""
      }
      ${inClip ? sec("Highlight in subtitles", `<div class="cse-swatches" role="radiogroup" aria-label="Highlight">${sw("", "None")}${sw("h1", "Highlight 1", st.highlight1Color)}${sw("h2", "Highlight 2", st.highlight2Color)}${sw("font", "Colored", st.manualFontColor)}</div>`) : ""}
      ${sec("Clip edges", btns(btn("start-here", "Start the clip here"), btn("end-here", "End it here")))}
      <p class="cse-note cse-pad">${kbd("Shift")} click another word to select up to it.</p>
    </div>`;
}

function pausePanel(S, info) {
  const g = info.pauses.get(S.sel.i);
  if (!g) return "";
  const cut = info.isCutMs((g.start + g.end) / 2);
  const hid = S.pauseHidden.includes(g.start);
  return `${selHead(S, `Pause · ${fmtS(g.start - S.w.startMs)}`, `${(g.dur / 1000).toFixed(1)} s of silence`)}
    <div class="cse-pn-bd">${sec(
      "",
      `${cut ? btns(btn("restore-pause", "Restore", "primary blue")) : btns(btn("cut-pause", "Cut from clip", "primary blue"), kbd("Delete"))}
       ${btns(btn("hide-pause", hid ? "Show in subtitles" : "Hide from subtitles", "stroked grey"))}
       <p class="cse-note">A cut keeps a breath at each end, so the speech doesn't clip.</p>`,
    )}</div>`;
}

function textPanel(S) {
  const t = S.w.texts.find((x) => x.id === S.sel.id);
  if (!t) return "";
  const ideas = [...new Set([S.clip.hook, ...(S.clip.hookIdeas || [])].filter(Boolean))];
  return `${selHead(S, t.hook ? "Hook" : "Text", escapeHtml(t.text.length > 40 ? `${t.text.slice(0, 38)}…` : t.text))}
    <div class="cse-pn-bd">
      ${sec("Text", `<span class="ap-input-group"><input type="text" data-se-text-field="${t.id}" value="${escapeHtml(t.text)}" aria-label="Text on screen" /></span>`)}
      ${t.hook && ideas.length > 1 ? sec("Other hooks", hooksHTML(ideas, t.text)) : ""}
      ${sec(
        "On screen",
        `<p class="cse-q2">${fmtS(t.startMs)} – ${fmtS(t.endMs)} · ${((t.endMs - t.startMs) / 1000).toFixed(1)} s</p>
         ${btns(btn("text-start", "Start at the playhead"), btn("text-end", "End at the playhead"))}`,
      )}
      ${sec("", `${btns(btn("text-remove", t.hook ? "Remove the hook" : "Remove", "stroked grey"), kbd("Delete"))}<p class="cse-note">Drag it on the video to place it, a corner to size it.</p>`)}
    </div>`;
}

function capsPanel(S) {
  return `${selHead(S, "Subtitles", escapeHtml(presetLabel(S.cap.presetId)))}
    <div class="cse-pn-bd"><div class="cse-sec">${subtitlesBody(S)}</div><p class="cse-note cse-pad">Drag the subtitles on the video to place them, a handle to size them.</p></div>`;
}

function segPanel(S) {
  const seg = S.w.segments.find((x) => x.id === S.sel.id);
  if (!seg) return "";
  const i = S.w.segments.indexOf(seg);
  return `${selHead(S, "Framing", S.w.segments.length > 1 ? `Part ${i + 1} of ${S.w.segments.length}` : "The whole clip")}
    <div class="cse-pn-bd"><div class="cse-sec">${partHTML(S, seg, { named: false })}</div></div>`;
}

export function panelHTML(S, info) {
  const k = S.sel?.kind;
  if (k === "words") return wordsPanel(S, info);
  if (k === "pause") return pausePanel(S, info);
  if (k === "text") return textPanel(S);
  if (k === "captions") return capsPanel(S);
  if (k === "seg") return segPanel(S);
  // Three families, told by order and spacing: what plays and what's said,
  // what shows on screen, the frame.
  const fam = (...rows) => `<div class="cse-fam">${rows.join("")}</div>`;
  return `${clipHeadHTML(S, info)}<div class="cse-pn-bd">
    ${fam(trimRow(S), cleanupRow(S, info), teaserRow(S))}${fam(hookRow(S), subsRow(S), textRow(S))}${fam(formatRow(S))}
  </div>`;
}
