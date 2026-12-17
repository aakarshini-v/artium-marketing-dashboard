// One place that answers "this number, split this way, for these dates".
// The AI only names a metric, a split and dates; every figure comes from here.
import { PRESETS, buckets, resolve, span } from './dates.js';
import { AGES, CENTRES, COURSES, VIEWS, adRows, ads, covered, div, fmt, funnel, futwork, group, meta, metaFor, people, pick, sum } from './metrics.js';

const F = ['total', 'date', 'city', 'centre', 'channel'], G = ['total', 'date', 'city', 'centre'], M = ['total', 'date', 'city', 'campaign', 'adset', 'ad'], A = [...M, 'placement'], V = ['course', 'source', 'age'];
const met = (t, f, kind, key, by, good = 'up') => ({ t, f, kind, key, by, good });
export const METRICS = {
  spend: met('Ad spend', fmt.inr, 'f', 'spend', F, 'none'), leads: met('Leads', fmt.num, 'f', 'leads', [...F, 'course']), cpl: met('Cost per lead', fmt.inr, 'f', 'cpl', F, 'down'), all_leads: met('All leads', fmt.num, 'l', 'all', [...F, 'course']),
  appointments: met('Appointments', fmt.num, 'f', 'appts', G), cost_per_appointment: met('Cost per appointment', fmt.inr, 'f', 'cpa', ['total', 'date', 'city'], 'down'),
  visits: met('Centre visits', fmt.num, 'f', 'visits', [...F, ...V]), paid_visits: met('Paid visits', fmt.num, 'f', 'paid', [...G, ...V]), organic_visits: met('Organic visits', fmt.num, 'f', 'organic', [...G, ...V]), untagged_visits: met('Visits, source not filled', fmt.num, 'f', 'blank', [...G, ...V]),
  cost_per_visit: met('Cost per centre visit', fmt.inr, 'f', 'cpv', ['total', 'date', 'city'], 'down'), cost_per_paid_visit: met('Cost per paid visit', fmt.inr, 'f', 'cpp', ['total', 'date', 'city'], 'down'),
  conversions: met('Conversions', fmt.num, 'f', 'sold', [...F, 'course', 'age']), collections: met('Collections', fmt.inr, 'f', 'amount', [...F, 'course', 'age']), average_fee: met('Average per conversion', fmt.inr, 'f', 'atv', [...G, 'course', 'age']), cost_per_conversion: met('Cost per conversion', fmt.inr, 'f', 'cac', ['total', 'date', 'city'], 'down'), visit_to_conversion: met('Conversions per visit', fmt.pct, 'f', 'v2s', G),
  meta_spend: met('Meta spend', fmt.inr, 'm', 'spend', A, 'none'), meta_leads: met('Meta leads', fmt.num, 'm', 'leads', A), meta_cpl: met('Meta CPL', fmt.inr, 'm', 'cpl', A, 'down'),
  meta_impressions: met('Impressions', fmt.num, 'a', 'impr', A), meta_clicks: met('Link clicks', fmt.num, 'a', 'clicks', A), meta_ctr: met('CTR', fmt.pct, 'a', 'ctr', A), meta_cpc: met('Cost per link click', fmt.inr, 'a', 'cpc', A, 'down'), meta_cpm: met('CPM', fmt.inr, 'a', 'cpm', A, 'down'), meta_frequency: met('Daily frequency', (n) => (n == null ? '–' : n.toFixed(2)), 'a', 'freq', A, 'none'), meta_hook: met('Hook rate', fmt.pct, 'a', 'hook', A),
  futwork_booked: met('Booked by Futwork', fmt.num, 'w', 'booked', [...G, 'course']), futwork_booking_rate: met('Booking rate', fmt.pct, 'w', 'bookRate', G), futwork_visits: met('Futwork visits', fmt.num, 'w', 'visited', [...G, 'course']), futwork_show_up: met('Show-up rate', fmt.pct, 'w', 'showRate', G),
};
export const SPLITS = { total: 'Overall', date: 'Date', city: 'City', centre: 'Centre', channel: 'Channel', campaign: 'Campaign', adset: 'Ad set', ad: 'Ad', placement: 'Placement', course: 'Course', source: 'Source', age: 'Age group' };
const PAIDCH = ['Meta', 'Google'];

// item === null means "all of them", used for totals.
export function cell(d, id, r, centre, by, item) {
  const m = METRICS[id]; if (!r) return null;
  const c = item != null && (by === 'city' || by === 'centre') ? item : centre, city = c === 'Alwarpet' || c === 'Thoraipakkam' ? 'Chennai' : c;
  if (m.kind === 'm') {
    if (['campaign', 'adset', 'ad', 'placement'].includes(by)) { if (!covered(d, by === 'placement' ? 'adsFull' : 'ads', r)) return null; const rows = adRows(d, r, city); return meta(item == null ? rows : rows.filter((x) => x[by] === item))[m.key]; }
    return by !== 'date' && city !== c ? null : metaFor(d, r, city)[m.key];
  }
  if (m.kind === 'a') { if (!covered(d, 'adsFull', r) || (by === 'centre' && item != null && city !== c)) return null; const rows = adRows(d, r, city); return ads(item == null || !['campaign', 'adset', 'ad', 'placement'].includes(by) ? rows : rows.filter((x) => x[by] === item))[m.key]; }
  if (m.kind === 'w') return futwork(by === 'course' && item != null ? { ...d, appts: d.appts.filter((x) => x.course === item) } : d, r, c)[m.key];
  if (m.kind === 'l' || (m.key === 'leads' && by === 'course')) { if (!covered(d, 'leads', r)) return null; return people(pick(d.leads, r, c).filter((x) => (m.kind === 'l' || PAIDCH.includes(x.channel)) && (item == null || !['channel', 'course'].includes(by) || x[by] === item))); }
  if (V.includes(by) && item != null) {
    if (['sold', 'amount', 'atv'].includes(m.key)) { if (!covered(d, 'sales', r)) return null; const x = pick(d.sales, r, c).filter((y) => y[by] === item); return m.key === 'sold' ? x.length : m.key === 'amount' ? sum(x, 'amount') : div(sum(x, 'amount'), x.length); }
    if (!covered(d, 'visits', r)) return null;
    return pick(d.visits, r, c).filter((x) => x[by] === item && (m.key === 'visits' || x.kind === { paid: 'Paid', organic: 'Organic', blank: 'Not filled' }[m.key])).length;
  }
  if (by === 'channel') {
    if (item != null) return funnel(d, r, c, item)[m.key];
    const [a, b] = PAIDCH.map((h) => funnel(d, r, c, h)), t = (k) => (a[k] == null || b[k] == null ? null : a[k] + b[k]);
    return m.key === 'cpl' ? div(t('spend'), t('leads')) : t(m.key);
  }
  return funnel(d, r, c)[m.key];
}
function items(d, by, r, centre, id) {
  if (by === 'city') return centre === 'All centres' ? ['Chennai', 'Bangalore'] : [centre];
  if (by === 'centre') return centre === 'All centres' ? CENTRES : centre === 'Chennai' ? CENTRES.slice(0, 2) : [centre];
  if (by === 'channel') return id === 'all_leads' ? [...new Set(d.leads.map((x) => x.channel))] : PAIDCH;
  if (by === 'course') return [...COURSES, 'Several courses', 'Other', 'Not filled']; if (by === 'age') return [...AGES, 'Not filled'];
  if (by === 'source') return [...new Set(d.visits.map((x) => x.source))];
  return [...group(adRows(d, r, centre === 'Alwarpet' || centre === 'Thoraipakkam' ? 'Chennai' : centre), by).keys()];
}
const brief = (r) => span(r).replace(/ 20\d\d/g, (y) => (span(r).match(/20\d\d/g).length > 1 ? y : ''));
const change = (a, b) => { if (a == null || b == null || !b) return '–'; const c = (a - b) / b; return Math.abs(c) < 0.005 ? 'No change' : `${c > 0 ? '▲' : '▼'} ${Math.abs(c * 100).toFixed(Math.abs(c) < 0.1 ? 1 : 0)}%`; };

const isDate = (x) => /^20\d\d-\d\d-\d\d$/.test(x || '');
export function cleanDates(x) {
  if (!x) return null;
  const o = {};
  if (isDate(x.from) && isDate(x.to)) { o.preset = 'custom'; o.custom = { from: x.from, to: x.to }; } else if (PRESETS.some((p) => p[0] === x.preset && x.preset !== 'custom')) o.preset = x.preset;
  if (isDate(x.compareFrom) && isDate(x.compareTo)) { o.compare = 'custom'; o.cmp = { from: x.compareFrom, to: x.compareTo }; } else if (['prev', 'year', 'none'].includes(x.compare)) o.compare = x.compare;
  return Object.keys(o).length ? o : null;
}
// Keeps only what the dashboard can really show. Anything else is dropped and reported.
export function cleanSlide(s) {
  const str = (x, n = 140) => (typeof x === 'string' ? x.trim().slice(0, n) : '');
  const o = { layout: s?.layout, title: str(s?.title), dates: cleanDates(s?.dates), centre: VIEWS.includes(s?.centre) ? s.centre : null, notes: Array.isArray(s?.notes) ? s.notes.map((x) => str(x, 220)).filter(Boolean).slice(0, 6) : [] };
  if (o.layout === 'cover') return o;
  if (o.layout === 'text') return o.title || o.notes.length ? o : null;
  if (!['table', 'chart', 'stats'].includes(o.layout)) return null;
  o.by = SPLITS[s.by] && o.layout !== 'stats' ? s.by : 'total';
  o.metrics = [...new Set(s.metrics || [])].filter((m) => METRICS[m]?.by.includes(o.by)).slice(0, o.layout === 'chart' ? 1 : o.layout === 'stats' ? 4 : 7);
  if (!o.metrics.length || (o.layout === 'chart' && o.by === 'total')) return null;
  o.across = o.layout === 'table' && V.includes(o.by) && s.across === 'centre' && METRICS[o.metrics[0]].kind !== 'w' ? 'centre' : null;
  if (typeof s.compare === 'boolean') o.compare = s.compare; // left out: follows the Compare button
  o.title = o.title || METRICS[o.metrics[0]].t + (o.by === 'total' ? '' : ' by ' + SPLITS[o.by].toLowerCase());
  return o;
}
// Turns a slide plan into finished text and numbers. The screen and the PowerPoint both draw from this.
export function fill(s, d, f) {
  const ff = { ...f, ...(s.dates || {}) }; if (s.compare === true && ff.compare === 'none') ff.compare = 'prev';
  const r = resolve(ff), centre = s.centre || f.centre, where = centre === 'All centres' ? '' : centre, base = { title: s.title, notes: s.notes, kind: s.layout };
  const sub = [where, span(r.now)].filter(Boolean).join(', ');
  if (s.layout === 'cover') return { ...base, title: s.title || 'Marketing update', sub };
  if (s.layout === 'text') return base;
  const exact = (n) => (n == null ? '–' : `₹${Math.round(n).toLocaleString('en-IN')}`); // tables show full rupees
  const ms = s.metrics.map((id) => ({ id, ...METRICS[id], ...(s.layout === 'table' && METRICS[id].f === fmt.inr ? { f: exact } : {}) })), prev = s.compare === false ? null : r.prev, get = (id, p, it, c = centre) => cell(d, id, p, c, s.by, it);
  if (s.layout === 'stats') return { ...base, sub, stats: ms.map((m) => { const a = get(m.id, r.now, null), b = get(m.id, prev, null); return { label: m.t, v: m.f(a), was: prev ? `${change(a, b)}, from ${m.f(b)}` : '' }; }) };
  if (s.by === 'date') {
    const a = buckets(r.now), b = prev ? buckets(prev) : [];
    if (s.layout === 'chart') { const m = ms[0]; return { ...base, sub, chart: { f: m.f, name: m.t, line: m.f !== fmt.num, date: true, labels: a.map((x) => x.label), v: a.map((x) => get(m.id, x, null)), p: prev && a.map((_, i) => (b[i] ? get(m.id, b[i], null) : null)), now: brief(r.now), was: prev && brief(prev) } }; }
    const big = a.length > 12 ? a.slice(-12) : a;
    return { ...base, sub, more: a.length > 12 ? `Latest 12 of ${a.length}. The total covers all of them.` : '', head: ['Date', ...ms.map((m) => m.t)], rows: big.map((x) => [x.label, ...ms.map((m) => m.f(get(m.id, x, null)))]), foot: ['Total', ...ms.map((m) => m.f(get(m.id, r.now, null)))] };
  }
  if (s.by === 'total') return { ...base, sub, head: prev ? ['', brief(prev), brief(r.now), 'Change'] : ['', brief(r.now)], rows: ms.map((m) => { const a = get(m.id, r.now, null), b = get(m.id, prev, null); return prev ? [m.t, m.f(b), m.f(a), change(a, b)] : [m.t, m.f(a)]; }) };
  const fixed = ['city', 'centre'].includes(s.by) || (s.by === 'channel' && ms[0].id !== 'all_leads'), all = items(d, s.by, r.now, centre, ms[0].id).map((n) => ({ n, v: get(ms[0].id, r.now, n) }));
  const low = ms[0].good === 'down', list = (fixed ? all : all.filter((x) => x.v).sort((a, b) => (s.by === 'age' ? 0 : low ? a.v - b.v : b.v - a.v)));
  const top = list.slice(0, s.layout === 'chart' ? 10 : 11), more = list.length > top.length ? `Top ${top.length} of ${list.length}.${s.layout === 'table' ? ' The total covers all of them.' : ''}` : '';
  if (s.layout === 'chart') { const m = ms[0]; return { ...base, sub, more, chart: { f: m.f, name: m.t, labels: top.map((x) => x.n), v: top.map((x) => x.v), p: null, now: brief(r.now) } }; }
  if (s.across) { const m = ms[0], cs = items(d, 'centre', r.now, centre); return { ...base, sub: `${m.t}, ${sub}`, more, head: [SPLITS[s.by], ...cs, 'Total'], rows: top.map((x) => [x.n, ...cs.map((c) => m.f(get(m.id, r.now, x.n, c))), m.f(x.v)]), foot: ['Total', ...cs.map((c) => m.f(get(m.id, r.now, null, c))), m.f(get(m.id, r.now, null))] }; }
  const pair = prev && ms.length <= 2, cols = (n) => ms.flatMap((m) => { const a = get(m.id, r.now, n); if (!pair) return [m.f(a)]; const b = get(m.id, prev, n); return [m.f(b), m.f(a), change(a, b)]; });
  return { ...base, sub: pair ? `${where ? where + ', ' : ''}${brief(prev)} and ${span(r.now)}` : sub, more, head: [SPLITS[s.by], ...ms.flatMap((m) => (pair ? (ms.length > 1 ? [`${m.t}, before`, `${m.t}, now`, 'Change'] : [brief(prev), brief(r.now), 'Change']) : [m.t]))], rows: top.map((x) => [x.n, ...cols(x.n)]), foot: list.length > 1 ? ['Total', ...cols(null)] : null };
}
