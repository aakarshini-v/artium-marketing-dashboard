import { buckets } from './dates.js';
export const CENTRES = ['Alwarpet', 'Thoraipakkam', 'Bangalore'];
export const COURSES = ['Hindustani Classical', 'Western Vocals', 'Carnatic Classical', 'Tamil Film Music', 'Hindi Film Music', 'Telugu Film Music', 'Kannada Film Music', 'Guitar', 'Keyboard'];
export const AGES = ['0 to 5', '6 to 12', '13 to 21', '22 to 30', '31 to 40', '40+'];
export const cityOf = (c) => (c === 'Bangalore' ? 'Bangalore' : 'Chennai');
export const VIEWS = ['All centres', 'Chennai', 'Alwarpet', 'Thoraipakkam', 'Bangalore'];

const inR = (r, x) => r && x >= r.from && x <= r.to;
const inC = (v, row) => v === 'All centres' || row.centre === v || ((v === 'Chennai' || v === 'Bangalore') && row.city === v);
export const pick = (rows, r, v = 'All centres', key = 'date') => rows.filter((x) => inR(r, x[key]) && inC(v, x));
export const sum = (rows, k) => rows.reduce((a, x) => a + (x[k] || 0), 0);
export const div = (a, b) => (a == null || b == null || !b ? null : a / b);
export const group = (rows, k) => { const m = new Map(); for (const r of rows) { const g = typeof k === 'function' ? k(r) : r[k]; if (!m.has(g)) m.set(g, []); m.get(g).push(r); } return m; };
export const counts = (rows, k) => [...group(rows, k)].map(([name, r]) => ({ name: name || 'Not filled', v: r.length })).sort((a, b) => b.v - a.v);
// A number is only shown when its sheet covers the period. Google simply stops on days with no ads, so later days count as zero.
export const covered = (d, k, r) => !!(r && d.cover[k] && r.from >= d.cover[k].from && (k === 'google' || r.from <= d.cover[k].to));
// Each phone number counts once in a period.
export const people = (rows) => { const s = new Set(); let n = 0; for (const x of rows) if (x.pid == null) n++; else s.add(x.pid); return s.size + n; };
// One row per person: the visit if they came, otherwise their latest booking.
export const bookings = (rows) => { const m = new Map(); rows.forEach((x, i) => { const k = x.pid ?? 'r' + i, o = m.get(k); if (!o || (o.status !== 'Visited' && (x.status === 'Visited' || x.date >= o.date))) m.set(k, x); }); return [...m.values()]; };

export function funnel(d, r, v, channel) {
  if (!r) return null;
  // Ad spend is booked per city, so it cannot be split between the two Chennai centres.
  const split = v === 'Alwarpet' || v === 'Thoraipakkam', ms = channel !== 'Google', gs = channel !== 'Meta';
  const spend = split || (ms && !covered(d, 'meta', r)) || (gs && !covered(d, 'google', r)) ? null : (ms ? sum(pick(d.meta, r, v), 'spend') : 0) + (gs ? sum(pick(d.google, r, v), 'spend') : 0);
  const leads = covered(d, 'leads', r) ? people(pick(d.leads, r, v).filter((x) => (channel ? x.channel === channel : x.channel === 'Meta' || x.channel === 'Google'))) : null;
  const appts = !channel && covered(d, 'appts', r) ? people(pick(d.appts, r, v)) : null;
  const vis = pick(d.visits, r, v).filter((x) => !channel || x.channel === channel), visits = covered(d, 'visits', r) ? vis.length : null, n = (k) => (visits == null ? null : vis.filter((x) => x.kind === k).length);
  const paid = n('Paid'), sales = pick(d.sales, r, v).filter((x) => !channel || x.channel === channel), sold = covered(d, 'sales', r) ? sales.length : null, amount = sold == null ? null : sum(sales, 'amount');
  return { spend, leads, appts, visits, paid, organic: n('Organic'), blank: n('Not filled'), sold, amount, atv: div(amount, sold), cpl: div(spend, leads), cpa: div(spend, appts), cpv: div(spend, visits), cpp: div(spend, paid), cac: div(spend, sold), l2a: div(appts, leads), l2v: div(paid, leads), v2s: div(sold, visits) };
}
export function meta(rows) { const spend = sum(rows, 'spend'), leads = sum(rows, 'leads'); return { spend, leads, cpl: div(spend, leads) }; }
export const metaFor = (d, r, v) => (covered(d, 'meta', r) ? meta(pick(d.meta, r, v)) : { spend: null, leads: null, cpl: null });
export const adRows = (d, r, v) => pick(d.ads, r, v).filter((x) => !x.hiring);
// Full ad metrics. Rates use only the days that have impressions (the "Meta Ads" tab), so older days never water them down.
export function ads(rows) {
  const f = rows.filter((x) => x.full), has = f.length > 0, s = (k) => (has ? sum(f, k) : null), fs = s('spend'), impr = s('impr'), reach = s('reach'), clicks = s('clicks'), all = s('allClicks');
  return { ...meta(rows), impr, reach, clicks, ctr: div(all, impr), linkCtr: div(clicks, impr), cpc: div(fs, clicks), cpm: impr ? (fs / impr) * 1000 : null, freq: div(impr, reach), hook: div(s('hookN'), impr), hold: div(s('holdN'), impr), video: s('video') };
}
export function futwork(d, r, v) {
  if (!r || !covered(d, 'appts', r)) return { shared: null, booked: null, visited: null, bookRate: null, showRate: null, l2v: null };
  const ap = bookings(pick(d.appts, r, v)), due = ap.filter((a) => a.status !== 'Upcoming').length, visited = ap.filter((a) => a.status === 'Visited').length;
  const shared = covered(d, 'leads', r) ? people(pick(d.leads, r, v)) : null;
  return { shared, booked: ap.length, due, visited, bookRate: div(ap.length, shared), showRate: div(visited, due), l2v: div(visited, shared) };
}
export const series = (r, prev, fn) => {
  const a = buckets(r), b = prev ? buckets(prev) : [];
  return a.map((x, i) => ({ label: x.label, v: fn(x), p: b[i] ? fn(b[i]) : null, pl: b[i]?.label }));
};
const rupee = (n) => Math.round(n).toLocaleString('en-IN');
export const fmt = {
  num: (n) => (n == null ? '–' : rupee(n)),
  inr: (n) => (n == null ? '–' : n >= 1e7 ? `₹${(n / 1e7).toFixed(2)}Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(2)}L` : `₹${rupee(n)}`),
  pct: (n) => (n == null ? '–' : `${(n * 100).toFixed(n && n < 0.1 ? 1 : 0)}%`),
};

// Futwork call log: every row is one call (a lead appears again each time they are called back).
// Booking = the first call that ends "Demo Visit Booked" or "Rescheduled". Attempts = calls up to and including it.
// Came = the phone number is in a centre visit sheet on or after the booking. Course: Leads Master first, then the visit sheet.
const cache = new WeakMap();
const prep = (d) => {
  if (cache.has(d)) return cache.get(d);
  const by = (rows) => { const m = new Map(); for (const x of rows) if (x.pid) (m.get(x.pid) || m.set(x.pid, []).get(x.pid)).push(x); for (const a of m.values()) a.sort((p, q) => (p.date < q.date ? -1 : 1)); return m; };
  const o = { calls: by(d.calls), visits: by(d.visits), leads: by(d.leads) }; cache.set(d, o); return o;
};
const dd = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export function lead(d, pid, today) {
  const P = prep(d), all = P.calls.get(pid) || [], i = all.findIndex((y) => /demo visit (booked|rescheduled)/i.test(y.outcome)), bk = i >= 0 ? all[i] : null;
  const demo = all.filter((y) => /demo visit (booked|rescheduled)/i.test(y.outcome)).reduce((m, y) => (y.demo > m ? y.demo : m), ''), v = bk ? (P.visits.get(pid) || []).find((y) => y.date >= bk.date) : null;
  const lc = (P.leads.get(pid) || []).filter((y) => y.course !== 'Not filled').at(-1)?.course, course = lc || v?.course || (P.visits.get(pid) || []).at(-1)?.course || 'Not filled';
  return { pid, name: all.find((y) => y.name)?.name || '', centre: all[0]?.centre && all[0].centre !== 'Not known' ? all[0].centre : v?.centre || 'Not known', course, calls: all.length, first: all[0]?.date || '', booked: bk?.date || '', attempts: i >= 0 ? i + 1 : null, resched: all.filter((y) => /rescheduled/i.test(y.outcome)).length, demo, came: v?.date || '', toBook: bk ? dd(all[0].date, bk.date) : null, toVisit: v ? dd(bk.date, v.date) : null, status: !bk ? 'Not booked' : v ? 'Visited' : demo && demo >= today ? 'Upcoming' : 'Did not come' };
}
const avg = (rows, k) => { const x = rows.map((y) => y[k]).filter((y) => y != null); return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null; };
export function callStats(list) {
  const due = list.filter((x) => x.status !== 'Upcoming'), came = list.filter((x) => x.status === 'Visited');
  return { booked: list.length, attempts: avg(list, 'attempts'), toBook: avg(list, 'toBook'), resched: sum(list, 'resched'), due: due.length, visited: came.length, showRate: div(came.length, due.length), toVisit: avg(came, 'toVisit') };
}
// Leads booked in the period (by the date of their first booking), plus everyone called in it.
export function calls(d, r, v, today) {
  if (!r || !covered(d, 'calls', r)) return null;
  const inR = (x) => x >= r.from && x <= r.to, called = new Set(pick(d.calls, r).map((x) => x.pid));
  const leads = [...called].map((p) => lead(d, p, today)).filter((x) => v === 'All centres' || x.centre === v || (v === 'Chennai' && x.centre !== 'Bangalore'));
  const booked = leads.filter((x) => x.booked && inR(x.booked)), n = pick(d.calls, r).filter((x) => leads.length && called.has(x.pid)).length;
  return { leads, bookedList: booked, called: leads.length, calls: n, perLead: div(n, leads.length), ...callStats(booked) };
}
