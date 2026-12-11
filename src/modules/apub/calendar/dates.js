// APub Calendar — every date the Calendar shows or buckets goes through here, in
// the timezone picked in the toolbar ("local" = the browser's). A day is a key
// "YYYY-MM-DD" in that zone; a period is a list of keys; a post's `when` stays
// epoch ms. Day arithmetic runs on the keys in UTC, so a DST change never skips
// or doubles a day.

export const TIMEZONES = [
  ["local", "Your timezone"],
  ["Europe/Paris", "Paris"],
  ["Europe/London", "London"],
  ["America/New_York", "New York"],
  ["America/Los_Angeles", "Los Angeles"],
  ["Asia/Tokyo", "Tokyo"],
];

let tz = "local";
export const getTz = () => tz;
export const setTz = (value) => (tz = TIMEZONES.some(([id]) => id === value) ? value : "local");

const fmtCache = new Map();
function parts(ts) {
  const zone = tz === "local" ? undefined : tz;
  if (!fmtCache.has(tz))
    fmtCache.set(
      tz,
      new Intl.DateTimeFormat("en-US", {
        timeZone: zone,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }),
    );
  const o = {};
  for (const p of fmtCache.get(tz).formatToParts(ts)) o[p.type] = p.value;
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour, mi: +o.minute };
}

const pad = (n) => String(n).padStart(2, "0");
export const keyOf = (ts) => {
  const p = parts(ts);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
};
// "HH:MM", for a time input.
export const timeOf = (ts) => {
  const p = parts(ts);
  return `${pad(p.h)}:${pad(p.mi)}`;
};
// The house style, "9am" · "1:30pm" (formatTimeOfDay), in the zone.
export const clock = (ts) => {
  const { h, mi } = parts(ts);
  return `${h % 12 || 12}${mi ? `:${pad(mi)}` : ""}${h < 12 ? "am" : "pm"}`;
};

// A key and "HH:MM" in the zone → epoch ms.
export function whenOf(key, time = "00:00") {
  const [y, m, d] = key.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const p = parts(guess);
  const offset = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - guess;
  return guess - offset;
}

const utc = (key) => new Date(`${key}T00:00:00Z`);
export const addDays = (key, n) => {
  const d = utc(key);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
// Monday = 0.
const dowOf = (key) => (utc(key).getUTCDay() + 6) % 7;
export const todayKey = () => keyOf(Date.now());
export const isWeekend = (key) => dowOf(key) >= 5;

export const weekStart = (key) => addDays(key, -dowOf(key));
export const monthStart = (key) => `${key.slice(0, 7)}-01`;
export const range = (from, n) => Array.from({ length: n }, (_, i) => addDays(from, i));
export const monthDays = (key) => {
  const first = monthStart(key);
  const next = monthStart(addDays(first, 31));
  return range(first, Math.round((utc(next) - utc(first)) / 86400000));
};
// The month as whole weeks, Monday first.
export const monthGrid = (key) => {
  const days = monthDays(key);
  const from = weekStart(days[0]);
  const to = addDays(weekStart(days.at(-1)), 7);
  return range(from, Math.round((utc(to) - utc(from)) / 86400000));
};

const label = (key, opts) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...opts }).format(utc(key));
export const dayName = (key) => label(key, { weekday: "short" });
export const dayNum = (key) => label(key, { day: "numeric" });
export const dayLong = (key) => label(key, { weekday: "long", month: "long", day: "numeric" });
export const dayShort = (key) => label(key, { weekday: "short", month: "short", day: "numeric" });
export const monthLabel = (key) => label(key, { month: "long", year: "numeric" });
export const periodLabel = (from, to) =>
  from.slice(0, 7) === to.slice(0, 7)
    ? `${label(from, { month: "short", day: "numeric" })} – ${label(to, { day: "numeric" })}, ${from.slice(0, 4)}`
    : `${label(from, { month: "short", day: "numeric" })} – ${label(to, { month: "short", day: "numeric", year: "numeric" })}`;
export const tzLabel = () => TIMEZONES.find(([id]) => id === tz)[1];
