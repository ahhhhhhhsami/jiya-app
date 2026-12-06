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
