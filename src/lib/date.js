export const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

export function toDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export const todayStr = () => toDateStr(new Date());

export function parseDate(s) {
  return new Date(`${s}T00:00:00`);
}

export function fmtDate(s, withYear = false) {
  if (!s) return "";
  const d = parseDate(s);
  if (Number.isNaN(d.getTime())) return s;
  const md = `${d.getMonth() + 1}/${d.getDate()}（${WEEKDAYS[d.getDay()]}）`;
  return withYear ? `${d.getFullYear()}/${md}` : md;
}

export function daysUntil(s) {
  const diff = parseDate(s) - parseDate(todayStr());
  return Math.round(diff / 86400000);
}

export function relativeDay(s) {
  const n = daysUntil(s);
  if (n === 0) return "今日";
  if (n === 1) return "明日";
  if (n === 2) return "明後日";
  if (n < 0) return `${-n}日前`;
  return `あと${n}日`;
}

export function fmtDateTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes()
  ).padStart(2, "0")}`;
}

export function fmtDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
