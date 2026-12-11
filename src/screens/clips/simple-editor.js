// FS clipFreeExplo — the simple clip editor (#/clips/:id/edit/:clipId), the
// direction Matt validated on 2026-12-01 (v5, « une seule maison pour les
// actions »):
//
//   ┌ top bar: the file — back · clip · ‹ 1 of 10 › · Undo Redo · Save ┐
//   ┌ transcript ┐┌──── preview ────┐┌ panel: the ONLY place commands live ┐
//   │ select words││ 9:16 on a stage ││ nothing selected: the clip's recipe   │
//   └─────────────┘└─────────────────┘│ a word, a pause, the subtitles, a     │
//   ┌ time dock: play · clock · ruler · filmstrip + waveform ┐ text, a part: its│
//   └────────────────────────────────────────────────────────┘ actions          │
//
// One clock, one selection, the same clip edges on the transcript and the
// strip. Every prod feature stays (the floor): trim and extend, 5 ratios,
// Reframe by parts, 8 subtitle presets + off, Font, Effects, safe area,
// transcript edits, highlights, hide from captions, Speech cleanup, Text,
// Teaser, Save / leave guard. Plus the FS: cut by text, Cut fillers / pauses,
// the hook and its alternatives, the net length.
//
// This editor owns the words (the whole window, with the context around the
// clip) and the undo; caption-editor.js is the subtitle engine (style, the
// box on the video, Presets / Font / Effects) fed with ce.load(). Undo covers
// everything, subtitle style included. Flag OFF: editor.js, untouched.

import { navigate } from "../../router.js?v=3268";
import { parseHashParams } from "../../url-state.js?v=3268";
import { setTopbarActions } from "../../components/topbar.js?v=3268";
import { showToast } from "../../components/toast.js?v=3268";
import { open as openConfirm } from "../../components/confirm-modal.js?v=3268";
import { open as openRename } from "../../components/rename-modal.js?v=3268";
import { getContextById } from "../../contexts-store.js?v=3268";
import { plural } from "../../utils.js?v=3268";
import * as ce from "../../caption-editor.js?v=3268";
import { buildTranscript, detectFillers } from "../../clip-captions.js?v=3268";
import { getVideo, getClip, updateClip, renderClip } from "../../videos-store.js?v=3268";
import {
  framingContext,
  initialSegments,
  retrim,
  resolve,
  segmentAt,
  drawOutput,
  setLayout,
  toManual,
  split,
  merge,
  moveBoundary,
  settleBoundary,
  resetSegment,
} from "../../clip-framing.js?v=3268";
import {
  ratioOf,
  formatLabel,
  clipRatioId,
  clipCaptionState,
  SUBTITLE_IDS,
  fmtMs,
  bindSelectDismiss,
  presetLabel,
} from "./shared.js?v=3268";
import {
  shellHTML,
  topbarLeftHTML,
  topbarRightHTML,
  transcriptHTML,
  panelHTML,
  splitState,
  SPLIT_WHY,
} from "./simple-editor-view.js?v=3268";

const WINDOW_MS = 120000; // prod's trim window: ±2 min around the clip
const MIN_CLIP_MS = 3000;
const MIN_TEXT_MS = 400;
const PAUSE_MS = 400;
const ANIM_MS = 300;
const FILM_TILES = 14;

let S = null;
const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)");
const q = (sel) => S.el.querySelector(sel);
const uid = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const styleKey = (cs) => JSON.stringify({ ...cs, deadZones: null });
const ratio = () => ratioOf(S.w.ratioId);
const clipLen = () => S.w.endMs - S.w.startMs;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clamp01 = (v) => clamp(v, 0, 1);

// ── Words: the clip's, plus a sentence of context on each side ──────

// ponytail: the proto has no source transcript — the context is the
// neighbouring clips' lines and the speakers go by sentence; prod's words.json
// carries both (speaker labels per word).
function buildWords(video, clip) {
  const len = (clip.endMs - clip.startMs) / 1000;
  const base = clip.transcript?.length
    ? clip.transcript
    : buildTranscript({
        id: clip.id,
        start: 0,
        end: len,
        title: clip.title,
        summary: clip.summary,
        why: clip.why,
        said: clip.said,
      });
  const names = S.speakers;
  const ends = (t) => /[.!?]["”’]?$/.test(t);
  const nSent = Math.max(1, base.filter((w) => ends(w.text)).length + (ends(base.at(-1)?.text || ".") ? 0 : 1));
  let si = 0;
  const words = base.map((w) => {
    const spk = Math.min(names.length - 1, Math.floor((si * names.length) / nSent));
    if (ends(w.text)) si++;
    return { ...w, start: clip.startMs + w.start * 1000, end: clip.startMs + w.end * 1000, spk };
  });
  const order = [...video.clips].sort((a, b) => a.startMs - b.startMs);
  const k = order.findIndex((c) => c.id === clip.id);
  const sentences = (c) => (c?.said || "").match(/[^.!?]+[.!?]+/g)?.map((x) => x.trim()) || [];
  const before = sentences(order[k - 1]).at(-1) || "So that's where it starts.";
  const after = sentences(order[k + 1])[0] || "Okay, let's move on.";
  const other = names.length > 1 ? 1 : 0;
  const ctx = (text, at, dir, spk, tag) => {
    const toks = text.split(/\s+/).filter(Boolean);
    const per = 320;
    const t0 = dir < 0 ? at - 500 - toks.length * per : at + 500;
    return toks.map((t, i) => ({
      id: `${clip.id}_${tag}${i}`,
      text: t,
      start: t0 + i * per,
      end: t0 + i * per + per - 40,
      mark: null,
      removed: false,
      spk,
    }));
  };
  return [...ctx(before, clip.startMs, -1, other, "b"), ...words, ...ctx(after, clip.endMs, 1, 0, "a")];
}

const midOf = (w) => (w.start + w.end) / 2;
const inClip = (w) => midOf(w) >= S.w.startMs && midOf(w) < S.w.endMs;

// The clip's words for the subtitle engine: clip seconds, cut to the range.
function clipWordsRel() {
  const s = S.w.startMs;
  const len = clipLen() / 1000;
  return S.words.filter(inClip).map(({ spk, ...w }) => ({
    ...w,
    start: Math.max(0, (w.start - s) / 1000),
    end: Math.min(len, (w.end - s) / 1000),
  }));
}
const cutsRel = () =>
  S.w.cuts.map((k) => ({ start: (k.startMs - S.w.startMs) / 1000, end: (k.endMs - S.w.startMs) / 1000 }));

function syncEngine() {
  S.loading = true;
  ce.load({ words: clipWordsRel(), duration: clipLen() / 1000, captionState: { ...S.cap, deadZones: S.deadZones } });
  ce.setCuts(cutsRel());
  ce.setTime(Math.max(0, S.t - S.w.startMs) / 1000, S.playing);
  S.loading = false;
}

// What the panel, the transcript and the track all read.
function derive() {
  const isCutMs = (m) => S.w.cuts.some((k) => m >= k.startMs && m < k.endMs);
  const isCut = (w) => isCutMs(midOf(w));
  const fillers = new Set();
  const fillerList = detectFillers(S.words)
    .filter((f) => inClip(S.words[f.startIdx]))
    .map((f) => {
      for (let i = 0; i < f.count; i++) fillers.add(f.startIdx + i);
      const a = S.words[f.startIdx];
      const b = S.words[f.startIdx + f.count - 1];
      return { a: f.startIdx, b: f.startIdx + f.count - 1, start: a.start, end: b.end, cut: isCut(a) };
    });
  const pauses = new Map();
  for (let i = 1; i < S.words.length; i++) {
    const p = S.words[i - 1];
    const w = S.words[i];
    if (inClip(p) && inClip(w) && w.start - p.end >= PAUSE_MS)
      pauses.set(i, { start: p.end, end: w.start, dur: w.start - p.end });
  }
  const pauseList = [...pauses.values()].map((g) => ({ ...g, cut: isCutMs((g.start + g.end) / 2) }));
  const len = clipLen();
  const net = len - S.w.cuts.reduce((n, k) => n + (k.endMs - k.startMs), 0);
  return { isCut, isCutMs, fillers, fillerList, pauses, pauseList, len, net };
}

// ── Lifecycle ───────────────────────────────────────────────────────

export function renderSimpleEditor(params, el) {
  const video = getVideo(params.id);
  const clip = getClip(params.id, params.clipId);
  if (!video || !clip) {
    navigate(video ? `/clips/${video.id}` : "/clips");
    return undefined;
  }
  const ctx = framingContext(video);
  const durMs = video.durationMs || clip.endMs + WINDOW_MS;
  const len = clip.endMs - clip.startMs;
  const cap = clipCaptionState(video, clip);
  S = {
    el,
    video,
    clip,
    ctx,
    pb: getContextById(video.contextId),
    speakers: video.speakers?.length ? video.speakers : ["Speaker"],
    w: {
      title: clip.title,
      startMs: clip.startMs,
      endMs: clip.endMs,
      ratioId: clipRatioId(video, clip),
      segments: JSON.parse(JSON.stringify(clip.segments || initialSegments(ctx, clip.startMs, clip.endMs))),
      texts: JSON.parse(JSON.stringify(clip.texts || [])),
      teaser: clip.teaser
        ? { ...clip.teaser }
        : { on: false, startMs: Math.round(len * 0.4), endMs: Math.min(len, Math.round(len * 0.4) + 3000) },
      cuts: (clip.cuts || []).map((k) => ({ ...k })),
    },
    origin: { startMs: clip.startMs, endMs: clip.endMs },
    range: { from: Math.max(0, clip.startMs - WINDOW_MS), to: Math.min(durMs, clip.endMs + WINDOW_MS) },
    words: [],
    pauseHidden: [],
    cap: { ...cap },
    capOwn: !!clip.captionCustom,
    deadZones: cap.deadZones || "tiktok",
    sel: null,
    open: new Set(),
    receipt: null,
    undo: [],
    redo: [],
    dirty: false,
    changed: false,
    discard: false,
    t: clip.startMs,
    phase: "clip",
    playing: false,
    teaserOnly: false,
    raf: 0,
    styleAt: 0,
    status: "loading",
    disposers: [],
  };
  S.words = buildWords(video, clip);
  delete S.cap.deadZones;
  applyUrlIntent();
  S.saved = snapshot();
  S.view = computeView();
  paintTopbar();
  el.innerHTML = shellHTML();
  ce.mount(
    q("[data-se-root]"),
    {
      id: clip.id,
      start: 0,
      end: len / 1000,
      title: clip.title,
      captionState: { ...S.cap, deadZones: S.deadZones },
      transcript: clipWordsRel(),
    },
    null,
    {
      clock: { seek: (sec) => seek(S.w.startMs + sec * 1000), toggle: () => togglePlay() },
      presetIds: SUBTITLE_IDS,
      cuts: true,
      initialCuts: cutsRel(),
      onCuts: () => {},
      onChange: onCaptionChange,
    },
  );
  bindAll();
  setupVideo();
  paintAll();
  return teardown;
}

function teardown() {
  if (!S) return;
  if (S.dirty && !S.discard) save();
  cancelAnimationFrame(S.raf);
  ce.unmount();
  S.videoEl?.pause();
  S.film?.dispose();
  S.disposers.splice(0).forEach((d) => d());
  S = null;
}

function applyUrlIntent() {
  const t = parseHashParams().get("tool");
  const map = {
    transcript: "clean",
    cleanup: "clean",
    text: "text",
    teaser: "teaser",
    trim: "trim",
    reframe: "format",
    format: "format",
    hook: "hook",
  };
  if (t === "subtitles") S.sel = { kind: "captions" };
  else if (map[t]) S.open.add(map[t]);
}

// ── Undo: the working copy, the words and the subtitle style ────────

const snapshot = () =>
  JSON.stringify({ w: S.w, words: S.words, ph: S.pauseHidden, cap: styleKey(S.cap), own: S.capOwn });

function pushUndo() {
  S.undo.push(snapshot());
  if (S.undo.length > 200) S.undo.shift();
  S.redo = [];
}

function restore(json) {
  const o = JSON.parse(json);
  S.w = o.w;
  S.words = o.words;
  S.pauseHidden = o.ph;
  S.cap = { ...JSON.parse(o.cap) };
  delete S.cap.deadZones;
  S.capOwn = o.own;
  S.receipt = null;
  if (S.sel?.kind === "text" && !S.w.texts.some((t) => t.id === S.sel.id)) S.sel = null;
  if (S.sel?.kind === "seg" && !S.w.segments.some((x) => x.id === S.sel.id)) S.sel = null;
  if (S.sel?.kind === "words" && Math.max(S.sel.a, S.sel.b) >= S.words.length) S.sel = null;
  S.view = computeView();
  syncEngine();
  setDirty();
  sizeCanvases();
  paintAll();
  seek(S.t);
}

function undo() {
  if (!S.undo.length) return;
  S.redo.push(snapshot());
  restore(S.undo.pop());
}

function redo() {
  if (!S.redo.length) return;
  S.undo.push(snapshot());
  restore(S.redo.pop());
}

function setDirty() {
  S.dirty = snapshot() !== S.saved;
  syncTopbar();
}

// Every change: an undo point, the change, the engine told, a repaint.
function edit(fn, { words = false } = {}) {
  pushUndo();
  const r = fn();
  if (words) syncEngine();
  else ce.setCuts(cutsRel());
  setDirty();
  paintAll();
  paintFrame();
  return r;
}

function onCaptionChange(patch) {
  if (!S || S.loading) return;
  const next = { ...patch.captionState };
  delete next.deadZones;
  if (styleKey(next) === styleKey(S.cap)) return;
  // A drag or a colour slide is one undo step, not a hundred.
  const now = performance.now();
  if (now - S.styleAt > 700) pushUndo();
  S.styleAt = now;
  S.cap = next;
  S.capOwn = true;
  setDirty();
  const sub = q('[data-se-row="subs"] .cse-sub .cse-q');
  if (sub) sub.textContent = `${presetLabel(next.presetId)} · this clip's style`;
  if (S.sel?.kind === "captions") q(".cse-pn-t > b").textContent = presetLabel(next.presetId);
}

function save() {
  const c = S.clip;
  const patch = {
    title: S.w.title.trim() || c.title,
    startMs: S.w.startMs,
    endMs: S.w.endMs,
    segments: S.w.segments,
    texts: S.w.texts,
    teaser: S.w.teaser,
    cuts: S.w.cuts,
    ratio: S.w.ratioId === S.video.settings.ratio && !c.ratio ? null : S.w.ratioId,
    transcript: clipWordsRel(),
    ...(S.capOwn
      ? { captionState: { ...S.cap, deadZones: S.deadZones }, captionCustom: true }
      : { captionState: null, captionCustom: false }),
  };
  if (c.startMs !== S.w.startMs || c.endMs !== S.w.endMs) patch.trimmed = true;
  // The hook on screen is the clip's hook (the card shows it); the others stay offered.
  const hook = S.w.texts.find((t) => t.hook)?.text;
  if (hook && hook !== c.hook) {
    patch.hook = hook;
    patch.hookIdeas = [...new Set([c.hook, ...(c.hookIdeas || [])].filter((h) => h && h !== hook))];
  }
  updateClip(S.video.id, c.id, patch);
  S.video.clips.sort((x, y) => x.startMs - y.startMs);
  S.saved = snapshot();
  S.dirty = false;
  S.changed = true;
  renderClip(S.video.id, c.id);
  syncTopbar();
}

function leave(to) {
  if (!S.dirty) return navigate(to);
  openConfirm({
    title: "Save your changes?",
    body: "This clip has changes you haven't saved.",
    confirmLabel: "Save changes",
    cancelLabel: "Discard changes",
    onConfirm: () => {
      save();
      navigate(to);
    },
    onCancel: () => {
      S.discard = true;
      navigate(to);
    },
  });
  return undefined;
}

// ── Top bar ─────────────────────────────────────────────────────────

function paintTopbar() {
  setTopbarActions(`/clips/${S.video.id}/edit/${S.clip.id}`, topbarRightHTML(S), { left: topbarLeftHTML(S) });
  S.thumbDone = false;
}

function syncTopbar() {
  const bar = document.getElementById("topbar");
  const save = bar?.querySelector('[data-se="save"]');
  if (!save) return paintTopbar();
  save.disabled = !S.dirty;
  save.innerHTML =
    !S.dirty && S.changed
      ? `<i class="ap-icon-check" aria-hidden="true"></i><span>Saved</span>`
      : "<span>Save changes</span>";
  bar.querySelector('[data-se="undo"]').disabled = !S.undo.length;
  bar.querySelector('[data-se="redo"]').disabled = !S.redo.length;
  const t = bar.querySelector("[data-se-title]");
  if (t) t.textContent = S.w.title;
  return undefined;
}

// ── Footage and clock ───────────────────────────────────────────────

function setupVideo() {
  const v = q("[data-se-video]");
  S.videoEl = v;
  v.src = S.video.url;
  v.addEventListener("loadedmetadata", () => S && seek(S.w.startMs));
  v.addEventListener("loadeddata", () => {
    if (!S) return;
    S.status = "ready";
    paintState();
    paintFrame();
  });
  v.addEventListener("seeked", () => S && !S.playing && paintFrame());
  v.addEventListener("error", () => {
    if (!S) return;
    S.status = "error";
    paintState();
  });
  const ro = new ResizeObserver(() => {
    if (!S) return;
    sizeCanvases();
    paintFrame();
    paintTexts();
    ce.repaintStage();
    paintWave();
  });
  ro.observe(q("[data-se-stage]"));
  ro.observe(q("[data-se-track]"));
  S.disposers.push(() => ro.disconnect());
  paintState();
}

function paintState() {
  const box = q("[data-se-state]");
  if (!box) return;
  const msg =
    S.status === "error"
      ? "I can't play this video here. Your edits are kept; try again later."
      : S.status === "loading"
        ? "Loading the video…"
        : S.clip.rendering
          ? "Rendering your last changes. You can keep editing."
          : "";
  box.hidden = !msg;
  box.textContent = msg;
  box.classList.toggle("is-error", S.status === "error");
  box.classList.toggle("is-note", S.status === "ready");
}

// `free`: the playhead may leave the clip (a context word, a trim drag).
function seek(ms, { free = false } = {}) {
  if (!S) return;
  S.phase = "clip";
  const lo = free ? S.range.from : S.w.startMs;
  const hi = free ? S.range.to : S.w.endMs - 1;
  S.t = clamp(ms, lo, hi);
  if (S.videoEl && S.videoEl.readyState >= 1) S.videoEl.currentTime = S.t / 1000;
  syncTime();
  paintFrame();
}

function togglePlay() {
  if (!S) return;
  if (S.playing) stop();
  else play();
}

function play() {
  const v = S.videoEl;
  const tz = S.w.teaser;
  S.playing = true;
  if (tz.on && (S.teaserOnly || S.t <= S.w.startMs + 60)) {
    S.phase = "teaser";
    S.t = S.w.startMs + tz.startMs;
    v.currentTime = S.t / 1000;
  } else {
    S.phase = "clip";
    if (S.t >= S.w.endMs - 80 || S.t < S.w.startMs) seek(S.w.startMs);
  }
  v.play().catch(() => {});
  setPlayIcon();
  cancelAnimationFrame(S.raf);
  S.raf = requestAnimationFrame(tick);
}

function stop() {
  if (!S) return;
  S.playing = false;
  S.videoEl.pause();
  cancelAnimationFrame(S.raf);
  S.teaserOnly = false;
  if (S.phase !== "clip") seek(S.w.startMs);
  setPlayIcon();
  syncTime();
  paintFrame();
}

function tick() {
  if (!S || !S.playing) return;
  const v = S.videoEl;
  S.t = v.currentTime * 1000;
  if (S.phase === "teaser") {
    if (S.t >= S.w.startMs + S.w.teaser.endMs) {
      if (S.teaserOnly) return stop();
      S.phase = "clip";
      S.t = S.w.startMs;
      v.currentTime = S.t / 1000;
    }
  } else {
    // Playback skips what's cut, the way the clip will play.
    const cut = S.w.cuts.find((k) => S.t >= k.startMs && S.t < k.endMs);
    if (cut) {
      S.t = cut.endMs;
      v.currentTime = S.t / 1000;
    }
    if (S.t >= S.w.endMs) {
      S.t = S.w.endMs - 1;
      return stop();
    }
  }
  syncTime();
  paintFrame();
  S.raf = requestAnimationFrame(tick);
  return undefined;
}

function setPlayIcon() {
  const i = q("[data-se-play-icon]");
  if (i) i.className = S.playing ? "ap-icon-pause" : "ap-icon-play";
  q('[data-se="play"]')?.setAttribute("aria-label", S.playing ? "Pause" : "Play");
}

// How far into the clip as it plays (cuts out).
const netAt = (t) =>
  Math.max(0, t - S.w.startMs) - S.w.cuts.reduce((n, k) => n + Math.max(0, Math.min(t, k.endMs) - k.startMs), 0);

function syncTime() {
  if (!S) return;
  const info = S.info || derive();
  q("[data-se-now]").textContent = S.phase === "teaser" ? "Teaser" : fmtMs(netAt(S.t));
  q("[data-se-len]").textContent = `of ${fmtMs(info.net)}`;
  ce.setTime(Math.max(0, S.t - S.w.startMs) / 1000, S.playing);
  const split = splitState(S);
  S.el.querySelectorAll('[data-se="split"]').forEach((b) => {
    b.firstElementChild.textContent = split.label;
    b.disabled = !split.ok;
  });
  S.el.querySelectorAll("[data-se-split-why]").forEach((n) => (n.hidden = split.ok));
  const head = q("[data-se-head]");
  const x = xOf(S.t);
  head.hidden = x < 0 || x > 100;
  head.style.left = `${x}%`;
  // The transcript reads along: said, now, still to come.
  let now = -1;
  S.wordEls?.forEach((n, i) => {
    const w = S.words[i];
    const done = w.end <= S.t;
    n.classList.toggle("is-done", done);
    if (now < 0 && S.t >= w.start && S.t < w.end) now = i;
  });
  if (now !== S.nowIdx) {
    S.wordEls?.[S.nowIdx]?.classList.remove("is-now");
    const n = S.wordEls?.[now];
    n?.classList.add("is-now");
    if (n && S.playing) n.scrollIntoView({ block: "nearest", behavior: REDUCED.matches ? "auto" : "smooth" });
    S.nowIdx = now;
  }
  paintTextsVisibility();
  const seg = segmentAt(S.w.segments, S.t);
  if (seg.id !== S.curSeg) {
    S.curSeg = seg.id;
    if (S.open.has("format") && !S.sel) paintPanel();
  }
}

// ── Stage ───────────────────────────────────────────────────────────

function fitIn(bw, bh, aspect) {
  let w = bw;
  let h = w / aspect;
  if (h > bh) {
    h = bh;
    w = h * aspect;
  }
  return { w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) };
}

const dual = () => S.open.has("format") || S.sel?.kind === "seg";

function sizeCanvases() {
  const stage = q("[data-se-stage]");
  const dpr = window.devicePixelRatio || 1;
  const d = dual();
  stage.classList.toggle("is-dual", d);
  const W = stage.clientWidth - 56;
  const H = stage.clientHeight - 64;
  if (W <= 0 || H <= 0) return;
  let o;
  if (d) {
    const sw = Math.min(W * 0.56, (H * S.ctx.W) / S.ctx.H);
    const f = fitIn(sw, H, S.ctx.W / S.ctx.H);
    const src = q("[data-se-source]");
    src.style.width = `${f.w}px`;
    src.style.height = `${f.h}px`;
    const ov = q("[data-se-overlay]");
    ov.width = Math.round(f.w * dpr);
    ov.height = Math.round(f.h * dpr);
    o = fitIn(W - f.w - 32, H * 0.86, ratio());
  } else o = fitIn(W, H, ratio());
  const out = q("[data-se-output]");
  out.style.width = `${o.w}px`;
  out.style.height = `${o.h}px`;
  const oc = q("[data-se-out]");
  oc.width = Math.round(o.w * dpr);
  oc.height = Math.round(o.h * dpr);
}

const currentRes = () => resolve(S.ctx, segmentAt(S.w.segments, S.t), S.t, ratio());

function paintFrame() {
  if (!S) return;
  const oc = q("[data-se-out]");
  if (!oc.width) sizeCanvases();
  drawOutput(oc.getContext("2d"), S.videoEl, S.ctx, currentRes(), oc.width, oc.height);
  q("[data-se-output]").classList.toggle("is-outside", S.t < S.w.startMs || S.t >= S.w.endMs);
  if (dual()) paintOverlay();
  if (!S.thumbDone && S.videoEl?.readyState >= 2) paintThumbs();
}

// The clip's face in the top bar: always a square, the clip's first frame
// (at the clip's own format) filling it, cropped around its centre.
function paintThumbs() {
  const r = ratio();
  const side = 144;
  const off = document.createElement("canvas");
  off.width = r >= 1 ? Math.round(side * r) : side;
  off.height = r >= 1 ? side : Math.round(side / r);
  drawOutput(
    off.getContext("2d"),
    S.videoEl,
    S.ctx,
    resolve(S.ctx, S.w.segments[0], S.w.startMs, r),
    off.width,
    off.height,
  );
  const cut = Math.min(off.width, off.height);
  document
    .querySelectorAll("[data-se-thumb]")
    .forEach((c) =>
      c
        .getContext("2d")
        .drawImage(off, (off.width - cut) / 2, (off.height - cut) / 2, cut, cut, 0, 0, c.width, c.height),
    );
  S.thumbDone = S.t <= S.w.startMs + 200;
}

const corners = (r) => [
  [r.x, r.y],
  [r.x + r.w, r.y],
  [r.x, r.y + r.h],
  [r.x + r.w, r.y + r.h],
];

function paintOverlay() {
  const ov = q("[data-se-overlay]");
  const c = ov.getContext("2d");
  const cw = ov.width;
  const ch = ov.height;
  const dpr = window.devicePixelRatio || 1;
  const seg = segmentAt(S.w.segments, S.t);
  const res = currentRes();
  c.clearRect(0, 0, cw, ch);
  c.fillStyle = "rgba(0,0,0,.5)";
  c.beginPath();
  c.rect(0, 0, cw, ch);
  if (res.kind !== "fit") res.rects.forEach((r) => c.rect(r.x * cw, r.y * ch, r.w * cw, r.h * ch));
  c.fill("evenodd");
  c.lineWidth = 2 * dpr;
  res.rects.forEach((r, i) => {
    c.strokeStyle = "#fff";
    c.setLineDash(seg.layout === "AUTO" ? [8 * dpr, 6 * dpr] : []);
    c.strokeRect(r.x * cw, r.y * ch, r.w * cw, r.h * ch);
    c.setLineDash([]);
    c.fillStyle = "#fff";
    corners(r).forEach(([x, y]) => c.fillRect(x * cw - 5 * dpr, y * ch - 5 * dpr, 10 * dpr, 10 * dpr));
    if (res.kind === "two") {
      c.font = `600 ${11 * dpr}px Averta, sans-serif`;
      c.fillText(i === 0 ? "Top" : "Bottom", r.x * cw + 8 * dpr, r.y * ch + 18 * dpr);
    }
  });
  if (res.kind === "fit") {
    c.fillStyle = "#fff";
    c.font = `${12 * dpr}px Averta, sans-serif`;
    c.fillText("Fit: the whole frame, on a blurred fill", 12 * dpr, ch - 14 * dpr);
  }
}

function startCropDrag(e) {
  const ov = q("[data-se-overlay]");
  const r = ov.getBoundingClientRect();
  const at = (ev) => [(ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height];
  const [px, py] = at(e);
  const seg = segmentAt(S.w.segments, S.t);
  const res = currentRes();
  const near = (w) => corners(w).some(([x, y]) => Math.abs(x - px) * r.width < 12 && Math.abs(y - py) * r.height < 12);
  const inside = (w) => px >= w.x && px <= w.x + w.w && py >= w.y && py <= w.y + w.h;
  const cornerIdx = res.rects.findIndex(near);
  const pane = cornerIdx >= 0 ? cornerIdx : res.rects.findIndex(inside);
  if (pane < 0) return;
  e.preventDefault();
  S.sel = { kind: "seg", id: seg.id };
  pushUndo();
  let moved = false;
  let start = null;
  const move = (ev) => {
    const [qx, qy] = at(ev);
    const dx = qx - px;
    const dy = qy - py;
    if (Math.abs(dx) + Math.abs(dy) > 0.004) moved = true;
    if (!moved) return;
    if (!start) {
      if (seg.layout === "AUTO") toManual(S.ctx, seg, S.t, ratio());
      start = JSON.parse(JSON.stringify(seg.layout === "TWO" ? seg.two : seg.one));
    }
    if (cornerIdx >= 0) {
      const c = seg.layout === "TWO" ? seg.two[pane === 0 ? "top" : "bottom"] : seg.one;
      const half = Math.max(
        Math.abs(qy - c.cy),
        (Math.abs(qx - c.cx) * S.ctx.W) / S.ctx.H / (seg.layout === "TWO" ? ratio() * 2 : ratio()),
      );
      c.zoom = clamp(1 / (2 * half), 1, seg.layout === "TWO" ? 3 : 2.5);
    } else if (seg.layout === "TWO") {
      const key = pane === 0 ? "top" : "bottom";
      seg.two[key].cx = clamp01(start[key].cx + dx);
      seg.two[key].cy = clamp01(start[key].cy + dy);
    } else {
      seg.one.cx = clamp01(start.cx + dx);
      seg.one.cy = clamp01(start.cy + dy);
    }
    seg.origin = "USER";
    paintFrame();
  };
  const up = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    if (!moved) S.undo.pop();
    setDirty();
    paintAll();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
}

// Texts on the video: each a layer, the selected one framed with handles.
function paintTexts() {
  const host = q("[data-se-texts]");
  const k = (q("[data-se-output]").clientWidth || 300) / 1080;
  const selId = S.sel?.kind === "text" ? S.sel.id : null;
  const handles = ["nw", "ne", "se", "sw"]
    .map((d) => `<span class="cse-text__h cse-text__h--${d}" data-se-text-handle="${d}"></span>`)
    .join("");
  host.innerHTML = S.w.texts
    .map(
      (
        t,
      ) => `<div class="cse-text cse-text--${t.style === "box" ? "box" : "plain"}${t.id === selId ? " is-sel" : ""}" data-se-text="${t.id}"
        style="left:${t.x * 100}%;top:${t.y * 100}%;font-size:${Math.round(t.size * k)}px">${t.text.replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`)}${t.id === selId ? handles : ""}</div>`,
    )
    .join("");
  paintTextsVisibility();
}

function animStyle(kind, p) {
  const e = 1 - (1 - clamp01(p)) ** 3;
  if (kind === "pop") return { o: e, tf: ` scale(${0.6 + 0.4 * e})` };
  if (kind === "slide") return { o: e, tf: ` translateY(${(1 - e) * 24}px)` };
  return { o: e, tf: "" };
}

function paintTextsVisibility() {
  const r = S.t - S.w.startMs;
  S.el.querySelectorAll("[data-se-text]").forEach((n) => {
    const t = S.w.texts.find((x) => x.id === n.dataset.seText);
    const sel = n.classList.contains("is-sel");
    const on = t && (sel || (S.phase === "clip" && r >= t.startMs && r <= t.endMs));
    n.classList.toggle("is-off", !on);
    // Paused, a text shows whole: its animation plays only while playing.
    if (!t || !on || sel || !S.playing) {
      n.style.opacity = "";
      n.style.transform = "";
      return;
    }
    const a = r - t.startMs < ANIM_MS ? animStyle(t.animIn, (r - t.startMs) / ANIM_MS) : null;
    const b = t.endMs - r < ANIM_MS ? animStyle(t.animOut, (t.endMs - r) / ANIM_MS) : null;
    const s = a && (!b || a.o < b.o) ? a : b;
    n.style.opacity = s ? String(s.o) : "";
    n.style.transform = s ? `translate(-50%, -50%)${s.tf}` : "";
  });
}

function startTextDrag(e, node) {
  const out = q("[data-se-output]");
  const r = out.getBoundingClientRect();
  const t = S.w.texts.find((x) => x.id === node.dataset.seText);
  if (!t) return;
  e.preventDefault();
  e.stopPropagation();
  if (S.sel?.kind !== "text" || S.sel.id !== t.id) {
    S.sel = { kind: "text", id: t.id };
    paintPanel();
    paintTexts();
    node = q(`[data-se-text="${CSS.escape(t.id)}"]`);
  }
  pushUndo();
  const before = S.undo.at(-1);
  const sx = e.clientX;
  const sy = e.clientY;
  const x0 = t.x;
  const y0 = t.y;
  const move = (ev) => {
    t.x = clamp(x0 + (ev.clientX - sx) / r.width, 0.05, 0.95);
    t.y = clamp(y0 + (ev.clientY - sy) / r.height, 0.05, 0.95);
    // Magnetic centre lines, 8 px; Alt drags freely.
    if (!ev.altKey && Math.abs(t.x - 0.5) * r.width <= 8) t.x = 0.5;
    if (!ev.altKey && Math.abs(t.y - 0.5) * r.height <= 8) t.y = 0.5;
    node.style.left = `${t.x * 100}%`;
    node.style.top = `${t.y * 100}%`;
  };
  const up = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    if (snapshot() === before) S.undo.pop();
    setDirty();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
}

function startTextResize(e, handle) {
  const node = handle.closest("[data-se-text]");
  const t = S.w.texts.find((x) => x.id === node.dataset.seText);
  if (!t) return;
  e.preventDefault();
  e.stopPropagation();
  pushUndo();
  const before = S.undo.at(-1);
  const box = node.getBoundingClientRect();
  const cx = box.left + box.width / 2;
  const cy = box.top + box.height / 2;
  const d0 = Math.hypot(e.clientX - cx, e.clientY - cy) || 1;
  const s0 = t.size;
  const move = (ev) => {
    t.size = Math.round(clamp((s0 * Math.hypot(ev.clientX - cx, ev.clientY - cy)) / d0, 24, 160));
    paintTexts();
  };
  const up = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    if (snapshot() === before) S.undo.pop();
    setDirty();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
}

// ── Time dock ───────────────────────────────────────────────────────

// What the track shows: the clip and a margin of the video on each side.
function computeView() {
  const len = S.w.endMs - S.w.startMs;
  const pad = Math.max(3000, len * 0.1);
  return { from: Math.max(S.range.from, S.w.startMs - pad), to: Math.min(S.range.to, S.w.endMs + pad) };
}
const xOf = (ms) => ((ms - S.view.from) / (S.view.to - S.view.from)) * 100;
const msAt = (clientX) => {
  const r = q("[data-se-track]").getBoundingClientRect();
  return S.view.from + clamp01((clientX - r.left) / r.width) * (S.view.to - S.view.from);
};

function paintTrack() {
  const info = S.info;
  const { startMs: s, endMs: e } = S.w;
  const span = (a, b, cls, extra = "") =>
    `<div class="${cls}" style="left:${xOf(a)}%;width:${Math.max(0.3, xOf(b) - xOf(a))}%" ${extra}></div>`;
  let m = span(S.view.from, s, "cse-veil") + span(e, S.view.to, "cse-veil");
  S.w.cuts.forEach((k) => (m += span(k.startMs, k.endMs, "cse-hatch")));
  if (S.open.has("format") || S.sel?.kind === "seg") {
    const curId = S.sel?.kind === "seg" ? S.sel.id : segmentAt(S.w.segments, S.t).id;
    S.w.segments.forEach((g, i) => {
      const lbl = g.layout === "AUTO" ? "Auto" : g.layout === "ONE" ? "One" : g.layout === "TWO" ? "Two" : "Fit";
      m += `<button type="button" class="cse-part${g.id === curId ? " is-sel" : ""}" data-se-part="${g.id}" style="left:${xOf(g.startMs)}%;width:${xOf(g.endMs) - xOf(g.startMs)}%" aria-label="Part ${i + 1}, ${lbl}"><span class="cse-plbl">${i + 1} · ${lbl}${g.origin === "USER" ? " · Edited" : ""}</span></button>`;
      if (i > 0)
        m += `<span class="cse-bound" data-se-bound="${i}" style="left:${xOf(g.startMs)}%" role="slider" tabindex="0" aria-label="Boundary between parts ${i} and ${i + 1}" aria-valuetext="${fmtMs(g.startMs - s)}"></span>`;
    });
  } else {
    info.fillerList.filter((f) => !f.cut).forEach((f) => (m += span(f.start, f.end, "cse-fm")));
    m += `<div class="cse-trim" style="left:${xOf(s)}%;width:${xOf(e) - xOf(s)}%"><span class="cse-handle cse-handle--in" data-se-handle="in" role="slider" aria-label="Clip start" aria-valuetext="${fmtMs(s)} in the video" tabindex="0"></span><span class="cse-handle cse-handle--out" data-se-handle="out" role="slider" aria-label="Clip end" aria-valuetext="${fmtMs(e)} in the video" tabindex="0"></span></div>`;
  }
  if (S.sel?.kind === "words") {
    const a = S.words[Math.min(S.sel.a, S.sel.b)];
    const b = S.words[Math.max(S.sel.a, S.sel.b)];
    m += span(a.start, b.end, "cse-band");
  } else if (S.sel?.kind === "pause") {
    const g = info.pauses.get(S.sel.i);
    if (g) m += span(g.start, g.end, "cse-band");
  }
  if (S.w.teaser.on) m += span(s + S.w.teaser.startMs, s + S.w.teaser.endMs, "cse-tz", 'title="Teaser"');
  q("[data-se-marks]").innerHTML = m;
  // Ruler: clip time, a tick every few seconds.
  const step = [1000, 2000, 5000, 10000, 15000, 30000, 60000].find((x) => (S.view.to - S.view.from) / x <= 9) || 120000;
  let r = "";
  for (let t = Math.ceil((S.view.from - s) / step) * step; s + t <= S.view.to; t += step)
    r += `<span style="left:${xOf(s + t)}%">${t < 0 ? "−" : ""}${fmtMs(Math.abs(t))}</span>`;
  q("[data-se-ruler]").innerHTML = r;
  paintFilm();
  paintWave();
  syncTime();
}

// Filmstrip: frames read from a second, hidden copy of the footage.
function paintFilm() {
  const key = `${S.view.from}-${S.view.to}`;
  if (S.filmKey === key) return;
  S.filmKey = key;
  const host = q("[data-se-film]");
  host.innerHTML = Array.from({ length: FILM_TILES }, () => `<canvas width="96" height="54"></canvas>`).join("");
  const tiles = [...host.children];
  if (!S.film) {
    const v = document.createElement("video");
    v.muted = true;
    v.preload = "auto";
    v.src = S.video.url;
    let queue = [];
    let busy = false;
    let cur = null;
    const pump = () => {
      if (busy || !queue.length || v.readyState < 1) return;
      busy = true;
      cur = queue.shift();
      v.currentTime = cur.t / 1000;
    };
    v.addEventListener("loadedmetadata", pump);
    v.addEventListener("seeked", () => {
      try {
        cur.c.getContext("2d").drawImage(v, 0, 0, cur.c.width, cur.c.height);
      } catch {}
      busy = false;
      pump();
    });
    S.film = {
      want(items) {
        queue = items;
        pump();
      },
      dispose() {
        queue = [];
        v.removeAttribute("src");
        v.load();
      },
    };
  }
  const per = (S.view.to - S.view.from) / FILM_TILES;
  S.film.want(tiles.map((c, i) => ({ c, t: S.view.from + per * (i + 0.5) })));
}

// The waveform, shaped on the words: speech loud, gaps quiet.
function paintWave() {
  const c = q("[data-se-wave]");
  const dpr = window.devicePixelRatio || 1;
  const W = c.clientWidth;
  const H = c.clientHeight;
  if (!W) return;
  c.width = Math.round(W * dpr);
  c.height = Math.round(H * dpr);
  const g = c.getContext("2d");
  g.scale(dpr, dpr);
  g.fillStyle = "#9AA3B5";
  const noise = (i) => {
    const v = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  let wi = 0;
  for (let x = 0; x < W; x += 3) {
    const t = S.view.from + (x / W) * (S.view.to - S.view.from);
    while (wi < S.words.length && S.words[wi].end < t) wi++;
    const on = wi < S.words.length && S.words[wi].start <= t;
    const amp = on
      ? 0.35 + 0.45 * noise(Math.floor(t / 40)) + 0.2 * noise(Math.floor(t / 160) + 7)
      : 0.04 + 0.06 * noise(Math.floor(t / 40));
    const h = Math.max(1, amp * (H - 6));
    g.fillRect(x, (H - h) / 2, 1.6, h);
  }
}

// The clip's new range: texts and the teaser stay on their footage, parts
// stretch or drop, cuts outside go.
function trimTo(s, e) {
  // The edge that moves gives way, never the one that stays.
  if (s === S.w.startMs) e = Math.max(e, s + MIN_CLIP_MS);
  else if (e === S.w.endMs) s = Math.min(s, e - MIN_CLIP_MS);
  s = Math.round(clamp(s, S.range.from, e - MIN_CLIP_MS));
  e = Math.round(clamp(e, s + MIN_CLIP_MS, S.range.to));
  if (s === S.w.startMs && e === S.w.endMs) return false;
  const shift = S.w.startMs - s;
  const len = e - s;
  S.w.segments = retrim(S.ctx, S.w.segments, s, e);
  S.w.texts = S.w.texts
    // The hook opens the clip whatever its edges; other texts stay on their footage.
    .map((t) => (t.hook ? t : { ...t, startMs: t.startMs + shift, endMs: t.endMs + shift }))
    .filter((t) => t.endMs > MIN_TEXT_MS / 2 && t.startMs < len - MIN_TEXT_MS / 2)
    .map((t) => ({ ...t, startMs: Math.max(0, t.startMs), endMs: Math.min(len, t.endMs) }));
  const tz = S.w.teaser;
  tz.startMs = clamp(tz.startMs + shift, 0, len - 1000);
  tz.endMs = clamp(tz.endMs + shift, tz.startMs + 1000, len);
  S.w.cuts = S.w.cuts
    .map((k) => ({ startMs: Math.max(s, k.startMs), endMs: Math.min(e, k.endMs) }))
    .filter((k) => k.endMs - k.startMs > 50);
  S.w.startMs = s;
  S.w.endMs = e;
  return true;
}

function trimEdit(s, e) {
  pushUndo();
  if (!trimTo(s, e)) {
    S.undo.pop();
    showToast(`A clip can't be shorter than ${MIN_CLIP_MS / 1000}s.`, { variant: "error" });
    return;
  }
  S.view = computeView();
  syncEngine();
  setDirty();
  paintAll();
  seek(S.t);
}

function startTrimDrag(e, which) {
  e.preventDefault();
  e.stopPropagation();
  if (S.playing) stop();
  pushUndo();
  const before = S.undo.at(-1);
  // Where on the handle it was grabbed, so the edge doesn't jump to the pointer.
  const grab = msAt(e.clientX) - (which === "in" ? S.w.startMs : S.w.endMs);
  const move = (ev) => {
    const t = msAt(ev.clientX) - grab;
    if (which === "in") trimTo(t, S.w.endMs);
    else trimTo(S.w.startMs, t);
    seek(which === "in" ? S.w.startMs : S.w.endMs - 1, { free: true });
    S.info = derive();
    paintTrack();
  };
  const up = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    if (snapshot() === before) S.undo.pop();
    S.view = computeView();
    syncEngine();
    setDirty();
    paintAll();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
}

function startBoundDrag(e, k) {
  e.preventDefault();
  e.stopPropagation();
  pushUndo();
  const move = (ev) => {
    moveBoundary(S.ctx, S.w.segments, k, msAt(ev.clientX));
    S.w.segments[k - 1].origin = S.w.segments[k].origin = "USER";
    paintTrack();
  };
  const up = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    settleBoundary(S.ctx, S.w.segments, k);
    setDirty();
    paintAll();
    paintFrame();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
}

// Click = seek; a drag along the track selects the words under it.
function startScrub(e) {
  e.preventDefault();
  const x0 = e.clientX;
  const t0 = msAt(x0);
  let dragged = false;
  seek(t0);
  const move = (ev) => {
    if (Math.abs(ev.clientX - x0) > 6) dragged = true;
    if (!dragged) return seek(msAt(ev.clientX));
    const [a, b] = [t0, msAt(ev.clientX)].sort((m, n) => m - n);
    const idx = S.words.map((w, i) => (midOf(w) >= a && midOf(w) <= b && inClip(w) ? i : -1)).filter((i) => i >= 0);
    if (idx.length) {
      S.sel = { kind: "words", a: idx[0], b: idx.at(-1) };
      paintTrack();
    }
    return undefined;
  };
  const up = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    if (dragged && S.sel?.kind === "words") paintAll();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
}

// ── Paint ───────────────────────────────────────────────────────────

function paintTranscript() {
  const host = q("[data-se-transcript]");
  host.innerHTML = transcriptHTML(S, S.info);
  // On the transcript's section, so the legend under it reads them too.
  const tx = host.parentElement;
  tx.style.setProperty("--cse-h1", S.cap.highlight1Color);
  tx.style.setProperty("--cse-h2", S.cap.highlight2Color);
  tx.style.setProperty("--cse-font", S.cap.manualFontColor);
  S.wordEls = [...host.querySelectorAll("[data-se-word]")];
  S.nowIdx = -1;
  const n = S.words.filter(inClip).length;
  const turns = host.querySelectorAll(".cse-turn:not(.is-ctx)").length;
  q("[data-se-tx-meta]").textContent = `${plural(n, "word")} · ${plural(turns, "turn")}`;
  // The marks this clip carries, each drawn as the transcript draws it and
  // said in words, never by the look alone.
  const has = (c) => host.querySelector(`.cse-w.${c}, .cse-pause.${c}`);
  const key = (cls, word, label) => `<span><span class="cse-w ${cls}" aria-hidden="true">${word}</span>${label}</span>`;
  const legend =
    (host.querySelector(".cse-w.is-filler, .cse-pause:not(.is-cut):not(.is-hidden)")
      ? key("is-filler", "um", "Filler or pause")
      : "") +
    (has("is-cut") ? key("is-cut", "um", "Cut") : "") +
    (has("is-hidden") ? key("is-hidden", "um", "Hidden from subtitles") : "") +
    (host.querySelector("[class*=is-mark-]") ? key("is-mark-h1", "word", "Highlight") : "");
  const lg = q("[data-se-legend]");
  lg.innerHTML = legend;
  lg.hidden = !legend;
}

function paintPanel() {
  const pn = q("[data-se-panel]");
  const scroll = pn.querySelector(".cse-pn-bd")?.scrollTop || 0;
  pn.innerHTML = panelHTML(S, S.info);
  const bd = pn.querySelector(".cse-pn-bd");
  if (bd) bd.scrollTop = scroll;
  ce.refreshControls();
}

function paintAll() {
  S.info = derive();
  const wasDual = q("[data-se-stage]").classList.contains("is-dual");
  paintTranscript();
  paintPanel();
  paintTrack();
  if (wasDual !== dual()) {
    sizeCanvases();
    ce.repaintStage();
    paintFrame();
  }
  paintTexts();
  paintState();
}

// Motion answers an action, never a repaint: the panel is rebuilt whole (and
// again while playing), so the class is set here, after the paint, and is gone
// at the next one.
const enter = (sel) => q(sel)?.classList.add("is-in");

function select(sel) {
  const swap = (S.sel?.kind || "") !== (sel?.kind || "");
  S.sel = sel;
  paintAll();
  if (swap) enter(".cse-pn-bd");
}

// ── Actions ─────────────────────────────────────────────────────────

// Cuts merged into the old ones.
function addCuts(ranges) {
  const all = [...S.w.cuts, ...ranges.map((r) => ({ startMs: Math.round(r.start), endMs: Math.round(r.end) }))]
    .map((k) => ({ startMs: Math.max(S.w.startMs, k.startMs), endMs: Math.min(S.w.endMs, k.endMs) }))
    .filter((k) => k.endMs - k.startMs > 20)
    .sort((a, b) => a.startMs - b.startMs);
  const out = [];
  for (const k of all) {
    const last = out.at(-1);
    if (last && k.startMs <= last.endMs + 10) last.endMs = Math.max(last.endMs, k.endMs);
    else out.push({ ...k });
  }
  S.w.cuts = out;
}

// Takes ranges back out of the cuts (a restore, a receipt's Undo).
function subtractCuts(ranges) {
  let cuts = S.w.cuts;
  for (const r of ranges) {
    cuts = cuts.flatMap((k) =>
      k.endMs <= r.start || k.startMs >= r.end
        ? [k]
        : [
            { startMs: k.startMs, endMs: Math.min(k.endMs, r.start) },
            { startMs: Math.max(k.startMs, r.end), endMs: k.endMs },
          ].filter((x) => x.endMs - x.startMs > 50),
    );
  }
  S.w.cuts = cuts;
}

const selRange = () => [Math.min(S.sel.a, S.sel.b), Math.max(S.sel.a, S.sel.b)];

function cutSelection() {
  const k = S.sel?.kind;
  if (k === "words") {
    const [a, b] = selRange();
    const before = S.info.net;
    edit(() => addCuts([{ start: S.words[a].start, end: S.words[b].end }]));
    S.sel = null;
    paintAll();
    showToast(`Cut ${plural(b - a + 1, "word")} · ${((before - S.info.net) / 1000).toFixed(1)} s shorter`, {
      action: { label: "Undo", onClick: () => undo() },
    });
  } else if (k === "pause") {
    const g = S.info.pauses.get(S.sel.i);
    if (g) edit(() => addCuts([{ start: g.start + 100, end: g.end - 100 }]));
  } else if (k === "text") {
    removeText(S.sel.id);
  }
}

function cleanup(kind) {
  const info = S.info;
  const list = (kind === "fillers" ? info.fillerList : info.pauseList).filter((x) => !x.cut);
  if (!list.length) return;
  const ranges = list.map((x) =>
    kind === "fillers" ? { start: x.start, end: x.end } : { start: x.start + 100, end: x.end - 100 },
  );
  const before = info.net;
  edit(() => addCuts(ranges));
  S.receipt = {
    ranges,
    text: `Cut ${plural(list.length, kind === "fillers" ? "filler" : "pause")} · ${((before - S.info.net) / 1000).toFixed(1)} s shorter`,
  };
  paintPanel();
  enter('[data-se-row="clean"] .ap-infobox');
}

function removeText(id) {
  edit(() => (S.w.texts = S.w.texts.filter((t) => t.id !== id)));
  select(null);
}

function addText(kind) {
  const len = clipLen();
  const r = clamp(S.t - S.w.startMs, 0, len);
  const hook = kind === "hook";
  const dur = Math.min(3000, len);
  const start = hook ? 0 : clamp(r, 0, len - dur);
  const id = uid("tx");
  edit(() =>
    S.w.texts.push({
      id,
      text: hook ? S.clip.hook || S.w.title : kind === "title" ? S.w.title : "Your text",
      startMs: Math.round(start),
      endMs: Math.round(start + dur),
      x: 0.5,
      y: hook || kind === "title" ? 0.28 : 0.5,
      size: kind === "text" ? 56 : 64,
      style: kind === "text" ? "plain" : "box",
      animIn: "pop",
      animOut: "fade",
      ...(hook ? { hook: true } : {}),
    }),
  );
  seek(S.w.startMs + start + 1);
  select({ kind: "text", id });
  q(`[data-se-text-field="${id}"]`)?.select();
}

function pickRatio(id) {
  if (id === S.w.ratioId) return;
  // A framing is made for one format (prod): asked first when it holds edits.
  const apply = () => {
    edit(() => {
      S.w.ratioId = id;
      S.thumbDone = false;
      S.w.segments = initialSegments(S.ctx, S.w.startMs, S.w.endMs);
    });
    if (S.sel?.kind === "seg") S.sel = null;
    sizeCanvases();
    ce.repaintStage();
    paintAll();
    paintFrame();
  };
  if (!S.w.segments.some((x) => x.origin === "USER")) return apply();
  openConfirm({
    title: "Change the format?",
    body: `Your framing was made for ${formatLabel(S.w.ratioId)}. In ${formatLabel(id)}, I reframe the clip from scratch, and your framing changes are lost.`,
    confirmLabel: "Change the format",
    cancelLabel: `Keep ${formatLabel(S.w.ratioId)}`,
    onConfirm: apply,
  });
  return undefined;
}

const curSeg = () =>
  (S.sel?.kind === "seg" ? S.w.segments.find((x) => x.id === S.sel.id) : null) || segmentAt(S.w.segments, S.t);

function act(name) {
  const seg = curSeg();
  const rel = clamp(S.t - S.w.startMs, 0, clipLen());
  const tz = S.w.teaser;
  const text = S.sel?.kind === "text" ? S.w.texts.find((t) => t.id === S.sel.id) : null;
  switch (name) {
    case "back":
      return leave(`/clips/${S.video.id}`);
    case "rename":
      return openRename({
        title: "Rename clip",
        initialName: S.w.title,
        placeholder: "Clip title",
        confirmLabel: "Rename",
        onSubmit: (n) => edit(() => (S.w.title = n)),
      });
    case "undo":
      return undo();
    case "redo":
      return redo();
    case "save":
      return S.dirty && save();
    case "play":
      return togglePlay();
    case "back5":
      return seek(S.t - 5000);
    case "fwd5":
      return seek(S.t + 5000);
    case "deselect":
      return select(null);
    case "in-here":
      return trimEdit(S.t, S.w.endMs);
    case "out-here":
      return trimEdit(S.w.startMs, S.t + 40);
    case "trim-reset":
      return trimEdit(S.origin.startMs, S.origin.endMs);
    case "start-here":
    case "end-here": {
      const [a, b] = selRange();
      return name === "start-here"
        ? trimEdit(S.words[a].start - 80, S.w.endMs)
        : trimEdit(S.w.startMs, S.words[b].end + 120);
    }
    case "cut-fillers":
      return cleanup("fillers");
    case "cut-pauses":
      return cleanup("pauses");
    case "hide-all":
      return edit(
        () => {
          S.info.fillerList.forEach((f) => {
            for (let i = f.a; i <= f.b; i++) S.words[i].removed = true;
          });
          S.pauseHidden = S.info.pauseList.map((g) => g.start);
        },
        { words: true },
      );
    case "restore-all":
      S.receipt = null;
      return edit(
        () => {
          S.w.cuts = [];
          S.words.forEach((w) => (w.removed = false));
          S.pauseHidden = [];
        },
        { words: true },
      );
    case "undo-receipt": {
      const r = S.receipt;
      S.receipt = null;
      return r && edit(() => subtractCuts(r.ranges));
    }
    case "cut-words":
      return cutSelection();
    case "restore-words": {
      const [a, b] = selRange();
      return edit(() => subtractCuts([{ start: S.words[a].start - 1, end: S.words[b].end + 1 }]));
    }
    case "hide-words": {
      const [a, b] = selRange();
      const to = !S.words.slice(a, b + 1).every((w) => w.removed);
      return edit(() => S.words.slice(a, b + 1).forEach((w) => (w.removed = to)), { words: true });
    }
    case "cut-pause":
      return cutSelection();
    case "restore-pause": {
      const g = S.info.pauses.get(S.sel.i);
      return g && edit(() => subtractCuts([{ start: g.start, end: g.end }]));
    }
    case "hide-pause": {
      const g = S.info.pauses.get(S.sel.i);
      return (
        g &&
        edit(() => {
          S.pauseHidden = S.pauseHidden.includes(g.start)
            ? S.pauseHidden.filter((x) => x !== g.start)
            : [...S.pauseHidden, g.start];
        })
      );
    }
    case "sel-hook": {
      const h = S.w.texts.find((t) => t.hook);
      if (h) seek(S.w.startMs + h.startMs + 1);
      return h && select({ kind: "text", id: h.id });
    }
    case "hook-on":
      return addText("hook");
    case "hook-off": {
      const h = S.w.texts.find((t) => t.hook);
      return h && removeText(h.id);
    }
    case "add-title":
      return addText("title");
    case "add-text":
      return addText("text");
    case "text-remove":
      return text && removeText(text.id);
    case "text-start":
      return (
        text &&
        edit(() =>
          Object.assign(text, { startMs: Math.round(rel), endMs: Math.max(Math.round(rel) + MIN_TEXT_MS, text.endMs) }),
        )
      );
    case "text-end":
      return text && edit(() => (text.endMs = Math.max(text.startMs + MIN_TEXT_MS, Math.round(rel))));
    case "teaser-start":
      return edit(() =>
        Object.assign(tz, {
          startMs: Math.round(rel),
          endMs: Math.min(clipLen(), Math.max(Math.round(rel) + 1000, tz.endMs)),
        }),
      );
    case "teaser-end":
      return edit(() => (tz.endMs = Math.min(clipLen(), Math.max(tz.startMs + 1000, Math.round(rel)))));
    case "teaser-play":
      if (!tz.on) edit(() => (tz.on = true));
      if (S.playing) stop();
      S.teaserOnly = true;
      return play();
    case "cap-video":
      pushUndo();
      S.cap = { ...clipCaptionState(S.video, { captionState: null }) };
      delete S.cap.deadZones;
      S.capOwn = false;
      syncEngine();
      setDirty();
      return paintPanel();
    case "swap":
      return edit(() => {
        [seg.two.top, seg.two.bottom] = [seg.two.bottom, seg.two.top];
        seg.origin = "USER";
      });
    case "split": {
      const ok = edit(() => split(S.ctx, S.w.segments, S.t));
      if (!ok) {
        S.undo.pop();
        setDirty();
        showToast("Move the playhead further from the part's edges to split it.", { variant: "error" });
      } else select({ kind: "seg", id: segmentAt(S.w.segments, S.t).id });
      return undefined;
    }
    case "merge-prev":
    case "merge-next":
      edit(() => merge(S.ctx, S.w.segments, seg, name === "merge-prev" ? -1 : 1));
      return S.sel?.kind === "seg" && select({ kind: "seg", id: segmentAt(S.w.segments, S.t).id });
    case "reset-seg":
      return edit(() => resetSegment(S.ctx, seg));
    case "reset-all":
      edit(() => (S.w.segments = initialSegments(S.ctx, S.w.startMs, S.w.endMs)));
      return S.sel?.kind === "seg" && select(null);
    default:
      return undefined;
  }
}

// ── Events ──────────────────────────────────────────────────────────

function bindAll() {
  const root = S.el;
  const on = (target, type, fn, opts) => {
    target?.addEventListener(type, fn, opts);
    S.disposers.push(() => target?.removeEventListener(type, fn, opts));
  };
  on(root, "click", onClick);
  on(document.getElementById("topbar"), "click", onClick);
  on(root, "change", onChange);
  on(root, "keydown", onFieldKey);
  on(root, "pointerdown", onPointerDown);
  on(root, "dblclick", onDblClick);
  on(document, "keydown", onKey);
  S.disposers.push(bindSelectDismiss(root));
}

function onClick(e) {
  if (!S) return;
  const t = e.target;
  const goto = t.closest("[data-se-goto]")?.dataset.seGoto;
  if (goto) return leave(`/clips/${S.video.id}/edit/${goto}`);
  const a = t.closest("[data-se]")?.dataset.se;
  if (a) return act(a);
  const pane = t.closest("[data-se-pane]")?.dataset.sePane;
  if (pane) {
    q("[data-se-root]").dataset.pane = pane;
    S.el.querySelectorAll("[data-se-pane]").forEach((b) => {
      b.classList.toggle("active", b.dataset.sePane === pane);
      b.setAttribute("aria-selected", String(b.dataset.sePane === pane));
    });
    return undefined;
  }
  const tog = t.closest("[data-se-toggle]")?.dataset.seToggle;
  if (tog) {
    // One row open at a time: opening one closes the other.
    const was = S.open.has(tog);
    const hadFormat = S.open.has("format");
    S.open.clear();
    if (!was) S.open.add(tog);
    if (hadFormat !== S.open.has("format")) {
      sizeCanvases();
      ce.repaintStage();
    }
    paintAll();
    paintFrame();
    enter(`[data-se-row="${tog}"] .cse-open`);
    // The repaint made a new header: the keyboard stays on the row it opened.
    q(`[data-se-toggle="${tog}"]`)?.focus();
    return undefined;
  }
  const ratioId = t.closest("[data-se-ratio]")?.dataset.seRatio;
  if (ratioId) return pickRatio(ratioId);
  const layout = t.closest("[data-se-layout]");
  if (layout && !layout.disabled) {
    const seg = curSeg();
    const id = layout.dataset.seLayout;
    const done = edit(() => setLayout(S.ctx, seg, id, S.t, ratio()));
    // The repaint replaces the radios: keep the keyboard in the group.
    q(`[data-se-layout="${id}"]`)?.focus();
    return done;
  }
  const dz = t.closest("[data-se-dz]");
  if (dz) {
    dz.closest("details")?.removeAttribute("open");
    S.deadZones = dz.dataset.seDz;
    ce.setDeadZones(S.deadZones);
    return paintPanel();
  }
  const pick = t.closest("[data-se-text-pick]")?.dataset.seTextPick;
  if (pick) {
    const tx = S.w.texts.find((x) => x.id === pick);
    if (tx) seek(S.w.startMs + tx.startMs + 1);
    return select({ kind: "text", id: pick });
  }
  const word = t.closest("[data-se-word]");
  if (word) {
    const i = Number(word.dataset.seWord);
    const w = S.words[i];
    seek(w.start + 10, { free: !inClip(w) });
    if (e.shiftKey && S.sel?.kind === "words") return select({ kind: "words", a: S.sel.a, b: i });
    return select({ kind: "words", a: i, b: i });
  }
  const pause = t.closest("[data-se-pause]");
  if (pause) {
    const i = Number(pause.dataset.sePause);
    seek(S.words[i - 1].end + 10);
    return select({ kind: "pause", i });
  }
  const part = t.closest("[data-se-part]")?.dataset.sePart;
  if (part) {
    const g = S.w.segments.find((x) => x.id === part);
    if (g) seek(Math.max(g.startMs, Math.min(g.endMs - 1, msAt(e.clientX))));
    return select({ kind: "seg", id: part });
  }
  if (t.closest("[data-ce-box]")) return S.sel?.kind === "captions" || select({ kind: "captions" });
  // A click in the transcript's empty space gives the recipe back.
  if (t.closest("[data-se-transcript]") && S.sel) return select(null);
  return undefined;
}

function onChange(e) {
  const t = e.target;
  if (t.matches("[data-se-teaser]")) {
    edit(() => (S.w.teaser.on = t.checked));
    // The repaint made a new switch: flip it back and forth so the DS
    // transition plays, and hand it the focus the old one had.
    const cb = q("[data-se-teaser]");
    cb.checked = !cb.checked;
    void cb.offsetWidth;
    cb.checked = !cb.checked;
    cb.focus();
    return undefined;
  }
  if (t.matches("[data-se-hook]")) {
    const h = S.w.texts.find((x) => x.hook);
    return h && edit(() => (h.text = t.value));
  }
  if (t.matches("[data-se-mark]")) {
    const [a, b] = selRange();
    return edit(() => S.words.slice(a, b + 1).forEach((w) => (w.mark = t.value || null)), { words: true });
  }
  if (t.matches("[data-se-text-field]")) {
    const tx = S.w.texts.find((x) => x.id === t.dataset.seTextField);
    const v = t.value.trim();
    return tx && v && v !== tx.text && edit(() => (tx.text = v));
  }
  if (t.matches("[data-se-time]")) {
    const m = /^(\d+):(\d+(?:\.\d+)?)$/.exec(t.value.trim()) || /^()(\d+(?:\.\d+)?)$/.exec(t.value.trim());
    if (!m) return paintPanel();
    const ms = ((Number(m[1]) || 0) * 60 + Number(m[2])) * 1000;
    return t.dataset.seTime === "start" ? trimEdit(ms, S.w.endMs) : trimEdit(S.w.startMs, ms);
  }
  return undefined;
}

// Fixing a word: Enter saves, Escape puts it back (never on blur — house rule).
function fixWord(i, text) {
  const v = text.trim();
  if (!v || v === S.words[i].text) return paintAll();
  return edit(() => (S.words[i].text = v), { words: true });
}

function onFieldKey(e) {
  const fix = e.target.closest?.("[data-se-fix]");
  if (fix && e.key === "Enter") {
    e.preventDefault();
    fixWord(Number(fix.dataset.seFix), fix.value);
  }
}

function onDblClick(e) {
  const span = e.target.closest("[data-se-word]");
  if (span) startWordEdit(Number(span.dataset.seWord));
}

function startWordEdit(i) {
  const span = q(`[data-se-word="${i}"]`);
  if (!span) return;
  const input = document.createElement("input");
  input.className = "cse-wedit";
  input.value = S.words[i].text;
  input.size = Math.max(3, input.value.length + 1);
  input.setAttribute("aria-label", "Fix the word");
  span.replaceWith(input);
  input.focus();
  input.select();
  let done = false;
  const finish = (ok) => {
    if (done) return;
    done = true;
    if (ok) fixWord(i, input.value);
    else paintTranscript();
    q("[data-se-transcript]").focus();
  };
  input.addEventListener("keydown", (ev) => {
    ev.stopPropagation();
    if (ev.key === "Enter") finish(true);
    else if (ev.key === "Escape") finish(false);
  });
  input.addEventListener("blur", () => finish(false));
}

function onPointerDown(e) {
  if (e.button !== 0) return;
  const t = e.target;
  const handle = t.closest("[data-se-handle]");
  if (handle) return startTrimDrag(e, handle.dataset.seHandle);
  const bound = t.closest("[data-se-bound]");
  if (bound) return startBoundDrag(e, Number(bound.dataset.seBound));
  const th = t.closest("[data-se-text-handle]");
  if (th) return startTextResize(e, th);
  const text = t.closest("[data-se-text]");
  if (text) return startTextDrag(e, text);
  if (t.closest("[data-se-overlay]")) return startCropDrag(e);
  if (t.closest("[data-se-track]") && !t.closest("[data-se-part]")) return startScrub(e);
  return undefined;
}

// The keyboard reaches what the pointer does: a trim handle or a part boundary
// moves by 0.1 s (1 s with Shift), the transcript walks word by word.
function keyOnTrack(e) {
  const k = e.key;
  if (k !== "ArrowLeft" && k !== "ArrowRight") return false;
  const step = (k === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 1000 : 100);
  const h = e.target.closest?.("[data-se-handle]")?.dataset.seHandle;
  const b = Number(e.target.closest?.("[data-se-bound]")?.dataset.seBound);
  if (!h && !b) return false;
  e.preventDefault();
  if (h === "in") trimEdit(S.w.startMs + step, S.w.endMs);
  else if (h === "out") trimEdit(S.w.startMs, S.w.endMs + step);
  else {
    pushUndo();
    moveBoundary(S.ctx, S.w.segments, b, S.w.segments[b].startMs + step);
    settleBoundary(S.ctx, S.w.segments, b);
    S.w.segments[b - 1].origin = S.w.segments[b].origin = "USER";
    setDirty();
    paintAll();
    paintFrame();
  }
  q(h ? `[data-se-handle="${h}"]` : `[data-se-bound="${b}"]`)?.focus();
  return true;
}

function keyOnTranscript(e) {
  if (!e.target.matches?.("[data-se-transcript]")) return false;
  const k = e.key;
  const cur = S.sel?.kind === "words" ? S.sel.b : -1;
  if (k === "ArrowLeft" || k === "ArrowRight") {
    e.preventDefault();
    const i = clamp(cur < 0 ? S.words.findIndex(inClip) : cur + (k === "ArrowLeft" ? -1 : 1), 0, S.words.length - 1);
    const w = S.words[i];
    seek(w.start + 10, { free: !inClip(w) });
    select({ kind: "words", a: e.shiftKey && cur >= 0 ? S.sel.a : i, b: i });
    S.wordEls[i]?.scrollIntoView({ block: "nearest" });
    e.target.focus({ preventScroll: true }); // a repaint drops it on the body
    return true;
  }
  if (k === "Enter" && cur >= 0 && S.sel.a === S.sel.b) {
    e.preventDefault();
    startWordEdit(cur);
    return true;
  }
  return false;
}

function onKey(e) {
  if (!S) return;
  const inModal = document.body.classList.contains("has-modal");
  const k = e.key;
  const mod = e.metaKey || e.ctrlKey;
  if (mod && k.toLowerCase() === "s") {
    e.preventDefault();
    if (S.dirty && !inModal) save();
    return;
  }
  if (inModal || e.target.closest?.("input, textarea, select, [contenteditable=true]")) return;
  if (mod && k.toLowerCase() === "z") {
    e.preventDefault();
    if (e.shiftKey) redo();
    else undo();
    return;
  }
  if (mod) return;
  if (k === "Escape") {
    if (S.sel) select(null);
    return;
  }
  if (
    e.target.matches?.(":focus-visible") &&
    e.target.closest("button, summary, [role=option], input") &&
    (k === " " || k === "Enter")
  )
    return;
  if (keyOnTrack(e) || keyOnTranscript(e)) return;
  if (k === " ") {
    e.preventDefault();
    togglePlay();
  } else if (k === "j" || k === "J") seek(S.t - 5000);
  else if (k === "l" || k === "L") seek(S.t + 5000);
  else if ((k === "Delete" || k === "Backspace") && S.sel) {
    e.preventDefault();
    if (S.sel.kind === "words" && S.words.slice(...[selRange()[0], selRange()[1] + 1]).some(inClip)) cutSelection();
    else if (S.sel.kind === "pause" || S.sel.kind === "text") cutSelection();
  } else if ((k === "h" || k === "H") && S.sel?.kind === "words") act("hide-words");
}
