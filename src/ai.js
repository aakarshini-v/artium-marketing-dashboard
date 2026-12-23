// The AI plans slides. It is never given the figures and never writes any.
import { COURSES, VIEWS } from './metrics.js';
import { METRICS, SPLITS, cleanDates, cleanSlide, fill } from './query.js';
import { PRESETS, add, dow, today, WD } from './dates.js';
import { ads, group } from './metrics.js';
import { watch, watchText } from './watch.js';
const SCHEMA = () => `You plan PowerPoint decks for the marketing lead of Artium, a music academy with centres at Alwarpet and Thoraipakkam (both in Chennai) and Bangalore. The dashboard fills in every number itself, so you only choose slides.

Reply with JSON only:
{"message": string, "dates": DATES or null, "centre": CENTRE or null, "slides": [SLIDE]}

SLIDE = {"layout": "cover"|"stats"|"table"|"chart"|"text", "title": string, "by": SPLIT, "metrics": [METRIC], "across": "centre" or null, "compare": true or false, "dates": DATES or null, "centre": CENTRE or null, "notes": [string]}
DATES = {"preset": ${PRESETS.map((p) => `"${p[0]}"`).filter((p) => p !== '"custom"').join('|')}} or {"from":"YYYY-MM-DD","to":"YYYY-MM-DD"}; optionally "compare": "prev"|"year"|"none", or "compareFrom" and "compareTo" dates.
CENTRE = ${VIEWS.map((v) => `"${v}"`).join('|')}
METRIC ids, with the SPLITs each allows:
${Object.entries(METRICS).map(([k, m]) => `${k} (${m.t}): ${m.by.join(', ')}`).join('\n')}

Layouts: cover = title slide. stats = up to 4 big numbers, by "total". table = up to 7 metrics, one split; by "total" lists the metrics with before, now and change. With by course, source or age and one metric, "across":"centre" gives a column per centre. chart = exactly one metric; by "date" for a trend, or any split except total. text = her own words only, in notes.

Rules:
- Use the deck-level "dates" and "centre" when she names them. Set them on one slide only if that slide differs. If she names no dates, use null.
- Set "compare" to true only on slides where she asks to compare periods or see a change; otherwise false. Never add a comparison she did not ask for.
- Prefer tables and charts. One idea per slide. Keep to what she asked; for a broad request choose 5 to 8 slides.
- Start a new deck with a cover.
- Titles are short, plain and in sentence case, say what the slide shows, and hold no figures or conclusions.
- Never write a number, finding, takeaway or recommendation anywhere. "notes" holds only words she gave you for the slide; otherwise [].
- If she asks for something the dashboard does not hold (such as renewals, refunds, CTR, CPM or clicks), leave it out and say so in "message".
- When a current deck is given, apply her change and return the whole deck, leaving other slides exactly as they are.
- "message" is one or two plain sentences to her, without figures.
Courses: ${COURSES.join(', ')}.`;
// The AI: inside Claude it is the artifact's own; on the live site it goes through /api/ai once a key is set in Vercel.
let live;
function liveAI() {
  const call = async (msgs, { tools = [], signal } = {}) => {
    let messages = msgs.map((m) => ({ role: m.role, content: m.content }));
    for (let i = 0; i < 10; i++) {
      const r = await fetch('/api/ai', { method: 'POST', headers: { 'content-type': 'application/json' }, signal, body: JSON.stringify({ messages, max_tokens: 4000, tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema })) }) });
      if (r.status === 429) throw { code: 'rate_limited' };
      if (!r.ok) throw { code: 'ai_error' };
      const j = await r.json(), uses = (j.content || []).filter((c) => c.type === 'tool_use');
      if (!uses.length) return { text: (j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n') };
      const results = await Promise.all(uses.map(async (u) => { const t = tools.find((x) => x.name === u.name); let out; try { out = t ? await t.execute(u.input) : { error: 'unknown tool' }; } catch (e) { out = { error: String(e?.message || e) }; } return { type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(out).slice(0, 30000) }; }));
      messages = [...messages, { role: 'assistant', content: j.content }, { role: 'user', content: results }];
    }
    return { text: 'That took too many look-ups. Try a narrower question.' };
  };
  call.json = async (prompt, { signal } = {}) => { const o = await call([{ role: 'user', content: prompt + '\n\nReply with the JSON only.' }], { signal }); const m = o.text.match(/\{[\s\S]*\}/); return m ? JSON.parse(m[0]) : null; };
  return call;
}
export const aiReady = async () => {
  try { if (window.claude?.use) return await window.claude.use('sample'); } catch { return null; }
  if (live === undefined) live = fetch('/api/ai').then((r) => (r.ok ? r.json() : {})).then((j) => (j.ready ? liveAI() : null)).catch(() => null);
  return live;
};
export async function planDeck(request, current, signal) {
  const ai = await aiReady();
  if (!ai) throw { code: 'not_granted' };
  const t = today();
  const out = await ai.json(`${SCHEMA()}\n\nToday is ${WD[dow(t)]} ${t}.\n${current?.length ? `Current deck:\n${JSON.stringify(current.map(({ id, ...s }) => s))}\n` : ''}\nHer request:\n${JSON.stringify(request)}`, { signal, cache: false });
  const raw = Array.isArray(out?.slides) ? out.slides : [], slides = raw.map(cleanSlide).filter(Boolean).slice(0, 25);
  return { slides, dropped: raw.length - slides.length, dates: cleanDates(out?.dates), centre: VIEWS.includes(out?.centre) ? out.centre : null, message: typeof out?.message === 'string' ? out.message.slice(0, 400) : '' };
}

// Ask AI: the AI looks numbers up through the same calculations as the pages.
export async function askAI(question, d, f, history, signal) {
  const ai = await aiReady();
  if (!ai) throw { code: 'not_granted' };
  const t = today(), used = [];
  const slide = { type: 'object', properties: { metrics: { type: 'array', items: { type: 'string', enum: Object.keys(METRICS) } }, by: { type: 'string', enum: Object.keys(SPLITS) }, centre: { type: 'string', enum: VIEWS }, across: { type: 'string', enum: ['centre'] }, compare: { type: 'boolean' }, dates: { type: 'object', properties: { preset: { type: 'string', enum: PRESETS.map((p) => p[0]).filter((p) => p !== 'custom') }, from: { type: 'string' }, to: { type: 'string' }, compare: { type: 'string', enum: ['prev', 'year', 'none'] }, compareFrom: { type: 'string' }, compareTo: { type: 'string' } } } }, required: ['metrics', 'by', 'dates'] };
  const tools = [{ name: 'get_numbers', description: 'Look up dashboard numbers. Up to 7 metrics with one split. Set compare to true only if the question asks for a comparison, a change or a trend. A dash means the sheet does not cover it.', inputSchema: slide, execute(input) {
    const s = cleanSlide({ ...input, layout: 'table', title: 'Numbers used' });
    if (!s) return { error: 'That metric cannot be split that way. Allowed splits: ' + (input.metrics || []).map((m) => `${m}: ${METRICS[m]?.by.join(', ')}`).join('; ') };
    const x = fill({ ...s, centre: s.centre || 'All centres' }, d, { ...f, preset: 'month', compare: 'none' }); used.push(x);
    return { period: x.sub, columns: x.head, rows: x.rows, total: x.foot || null, note: x.more || '' };
  } }];
  const c = d.cover, sys = `You answer questions for the marketing lead of Artium, a music academy with centres at Alwarpet and Thoraipakkam (both Chennai) and Bangalore. Look up every figure with get_numbers and never state a number you did not look up. You may work out simple sums and ratios from looked-up figures.
Metrics and the splits each allows:
${Object.entries(METRICS).map(([k, m]) => `${k} (${m.t}): ${m.by.join(', ')}`).join('\n')}
Meaning: leads = people from Meta and Google in the CRM, each phone once. all_leads = every source. meta_leads = leads counted by Meta itself. Conversions and collections = the Fresh Sales tabs (all fresh admissions, total receipts). Costs divide total Meta and Google spend by the count. Chennai's ad spend covers both Chennai centres, so costs exist by city only. Futwork show-up matches phone numbers to the visit sheets.
Sheets cover: leads ${c.leads?.from} to ${c.leads?.to}; Meta spend ${c.meta?.from} to ${c.meta?.to}; Google spend ${c.google?.from} to ${c.google?.to}; ads ${c.ads?.from} to ${c.ads?.to}; visits ${c.visits?.from} to ${c.visits?.to}; conversions ${c.sales?.from} to ${c.sales?.to}; Futwork bookings ${c.appts?.from} to ${c.appts?.to}. Ad-level CTR, CPM, CPC, impressions, frequency and hook rate exist from ${c.adsFull?.from || 'no date'} (metrics meta_impressions, meta_ctr, meta_cpm, meta_cpc, meta_frequency, meta_hook). Teacher hiring ads are never included. There is no renewals or call data.
Today is ${WD[dow(t)]} ${t}. If no dates are named, use this month.
Answer in one to four short plain sentences, the direct answer first, with the dates it covers. No markdown, no headings. Say when something is missing or the sample is too small to judge. Compare with another period only if the question asks for it. For "why" questions, say what moved and that the numbers show what changed, not the cause.`;
  const msgs = [{ role: 'user', content: sys + '\n\nReply "Ready".' }, { role: 'assistant', content: 'Ready' }, ...history.slice(0, 4).reverse().flatMap((h) => (h.a?.text ? [{ role: 'user', content: h.q }, { role: 'assistant', content: h.a.text }] : [])), { role: 'user', content: question }];
  const out = await ai(msgs, { tools, signal });
  return { text: out.text.trim(), tables: used.slice(-2) };
}

// The Meta ads assistant: reads ad-by-ad numbers and the watch list, and suggests what to do.
const ADBY = ['campaign', 'adset', 'ad', 'placement', 'city', 'date'];
export function adTable(d, { from, to, city, by = 'ad', contains } = {}) {
  const last = d.cover.adsFull?.to || d.cover.ads?.to || today(), ok = (x) => /^20\d\d-\d\d-\d\d$/.test(x || '');
  const a = ok(from) ? from : add(last, -6), b = ok(to) ? to : last, k = ADBY.includes(by) ? by : 'ad';
  const rows = d.ads.filter((x) => x.date >= a && x.date <= b && (!city || x.city === city) && (!contains || [x.campaign, x.adset, x.ad].join(' ').toLowerCase().includes(String(contains).toLowerCase())));
  const r = (n) => (n == null ? null : Math.round(n * 100) / 100), pct = (n) => (n == null ? null : Math.round(n * 10000) / 100);
  const line = (name, x) => { const m = ads(x); return { name, spend: r(m.spend), leads: m.leads, cpl: r(m.cpl), impressions: m.impr, link_clicks: m.clicks, ctr_pct: pct(m.ctr), cpc: r(m.cpc), cpm: r(m.cpm), frequency_per_day: r(m.freq), hook_pct: pct(m.hook), hold_pct: pct(m.hold) }; };
  const list = [...group(rows, k)].map(([n, x]) => line(n, x)).sort((x, y) => (k === 'date' ? (x.name < y.name ? -1 : 1) : y.spend - x.spend)).slice(0, 40);
  return { from: a, to: b, city: city || 'Chennai and Bangalore', by: k, rows: list, total: line('Total', rows) };
}
export async function askMeta(question, d, city, history, signal) {
  const ai = await aiReady();
  if (!ai) throw { code: 'not_granted' };
  const t = today(), used = [], c = d.cover, alerts = watch(d, city, t);
  const tools = [{ name: 'get_ads', description: 'Meta ad numbers for a date range, grouped one way. Rates are worked out from the sums. Dates default to the latest 7 days in the sheet.', inputSchema: { type: 'object', properties: { from: { type: 'string', description: 'YYYY-MM-DD' }, to: { type: 'string', description: 'YYYY-MM-DD' }, city: { type: 'string', enum: ['Chennai', 'Bangalore'] }, by: { type: 'string', enum: ADBY }, contains: { type: 'string', description: 'Only campaigns, ad sets or ads whose name has this text' } } }, execute(input) { const x = adTable(d, input); used.push(x); return x; } }];
  const sys = `You are the Meta ads assistant for the marketing lead of Artium, a music academy with centres in Chennai (Alwarpet, Thoraipakkam) and Bangalore (Whitefield). Look up every figure with get_ads and never state a number you did not look up. You may work out simple sums and ratios from looked-up figures.
Ad data with impressions and clicks runs ${c.adsFull?.from} to ${c.adsFull?.to}; older days have spend and leads only. Leads are Meta form fills counted by Meta. Teacher hiring ads are left out and must never be discussed as marketing.
Today is ${WD[dow(t)]} ${t}. If no dates are named, use the latest 7 days in the sheet.${city ? ` She is looking at ${city}.` : ''}
The dashboard's own checks found this, for the latest 7 days against the 7 before:
${watchText(alerts) || 'Nothing flagged.'}
Answer in two to six short plain sentences, no markdown or headings, direct answer first, with the dates it covers. When she asks what is wrong or what to do, give specific, practical suggestions naming the ads or ad sets (pause, move budget, refresh the creative, widen the audience, fix the first 3 seconds). Say when the numbers are too small to judge. Numbers show what changed, not why; say so for "why" questions.`;
  const msgs = [{ role: 'user', content: sys + '\n\nReply "Ready".' }, { role: 'assistant', content: 'Ready' }, ...history.slice(0, 4).reverse().flatMap((h) => (h.a?.text ? [{ role: 'user', content: h.q }, { role: 'assistant', content: h.a.text }] : [])), { role: 'user', content: question }];
  const out = await ai(msgs, { tools, signal });
  return { text: out.text.trim(), tables: used.slice(-2) };
}

// Report generator: the AI looks through everything the dashboard holds and writes the report; every figure comes from a look-up.
const inP = (x, a, b) => x && x >= a && x <= b;
export function intelSummary(d, { from, to, by = 'cohort', centre, cohort } = {}) {
  const L = (d.intel || []).filter((x) => (!centre || x.centre === centre) && (!cohort || x.cohort === cohort));
  const called = L.filter((x) => x.from <= to && x.to >= from), groups = by === 'total' ? [['All', called]] : [...group(called, by === 'caller' ? (x) => x.bookedBy || x.caller : by)];
  const r1 = (n) => (n == null ? null : Math.round(n * 100) / 100), avg = (a, k) => { const v = a.map((x) => x[k]).filter((y) => y != null); return v.length ? r1(v.reduce((s, y) => s + y, 0) / v.length) : null; };
  const rows = groups.map(([name, x]) => { const bk = x.filter((y) => inP(y.booked, from, to)), due = L.filter((y) => (by === 'total' || y[by] === name) && inP(y.demo, from, to) && y.show && y.show !== 'Upcoming'), cameDue = due.filter((y) => y.show === 'On time' || y.show === 'Came later');
    const same = x.filter((y) => inP(y.from, from, to) && inP(y.booked, from, to) && inP(y.came, from, to)).length;
    return { name, leads_called: x.length, ever_picked_up: x.filter((y) => y.toConnect).length, avg_calls_to_first_pickup: avg(x, 'toConnect'), booked_in_dates: bk.length, avg_calls_to_book: avg(bk, 'toBook'), avg_conversations_to_book: avg(bk, 'talksToBook'), avg_calls_from_first_pickup_to_booking: avg(bk, 'afterPick'), avg_reschedules: avg(bk, 'resched'), demos_due: due.length, came_of_due: cameDue.length, came_after_no_show: due.filter((y) => y.show === 'Came later').length, no_show: due.filter((y) => y.show === 'No-show').length, called_booked_and_came_in_dates: same, said_not_interested: x.filter((y) => y.n?.ni).length, busy: x.filter((y) => y.n?.busy).length }; });
  return { from, to, by, rows };
}
export function futVisitSummary(d, { from, to, by = 'centre' } = {}) {
  const v = (d.futVisits || []).filter((x) => inP(x.date, from, to)), g = by === 'total' ? [['All', v]] : [...group(v, by)];
  return { from, to, by, rows: g.map(([name, x]) => ({ name, futwork_visits: x.length, found_in_visit_sheet: x.filter((y) => y.found).length, converted: x.filter((y) => y.sold).length, collections: x.reduce((s, y) => s + (y.amount || 0), 0), booked_in_these_dates: x.filter((y) => inP(y.booked, from, to)).length, booked_earlier: x.filter((y) => y.booked && y.booked < from).length })) };
}
export async function askReport(question, d, f, signal) {
  const ai = await aiReady();
  if (!ai) throw { code: 'not_granted' };
  const t = today(), used = [], c = d.cover, dsch = { from: { type: 'string', description: 'YYYY-MM-DD' }, to: { type: 'string', description: 'YYYY-MM-DD' } };
  const okD = (x) => (/^20\d\d-\d\d-\d\d$/.test(x || '') ? x : null), rng = (i) => ({ from: okD(i.from) || t.slice(0, 8) + '01', to: okD(i.to) || t });
  const tab = (title, head, rows) => used.push({ title, head, rows });
  const tools = [
    { name: 'get_numbers', description: 'Marketing numbers: spend, leads, CPL, visits, conversions, collections, costs, Meta ad metrics, Futwork bookings. Up to 7 metrics with one split. Dates in "dates". A dash means not covered.', inputSchema: { type: 'object', properties: { metrics: { type: 'array', items: { type: 'string', enum: Object.keys(METRICS) } }, by: { type: 'string', enum: Object.keys(SPLITS) }, centre: { type: 'string', enum: VIEWS }, compare: { type: 'boolean' }, dates: { type: 'object', properties: { preset: { type: 'string', enum: PRESETS.map((p) => p[0]).filter((p) => p !== 'custom') }, ...dsch, compare: { type: 'string', enum: ['prev', 'year', 'none'] } } } }, required: ['metrics', 'by'] }, execute(input) {
      const s = cleanSlide({ ...input, layout: 'table', title: (input.metrics || []).map((m) => METRICS[m]?.t).filter(Boolean).join(', ') + (input.by && input.by !== 'total' ? ' by ' + SPLITS[input.by].toLowerCase() : '') });
      if (!s) return { error: 'That metric cannot be split that way. Allowed: ' + (input.metrics || []).map((m) => `${m}: ${METRICS[m]?.by.join(', ')}`).join('; ') };
      const x = fill({ ...s, centre: s.centre || 'All centres' }, d, { ...f, preset: 'month', compare: input.compare ? 'prev' : 'none' }); used.push({ title: s.title + (x.sub ? ` (${x.sub})` : ''), head: x.head, rows: x.foot ? [...x.rows, x.foot] : x.rows });
      return { period: x.sub, columns: x.head, rows: x.rows, total: x.foot || null };
    } },
    { name: 'get_ads', description: 'Meta ads, ad by ad: spend, leads, CPL, impressions, link clicks, CTR, CPC, CPM, frequency, hook and hold rate. Group by campaign, adset, ad, placement, city or date.', inputSchema: { type: 'object', properties: { ...dsch, city: { type: 'string', enum: ['Chennai', 'Bangalore'] }, by: { type: 'string', enum: ['campaign', 'adset', 'ad', 'placement', 'city', 'date'] }, contains: { type: 'string' } } }, execute(i) { const x = adTable(d, i); tab(`Meta ads by ${x.by}, ${x.from} to ${x.to}`, ['Name', 'Spend', 'Leads', 'CPL', 'CTR %', 'CPM'], [...x.rows, x.total].map((y) => [y.name, y.spend, y.leads, y.cpl, y.ctr_pct, y.cpm])); return x; } },
    { name: 'get_futwork_calls', description: 'Futwork calling agency, from the call log: leads called, pick-up, calls to first pick-up, bookings, calls and conversations to book, reschedules, demos due, came, no-show, came after a no-show, not interested, busy, and the apple-to-apple count (called, booked and came all in the dates). Group by cohort, centre, caller or total.', inputSchema: { type: 'object', properties: { ...dsch, by: { type: 'string', enum: ['cohort', 'centre', 'caller', 'total'] }, centre: { type: 'string', enum: ['Alwarpet', 'Thoraipakkam', 'Bangalore', 'Others', 'No centre yet'] }, cohort: { type: 'string' } } }, execute(i) { const x = intelSummary(d, { ...i, ...rng(i) }); if (x.rows[0]) tab(`Futwork calls by ${x.by}, ${x.from} to ${x.to}`, Object.keys(x.rows[0]), x.rows.map((r) => Object.values(r))); return x; } },
    { name: 'get_futwork_visits', description: 'Visits that Futwork brought to the centres (the Futwork tab), matched to the visit sheets and Fresh Sales: visits, converted, collections, and whether they were booked in the dates or earlier. Group by centre, course, age or total.', inputSchema: { type: 'object', properties: { ...dsch, by: { type: 'string', enum: ['centre', 'course', 'age', 'total'] } } }, execute(i) { const x = futVisitSummary(d, { ...i, ...rng(i) }); if (x.rows[0]) tab(`Futwork visits by ${x.by}, ${x.from} to ${x.to}`, Object.keys(x.rows[0]), x.rows.map((r) => Object.values(r))); return x; } },
  ];
  const sys = `You write reports for the marketing lead of Artium, a music academy with centres at Alwarpet and Thoraipakkam (Chennai) and Bangalore. Use the tools to look through all the data that bears on her request, as many look-ups as you need, and never state a number you did not look up. You may work out sums, ratios and changes from looked-up figures.
Metrics for get_numbers and their splits:
${Object.entries(METRICS).map(([k, m]) => `${k} (${m.t}): ${m.by.join(', ')}`).join('\n')}
Data covers: leads ${c.leads?.from} to ${c.leads?.to}; Meta spend to ${c.meta?.to}; Google spend to ${c.google?.to}; visits to ${c.visits?.to}; conversions to ${c.sales?.to}; ad-level metrics from ${c.adsFull?.from}; Futwork call log ${c.intelDays?.from} to ${c.intelDays?.to}; Futwork visits ${c.futVisits?.from} to ${c.futVisits?.to}. Teacher hiring is kept out of marketing numbers.
Today is ${WD[dow(t)]} ${t}. If she names no dates, use this month so far. Compare with the period before only when she asks or when a change is the point of the report.
Write the report as plain text: a one-line title on the first line, then sections, each starting with a line "## Heading", with short paragraphs or lines starting "- ". Lead with the answer to what she asked, then the supporting numbers, then what stands out (say when a sample is too small to judge). Numbers show what happened, not why; don't invent causes. Don't add recommendations unless she asks for them. Under 450 words.`;
  const out = await ai([{ role: 'user', content: sys + '\n\nReply "Ready".' }, { role: 'assistant', content: 'Ready' }, { role: 'user', content: question }], { tools, signal });
  return { text: out.text.trim(), tables: used };
}
