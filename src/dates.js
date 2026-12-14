const DAY = 86400000;
// Compare calendar dates only, so times of day and clock changes cannot cause off-by-one errors.
const toUTC = (y, m, d) => Date.UTC(y, m - 1, d);
const today = (now) => toUTC(now.getFullYear(), now.getMonth() + 1, now.getDate());

export function daysToAnniversary({ day, month }, now = new Date()) {
  let next = toUTC(now.getFullYear(), month, day);
  if (next < today(now)) next = toUTC(now.getFullYear() + 1, month, day);
  return Math.round((next - today(now)) / DAY);
}

export function daysTogether({ day, month }, startYear, now = new Date()) {
  if (!startYear) return null;
  const diff = Math.round((today(now) - toUTC(startYear, month, day)) / DAY);
  return diff >= 0 ? diff : null;
}

export function quoteOfTheDay(list, now = new Date()) {
  return list[Math.floor(today(now) / DAY) % list.length];
}

// Days, plus a years / months / days breakdown and the next round-number milestone.
export function togetherSince({ year, month, day }, now = new Date()) {
  const start = toUTC(year, month, day);
  const t = today(now);
  if (t < start) return null;
  const days = Math.round((t - start) / DAY);
  let y = now.getFullYear() - year;
  let m = now.getMonth() + 1 - month;
  let dd = now.getDate() - day;
  if (dd < 0) { m -= 1; dd += new Date(now.getFullYear(), now.getMonth(), 0).getDate(); }
  if (m < 0) { y -= 1; m += 12; }
  const steps = [100, 200, 300, 365, 500, 600, 700, 730, 800, 900, 1000, 1095, 1200, 1300, 1400, 1461, 1500, 1750, 2000, 2500, 3000];
  let next = steps.find((s) => s > days);
  if (!next) next = (Math.floor(days / 1000) + 1) * 1000;
  return { days, years: y, months: m, extra: dd, next, nextIn: next - days };
}
