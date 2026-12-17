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
export const aiReady = async () => { try { return window.claude?.use ? await window.claude.use('sample') : null; } catch { return null; } };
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
