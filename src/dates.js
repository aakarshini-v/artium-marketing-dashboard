// All dates are plain 'YYYY-MM-DD' strings in India time, so nothing shifts by time zone.
const MS = 864e5;
const D = (s) => new Date(s + 'T00:00:00Z');
const S = (d) => d.toISOString().slice(0, 10);
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
export const add = (s, n) => S(new Date(D(s).getTime() + n * MS));
export const diff = (a, b) => Math.round((D(b) - D(a)) / MS);
export const dow = (s) => (D(s).getUTCDay() + 6) % 7; // Monday = 0
export const monthStart = (s) => s.slice(0, 8) + '01';
export const addMonths = (s, n) => {
  const [y, m, d] = s.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return S(new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))));
};
export const monthEnd = (s) => add(addMonths(monthStart(s), 1), -1);
const qStart = (s) => { const m = +s.slice(5, 7); return `${s.slice(0, 4)}-${String(m - ((m - 1) % 3)).padStart(2, '0')}-01`; };
const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const short = (s) => `${+s.slice(8)} ${M[+s.slice(5, 7) - 1]}`;
export const long = (s) => `${short(s)} ${s.slice(0, 4)}`;
export const monthName = (s) => `${MONTHS[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
export const span = ({ from, to }) => {
  if (from === to) return long(from);
  if (from.slice(0, 7) === to.slice(0, 7)) return `${+from.slice(8)}–${long(to)}`;
  return from.slice(0, 4) === to.slice(0, 4) ? `${short(from)} – ${long(to)}` : `${long(from)} – ${long(to)}`;
};
export const PRESETS = [
  ['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'This week'], ['lastweek', 'Last week'],
  ['month', 'This month'], ['lastmonth', 'Last month'], ['quarter', 'This quarter'], ['lastquarter', 'Last quarter'],
  ['year', 'This year'], ['lastyear', 'Last year'], ['custom', 'Custom dates'],
];
const min = (a, b) => (a < b ? a : b);

// Returns the chosen period and the fair period to compare it with.
// Periods still running are compared with the same number of days last time.
export function period(key, custom, t = today()) {
  const toDate = (start, prevStart, prevEnd) => ({ now: { from: start, to: t }, prev: { from: prevStart, to: min(add(prevStart, diff(start, t)), prevEnd) } });
  const w = add(t, -dow(t)), m = monthStart(t), q = qStart(t), y = t.slice(0, 4) + '-01-01';
  const pm = addMonths(m, -1), pq = addMonths(q, -3), py = addMonths(y, -12);
  switch (key) {
    case 'today': return { now: { from: t, to: t }, prev: { from: add(t, -1), to: add(t, -1) } };
    case 'yesterday': return { now: { from: add(t, -1), to: add(t, -1) }, prev: { from: add(t, -2), to: add(t, -2) } };
    case 'week': return toDate(w, add(w, -7), add(w, -1));
    case 'lastweek': return { now: { from: add(w, -7), to: add(w, -1) }, prev: { from: add(w, -14), to: add(w, -8) } };
    case 'lastmonth': return { now: { from: pm, to: add(m, -1) }, prev: { from: addMonths(pm, -1), to: add(pm, -1) } };
    case 'quarter': return toDate(q, pq, add(q, -1));
    case 'lastquarter': return { now: { from: pq, to: add(q, -1) }, prev: { from: addMonths(pq, -3), to: add(pq, -1) } };
    case 'year': return { now: { from: y, to: t }, prev: { from: py, to: addMonths(t, -12) } };
    case 'lastyear': return { now: { from: py, to: add(y, -1) }, prev: { from: addMonths(py, -12), to: add(py, -1) } };
    case 'custom': {
      let { from, to } = custom; if (from > to) [from, to] = [to, from];
      const n = diff(from, to) + 1;
      return { now: { from, to }, prev: { from: add(from, -n), to: add(from, -1) } };
    }
    default: return { now: { from: m, to: t }, prev: { from: pm, to: min(addMonths(t, -1), add(m, -1)) } };
  }
}
export function resolve(f, t = today()) {
  const p = period(f.preset, f.custom, t);
  let prev = p.prev;
  if (f.compare === 'none') prev = null;
  if (f.compare === 'year') prev = { from: addMonths(p.now.from, -12), to: addMonths(p.now.to, -12) };
  if (f.compare === 'custom') prev = f.cmp.from <= f.cmp.to ? f.cmp : { from: f.cmp.to, to: f.cmp.from };
  return { now: p.now, prev };
}
export function buckets({ from, to }) {
  const n = diff(from, to) + 1, out = [];
  if (n <= 31) for (let d = from; d <= to; d = add(d, 1)) out.push({ from: d, to: d, label: short(d) });
  else if (n <= 124) for (let d = from; d <= to; d = add(d, 7)) out.push({ from: d, to: min(add(d, 6), to), label: short(d) });
  else for (let d = from; d <= to; d = addMonths(monthStart(d), 1)) out.push({ from: d, to: min(monthEnd(d), to), label: `${M[+d.slice(5, 7) - 1]} ${d.slice(2, 4)}` });
  return out;
}
export const grain = ({ from, to }) => { const n = diff(from, to) + 1; return n <= 31 ? 'day' : n <= 124 ? 'week' : 'month'; };
