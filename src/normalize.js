// Turns the raw Google Sheet tabs into the dashboard's rows. Used for both the live connection and the preview copy.
// Columns are found by their heading, so moving a column in a sheet does not break anything.
const key = (x) => String(x ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const p2 = (n) => String(n).padStart(2, '0');
export function iso(x) { // sheets hold dates as real dates, 14/10/2026 (day first) or "17 Oct 2026 at 02:00 PM"
  const s = String(x ?? '').trim(); let m;
  if ((m = s.match(/^(20\d\d)-(\d\d)-(\d\d)/))) return `${m[1]}-${m[2]}-${m[3]}`;
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(20\d\d)/))) return +m[2] <= 12 ? `${m[3]}-${p2(m[2])}-${p2(m[1])}` : null;
  if ((m = s.match(/^(\d{1,2}) ([A-Za-z]{3})\w* (20\d\d)/)) && MON[m[2].toLowerCase()]) return `${m[3]}-${p2(MON[m[2].toLowerCase()])}-${p2(m[1])}`;
  return null;
}
const num = (x) => { const n = typeof x === 'number' ? x : parseFloat(String(x ?? '').replace(/[₹, ]/g, '')); return Number.isFinite(n) ? n : 0; };
const phone = (x) => { const d = String(x ?? '').replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; };
function table(rows, dateCol, cols) {
  const at = (rows || []).slice(0, 6).findIndex((r) => r.some((c) => key(c) === key(dateCol)));
  if (at < 0) return { rows: [], missing: [dateCol] };
  const head = rows[at].map(key), ix = {}, missing = [];
  for (const [k, names] of Object.entries(cols)) { const i = [].concat(names).map((n) => head.indexOf(key(n))).find((j) => j >= 0); if (i == null) missing.push([].concat(names)[0]); ix[k] = i; }
  const di = head.indexOf(key(dateCol)), out = [];
  for (const r of rows.slice(at + 1)) { const date = iso(r[di]); if (!date) continue; const o = { date }; for (const k in ix) o[k] = ix[k] == null ? '' : r[ix[k]] ?? ''; out.push(o); }
  return { rows: out, missing };
}
const COURSE = [[/hindustani/, 'Hindustani Classical'], [/carnatic/, 'Carnatic Classical'], [/western/, 'Western Vocals'], [/tamil/, 'Tamil Film Music'], [/hindi\b|hindi_|bollywood/, 'Hindi Film Music'], [/telugu/, 'Telugu Film Music'], [/kannada/, 'Kannada Film Music'], [/guitar/, 'Guitar'], [/keyboard|piano/, 'Keyboard']];
export function course(x) { const s = key(x); if (!s) return 'Not filled'; const m = COURSE.filter(([r]) => r.test(s)); return m.length > 1 ? 'Several courses' : m[0]?.[1] || 'Other'; }
const age = (x) => ({ '7 to 12': '6 to 12', '23 to 30': '22 to 30', '14 to 21': '13 to 21', '1 to 5': '0 to 5' })[key(x)] || String(x || '').trim() || 'Not filled';
const leadCentre = (x) => (/borewell|whitefield|bangalore/i.test(x) ? 'Bangalore' : /omr|thorai/i.test(x) ? 'Thoraipakkam' : /chennai|alwarpet/i.test(x) ? 'Alwarpet' : 'Not filled');
const cityOf = (c) => (c === 'Bangalore' ? 'Bangalore' : c === 'Not filled' ? '' : 'Chennai');
function leadChannel(x) { const s = key(x); if (!s) return 'Not tagged'; if (/^(meta|fb-post-new|ig|fb|instagram|facebook)$/.test(s)) return 'Meta'; if (/^(google|gmb|youtube)$/.test(s)) return 'Google'; if (/justdial|just dial/.test(s)) return 'Justdial'; if (/walk/.test(s)) return 'Walk-in'; if (/webflow|bookfreetrial/.test(s)) return 'Website'; return 'Other'; }
const visitChannel = (x) => (/meta|insta|facebook/i.test(x) ? 'Meta' : /google|youtube/i.test(x) ? 'Google' : 'Other');
const src = (x) => { const s = String(x || '').trim(); return !s || /^\d/.test(s) ? 'Not filled' : s === 'webflow' ? 'Website' : s; };
const cityFromName = (s) => (/bangalore|whitefield|bengaluru/i.test(s) ? 'Bangalore' : 'Chennai');

// Big tables travel as column lists with repeated words stored once; unpackRows turns them back into objects.
export function packRows(rows) { const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))], words = [], at = new Map(); const w = (v) => { if (!at.has(v)) { at.set(v, words.length); words.push(v); } return at.get(v); }; return { packed: 1, keys, words, rows: rows.map((r) => keys.map((k) => (typeof r[k] === 'string' ? w(r[k]) : r[k] && typeof r[k] === 'object' ? r[k] : r[k] == null ? null : typeof r[k] === 'number' ? -1 - r[k] : r[k]))) }; }
export function unpackRows(p) { if (!p || !p.packed) return p; return p.rows.map((r) => { const o = {}; p.keys.forEach((k, i) => { const v = r[i]; o[k] = v == null ? null : typeof v === 'object' ? v : v < 0 ? -1 - v : p.words[v]; }); return o; }); }
export function normalize(raw, { names = false, today, pack = false } = {}) {
  const ids = new Map(), pid = (x) => { const p = phone(x); if (!p) return null; if (!ids.has(p)) ids.set(p, ids.size + 1); return ids.get(p); };
  const d = { leads: [], meta: [], google: [], ads: [], visits: [], sales: [], appts: [], calls: [], futVisits: [], problems: [] };
  const get = (k, dateCol, cols) => { const t = table(raw[k], dateCol, cols); if (t.missing.length) d.problems.push(`${k}: ${t.missing.join(', ')}`); return t.rows; };
  for (const x of get('leads', 'Date Fxed', { p: 'Phone', c: 'Course', s: 'UTM Source', o: 'Offline Center: Offline Center Name' })) { const centre = leadCentre(x.o); d.leads.push({ date: x.date, pid: pid(x.p), centre, city: cityOf(centre), channel: leadChannel(x.s), course: course(x.c) }); }
  for (const x of get('meta', 'Day', { n: 'Campaign Name', a: 'Amount Spent', l: 'Leads', c: 'Centre' })) if (!/hiring/i.test(x.n)) d.meta.push({ date: x.date, campaign: x.n, city: /bang/i.test(x.c) ? 'Bangalore' : x.c ? 'Chennai' : cityFromName(x.n), spend: num(x.a), leads: num(x.l) });
  for (const x of get('google', 'Day', { n: 'Campaign Name', a: 'Cost (Spend)', c: 'Centre' })) d.google.push({ date: x.date, campaign: x.n, city: /bang/i.test(x.c) ? 'Bangalore' : x.c ? 'Chennai' : cityFromName(x.n), spend: num(x.a) });
  // Ad by ad. The "Meta Ads" tab has the full daily breakup; the older "Meta Offline" sheet fills the days before it starts.
  // Teacher hiring ads are kept apart in d.hiring and never counted with marketing.
  const ad = (x, extra) => { const hiring = /hiring/i.test(x.n + ' ' + x.s); return { date: x.date, campaign: x.n, adset: x.s, ad: x.ad, city: cityFromName(hiring ? x.s : x.n + ' ' + x.s), hiring, spend: num(x.a), ...extra }; };
  const full = raw.adsDaily ? get('adsDaily', 'Day', { n: 'Campaign name', s: 'Ad set name', ad: 'Ad name', pl: 'Placement', st: 'Delivery status', im: 'Impressions', re: 'Reach', lc: 'Link clicks', ctr: 'CTR (all)', a: 'Amount spent (INR)', rt: 'Result type', l: 'Results', v: 'Video plays at 75%', hk: 'Hook Rate', hd: 'Hold Rate (Impressions)' }).filter((x) => x.n) : [];
  const start = full.reduce((m, x) => (x.date < m ? x.date : m), '9999');
  for (const x of full) { const im = num(x.im); d.ads.push(ad(x, { full: true, placement: String(x.pl || '').trim() || 'Not given', status: key(x.st), leads: /lead/i.test(x.rt) ? num(x.l) : 0, impr: im, reach: num(x.re), clicks: num(x.lc), allClicks: (num(x.ctr) * im) / 100, video: num(x.v), hookN: num(x.hk) * im, holdN: num(x.hd) * im })); }
  for (const x of get('ads', 'Day', { n: 'Campaign Name', s: 'Ad Set Name', ad: 'Ad Name', a: 'Amount Spent', l: 'Results' })) if (x.date < start) d.ads.push(ad(x, { leads: num(x.l) }));
  d.hiring = d.ads.filter((x) => x.hiring); d.ads = d.ads.filter((x) => !x.hiring);
  const C = ['Alwarpet', 'Thoraipakkam', 'Bangalore'];
  for (const centre of C) {
    const city = cityOf(centre);
    for (const x of get('visits' + centre, 'Date of Visit', { n: "Visitor's Name", p: 'Mobile Number', a: 'Age-group', c: 'Course', l: 'Lead Source', t: 'Visit Type', s: 'Discovery Source', dm: 'Demo Taken' })) {
      const l = key(x.l), v = { date: x.date, pid: pid(x.p), centre, city, course: course(x.c), age: age(x.a), source: src(x.s), channel: visitChannel(x.s), kind: l === 'paid' ? 'Paid' : l ? 'Organic' : 'Not filled', type: String(x.t || '').trim() || 'Not filled', demo: x.dm ? /^yes/i.test(x.dm) : null };
      if (names) v.name = String(x.n || '').trim(); d.visits.push(v);
    }
    for (const x of get('sales' + centre, 'Date of Admission', { p: 'Mobile Number', c: 'Course Name', a: 'Age-Group', r: 'Total Receipts', t: 'Type of Sale' })) d.sales.push({ date: x.date, pid: pid(x.p), centre, city, course: course(x.c), age: age(x.a), amount: num(x.r), type: x.t || 'Not filled' });
    for (const x of get('appt' + centre, 'entrydate', { n: 'lead_name', p: 'Mobile', w: 'Demo Visit Date and Time', e: 'Demo Date' })) { const a = { date: x.date, pid: pid(x.p), centre, city, demo: iso(x.w) || iso(x.e), time: String(x.w).match(/\d{1,2}:\d\d ?[AP]M/i)?.[0] || '' }; if (names) a.name = String(x.n || '').trim(); d.appts.push(a); }
  }
  // Futwork call log: one row per call. Only the number of calls, reschedules and the demo date are used.
  for (const x of raw.calls ? get('calls', 'entrydate', { p: 'Mobile', n: 'lead_name', o: 'outcome', c: 'Center Name', w: 'Demo Visit Date and Time', e: 'Demo Date' }) : []) {
    const p = pid(x.p); if (!p) continue;
    const o = { date: x.date, pid: p, at: leadCentre(x.c), outcome: String(x.o || '').trim() || 'Not filled', demo: iso(x.w) || iso(x.e) || '' }; if (names) o.name = String(x.n || '').trim(); d.calls.push(o);
  }
  { const m = new Map(); for (const x of [...d.calls].sort((a, b) => (a.date < b.date ? -1 : 1))) if (x.at !== 'Not filled') m.set(x.pid, x.at); for (const x of d.calls) { x.centre = m.get(x.pid) || 'Not known'; x.city = cityOf(m.get(x.pid) || 'Not filled'); delete x.at; } }
  // Follow one person across the sheets by phone number.
  const by = (rows) => { const m = new Map(); for (const r of rows) if (r.pid) (m.get(r.pid) || m.set(r.pid, []).get(r.pid)).push(r); for (const a of m.values()) a.sort((x, y) => (x.date < y.date ? -1 : 1)); return m; };
  const V = by(d.visits), L = by(d.leads), A = by(d.appts);
  for (const a of A.values()) a.forEach((x, i) => {
    const next = a[i + 1]?.date, came = (V.get(x.pid) || []).find((v) => v.date >= x.date && (!next || v.date < next || next === x.date));
    x.course = came?.course || L.get(x.pid)?.at(-1)?.course || 'Not filled';
    x.status = came ? 'Visited' : next ? 'Rescheduled' : x.demo && x.demo >= today ? 'Upcoming' : 'Did not come';
  });
  for (const x of d.appts) if (!x.status) { x.course = 'Not filled'; x.status = x.demo >= today ? 'Upcoming' : 'Did not come'; }
  // Futwork visits listed in the Offline Daily Tracker, matched by phone to the centre visit and Fresh Sales sheets.
  const S = by(d.sales);
  // Futwork intel: the full Futwork call log (one row per call), summed up lead by lead on the server so the browser gets little data.
  if (raw.intel) {
    const t = table(raw.intel, 'entrydate', { p: 'Mobile', o: 'outcome', co: ['Updated Cohort', 'cohort'], c: 'Center Name', w: 'Demo Visit Date and Time', e: 'Demo Date', cl: 'Caller Name', ds: 'Demo Status' });
    const need = t.missing.filter((m) => ['Mobile', 'outcome', 'entrydate'].includes(m)); if (need.length) d.problems.push('intel: ' + need.join(', '));
    const NC = /^(not connected|voicemail)$/i, BK = /^demo visit (booked|rescheduled)$/i, OUT = { 'Not Connected': 'nc', Voicemail: 'vm', 'Busy or Improper Response': 'busy', 'Not Interested': 'ni', 'Schedule Call Back': 'cb', 'Demo Visit Booked': 'bk', 'Demo Visit Rescheduled': 'rs', 'Visit Already Scheduled or Done': 'vd' };
    const days = new Map(), G = new Map(), ds = t.rows.map((x) => x.date).sort(), mid = Date.parse(ds[Math.floor(ds.length / 2)] || '2026-01-01');
    const fix = (dt) => { if (Math.abs(Date.parse(dt) - mid) < 50 * 864e5) return dt; const [y, m, dd] = dt.split('-'), sw = `${y}-${dd}-${m}`; return +dd <= 12 && Math.abs(Date.parse(sw) - mid) < 50 * 864e5 ? sw : dt; };
    for (const x of t.rows) x.date = fix(x.date);
    for (const x of t.rows) { const p = pid(x.p); if (!p) continue; (G.get(p) || G.set(p, []).get(p)).push(x); }
    d.intel = []; var IP = new Map(); const FV = new Map(); if (raw.futVisits) for (const x of table(raw.futVisits, 'Date', { p: 'Contact' }).rows) { const q = pid(x.p); if (q) (FV.get(q) || FV.set(q, []).get(q)).push(x.date); }
    for (const [p, r0] of G) {
      const r = r0.map((x, i) => [x, i]).sort((a, b) => (a[0].date < b[0].date ? -1 : a[0].date > b[0].date ? 1 : a[1] - b[1])).map((a) => a[0]);
      const o = r.map((x) => String(x.o || '').trim()), ci = o.findIndex((x) => x && !NC.test(x)), bi = o.findIndex((x) => BK.test(x));
      const at = r.find((x) => /alwarpet|thorai|others/i.test(x.c))?.c, cohort = ((c) => (c ? c.replace(/\s+/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()) : 'Not given'))([...r].reverse().find((x) => x.co)?.co?.trim()), lc = (L.get(p) || []).at(-1);
      const blr = /bangl|bangal/i.test(cohort) || lc?.city === 'Bangalore', centre = at && /alwarpet/i.test(at) ? 'Alwarpet' : at && /thorai/i.test(at) ? 'Thoraipakkam' : blr ? 'Bangalore' : at ? 'Others' : 'No centre yet';
      const booked = bi >= 0 ? r[bi].date : '', demos = r.filter((x, i) => BK.test(o[i])).map((x) => iso(x.e) || iso(x.w)).filter(Boolean).sort(), first = demos[0] || '', lastDemo = demos.at(-1) || '';
      const fvd = (FV.get(p) || []).filter((y) => y >= booked).sort()[0], vv = booked ? (V.get(p) || []).find((y) => y.date >= booked) : null, v = vv || fvd ? { date: [vv?.date, fvd].filter(Boolean).sort()[0] } : null, done = r.some((x) => /completed/i.test(x.ds));
      const sale = booked ? (S.get(p) || []).find((y) => y.date >= booked) : null;
      const came = v?.date || '', show = !booked ? '' : came ? (first && came > new Date(Date.parse(first) + 864e5).toISOString().slice(0, 10) ? 'Came later' : 'On time') : done ? 'On time' : lastDemo && lastDemo >= today ? 'Upcoming' : 'No-show';
      const cnt = {}; for (const x of o) { const k = OUT[x] || 'other'; cnt[k] = (cnt[k] || 0) + 1; }
      const callers = {}; for (const x of r) if (x.cl) { const n = x.cl.trim().replace(/\s+/g, ' '); callers[n] = (callers[n] || 0) + 1; }
      const caller = Object.entries(callers).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Not given';
      IP.set(p, { cohort, show, booked, from: r[0].date }); d.intel.push({ centre, cohort, caller, from: r[0].date, to: r.at(-1).date, calls: r.length, conn: o.filter((x) => x && !NC.test(x)).length, toConnect: ci >= 0 ? ci + 1 : null, booked, toBook: bi >= 0 ? bi + 1 : null, sold: sale ? 1 : 0, amt: sale ? sale.amount || 0 : 0, bookedBy: bi >= 0 ? String(r[bi].cl || '').trim().replace(/\s+/g, ' ') || 'Not given' : null, talksToBook: bi >= 0 ? o.slice(0, bi + 1).filter((x) => x && !NC.test(x)).length : null, afterPick: bi >= 0 && ci >= 0 && bi >= ci ? bi - ci + 1 : null, resched: cnt.rs || 0, demo: first, lastDemo, came, show, last: o.at(-1) || 'Not given', n: cnt });
      for (let i = 0; i < r.length; i++) { const k = r[i].date + '|' + centre + '|' + cohort + '|' + (o[i] || 'Not given') + '|' + (String(r[i].cl || '').trim().replace(/\s+/g, ' ') || 'Not given'); days.set(k, (days.get(k) || 0) + 1); }
    }
    d.intelDays = [...days].map(([k, n]) => { const [date, centre, cohort, outcome, caller] = k.split('|'); return { date, centre, cohort, outcome, caller, n }; });
  }
  for (const x of raw.futVisits ? get('futVisits', 'Date', { p: 'Contact', n: 'Name', c: 'Centre' }) : []) {
    const p = pid(x.p), centre = leadCentre(x.c) === 'Not filled' ? 'Not known' : leadCentre(x.c), near = (a) => Math.abs(Date.parse(a) - Date.parse(x.date)) / 864e5;
    const vs = (p && V.get(p)) || [], v = vs.filter((y) => near(y.date) <= 7).sort((a, b) => (a.centre === centre) - (b.centre === centre) || near(b.date) - near(a.date)).at(-1);
    const sale = p ? (S.get(p) || []).find((y) => y.date >= (v && v.date < x.date ? v.date : x.date)) : null, lead = p ? (L.get(p) || []).filter((y) => y.course !== 'Not filled').at(-1) : null;
    const o = { date: x.date, pid: p, centre, city: cityOf(centre), found: !!v, seen: v?.date || '', course: v?.course && v.course !== 'Not filled' ? v.course : lead?.course || sale?.course || 'Not filled', age: v?.age || 'Not filled', source: v?.source || 'Not filled', kind: v?.kind || 'Not filled', demo: v ? v.demo : null, sold: !!sale, soldOn: sale?.date || '', amount: sale?.amount || 0, soldCourse: sale?.course || '' };
    const il = p && typeof IP !== 'undefined' ? IP.get(p) : null; if (il) { o.cohort = il.cohort; o.booked = il.booked || ''; o.calledFrom = il.from; } o.called = !!il;
    if (names) o.name = String(x.n || '').trim(); d.futVisits.push(o);
  }
  for (const s of d.sales) { // which channel brought the student: their visit first, then their lead
    const v = (V.get(s.pid) || []).filter((x) => x.date <= s.date).at(-1), l = (L.get(s.pid) || []).filter((x) => x.date <= s.date).at(-1);
    s.channel = v && v.channel !== 'Other' ? v.channel : l && (l.channel === 'Meta' || l.channel === 'Google') ? l.channel : v || l ? 'Other' : 'Not matched';
  }
  d.cover = {};
  for (const k of ['leads', 'meta', 'google', 'ads', 'hiring', 'visits', 'sales', 'appts', 'calls', 'futVisits', 'intelDays']) { const x = (d[k] || []).map((r) => r.date).sort(); d.cover[k] = x.length ? { from: x[0], to: x.at(-1), rows: x.length } : null; }
  { const x = d.ads.filter((r) => r.full).map((r) => r.date).sort(); d.cover.adsFull = x.length ? { from: x[0], to: x.at(-1), rows: x.length } : null; }
  // The sheets go back before 2025 and only rows from 2025 are sent, so January 2025 is complete.
  for (const k of ['visits', 'sales']) if (d.cover[k] && d.cover[k].from.startsWith('2025-01')) d.cover[k].from = '2025-01-01';
  d.byCentre = {};
  for (const k of ['visits', 'sales', 'appts']) for (const c of C) d.byCentre[k + c] = d[k].filter((r) => r.centre === c).reduce((m, r) => (r.date > m ? r.date : m), '');
  d.visits.sort((a, b) => (a.date < b.date ? 1 : -1));
  if (pack) { if (d.intel) d.intel = packRows(d.intel); if (d.intelDays) d.intelDays = packRows(d.intelDays); }
  return d;
}
