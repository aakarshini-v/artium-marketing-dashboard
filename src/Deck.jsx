import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Pencil, Sparkles, Trash2 } from 'lucide-react';
import logo from './assets/logo.png';
import { Card, Form } from './ui.jsx';
import { aiReady, planDeck } from './ai.js';
import { METRICS, SPLITS, cleanSlide, fill } from './query.js';
import { makePptx, saveFile } from './pptx.js';

const T = (title, by, metrics, o) => ({ layout: 'table', title, by, metrics, ...o }), C = (title, by, m) => ({ layout: 'chart', title, by, metrics: [m] }), cover = (title) => ({ layout: 'cover', title });
export const READY = {
  'Marketing review': [cover('Marketing update'), T('Spend, leads and cost per lead', 'city', ['spend', 'leads', 'cpl'], { compare: false }), T('Meta and Google', 'channel', ['spend', 'leads', 'cpl'], { compare: false }), T('Centre visits by source', 'source', ['visits'], { across: 'centre' }), T('Leads by course', 'course', ['leads'], { across: 'centre' }), T('Centre visits, paid and organic', 'centre', ['paid_visits', 'organic_visits', 'untagged_visits', 'visits'], { compare: false }), T('Centre visits, this period and before', 'centre', ['visits'], { compare: true }), T('Futwork visits by course', 'course', ['futwork_visits']), T('Centre visits by course', 'course', ['visits'], { across: 'centre' }), T('Centre visits by age group', 'age', ['visits'], { across: 'centre' }), T('Spend to centre visits', 'city', ['spend', 'leads', 'cpl', 'visits', 'cost_per_visit'], { compare: false })],
  'Conversions': [cover('Conversions update'), T('Visits to conversions', 'centre', ['visits', 'conversions', 'collections', 'average_fee'], { compare: false }), T('Conversions by centre', 'centre', ['conversions', 'collections']), T('Conversions by course', 'course', ['conversions'], { across: 'centre' }), T('Collections by course', 'course', ['collections'], { across: 'centre' }), T('Cost per conversion', 'city', ['spend', 'conversions', 'cost_per_conversion', 'collections'], { compare: false })],
  'Meta ads': [cover('Meta ads update'), T('Meta ads overview', 'total', ['meta_spend', 'meta_leads', 'meta_cpl']), C('Cost per lead over time', 'date', 'meta_cpl'), T('Campaigns', 'campaign', ['meta_spend', 'meta_leads', 'meta_cpl'], { compare: false }), T('Ad sets', 'adset', ['meta_spend', 'meta_leads', 'meta_cpl'], { compare: false }), T('Ads', 'ad', ['meta_spend', 'meta_leads', 'meta_cpl'], { compare: false })],
  'Futwork': [cover('Futwork update'), T('Futwork overview', 'total', ['futwork_booked', 'futwork_booking_rate', 'futwork_visits', 'futwork_show_up']), T('By centre', 'centre', ['futwork_booked', 'futwork_booking_rate', 'futwork_visits', 'futwork_show_up'], { compare: false }), C('Bookings over time', 'date', 'futwork_booked')],
};
const IDEAS = ['Last week’s marketing review for Chennai, only tables', 'Compare Alwarpet and Thoraipakkam visits this month, by course and source', 'Meta ads performance last month compared with the month before'];
const ERR = { not_granted: 'The AI needs your permission to run here. Try again and allow it, or start from a ready-made deck.', rate_limited: 'The AI is busy or your usage limit is reached. Wait a little, or start from a ready-made deck.' };

function Plot({ c }) {
  const max = Math.max(...c.v, ...(c.p || []), 0.0001);
  if (!c.date) return <div className="dbars">{c.labels.map((l, i) => <div key={l}><span>{l}</span><i><u style={{ width: `${((c.v[i] || 0) / max) * 100}%` }} /></i><b>{c.f(c.v[i])}</b></div>)}</div>;
  const n = c.labels.length, x = (i) => ((i + 0.5) / n) * 100, y = (v) => 100 - (v / max) * 96, path = (a) => { let s = '', on = false; a.forEach((v, i) => { if (v == null) { on = false; return; } s += `${on ? 'L' : 'M'}${x(i)} ${y(v)}`; on = true; }); return s; }, ev = Math.ceil(n / 8);
  return <div className="dplot"><div className="dy"><span>{c.f(max)}</span><span>{c.f(0)}</span></div><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{c.line ? <><path className="b" d={path(c.p || [])} /><path className="a" d={path(c.v)} /></> : <>{c.v.map((v, i) => <rect key={i} className="r" x={x(i) - 30 / n} width={60 / n} y={y(v)} height={100 - y(v)} />)}<path className="b" d={path(c.p || [])} /></>}</svg><div className="dx">{c.labels.map((l, i) => <span key={i}>{i % ev ? '' : l}</span>)}</div>{c.p && <div className="dl"><span><i />{c.now}</span><span><i className="o" />{c.was}</span></div>}</div>;
}
function Slide({ s, n }) {
  if (s.kind === 'cover') return <div className="slide cov"><div><img src={logo} alt="" /><h3>{s.title}</h3><p>{s.sub}</p></div></div>;
  const rows = (s.rows?.length || 0) + (s.foot ? 2 : 1);
  return <div className="slide"><div><header><h3>{s.title}</h3><img src={logo} alt="" /></header>{s.sub && <p>{s.sub}</p>}
    <div className="sb">{s.stats && <div className="dst">{s.stats.map((k) => <div key={k.label}><span>{k.label}</span><b>{k.v}</b><small>{k.was}</small></div>)}</div>}
      {s.head && <table className={rows > 11 || s.head.length > 6 ? 'xs' : rows > 8 ? 'sm' : rows < 8 && s.head.length < 6 && !s.notes.length ? 'lg' : ''}><thead><tr>{s.head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead><tbody>{s.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>{s.foot && <tfoot><tr>{s.foot.map((c, i) => <td key={i}>{c}</td>)}</tr></tfoot>}</table>}
      {s.chart && <Plot c={s.chart} />}{s.notes.length > 0 && <ul className={s.kind === 'text' ? 'big' : ''}>{s.notes.map((x, i) => <li key={i}>{x}</li>)}</ul>}</div>
    <footer><span>{s.more}</span><span>{n}</span></footer></div></div>;
}
export function DeckMaker({ data, f, setF, deck, setDeck }) {
  const [q, setQ] = useState(''), [busy, setBusy] = useState(''), [msg, setMsg] = useState(null), [edit, setEdit] = useState(null), [ai, setAi] = useState(true), stop = useRef();
  useEffect(() => { let on = true; aiReady().then((a) => on && setAi(!!a)); return () => { on = false; stop.current?.abort(); }; }, []);
  const slides = useMemo(() => deck.map((s) => fill(s, data, f)), [deck, data, f]);
  const id = () => Math.random().toString(36).slice(2), put = (a) => setDeck(a.map((s) => ({ ...s, id: s.id || id() })));
  const move = (i, d) => { const a = [...deck];[a[i], a[i + d]] = [a[i + d], a[i]]; setDeck(a); };
  async function ask(text) {
    if (!text.trim() || busy) return;
    setBusy('plan'); setMsg(null); stop.current = new AbortController();
    try {
      const r = await planDeck(text.trim(), deck, stop.current.signal);
      if (!r.slides.length) setMsg({ bad: 1, t: r.message || 'I could not turn that into slides. Try naming the numbers you want to show.' });
      else { if (r.dates || r.centre) setF({ ...f, ...(r.dates || {}), centre: r.centre || f.centre }); put(r.slides); setQ(''); setMsg({ t: (r.message || 'Your slides are ready.') + (r.dropped ? ` I left out ${r.dropped === 1 ? 'one slide' : r.dropped + ' slides'} the dashboard has no numbers for.` : '') }); }
    } catch (e) { if (e?.name !== 'AbortError' && e?.code !== 'aborted') setMsg({ bad: 1, t: ERR[e?.code] || 'The slides could not be made this time. Your request is still here, so you can try again.' }); }
    setBusy('');
  }
  async function save() {
    setBusy('save'); setMsg(null);
    try { const name = (slides[0]?.title || 'Artium deck').replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'Artium deck'; await saveFile(name + '.pptx', await makePptx(name, slides, false)); } catch (e) { setMsg({ bad: 1, t: e?.code === 'no_download' ? 'Downloads are not available in this view. Open the page in its own tab and try again.' : 'The PowerPoint was not saved. Press Download again to retry.' }); }
    setBusy('');
  }
  const saveEdit = (v) => { const s = cleanSlide({ ...v, metrics: v.metric ? [v.metric, ...(v.metrics || []).slice(1)] : v.metrics, notes: (v.words || '').split('\n') }); if (!s) { setMsg({ bad: 1, t: 'That number cannot be shown that way. Try a different split.' }); return; } if (v.id) setDeck(deck.map((x) => (x.id === v.id ? { ...s, id: v.id } : x))); else put([...deck, s]); };
  return <div className="deck"><div className="dpanel"><Card title={deck.length ? 'Ask for a change' : 'What should the deck show?'} sub={deck.length ? null : 'Say it in your own words. The numbers come from the dashboard.'}>
      <form onSubmit={(e) => { e.preventDefault(); ask(q); }}><textarea id="deck-request" rows={4} aria-label="Describe the deck" value={q} onChange={(e) => setQ(e.target.value)} placeholder={deck.length ? 'Add a slide on Google leads, remove slide 3, change it to last week…' : 'For example: last week’s leads, cost per lead and visits for each city'} />
        <button className="cta" disabled={!!busy || !ai}><Sparkles size={18} />{busy === 'plan' ? 'Planning slides…' : deck.length ? 'Update deck' : 'Make deck'}</button></form>
      {!ai && <p className="hint">The AI is not available in this view. Ready-made decks still work.</p>}
      <div aria-live="polite">{msg && <p className={'dmsg' + (msg.bad ? ' bad' : '')}>{msg.t}</p>}</div>
      {!deck.length && ai && <div className="ideas">{IDEAS.map((x) => <button key={x} onClick={() => setQ(x)}>{x}</button>)}</div>}</Card>
    <Card title="Ready-made decks"><div className="ideas">{Object.keys(READY).map((k) => <button key={k} onClick={() => { put(READY[k].filter((s) => s.compare !== true || f.compare !== 'none').map(cleanSlide)); setMsg(null); }}>{k}</button>)}</div></Card></div>
    <div className="dmain">{deck.length ? <><div className="bar"><h2>{deck.length} {deck.length === 1 ? 'slide' : 'slides'}</h2><button className="ghost" onClick={() => setEdit({ layout: 'table', by: 'city', metric: 'leads', title: '', words: '' })}>Add slide</button><button className="ghost" onClick={() => { setDeck([]); setMsg(null); }}>Start over</button><button className="cta" onClick={save} disabled={!!busy}><Download size={18} />{busy === 'save' ? 'Making PowerPoint…' : 'Download PowerPoint'}</button></div>
      <ol className={busy === 'plan' ? 'wait' : ''}>{slides.map((s, i) => <li key={deck[i].id}><Slide s={s} n={i + 1} /><div className="dtools"><span>Slide {i + 1}</span><button className="icon" aria-label={`Move slide ${i + 1} up`} disabled={!i} onClick={() => move(i, -1)}><ArrowUp size={18} /></button><button className="icon" aria-label={`Move slide ${i + 1} down`} disabled={i === deck.length - 1} onClick={() => move(i, 1)}><ArrowDown size={18} /></button><button className="icon" aria-label={`Edit slide ${i + 1}`} onClick={() => setEdit({ ...deck[i], metric: deck[i].metrics?.[0], words: deck[i].notes.join('\n') })}><Pencil size={17} /></button><button className="icon" aria-label={`Delete slide ${i + 1}`} onClick={() => setDeck(deck.filter((_, k) => k !== i))}><Trash2 size={17} /></button></div></li>)}</ol></>
      : <div className="dempty"><img src={logo} alt="" /><h2>{busy === 'plan' ? 'Planning your slides…' : 'Your slides will appear here'}</h2><p>Check them, change them, then download the PowerPoint.</p></div>}</div>
    {edit && <Form title={edit.id ? 'Edit slide' : 'Add slide'} value={edit} onClose={() => setEdit(null)} onSave={saveEdit} fields={[{ k: 'title', t: 'Title', wide: 1 }, ...(edit.metric && !edit.id ? [{ k: 'layout', t: 'Show as', opts: [['table', 'Table'], ['chart', 'Chart'], ['stats', 'Big number']] }, { k: 'metric', t: 'Number', opts: Object.entries(METRICS).map(([k, m]) => [k, m.t]) }, { k: 'by', t: 'Split by', opts: Object.entries(SPLITS), wide: 1 }] : []), { k: 'words', t: 'Your commentary, one point per line', long: 1, wide: 1 }]} />}
  </div>;
}
