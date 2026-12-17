// Preview answers: simple number questions worked out from the dashboard's own figures.
// When the real data is connected this is replaced by the AI, which reads the same calculations.
import { period, span } from './dates.js';
import { CENTRES, cityOf, fmt, funnel, futwork, group, meta, pick } from './metrics.js';
const MET = [
  [/cost per (conversion|admission)|cac/, 'cac', 'cost per conversion', fmt.inr, 'f'], [/collection|amount|revenue/, 'amount', 'collections', fmt.inr, 'f'], [/conversion|admission|converted/, 'sold', 'conversions', fmt.num, 'f'],
  [/cost per (centre |center )?visit/, 'cpv', 'cost per centre visit', fmt.inr, 'f'], [/cpl|cost per lead/, 'cpl', 'cost per lead', fmt.inr, 'f'],
  [/show.?up|no.?show|attend/, 'showRate', 'Futwork show-up rate', fmt.pct, 'w'], [/futwork/, 'booked', 'appointments booked by Futwork', fmt.num, 'w'],
  [/appointment|booked|booking/, 'appts', 'appointments', fmt.num, 'f'], [/visit|walk/, 'visits', 'centre visits', fmt.num, 'f'], [/spend|spent|budget/, 'spend', 'ad spend', fmt.inr, 'f'], [/lead/, 'leads', 'leads', fmt.num, 'f'],
];
const WHEN = [[/yesterday/, 'yesterday'], [/today/, 'today'], [/last week/, 'lastweek'], [/this week|week/, 'week'], [/last month/, 'lastmonth'], [/last quarter/, 'lastquarter'], [/quarter/, 'quarter'], [/last year/, 'lastyear'], [/this year|year/, 'year'], [/month/, 'month']];
const LOW = new Set(['cpv', 'cpl', 'cac']);
export function answer(q, d, on) {
  const s = q.toLowerCase(), when = s.replace(/\b(compared|versus|vs|than|against)\b.*/, ''), key = WHEN.find(([r]) => r.test(when))?.[1] || 'month', { now, prev } = period(key);
  const cmp = on || /compared|compare .*(last|previous|before|period)|versus|\bvs\b|change|\bthan\b|before|trend|growth/.test(s), cut = (a) => (cmp ? a : a.slice(0, -1));
  const centre = /alwarpet/.test(s) ? 'Alwarpet' : /thorai|omr/.test(s) ? 'Thoraipakkam' : /bangalore|bengaluru|borewell/.test(s) ? 'Bangalore' : /chennai/.test(s) ? 'Chennai' : 'All centres';
  const where = centre === 'All centres' ? 'across all centres' : `in ${centre}`;
  const foot = cmp ? `${span(now)}, compared with ${span(prev)}` : span(now);
  if (/creative|which ad|best ad|\bads?\b.*(best|work|cheap)/.test(s)) {
    const rows = [...group(pick(d.ads, now, centre).filter((x) => !x.hiring), 'ad')].map(([n, r]) => ({ n, ...meta(r) })).filter((x) => x.leads).sort((a, b) => a.cpl - b.cpl);
    if (!rows.length) return { text: 'No ad brought a lead in these dates.', foot };
    return { text: `“${rows[0].n}” has the lowest cost per lead at ${fmt.inr(rows[0].cpl)}, from ${fmt.num(rows[0].leads)} leads. “${rows.at(-1).n}” is the costliest at ${fmt.inr(rows.at(-1).cpl)}.`, head: ['Ad', 'Leads', 'Cost per lead'], rows: rows.map((x) => [x.n, fmt.num(x.leads), fmt.inr(x.cpl)]), foot };
  }
  const m = MET.find(([r]) => r.test(s));
  const get = (r, c) => ({ f: () => funnel(d, r, c), w: () => futwork(d, r, c) })[m[4]]()[m[1]];
  if (!m) {
    const a = funnel(d, now, centre), b = funnel(d, prev, centre);
    const row = (t, k, f) => cut([t, f(a[k]), f(b[k])]);
    return { text: `Here is the overall picture ${where}: ${fmt.num(a.leads)} leads, ${fmt.num(a.appts)} appointments and ${fmt.num(a.visits)} centre visits.`, head: cut(['', 'Now', 'Before']), rows: [row('Ad spend', 'spend', fmt.inr), row('Leads', 'leads', fmt.num), row('Cost per lead', 'cpl', fmt.inr), row('Appointments', 'appts', fmt.num), row('Centre visits', 'visits', fmt.num), row('Cost per centre visit', 'cpv', fmt.inr)], foot };
  }
  const [, , name, f] = m;
  if (/which centre|which center|best centre|compare|each centre|by centre|lowest|highest/.test(s)) {
    const cs = m[1] === 'cpv' || m[1] === 'cpl' || m[1] === 'spend' || m[1] === 'cac' ? ['Chennai', 'Bangalore'] : CENTRES;
    const rows = cs.map((c) => [c, get(now, c), get(prev, c)]).filter((r) => r[1] != null).sort((a, b) => (LOW.has(m[1]) ? a[1] - b[1] : b[1] - a[1]));
    if (rows.length) return { text: `${rows[0][0]} is ${LOW.has(m[1]) ? 'lowest' : 'highest'} on ${name}, at ${f(rows[0][1])}.${cs.length === 2 ? ' This is by city, because Chennai’s ad spend covers both Chennai centres.' : ''}`, head: cut(['', 'Now', 'Before']), rows: rows.map((r) => cut([r[0], f(r[1]), f(r[2])])), foot };
  }
  const a = get(now, centre), b = get(prev, centre);
  if (a == null) return { text: centre === 'Alwarpet' || centre === 'Thoraipakkam' ? `I can’t give ${name} for ${centre} alone, because Chennai’s ad spend covers both Chennai centres. For ${cityOf(centre)} it is ${f(get(now, 'Chennai'))}.` : `There is nothing to work out ${name} from in these dates.`, foot };
  const ch = cmp && b ? (a - b) / b : null;
  return { text: `${name[0].toUpperCase() + name.slice(1)} ${where}: ${f(a)}. ${ch == null ? '' : Math.abs(ch) < 0.005 ? 'That is level with the earlier period.' : `That is ${Math.abs(ch * 100).toFixed(0)}% ${ch > 0 ? 'higher' : 'lower'} than ${f(b)} before.`}`, foot };
}
