// Self-check of the best-time grid (schedule-engine.js, FS chatFirstPosts):
// prod's shape (≤ 3 slots a day), a pure function, and every hour planSlots
// picks is a slot of its day, so a pin never lands on a cold cell.
// Run: npm run check:besttime
import assert from "node:assert";
const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
// The engine reads the flags through schedule-store: no storage here, all defaults.
const storage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.window = { localStorage: storage, sessionStorage: storage, location: { search: "" } };
const E = await import(root + "/src/schedule-engine.js");

const monday = new Date(2026, 11, 14).getTime();
const week = Array.from({ length: 7 }, (_, i) => new Date(2026, 11, 14 + i).getTime());

for (const net of ["linkedin", "twitter", "instagram", "facebook", "tiktok", "youtube"]) {
  const slots = E.bestTimeSlots(net, monday);
  assert.ok(slots.length >= 1 && slots.length <= 3, `${net}: 1 to 3 slots a day`);
  for (const s of slots) assert.match(s.time, /^\d\d:00:00$/, `${net}: time is HH:MM:SS`);
  assert.deepEqual(E.bestTimeSlots(net, monday), slots, `${net}: pure`);

  const grid = E.bestTimeGrid(net, week);
  assert.equal(grid.length, 7);
  for (const row of grid) {
    assert.equal(row.cells.length, 24);
    assert.equal(
      row.cells.filter((c) => c.bestTime).length,
      row.slots.length,
      `${net} ${row.day}: one hot cell a slot`,
    );
    for (const c of row.cells.filter((c) => !c.bestTime))
      assert.ok(
        c.interactions < Math.max(...row.slots.map((s) => s.interactions)),
        `${net}: interpolated stays under a slot`,
      );
  }

  // Every hour planSlots can pick, whatever the time of day, is a slot of that day.
  for (const timeOfDay of [null, "morning", "afternoon", "evening"]) {
    const posts = [1, 2, 3].map((i) => ({ id: `p${i}`, network: net }));
    for (const s of E.planSlots(posts, { cadence: "weekdays", timeOfDay, skip: [], startFrom: monday })) {
      const day = E.bestTimeGrid(net, [E.startOfDay(s.when).getTime()])[0];
      assert.ok(day.cells[new Date(s.when).getHours()].bestTime, `${net} ${timeOfDay}: planSlots lands on a slot`);
    }
  }
}
console.log("best time: ok");
