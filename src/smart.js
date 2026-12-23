// Answers questions from the dashboard's own data, without an AI: it reads the question for dates, centre,
// what to measure and how to split it, looks the numbers up, and writes the answer in plain sentences.
import { add, addMonths, MONTHS, monthEnd, resolve, span, today } from './dates.js';
import { ads, fmt, group } from './metrics.js';
import { METRICS, cell, cleanSlide, fill } from './query.js';
import { intelSummary, futVisitSummary } from './ai.js';

const has = (s, re) => re.test(s);
export function parse(q, f, t = today()) {
  const s = ' ' + q.toLowerCase().replace(/[’']/g, "'") + ' ', o = { s }, cut = /\b(compared? (to|with)|versus|\bvs\.?|against)\b/.exec(s), sNow = cut ? s.slice(0, cut.index) : s, sCmp = cut ? s.slice(cut.index) : '';
  const when = (txt) => { const mi = MONTHS.findIndex((m) => new RegExp(`\\b(${m.toLowerCase()}|${m.slice(0, 3).toLowerCase()})\\b`).test(txt)), nd = /last (\d{1,3}) days/.exec(txt), pre = [[/yesterday/, 'yesterday'], [/today/, 'today'], [/last week|previous week/, 'lastweek'], [/this week/, 'week'], [/last month|previous month/, 'lastmonth'], [/this month|mtd|month so far/, 'month'], [/last quarter/, 'lastquarter'], [/this quarter/, 'quarter'], [/last year/, 'lastyear'], [/this year|ytd/, 'year']].find(([re]) => re.test(txt))?.[1];
    if (nd) return { from: add(t, -(+nd[1]) + 1), to: t };
    if (pre) return pre;
    if (mi >= 0) { let y = +t.slice(0, 4); const m = String(mi + 1).padStart(2, '0'); if (`${y}-${m}` > t.slice(0, 7)) y--; const from = `${y}-${m}-01`; return { from, to: monthEnd(from) < t ? monthEnd(from) : t }; }
    return null; };
  // Dates: words, a month name, or "last N days", before any "compared with"; otherwise the dates set at the top of the page.
  const w1 = when(sNow), w2 = cut ? when(sCmp) : null, dates = !w1 ? null : typeof w1 === 'string' ? { preset: w1 } : { preset: 'custom', custom: w1 };
  o.compare = has(s, /compar|\bvs\b|versus|change|growth|grew|increase|decrease|drop|than|before|trend|improv|better|worse/) ? (has(s, /last year|year on year|yoy/) && !w1 ? 'year' : 'prev') : f.compare !== 'none' ? f.compare : 'none';
  o.f = { ...f, ...(dates || {}), compare: o.compare };
  const same = { lastmonth: 'month', lastweek: 'week', lastquarter: 'quarter', lastyear: 'year' }[w2];
  if (w2 && same && (!w1 || w1 === same) && (o.f.preset === same || !w1)) { o.f.compare = 'prev'; o.compare = 'prev'; }
  else if (w2) { const p = typeof w2 === 'string' ? resolve({ preset: w2, compare: 'none' }, t).now : w2; o.f.compare = 'custom'; o.f.cmp = p; o.compare = 'custom'; }
  o.r = resolve(o.f, t);
  o.centre = has(s, /alwarpet/) ? 'Alwarpet' : has(s, /thorai|\bomr\b/) ? 'Thoraipakkam' : has(s, /bangalore|bengaluru|whitefield|borewell|\bblr\b/) ? 'Bangalore' : has(s, /chennai/) ? 'Chennai' : f.centre || 'All centres';
  const sp = (w) => new RegExp(`(\\bby|each|per|which|every|across|top|best|worst|split|break ?down|all) (the )?(${w})|(${w}).?wise|(${w})s? (with|had|has|have|is|are|was|were|gave|brought|perform)`);
  o.by = [[sp('cohort'), 'cohort'], [sp('caller|agent'), 'caller'], [sp('course|instrument'), 'course'], [sp('age group|age'), 'age'], [sp('ad ?set|audience'), 'adset'], [sp('campaign'), 'campaign'], [sp('placement'), 'placement'], [sp('ad|creative|video'), 'ad'], [sp('source'), 'source'], [sp('channel'), 'channel'], [/(by|each|per|every) (day|date)|daily|day.?wise|trend|over time|week.?wise|weekly/, 'date'], [sp('centre|center|branch'), 'centre'], [sp('city'), 'city']].find(([re]) => re.test(s))?.[1] || null;
  o.top = has(s, /\bbest\b|cheapest|perform(ing)? (well|best)|working/) ? 'good' : has(s, /worst|poor|wast/) ? 'bad' : has(s, /lowest|least|minimum|fewest|bottom/) ? 'low' : has(s, /top|highest|most|maximum|biggest/) ? 'high' : null;
  o.topic = has(s, /hiring|teacher|applica|recruit/) ? 'hiring' : has(s, /futwork visit|visits? (from|by|through) futwork|futwork.*(visit|came|walk)|(visit|came).*futwork/) && !has(s, /no.?show|demo|call|pick|attempt/) ? 'futvisits'
    : has(s, /pick|connect|attempt|\bcalls?\b|calling|no.?show|reschedul|not interested|\bbusy\b|voicemail|cohort|caller|agent|demo|show.?up|apple/) ? 'intel' : 'metrics';
  return o;
}
const METWORDS = [
  [/cost per (conversion|admission|sale)|\bcac\b/, 'cost_per_conversion'], [/cost per paid visit/, 'cost_per_paid_visit'], [/cost per (centre |center )?visit/, 'cost_per_visit'], [/cost per appointment/, 'cost_per_appointment'],
  [/\bctr\b|click.?through/, 'meta_ctr'], [/\bcpm\b/, 'meta_cpm'], [/\bcpc\b|cost per click/, 'meta_cpc'], [/impression/, 'meta_impressions'], [/link click|\bclicks\b/, 'meta_clicks'], [/frequency/, 'meta_frequency'], [/hook/, 'meta_hook'],
  [/\bcpl\b|cost per lead|cheap(est|er)? lead|cheapest/, 'cpl'], [/average (fee|ticket|price)|per conversion|ticket size/, 'average_fee'], [/conversion rate|visit to (conversion|admission)/, 'visit_to_conversion'],
  [/collection|revenue|amount|fees? collected|money/, 'collections'], [/conversion|admission|converted|enrol|sales|\bsold\b/, 'conversions'], [/paid visit/, 'paid_visits'], [/organic/, 'organic_visits'],
  [/visit|walk.?in|footfall/, 'visits'], [/appointment|booking|booked/, 'appointments'], [/spend|spent|budget|cost\b/, 'spend'], [/all leads|total leads|every source/, 'all_leads'], [/lead|enquir|inquir/, 'leads'],
];
const META_SWAP = { spend: 'meta_spend', leads: 'meta_leads', cpl: 'meta_cpl' };
const pct = (a, b) => (a == null || b == null || !b ? null : (a - b) / b);
const chg = (a, b, f) => { const c = pct(a, b); return c == null ? '' : Math.abs(c) < 0.005 ? `, level with ${f(b)} before` : `, ${c > 0 ? 'up' : 'down'} ${Math.abs(c * 100).toFixed(Math.abs(c) < 0.1 ? 1 : 0)}% from ${f(b)}`; };
const num = (x) => (typeof x === 'string' ? +x.replace(/[₹,%\sLK]/g, '') * (/L$/.test(x) ? 1e5 : /K$/.test(x) ? 1e3 : 1) : x);

function metricsAnswer(o, d) {
  const s = o.s, meta = /\bmeta\b|facebook|instagram|\bfb\b|\bads?\b|campaign|ad ?set|placement|creative/.test(s);
  let ids = [...new Set(METWORDS.filter(([re]) => re.test(s)).map(([, id]) => (meta && META_SWAP[id] ? META_SWAP[id] : id)))];
  if (!ids.length && meta) ids = ['meta_spend', 'meta_leads', 'meta_cpl', 'meta_ctr'];
  if (!ids.length) ids = ['spend', 'leads', 'cpl', 'visits', 'conversions', 'collections'];
  let by = o.by && o.by !== 'cohort' && o.by !== 'caller' ? o.by : 'total';
  if (by !== 'total') { const ok = ids.filter((id) => METRICS[id].by.includes(by)); if (ok.length) ids = ok; else if (['centre', 'city'].includes(by)) by = 'city'; }
  if (by !== 'total' && !ids.some((id) => METRICS[id].by.includes(by))) by = 'total';
  const slide = cleanSlide({ layout: 'table', metrics: ids, by, title: ids.map((id) => METRICS[id].t).join(', ') + (by === 'total' ? '' : ' by ' + by), compare: o.compare !== 'none' });
  if (!slide) return null;
  const x = fill({ ...slide, centre: o.centre }, d, o.f), where = o.centre === 'All centres' ? '' : ` in ${o.centre}`, when = span(o.r.now);
  const tables = [{ title: `${slide.title}, ${x.sub || when}`, head: x.head, rows: x.foot ? [...x.rows, x.foot] : x.rows }];
  if (by === 'total') {
    const lines = slide.metrics.map((id) => { const m = METRICS[id], a = cell(d, id, o.r.now, o.centre, 'total', null), b = o.r.prev ? cell(d, id, o.r.prev, o.centre, 'total', null) : null; return `${m.t}: ${m.f(a)}${o.r.prev ? chg(a, b, m.f) : ''}`; });
    return { text: `${when}${where}${o.r.prev ? `, compared with ${span(o.r.prev)}` : ''}:\n` + lines.join('\n'), tables };
  }
  const pair = x.head.includes('Change') || x.head.some((h) => /, now$/.test(h)), w = pair ? 3 : 1; let k0 = 0; if (['good', 'bad'].includes(o.top) && METRICS[slide.metrics[0]].good === 'none') { const k = slide.metrics.findIndex((id) => METRICS[id].good === 'down'); if (k > 0) k0 = k; }
  const col = 1 + k0 * w + (pair ? 1 : 0), cc = pair ? col + 1 : null;
  const m = METRICS[slide.metrics[k0]], list = x.rows.filter((r) => r[col] !== '–' && r[col] != null), gl = m.good === 'down', low = o.top === 'low' ? true : o.top === 'high' ? false : o.top === 'bad' ? !gl : gl;
  if (!list.length) return { text: `There is nothing for ${m.t.toLowerCase()} by ${by}${where} in ${when}.`, tables };
  const sorted = [...list].sort((a, b) => num(a[col]) - num(b[col])), first = low ? sorted[0] : sorted.at(-1), last = low ? sorted.at(-1) : sorted[0];
  const word = low ? 'lowest' : 'highest';
  return { text: by === 'date' ? `${m.t}${where} by ${by}, ${when}. The ${word} was ${first[0]} at ${first[col]}.` : `${first[0]} is ${word} on ${m.t}${where} in ${when}, at ${first[col]}${cc && first[cc] && first[cc] !== '–' ? ` (${first[cc]} vs before)` : ''}.${list.length > 1 ? ` ${last[0]} is ${low ? 'highest' : 'lowest'}, at ${last[col]}.` : ''}${by === 'city' && /cost|cpl|spend/.test(m.t.toLowerCase()) ? ' Costs are by city, because Chennai’s ad spend covers both Chennai centres.' : ''}`, tables };
}

const IF = [[/first pick|after pick/, 'avg_calls_from_first_pickup_to_booking', 'calls to book, counted from the first pick-up'], [/pick|connect|attempt.*(reach|answer)|answer/, 'avg_calls_to_first_pickup', 'calls before someone first picks up'], [/conversation|talk/, 'avg_conversations_to_book', 'conversations to book a demo'], [/attempt|calls? to book|how many calls/, 'avg_calls_to_book', 'calls to book a demo'], [/reschedul/, 'avg_reschedules', 'reschedules per booked lead'], [/no.?show|did not (come|show)|didn't (come|show)/, 'no_show', 'no-shows'], [/after.*no.?show|came later/, 'came_after_no_show', 'people who came after a no-show'], [/show.?up|came|attend|visit/, 'came_of_due', 'people who came, of demos due'], [/not interested/, 'said_not_interested', 'leads who said not interested'], [/\bbusy\b/, 'busy', 'leads who were busy'], [/apple/, 'called_booked_and_came_in_dates', 'leads called, booked and came in these dates'], [/book/, 'booked_in_dates', 'demos booked'], [/call/, 'leads_called', 'leads called']];
function intelAnswer(o, d) {
  if (!d.intel) return { text: 'The Futwork call log is not connected here.' };
  const s = o.s, { from, to } = o.r.now, by = ['cohort', 'centre', 'caller'].includes(o.by) ? o.by : 'total';
  const cohort = [...new Set(d.intel.map((x) => x.cohort))].find((c) => s.includes(' ' + c.toLowerCase())), centre = ['Alwarpet', 'Thoraipakkam', 'Bangalore'].includes(o.centre) ? o.centre : null;
  const x = intelSummary(d, { from, to, by, centre, cohort }), b = o.r.prev ? intelSummary(d, { ...o.r.prev, by, centre, cohort }) : null;
  const pick = IF.filter(([re]) => re.test(s)).slice(0, 3), want = pick.length ? pick : [IF[12], IF[1], IF[11], IF[7], IF[5]];
  const f = (k, v) => (v == null ? '–' : /^avg/.test(k) ? (+v).toFixed(1) : fmt.num(v)), where = [centre, cohort && `${cohort} cohort`].filter(Boolean).join(', '), when = span(o.r.now);
  const tables = [{ title: `Futwork calls by ${by}, ${when}`, head: ['', ...Object.keys(x.rows[0] || {}).slice(1).map((k) => k.replace(/_/g, ' '))], rows: x.rows.map((r) => Object.values(r).map((v, i) => (i && typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(1) : v))) }];
  if (by === 'total') { const a = x.rows[0] || {}, p = b?.rows[0]; return { text: `Futwork${where ? ', ' + where : ''}, ${when}:\n` + want.map(([, k, n]) => `${n[0].toUpperCase() + n.slice(1)}: ${f(k, a[k])}${p ? chg(a[k], p[k], (v) => f(k, v)) : ''}`).join('\n'), tables }; }
  const [, k, n] = want[0], list = x.rows.filter((r) => r[k] != null), low = o.top === 'low' || ((o.top === 'good' || !o.top) && /^avg|no_show|not_interested|busy/.test(k)) || (o.top === 'bad' && !/^avg|no_show|not_interested|busy/.test(k)), sorted = [...list].sort((a, c) => (a[k] - c[k]) * (low ? 1 : -1));
  return { text: sorted.length ? `By ${by}, ${when}: ${sorted[0].name} is ${low ? 'lowest' : 'highest'} on ${n}, at ${f(k, sorted[0][k])}.${sorted.length > 1 ? ` ${sorted.at(-1).name} is at ${f(k, sorted.at(-1)[k])}.` : ''}` : 'Nothing to show for these dates.', tables };
}
function futVisitAnswer(o, d) {
  const { from, to } = o.r.now, by = ['centre', 'course', 'age'].includes(o.by) ? o.by : 'centre', x = futVisitSummary(d, { from, to, by }), all = futVisitSummary(d, { from, to, by: 'total' }).rows[0] || {}, p = o.r.prev ? futVisitSummary(d, { ...o.r.prev, by: 'total' }).rows[0] : null;
  const top = [...x.rows].sort((a, b) => b.futwork_visits - a.futwork_visits)[0];
  return { text: `Futwork visits, ${span(o.r.now)}: ${fmt.num(all.futwork_visits)}${p ? chg(all.futwork_visits, p.futwork_visits, fmt.num) : ''}. ${fmt.num(all.converted)} converted, for ${fmt.inr(all.collections)}. ${fmt.num(all.booked_in_these_dates)} were booked in these dates and ${fmt.num(all.booked_earlier)} earlier.${top ? ` Most came by ${by} from ${top.name} (${fmt.num(top.futwork_visits)}).` : ''}`, tables: [{ title: `Futwork visits by ${by}`, head: Object.keys(x.rows[0] || { name: 0 }).map((k) => k.replace(/_/g, ' ')), rows: x.rows.map((r) => Object.values(r)) }] };
}
const HC = [[/carnatic/i, 'Carnatic'], [/hindustani/i, 'Hindustani'], [/western/i, 'Western Vocals'], [/guitar/i, 'Guitar'], [/piano|keyboard/i, 'Piano / Keyboard'], [/violin/i, 'Violin'], [/drum/i, 'Drums']];
function hiringAnswer(o, d) {
  const { from, to } = o.r.now, rows = (d.hiring || []).filter((x) => x.date >= from && x.date <= to && (!['Chennai', 'Bangalore'].includes(o.centre) || x.city === o.centre) && (!['Alwarpet', 'Thoraipakkam'].includes(o.centre) || x.city === 'Chennai'));
  const subj = (x) => HC.filter(([re]) => re.test(x.ad)).map(([, n]) => n).join(' and ') || HC.filter(([re]) => re.test(x.adset)).map(([, n]) => n).join(' and ') || 'Not given';
  const a = ads(rows), g = [...group(rows, o.by === 'city' || o.by === 'centre' ? 'city' : o.by === 'ad' ? 'ad' : subj)].map(([n, x]) => ({ n, ...ads(x) })).sort((p, q) => q.leads - p.leads);
  return { text: `Teacher hiring, ${span(o.r.now)}: ${fmt.inr(a.spend)} spent for ${fmt.num(a.leads)} applications, ${fmt.inr(a.cpl)} each.${g[0] ? ` Most applications: ${g[0].n} (${fmt.num(g[0].leads)}).` : ''}`, tables: [{ title: 'Teacher hiring', head: ['', 'Spend', 'Applications', 'Cost each', 'CTR'], rows: g.map((x) => [x.n, fmt.inr(x.spend), fmt.num(x.leads), fmt.inr(x.cpl), fmt.pct(x.ctr)]) }] };
}
export function smartAnswer(q, d, f, t = today()) {
  const o = parse(q, f, t);
  const out = (o.topic === 'intel' ? intelAnswer : o.topic === 'futvisits' ? futVisitAnswer : o.topic === 'hiring' ? hiringAnswer : metricsAnswer)(o, d) || metricsAnswer({ ...o, s: '' }, d);
  return { ...out, o };
}
// A fuller report from the same reading of the question: the direct answer, then the main splits for that topic.
export function smartReport(q, d, f, t = today()) {
  const main = smartAnswer(q, d, f, t), o = main.o, tables = [...(main.tables || [])], extra = (by) => { const r = smartAnswer(q + ` by ${by}`, d, f, t); if (r.tables) for (const x of r.tables) if (!tables.some((y) => y.title === x.title)) tables.push(x); };
  if (o.topic === 'intel') ['cohort', 'centre', 'caller'].filter((b) => b !== o.by).forEach(extra);
  else if (o.topic === 'futvisits') ['centre', 'course', 'age'].filter((b) => b !== o.by).forEach(extra);
  else if (o.topic === 'hiring') ['course', 'city'].forEach(extra);
  else (/\bmeta\b|ads?\b|campaign|ctr|cpm/.test(o.s) ? ['campaign', 'ad', 'date'] : ['city', 'centre', 'course', 'date']).filter((b) => b !== o.by && !(o.centre !== 'All centres' && ['city', 'centre'].includes(b))).forEach(extra);
  const title = q.trim().replace(/^(make|create|give|generate|show)( me)?( a| an| the)?\s*/i, '').replace(/^\w/, (c) => c.toUpperCase());
  return { title, text: '## Answer\n' + main.text.split('\n').map((l, i) => (i ? '- ' + l : l)).join('\n'), tables, sub: `${o.centre === 'All centres' ? '' : o.centre + ', '}${span(o.r.now)}${o.r.prev ? ' vs ' + span(o.r.prev) : ''}` };
}
