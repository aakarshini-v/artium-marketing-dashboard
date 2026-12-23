import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Download, FileText, Printer, Sparkles, Trash2 } from 'lucide-react';
import { aiReady, askReport } from './ai.js';
import { smartReport } from './smart.js';
import { cleanSlide, fill } from './query.js';
import { Bars, Chart, Empty } from './ui.jsx';

// Report generator: you say what you need, it picks the numbers and lays them out as a report you can print, save as PDF or download.
const T = (layout, metrics, by = 'total', title, extra) => ({ layout, metrics, by, title, ...extra });
const TOPICS = [
  [/meta|facebook|instagram|\bads?\b|campaign|ctr|cpm|cpc|creative/, 'Meta ads report', [T('stats', ['meta_spend', 'meta_leads', 'meta_cpl', 'meta_ctr'], 'total', 'Key numbers'), T('chart', ['meta_cpl'], 'date', 'Meta cost per lead over time'), T('table', ['meta_spend', 'meta_leads', 'meta_cpl', 'meta_ctr', 'meta_cpm', 'meta_cpc'], 'campaign', 'By campaign'), T('table', ['meta_spend', 'meta_leads', 'meta_cpl', 'meta_ctr', 'meta_hook'], 'ad', 'By ad'), T('table', ['meta_spend', 'meta_leads', 'meta_cpl', 'meta_ctr'], 'placement', 'By placement')]],
  [/futwork|calling|booked|appointment|demo/, 'Futwork report', [T('stats', ['futwork_booked', 'futwork_visits', 'futwork_booking_rate', 'futwork_show_up'], 'total', 'Key numbers'), T('table', ['futwork_booked', 'futwork_visits', 'futwork_show_up'], 'centre', 'By centre'), T('table', ['futwork_booked', 'futwork_visits'], 'course', 'By course'), T('chart', ['appointments'], 'date', 'Appointments over time')]],
  [/conver|sales|admission|collection|revenue|fee|enrol/, 'Conversions report', [T('stats', ['conversions', 'collections', 'average_fee', 'cost_per_conversion'], 'total', 'Key numbers'), T('chart', ['conversions'], 'date', 'Conversions over time'), T('table', ['conversions', 'collections', 'average_fee'], 'centre', 'By centre'), T('table', ['conversions', 'collections'], 'course', 'By course'), T('table', ['conversions', 'collections'], 'age', 'By age group'), T('table', ['conversions', 'collections'], 'channel', 'By channel')]],
  [/visit|walk.?in|footfall/, 'Centre visits report', [T('stats', ['visits', 'paid_visits', 'organic_visits', 'cost_per_visit'], 'total', 'Key numbers'), T('chart', ['visits'], 'date', 'Visits over time'), T('table', ['visits', 'paid_visits', 'organic_visits'], 'centre', 'By centre'), T('table', ['visits'], 'source', 'By source'), T('table', ['visits'], 'course', 'By course'), T('table', ['visits'], 'age', 'By age group')]],
  [/lead|cpl|spend|budget|google/, 'Leads and spend report', [T('stats', ['spend', 'leads', 'cpl', 'all_leads'], 'total', 'Key numbers'), T('chart', ['leads'], 'date', 'Leads over time'), T('table', ['spend', 'leads', 'cpl'], 'city', 'By city'), T('table', ['all_leads'], 'channel', 'All leads by channel'), T('table', ['leads'], 'course', 'Leads by course')]],
];
const FULL = [/x/, 'Marketing report', [T('stats', ['spend', 'leads', 'visits', 'conversions'], 'total', 'Key numbers'), T('stats', ['collections', 'cpl', 'cost_per_visit', 'cost_per_conversion'], 'total', 'Money and costs'), T('table', ['spend', 'leads', 'cpl', 'visits', 'cost_per_visit', 'conversions', 'collections'], 'city', 'By city'), T('table', ['leads', 'visits', 'conversions', 'collections'], 'centre', 'By centre'), T('chart', ['visits'], 'date', 'Centre visits over time'), T('table', ['meta_spend', 'meta_leads', 'meta_cpl', 'meta_ctr'], 'campaign', 'Meta campaigns'), T('table', ['futwork_booked', 'futwork_visits', 'futwork_show_up'], 'centre', 'Futwork by centre'), T('table', ['conversions', 'collections'], 'course', 'Conversions by course')]];
const SPLIT_WORDS = [[/by course|course.?wise|per course/, 'course'], [/by centre|centre.?wise|by center|center.?wise|per centre/, 'centre'], [/by age|age.?wise|age group/, 'age'], [/by campaign|campaign.?wise/, 'campaign'], [/by ad\b|ad.?wise|each ad/, 'ad'], [/by (day|date|week)|daily|weekly|trend|over time/, 'date'], [/by channel|by source|source.?wise|channel.?wise/, 'channel'], [/by city|city.?wise/, 'city']];
const TEMPLATES = ['Monthly marketing report', 'Meta ads report', 'Centre visits report', 'Conversions report', 'Futwork report', 'Leads and spend report'];

export function planLocal(q) {
  const s = q.toLowerCase(), hits = TOPICS.filter(([re]) => re.test(s));
  if (!hits.length || (/overall|full|review|everything|marketing report|summary/.test(s) && hits.length !== 1)) hits.splice(0, hits.length, FULL);
  let slides = hits.flatMap(([, , x]) => x);
  const split = SPLIT_WORDS.find(([re]) => re.test(s))?.[1];
  if (split) { const ms = [...new Set(slides.filter((x) => x.layout !== 'stats').flatMap((x) => x.metrics))]; slides = [...slides.filter((x) => x.layout === 'stats'), split === 'date' ? T('chart', ms.slice(0, 1), 'date') : null, T('table', ms, split)].filter(Boolean); }
  const clean = slides.map(cleanSlide).filter(Boolean), seen = new Set();
  const centre = /bangalore|bengaluru|whitefield|borewell/.test(s) ? 'Bangalore' : /alwarpet/.test(s) ? 'Alwarpet' : /thorai|omr/.test(s) ? 'Thoraipakkam' : /chennai/.test(s) ? 'Chennai' : null;
  const preset = [[/yesterday/, 'yesterday'], [/today/, 'today'], [/last week/, 'lastweek'], [/this week/, 'week'], [/last month/, 'lastmonth'], [/this month/, 'month'], [/last quarter/, 'lastquarter'], [/this quarter/, 'quarter'], [/last year/, 'lastyear'], [/this year/, 'year']].find(([re]) => re.test(s))?.[1];
  return { centre, dates: preset || /compar|\bvs\b|versus|against/.test(s) ? { ...(preset ? { preset } : {}), ...(/compar|\bvs\b|versus|against/.test(s) ? { compare: 'prev' } : {}) } : null, title: (hits.length === 1 ? hits[0][1] : 'Marketing report') + (centre ? ` – ${centre}` : ''), slides: clean.filter((x) => { const k = x.layout + x.by + x.metrics.join(); if (seen.has(k)) return false; seen.add(k); return true; }) };
}
// Plain sentences from the numbers: the biggest changes against the period before.
function findings(parts) {
  const out = [];
  for (const p of parts) for (const st of p.stats || []) { const m = /^([▲▼])?\s*([\d.]+)%/.exec(st.was || ''); if (m && +m[2] >= 10) out.push([+m[2], `${st.label} ${m[1] === '▼' ? 'fell' : 'rose'} ${m[2]}% to ${st.v}${st.was.includes('from') ? ', from ' + st.was.split('from ')[1] : ''}.`]); }
  for (const p of parts) if (p.rows?.length > 1 && p.head?.length > 1 && /^(Course|Campaign|Ad|Ad set|Placement|Source|Channel)$/.test(p.head[0])) out.push([0, `${p.title}: ${p.rows[0][0]} is top on ${p.head[1].toLowerCase()} (${p.rows[0][1]}).`]);
  return out.sort((a, b) => b[0] - a[0]).slice(0, 6).map((x) => x[1]);
}
function AiBody({ text, tables }) {
  const blocks = []; let cur = null;
  for (const l of text.split('\n')) { const h = /^#{1,3}\s+(.*)/.exec(l); if (h) { cur = { h: h[1], lines: [] }; blocks.push(cur); } else if (l.trim()) { if (!cur) { cur = { h: '', lines: [] }; blocks.push(cur); } cur.lines.push(l.trim()); } }
  const md = (t) => t.split(/(\*\*[^*]+\*\*)/).map((x, i) => (/^\*\*/.test(x) ? <b key={i}>{x.slice(2, -2)}</b> : x));
  return <>{blocks.map((b, i) => <section className="rsec" key={i}>{b.h && <h3>{b.h}</h3>}{b.lines.some((l) => /^[-•*] /.test(l)) ? <ul>{b.lines.map((l, k) => <li key={k}>{md(l.replace(/^[-•*] /, ''))}</li>)}</ul> : b.lines.map((l, k) => <p key={k}>{md(l)}</p>)}</section>)}
    {tables?.length > 0 && <section className="rsec"><h3>Numbers used</h3>{tables.map((t, i) => <details key={i} open={i < 2}><summary>{t.title}</summary><div className="scroll"><table><thead><tr>{t.head.map((h, k) => <th key={k} className={k ? 'n' : ''}>{String(h).replace(/_/g, ' ')}</th>)}</tr></thead><tbody>{t.rows.map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j} className={j ? 'n' : 'wide'}>{c == null ? '–' : typeof c === 'number' && !Number.isInteger(c) ? c.toFixed(2) : String(c)}</td>)}</tr>)}</tbody></table></div></details>)}</section>}</>;
}
const csvOf = (title, parts) => [title, '', ...parts.flatMap((p) => [p.title, ...(p.stats ? p.stats.map((s) => [s.label, s.v, s.was || '']) : [p.head, ...(p.rows || []), ...(p.foot ? [p.foot] : [])]).map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')), ''])].join('\n');

export function ReportMaker({ data, f, centre }) {
  const [q, setQ] = useState(''), [busy, setBusy] = useState(false), [rep, setRep] = useState(() => { try { return JSON.parse(localStorage.getItem('artium-report') || 'null'); } catch { return null; } }), [note, setNote] = useState('');
  useEffect(() => { try { rep ? localStorage.setItem('artium-report', JSON.stringify(rep)) : localStorage.removeItem('artium-report'); } catch {} }, [rep]);
  const make = async (text) => {
    const x = text.trim(); if (!x || busy) return; setBusy(true); setNote(''); setQ('');
    if (await aiReady()) {
      try { const o = await askReport(x, data, f); const lines = o.text.split(/\n/); const title = lines[0].replace(/^#+\s*/, '').trim(); setRep({ ask: x, ai: true, title, text: lines.slice(1).join('\n').trim(), tables: o.tables }); setBusy(false); return; }
      catch (e) { setNote(e?.code === 'rate_limited' ? 'The AI has reached a usage limit, so this report was built from your words without it.' : 'The AI could not answer just now, so this report was built from your words without it.'); }
    } else setNote('');
    if (!TEMPLATES.includes(x)) { const o = smartReport(x, data, f); setRep({ ask: x, ai: true, local: true, title: o.title, text: o.text, tables: o.tables, sub: o.sub }); setBusy(false); return; }
    const plan = planLocal(x);
    setRep({ ask: x, title: plan.title, slides: plan.slides, dates: plan.dates || null, centre: plan.centre || null }); setBusy(false);
  };
  const ff = { ...f, ...(rep?.dates || {}), centre: rep?.centre || centre };
  const parts = rep && !rep.ai ? rep.slides.map((s) => { try { return fill({ ...s, centre: ff.centre }, data, ff); } catch { return null; } }) : [];
  const move = (i, d) => setRep((r) => { const s = [...r.slides], [x] = s.splice(i, 1); s.splice(i + d, 0, x); return { ...r, slides: s }; });
  const drop = (i) => setRep((r) => ({ ...r, slides: r.slides.filter((_, k) => k !== i) }));
  const save = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + (rep.ai ? [rep.title, '', rep.text, '', ...(rep.tables || []).flatMap((t) => [t.title, ...[t.head, ...t.rows].map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')), ''])].join('\n') : csvOf(rep.title, parts.filter(Boolean)))], { type: 'text/csv' })); a.download = `${rep.title.replace(/[^\w ]+/g, '').trim() || 'Report'}.csv`; a.click(); };
  const sub = parts.find((p) => p?.sub)?.sub || '', facts = findings(parts.filter(Boolean));
  return <>
    <section className="askbox noprint"><h1>What report do you need?</h1><p>Describe it in your own words. It uses the dates, centre and Compare setting above unless you name others.</p>
      <form onSubmit={(e) => { e.preventDefault(); make(q); }}><input aria-label="Describe the report" placeholder="e.g. Conversions by course for Bangalore this month" value={q} onChange={(e) => setQ(e.target.value)} /><button aria-label="Make report" disabled={busy}><Sparkles size={22} /></button></form>
      <div className="try">{TEMPLATES.map((s) => <button key={s} disabled={busy} onClick={() => make(s)}>{s}</button>)}</div></section>
    {busy && <p className="hint">Putting your report together…</p>}{note && <p className="note">{note}</p>}
    {!rep ? <Empty>Your report will appear here. Turn on Compare above to show the change against the period before.</Empty> : <article className="report">
      <div className="rbar noprint"><span className="hint">Asked for: “{rep.ask}”</span><div><button className="ghost" onClick={() => window.print()}><Printer size={17} /> Print or save as PDF</button><button className="ghost" onClick={save}><Download size={17} /> Download for Excel</button><button className="ghost" onClick={() => setRep(null)}><Trash2 size={17} /> Clear</button></div></div>
      <header className="rhead"><FileText size={22} aria-hidden="true" /><div><h2 contentEditable suppressContentEditableWarning onBlur={(e) => setRep((r) => ({ ...r, title: e.target.innerText.trim() || r.title }))}>{rep.title}</h2><p>Artium Academy{(rep.sub || sub) ? ' · ' + (rep.sub || sub) : ''}{rep.ai && !rep.local ? ' · written by AI from your data' : ''}</p></div></header>
      {rep.ai && <AiBody text={rep.text} tables={rep.tables} />}
      {facts.length > 0 && <section className="rsec"><h3>Key points</h3><ul>{facts.map((x, i) => <li key={i}>{x}</li>)}</ul></section>}
      {parts.map((p, i) => p && <section className="rsec" key={i}><div className="rsh"><h3>{p.title}</h3><span className="noprint"><button className="icon" aria-label="Move up" disabled={!i} onClick={() => move(i, -1)}><ArrowUp size={16} /></button><button className="icon" aria-label="Move down" disabled={i === parts.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button><button className="icon" aria-label="Remove section" onClick={() => drop(i)}><Trash2 size={16} /></button></span></div>
        {p.sub && p.kind !== 'stats' && <p className="hint">{p.sub}</p>}
        {p.stats && <div className="rstats">{p.stats.map((s) => <div key={s.label}><span>{s.label}</span><b>{s.v}</b>{s.was && <small>{s.was}</small>}</div>)}</div>}
        {p.chart && (p.chart.date ? <Chart name={p.chart.name} f={p.chart.f} kind={p.chart.line ? 'line' : 'bar'} data={p.chart.labels.map((l, k) => ({ label: l, v: p.chart.v[k], p: p.chart.p ? p.chart.p[k] : null }))} /> : <Bars rows={p.chart.labels.map((l, k) => ({ name: l, v: p.chart.v[k] || 0 }))} f={p.chart.f} />)}
        {p.head && <div className="scroll"><table><thead><tr>{p.head.map((h, k) => <th key={k} className={k ? 'n' : ''}>{h}</th>)}</tr></thead><tbody>{p.rows.map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j} className={j ? 'n' : 'wide'}>{c}</td>)}</tr>)}{p.foot && <tr className="tot">{p.foot.map((c, j) => <td key={j} className={j ? 'n' : ''}><b>{c}</b></td>)}</tr>}</tbody></table></div>}
        {p.more && <p className="hint">{p.more}</p>}</section>)}
    </article>}</>;
}
