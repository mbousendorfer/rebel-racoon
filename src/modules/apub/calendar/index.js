// APub (flag aPub) — the Calendar (/calendar?view=&date=…). Owned by P3a. The
// handler of ../screen.js: render, overlay, unmount and the delegated events, on
// data-apub-cal-* only.
//
//   model.js  URL state, filters, the posts a view keeps, the agents' marks
//   view.js   the page: toolbar, filters, bulk bar, List · Week · Month · Grid
//             (the agentic slots and their hooks are documented at its top)
//   panel.js  over any APub surface: the post panel (?post=<id>; Create post =
//             ?post=new, prefilled by &date= &profile= &media=<asset ids>), the
//             day panel (?day=), the note dialog
//   dates.js  every date in the picked timezone
//
// The proposals are read only here: a click on an agentic slot goes to the
// agents (screen.js → agents.onHook), never to this file.

import { newId, plural } from "../../../utils.js?v=3416";
import { getPath } from "../../../router.js?v=3416";
import {
  getPost,
  getPosts,
  addToQueue,
  updatePost,
  movePost,
  setPostStatus,
  setLabels,
  duplicatePost,
  deletePosts,
} from "../../../schedule-store.js?v=3416";
import { getConnectedProfileById, getAccountById } from "../../../social-profiles.js?v=3416";
import { CURRENT_USER } from "../../../org.js?v=3416";
import { showToast } from "../../../components/toast.js?v=3416";
import { open as confirm } from "../../../components/confirm-modal.js?v=3416";
import { open as askName } from "../../../components/rename-modal.js?v=3416";
import { isOverlayEscape } from "../../../modal-coordinator.js?v=3416";
import {
  add as addItem,
  update as updateItem,
  remove as removeItem,
  get as getItem,
} from "../state/collections.js?v=3416";
import * as D from "./dates.js?v=3416";
import {
  ui,
  readQuery,
  writeQuery,
  period,
  postsFor,
  profileIds,
  FILTERS,
  STATUS_LABEL,
  statusKey,
} from "./model.js?v=3416";
import { renderPage, keepFocus, BULK_MAX } from "./view.js?v=3416";
import { dropChatDrafts } from "../../../chat-first/model.js?v=3416";
import * as P from "./panel.js?v=3416";

let target = null;
let lastCtx = null;
let lastPath = null;

export function render(el, ctx) {
  target = el;
  lastCtx = ctx;
  // FS chatFirstPosts without aPub: the agents are cut (screen.js), read by model.js.
  ui.agents = ctx.agents !== false;
  // A menu stays open across a pick that rewrites the URL (a filter), not across pages.
  if (lastPath !== getPath()) ui.pop = null;
  lastPath = getPath();
  const q = readQuery();
  // The List's selection only holds what the List shows.
  if (q.view !== "list") ui.selected.clear();
  if (q.view === "list") {
    const shown = new Set(postsFor(q, period(q)).map((p) => p.id));
    for (const id of ui.selected) if (!shown.has(id)) ui.selected.delete(id);
  }
  keepFocus(el, () => (el.innerHTML = renderPage(q)));
}

export function overlay() {
  P.overlay();
}

export function unmount() {
  P.unmountPanels();
}

// A change of the Calendar's own state (menus, display, selection): repaint the
// page and the panel, as a store change would.
function refresh() {
  if (target?.isConnected && getPath().startsWith("/calendar")) render(target, lastCtx);
  P.overlay();
}

// ── Clicks ────────────────────────────────────────────────────────────────
export function onClick(e) {
  const t = e.target;
  const el = (sel) => t.closest(sel);

  // An open menu closes on any click outside it.
  const popSummary = el("[data-apub-cal-pop]");
  if (popSummary) {
    e.preventDefault();
    const id = popSummary.dataset.apubCalPop;
    ui.pop = ui.pop === id ? null : id;
    return refresh();
  }
  const inPop = el(".apub-cal-pop[open], .apub-cal-create");
  if (ui.pop && !inPop) {
    ui.pop = null;
    refresh();
  }

  // The note dialog.
  if (el("[data-apub-cal-note-close]")) return P.closeNote();
  if (el("[data-apub-cal-note-save]")) return saveNote();
  if (el("[data-apub-cal-note-delete]")) {
    const id = P.note.id;
    P.closeNote();
    return confirm({
      title: "Delete this note?",
      body: "It leaves the calendar for everyone.",
      confirmLabel: "Delete",
      danger: true,
      onConfirm: () => removeItem("notes", id),
    });
  }
  const noteNew = el("[data-apub-cal-note-new]");
  if (noteNew) {
    ui.pop = null;
    return P.openNote(null, noteNew.dataset.apubCalNoteNew);
  }
  const noteOpen = el("[data-apub-cal-note]");
  if (noteOpen) return P.openNote(noteOpen.dataset.apubCalNote);

  // The panel.
  if (el("[data-apub-cal-close]") || el("[data-apub-cal-form-cancel]")) return P.close();
  const open = el("[data-apub-cal-open]");
  if (open) return writeQuery({ post: open.dataset.apubCalOpen, day: null });
  const dayOpen = el("[data-apub-cal-day-open]");
  if (dayOpen) return writeQuery({ day: dayOpen.dataset.apubCalDayOpen, post: null });
  const schedule = el("[data-apub-cal-schedule]");
  if (schedule) return writeQuery({ post: "new", day: null, date: schedule.dataset.apubCalSchedule });
  if (el("[data-apub-cal-create]")) return writeQuery({ post: "new", day: null });
  const edit = el("[data-apub-cal-edit]");
  if (edit) return P.editForm(getPost(edit.dataset.apubCalEdit));
  const approve = el("[data-apub-cal-approve]");
  if (approve) return approveGroups([approve.dataset.apubCalApprove], false);
  const approveAll = el("[data-apub-cal-approve-all]");
  if (approveAll) return approveGroups([approveAll.dataset.apubCalApproveAll], true);
  const reject = el("[data-apub-cal-reject]");
  if (reject) {
    setPostStatus(reject.dataset.apubCalReject, "unapproved", { approvalRejected: true });
    return showToast("Changes requested.");
  }
  const dup = el("[data-apub-cal-duplicate]");
  if (dup) return act("duplicate", dup.dataset.apubCalDuplicate);
  const del = el("[data-apub-cal-delete]");
  if (del) return act("delete", del.dataset.apubCalDelete);
  const formSave = el("[data-apub-cal-form-save]");
  if (formSave) return saveForm(formSave.dataset.apubCalFormSave);
  const formProfile = el("[data-apub-cal-form-profile]");
  if (formProfile) {
    P.form.profileId = formProfile.dataset.apubCalFormProfile;
    ui.pop = null;
    return refresh();
  }
  const unmedia = el("[data-apub-cal-form-unmedia]");
  if (unmedia) {
    P.form.media = P.form.media.filter((m) => m.id !== unmedia.dataset.apubCalFormUnmedia);
    return refresh();
  }

  // The toolbar.
  const view = el("[data-apub-cal-view]");
  if (view) return writeQuery({ view: view.dataset.apubCalView });
  const nav = el("[data-apub-cal-nav]");
  if (nav) return navigatePeriod(nav.dataset.apubCalNav);
  const tz = el("[data-apub-cal-tz]");
  if (tz) {
    D.setTz(tz.dataset.apubCalTz);
    ui.pop = null;
    return refresh();
  }
  if (el("[data-apub-cal-export]")) {
    ui.pop = null;
    refresh();
    return exportCsv();
  }
  const saved = el("[data-apub-cal-saved]");
  if (saved) return applySaved(saved.dataset.apubCalSaved);
  if (el("[data-apub-cal-save-view]")) {
    ui.pop = null;
    refresh();
    return askName({
      title: "Save this view",
      initialName: "",
      placeholder: "Name the view…",
      confirmLabel: "Save view",
      onSubmit: (name) => {
        const query = Object.fromEntries(new URLSearchParams(location.hash.split("?")[1] || ""));
        for (const k of ["post", "day"]) delete query[k];
        const v = { id: newId("sv"), name, query };
        ui.savedViews.push(v);
        ui.savedId = v.id;
        refresh();
        showToast(`Saved as "${name}".`);
      },
    });
  }
  if (el("[data-apub-cal-mine]")) {
    const q = readQuery();
    const on = q.filters.assignee.length === 1 && q.filters.assignee[0] === CURRENT_USER.id;
    ui.savedId = null;
    return writeQuery({ assignee: on ? null : CURRENT_USER.id });
  }
  if (el("[data-apub-cal-filters]")) {
    ui.filtersOpen = !ui.filtersOpen;
    return refresh();
  }
  if (el("[data-apub-cal-clear]")) {
    ui.search = "";
    ui.savedId = null;
    return writeQuery(Object.fromEntries(FILTERS.map((f) => [f.key, null])));
  }

  // The List.
  const rowAct = el("[data-apub-cal-act]");
  if (rowAct) {
    ui.pop = null;
    return act(rowAct.dataset.apubCalAct, rowAct.dataset.id);
  }
  if (el("[data-apub-cal-select-all-period]")) {
    for (const p of postsFor(readQuery(), period(readQuery())).slice(0, BULK_MAX)) ui.selected.add(p.id);
    return refresh();
  }
  const bulk = el("[data-apub-cal-bulk]");
  if (bulk) {
    ui.pop = null;
    return runBulk(bulk.dataset.apubCalBulk);
  }
}

// ── Changes and typing ────────────────────────────────────────────────────
export function onChange(e) {
  const t = e.target;
  if (t.matches("[data-apub-cal-date]") && t.value) return writeQuery({ date: t.value });
  if (t.matches("[data-apub-cal-display]")) {
    const k = t.dataset.apubCalDisplay;
    if (k === "compact" || k === "preview") ui.display.preview = k === "preview";
    else ui.display[k] = t.checked;
    return refresh();
  }
  if (t.matches("[data-apub-cal-profiles-all]")) return writeQuery({ profiles: t.checked ? null : "none" });
  if (t.matches("[data-apub-cal-profile]")) {
    const q = readQuery();
    const on = new Set(q.profiles ?? profileIds());
    t.checked ? on.add(t.value) : on.delete(t.value);
    const all = profileIds().every((id) => on.has(id));
    ui.savedId = null;
    return writeQuery({ profiles: all ? null : on.size ? [...on] : "none" });
  }
  if (t.matches("[data-apub-cal-filter]")) {
    const [key, value] = t.dataset.apubCalFilter.split(/:(.*)/s);
    const on = new Set(readQuery().filters[key]);
    t.checked ? on.add(value) : on.delete(value);
    ui.savedId = null;
    return writeQuery({ [key]: [...on] });
  }
  if (t.matches("[data-apub-cal-select]")) {
    const id = t.dataset.apubCalSelect;
    if (t.checked && ui.selected.size >= BULK_MAX) {
      t.checked = false;
      return showToast(`You can select ${BULK_MAX} posts at most.`, { variant: "error" });
    }
    t.checked ? ui.selected.add(id) : ui.selected.delete(id);
    return refresh();
  }
  if (t.matches("[data-apub-cal-select-all]")) {
    const shown = [...document.querySelectorAll("[data-apub-cal-select]")].map((i) => i.dataset.apubCalSelect);
    for (const id of shown.slice(0, BULK_MAX)) t.checked ? ui.selected.add(id) : ui.selected.delete(id);
    return refresh();
  }
  if (t.matches("[data-apub-cal-form-media]")) {
    const a = getItem("assets", t.value);
    P.form.media = t.checked
      ? [...P.form.media, { id: a.id, kind: a.kind, name: a.name }]
      : P.form.media.filter((m) => m.id !== t.value);
    return refresh();
  }
  if (t.matches("[data-apub-cal-form-label]")) {
    P.form.labels = t.checked ? [...P.form.labels, t.value] : P.form.labels.filter((l) => l !== t.value);
    return refresh();
  }
  if (t.matches("[data-apub-cal-field]")) P.form[t.dataset.apubCalField] = t.value;
  if (t.matches("[data-apub-cal-note-field]")) return noteField(t);
}

export function onInput(e) {
  const t = e.target;
  if (t.matches("[data-apub-cal-search]")) {
    ui.search = t.value;
    ui.savedId = null;
    return refresh();
  }
  if (t.matches("[data-apub-cal-field]")) {
    P.form[t.dataset.apubCalField] = t.value;
    // The count, the errors and Schedule follow the text; the field stays.
    if (t.dataset.apubCalField === "text") P.overlay();
  }
  if (t.matches("[data-apub-cal-note-field='title']")) {
    P.note.title = t.value;
    document.querySelector("[data-apub-cal-note-save]")?.toggleAttribute("disabled", !t.value.trim());
  }
  if (t.matches("[data-apub-cal-note-field='body']")) P.note.body = t.value;
}

export function onKeydown(e) {
  // A confirm, rename or note dialog takes its own Escape.
  if (e.key !== "Escape" || isOverlayEscape(e)) return;
  if (ui.pop) {
    ui.pop = null;
    return refresh();
  }
  if (document.querySelector(".apub-cal-panel.is-open") && !document.querySelector(".apub-cal-notedlg.open")) P.close();
}

// ── Drag and drop: a post onto a day keeps its time and its group ─────────
let dragged = null;
export function onDragstart(e) {
  const card = e.target.closest?.("[data-apub-cal-post][draggable='true']");
  if (!card) return;
  dragged = card.dataset.apubCalPost;
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", dragged);
  card.classList.add("is-dragging");
}
export function onDragover(e) {
  const day = dragged && e.target.closest?.("[data-apub-cal-day]");
  if (!day) return;
  e.preventDefault();
  document.querySelectorAll(".apub-cal-day.is-drop").forEach((d) => d !== day && d.classList.remove("is-drop"));
  day.classList.add("is-drop");
}
export function onDrop(e) {
  const day = dragged && e.target.closest?.("[data-apub-cal-day]");
  if (!day) return;
  e.preventDefault();
  const p = getPost(dragged);
  dragged = null;
  const key = day.dataset.apubCalDay;
  if (!p || D.keyOf(p.when) === key) return refresh();
  const when = D.whenOf(key, D.timeOf(p.when));
  if (when < Date.now() && p.status !== "draft") {
    refresh();
    return showToast("A post can't go out in the past. Pick a later day.", { variant: "error" });
  }
  const from = p.when;
  if (!movePost(p.id, when)) return refresh();
  showToast(`Moved to ${D.dayShort(key)}, ${D.clock(when)}.`, {
    action: { label: "Undo", onClick: () => movePost(p.id, from) },
  });
}
export function onDragend() {
  dragged = null;
  document.querySelectorAll(".is-drop, .is-dragging").forEach((n) => n.classList.remove("is-drop", "is-dragging"));
}

// ── Actions ───────────────────────────────────────────────────────────────
function navigatePeriod(dir) {
  const q = readQuery();
  if (dir === "today") return writeQuery({ date: D.todayKey() });
  const step = dir === "next" ? 1 : -1;
  const date =
    q.view === "week" ? D.addDays(q.date, 7 * step) : D.monthStart(D.addDays(D.monthStart(q.date), step > 0 ? 32 : -1));
  writeQuery({ date });
}

function applySaved(id) {
  const v = ui.savedViews.find((x) => x.id === id);
  ui.pop = null;
  ui.savedId = id;
  ui.search = "";
  writeQuery({
    view: null,
    profiles: null,
    ...Object.fromEntries(FILTERS.map((f) => [f.key, null])),
    ...v.query,
  });
}

const groupOf = (id) => getPosts({ groupId: getPost(id)?.groupId });

function approveGroups(ids, wholeGroup) {
  const posts = wholeGroup || ids.length > 1 ? ids.flatMap(groupOf) : ids.map(getPost);
  const toApprove = [...new Set(posts)].filter((p) => p?.status === "unapproved");
  // A post sent for review from a chat has no date yet: approved, it waits in Drafts.
  for (const p of toApprove) setPostStatus(p.id, p.when == null ? "draft" : "scheduled");
  showToast(toApprove.length ? `${plural(toApprove.length, "post")} approved.` : "Nothing here waits for approval.");
}

function act(kind, id) {
  const p = getPost(id);
  if (!p) return;
  if (kind === "publish") {
    setPostStatus(id, "published", { when: Date.now(), metrics: { impressions: 0, engagement: 0, clicks: 0 } });
    return showToast("Published.");
  }
  if (kind === "duplicate") {
    const copy = duplicatePost(id);
    return showToast("Duplicated as a draft.", {
      action: { label: "Open", onClick: () => writeQuery({ post: copy.id }) },
    });
  }
  if (kind === "duplicate-group") {
    const group = groupOf(id);
    const gid = newId("group");
    for (const g of group) duplicatePost(g.id, { groupId: gid });
    return showToast(`${plural(group.length, "post")} duplicated as drafts.`);
  }
  const ids = kind === "delete-group" ? groupOf(id).map((g) => g.id) : [id];
  confirm({
    title: ids.length > 1 ? `Delete the group of ${ids.length} posts?` : "Delete this post?",
    body:
      p.status === "published"
        ? "It stays on the network; it leaves Agorapulse."
        : "It won't go out. This can't be undone.",
    confirmLabel: "Delete",
    danger: true,
    onConfirm: () => {
      dropChatDrafts(ids.map(getPost));
      deletePosts(ids);
      for (const x of ids) ui.selected.delete(x);
      if (new URLSearchParams(location.hash.split("?")[1] || "").get("post") === id) P.close();
    },
  });
}

function runBulk(kind) {
  const ids = [...ui.selected];
  const groups = [...new Set(ids.flatMap(groupOf))];
  if (kind === "clear") {
    ui.selected.clear();
    return refresh();
  }
  if (kind === "approve") return approveGroups(ids, true);
  if (kind === "send") {
    const sendable = groups.filter((p) => ["scheduled", "draft", "queued"].includes(p.status) && p.when != null);
    for (const p of sendable) setPostStatus(p.id, "unapproved");
    return showToast(
      sendable.length
        ? `${plural(sendable.length, "post")} sent for approval.`
        : "None of these can be sent for approval.",
    );
  }
  if (kind.startsWith("label:")) {
    const label = kind.slice(6);
    for (const p of groups) if (!p.labels?.includes(label)) setLabels(p.id, [...(p.labels || []), label]);
    return showToast(`"${label}" added to ${plural(groups.length, "post")}.`);
  }
  const del = kind === "delete-groups" ? groups.map((p) => p.id) : ids;
  confirm({
    title: `Delete ${plural(del.length, "post")}?`,
    body: "They won't go out. This can't be undone.",
    confirmLabel: "Delete",
    danger: true,
    onConfirm: () => {
      dropChatDrafts(del.map(getPost));
      deletePosts(del);
      ui.selected.clear();
      refresh();
    },
  });
}

function saveForm(kind) {
  const f = P.form;
  const prof = getConnectedProfileById(f.profileId);
  if (!prof || !f.text.trim()) return;
  const when = kind === "draft" ? null : D.whenOf(f.date, f.time || "09:00");
  if (when != null && when < Date.now()) return showToast("Pick a time in the future.", { variant: "error" });
  const fields = {
    profileId: prof.id,
    network: prof.platform,
    text: f.text.trim(),
    media: f.media,
    labels: f.labels,
    when,
  };
  const old = f.id && getPost(f.id);
  if (old) {
    updatePost(old.id, fields);
    const next = kind === "draft" ? "draft" : ["unapproved", "queued"].includes(old.status) ? old.status : "scheduled";
    if (next !== old.status || old.approvalRejected) setPostStatus(old.id, next, { failure: null });
  } else {
    const id = newId("apost");
    addToQueue({
      id,
      groupId: id,
      ...fields,
      status: kind === "draft" ? "draft" : "scheduled",
      createdBy: CURRENT_USER.id,
      history: [{ at: Date.now(), kind: "created", by: CURRENT_USER.id }],
    });
  }
  P.close();
  showToast(kind === "draft" ? "Saved as a draft." : `Scheduled for ${D.dayShort(f.date)}, ${D.clock(when)}.`);
}

function noteField(t) {
  const n = P.note;
  const k = t.dataset.apubCalNoteField;
  if (k === "profile")
    n.profileIds = t.checked ? [...n.profileIds, t.value] : n.profileIds.filter((x) => x !== t.value);
  else n[k] = t.value;
  if (k === "start") {
    // The end follows a later start; the dialog is not repainted (focus stays).
    const end = document.querySelector("[data-apub-cal-note-field='end']");
    if (n.end < n.start) n.end = end.value = n.start;
    end.min = n.start;
  }
}

function saveNote() {
  const n = P.note;
  if (!n?.title.trim()) return;
  const fields = {
    title: n.title.trim(),
    body: n.body.trim(),
    color: n.color,
    start: D.whenOf(n.start),
    end: D.whenOf(n.end, "23:59"),
    profileIds: n.profileIds,
  };
  n.id ? updateItem("notes", n.id, fields) : addItem("notes", fields);
  P.closeNote();
  showToast(n.id ? "Note saved." : "Note added.");
}

// Export Calendar: the period's posts as they are filtered, in a CSV.
function exportCsv() {
  const q = readQuery();
  const posts = postsFor(q, period(q));
  const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [
    ["Date", "Time", "Profile", "Network", "Status", "Text", "Labels", "Media"],
    ...posts.map((p) => [
      p.when == null ? "" : D.keyOf(p.when),
      p.when == null ? "" : D.timeOf(p.when),
      getAccountById(p.profileId)?.handle || "",
      p.network,
      STATUS_LABEL[statusKey(p)],
      p.text,
      (p.labels || []).join("; "),
      (p.media || []).map((m) => m.name).join("; "),
    ]),
  ];
  const url = URL.createObjectURL(new Blob([rows.map((r) => r.map(cell).join(",")).join("\n")], { type: "text/csv" }));
  Object.assign(document.createElement("a"), { href: url, download: `calendar-${q.date}.csv` }).click();
  URL.revokeObjectURL(url);
  showToast(`${plural(posts.length, "post")} exported.`);
}
