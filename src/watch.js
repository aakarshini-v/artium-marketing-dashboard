// Watch list for Meta ads: plain rules that flag what is going wrong (and what is going well).
// It looks at the latest 7 days in the "Meta Ads" tab against the 7 days before. Works without any AI.
import { add, short } from './dates.js';
import { ads, div, fmt, group } from './metrics.js';

const pc = (a, b) => (a == null || b == null || !b ? null : (a - b) / b);
const P = (x) => `${Math.round(Math.abs(x) * 100)}%`;

export function watch(d, city, today) {
  const out = [], last = d.cover.adsFull?.to || d.cover.ads?.to;
  if (!last) return out;
  const rows = d.ads.filter((x) => x.full && (!city || x.city === city)), wk = (a, b) => rows.filter((x) => x.date >= a && x.date <= b);
  const now = wk(add(last, -6), last), before = wk(add(last, -13), add(last, -7)), win = `${short(add(last, -6))} to ${short(last)}`;
  const say = (level, title, detail, tip, about = '') => out.push({ level, title, detail, tip, about });
  if (today && last < add(today, -3)) say('warn', 'The Meta Ads tab is behind', `Its latest day is ${short(last)}.`, 'Paste the newest export into the Meta Ads tab so these checks stay current.');
  if (!now.length) return out.map((x, i) => ({ ...x, id: i, win: `the week to ${short(last)}` }));

  for (const c of city ? [city] : ['Chennai', 'Bangalore']) {
    const a = ads(now.filter((x) => x.city === c)), b = ads(before.filter((x) => x.city === c));
    if (!a.spend) continue;
    const cpl = pc(a.cpl, b.cpl), cpm = pc(a.cpm, b.cpm), ctr = pc(a.ctr, b.ctr);
    if (cpl != null && cpl > 0.25 && a.leads >= 5 && b.leads >= 5) say(cpl > 0.5 ? 'bad' : 'warn', `${c}: cost per lead is up ${P(cpl)}`, `${fmt.inr(a.cpl)} in ${win}, against ${fmt.inr(b.cpl)} the week before.`, 'Check which ads below got costlier, and move budget to the ones that are doing well.', c);
    if (cpl != null && cpl < -0.2 && a.leads >= 5 && b.leads >= 5) say('good', `${c}: cost per lead is down ${P(cpl)}`, `${fmt.inr(a.cpl)} in ${win}, against ${fmt.inr(b.cpl)} the week before.`, 'Whatever changed is working. Note it in Change history.', c);
    if (cpm != null && cpm > 0.3 && b.impr > 5000) say('warn', `${c}: reaching people costs ${P(cpm)} more`, `CPM is ${fmt.inr(a.cpm)}, against ${fmt.inr(b.cpm)} the week before.`, 'Often a sign of a small audience or a busy season. Try widening the area or the age range.', c);
    if (ctr != null && ctr < -0.3 && b.impr > 5000) say('warn', `${c}: fewer people are clicking`, `CTR fell to ${fmt.pct(a.ctr)} from ${fmt.pct(b.ctr)}.`, 'The creatives may be tiring. Add a fresh video or change the first frame.', c);
    // Days in a row with spend and no lead, counted back from the latest full day.
    const days = [...group(rows.filter((x) => x.city === c), 'date')].sort((x, y) => (x[0] < y[0] ? 1 : -1)); let dry = 0;
    for (const [, r] of days) { const s = r.reduce((t, x) => t + x.spend, 0), l = r.reduce((t, x) => t + x.leads, 0); if (s > 500 && !l) dry++; else break; }
    if (dry >= 2) say('bad', `${c}: no leads for ${dry} days in a row`, `Ads kept spending up to ${short(last)} with no form fills.`, 'Check that the lead form works and the ads are approved, then look at the ads with spend and no leads.', c);
  }

  // Ad by ad.
  const acctAll = (c) => ads(now.filter((x) => x.city === c)), acct = (c) => acctAll(c).cpl;
  const byAd = [...group(now, (x) => [x.city, x.adset, x.ad].join('\u0001'))].map(([k, r]) => { const [c, set, name] = k.split('\u0001'); return { c, set, name, ...ads(r), was: ads(before.filter((x) => x.city === c && x.adset === set && x.ad === name)) }; });
  for (const x of byAd) {
    const base = acct(x.c), where = `${x.c}, ${x.set}`;
    if (!x.leads && x.spend >= Math.max(1500, 1.5 * (base || 0))) say('bad', `Spending with no leads: ${x.name}`, `${fmt.inr(x.spend)} in ${win}, no leads. ${where}.`, base ? `That is more than ${fmt.inr(base)}, what a lead usually costs in ${x.c}. Pause it or swap the creative.` : 'Pause it or swap the creative.', x.name);
    else if (x.leads && base && x.cpl > 1.6 * base && x.spend >= 1500) say('warn', `Costly leads: ${x.name}`, `${fmt.inr(x.cpl)} a lead from ${x.leads} ${x.leads === 1 ? 'lead' : 'leads'}, against ${fmt.inr(base)} for ${x.c}. ${where}.`, 'Lower its budget or test a new hook.', x.name);
    else if (x.leads >= 3 && base && x.cpl < 0.7 * base) say('good', `Doing well: ${x.name}`, `${fmt.inr(x.cpl)} a lead from ${x.leads} leads, against ${fmt.inr(base)} for ${x.c}. ${where}.`, 'Give it more budget, or make more ads like it.', x.name);
    const drop = pc(x.ctr, x.was.ctr);
    if (drop != null && drop < -0.35 && x.impr >= 2000 && x.was.impr >= 2000) say('warn', `Clicks falling: ${x.name}`, `CTR ${fmt.pct(x.ctr)}, down from ${fmt.pct(x.was.ctr)} the week before. ${where}.`, 'People have seen it a lot. Refresh it with a new opening.', x.name);
    const avgHook = acctAll(x.c).hook || 0.15;
    if (x.video > 0 && x.hook != null && x.hook < Math.min(0.12, 0.75 * avgHook) && x.impr >= 3000 && !(x.leads && base && x.cpl <= base)) say('warn', `Weak first 3 seconds: ${x.name}`, `Only ${fmt.pct(x.hook)} watch past 3 seconds, against ${fmt.pct(avgHook)} for ${x.c}. ${where}.`, 'Open with the student playing or a face to camera, and put the course name on screen at once.', x.name);
  }
  for (const [k, r] of group(now, (x) => x.city + '\u0001' + x.adset)) {
    const a = ads(r), f = a.freq, [c, set] = k.split('\u0001');
    if (f != null && f > 1.8 && a.impr >= 3000) say('warn', `Same people seeing it often: ${set}`, `Each person sees these ads about ${f.toFixed(1)} times a day. ${c}.`, 'The audience may be too small. Widen it or add new creatives.', set);
  }
  const rank = { bad: 0, warn: 1, good: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]).map((x, i) => ({ ...x, id: i, win }));
}
export const watchText = (list) => list.map((x) => `[${x.level === 'bad' ? 'Problem' : x.level === 'warn' ? 'Watch' : 'Going well'}] ${x.title}. ${x.detail} Suggestion: ${x.tip}`).join('\n');
