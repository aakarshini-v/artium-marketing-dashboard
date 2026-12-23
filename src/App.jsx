import { useEffect, useMemo, useRef, useState } from 'react';
import { FileSpreadsheet, FileText, UsersRound, Sparkles, Filter, MapPin, CalendarCheck, PhoneCall, Headset, Megaphone, Film, History, Images, LayoutGrid, CalendarDays, ListChecks, Database, Menu, GitCompareArrows, Network, UserPlus, ChevronDown, Check, X } from 'lucide-react';
import logo from './assets/logo.png';
import { KINDS, loadData, openStore } from './store.js';
import { PRESETS, resolve, span, monthStart, today, short } from './dates.js';
import { VIEWS } from './metrics.js';
import * as P from './pages.jsx';
import { ReportMaker } from './Report.jsx';
import { savePageSheets } from './ui.jsx';
import { Picker } from './Picker.jsx';

const NAV = [
  ['', [['ask', 'Ask AI', Sparkles, P.Ask], ['reports', 'Report generator', FileText, ReportMaker, 1]]],
  ['Performance', [['funnel', 'Full funnel', Filter, P.Funnel, 1], ['visits', 'Centre visits', MapPin, P.Visits, 1], ['appointments', 'Appointments', CalendarCheck, P.Appointments, 1], ['futwork', 'Futwork visits', PhoneCall, P.FutworkNames, 1], ['futwork-intel', 'Futwork intel', Headset, P.FutworkIntel, 1], ['agents', 'Agent performance', UsersRound, P.AgentPerf, 1], ['meta-ads', 'Meta ads', Megaphone, P.MetaAds, 1], ['campaigns', 'Campaigns', Network, P.Campaigns, 1], ['teacher-hiring', 'Teacher hiring', UserPlus, P.Hiring, 1]]],
  ['Content', [['content-bank', 'Content bank', Film, P.ContentBank, 1], ['change-history', 'Change history', History, P.Changes, 1], ['creative-bank', 'Creative bank', Images, P.CreativeBank], ['social-planner', 'Social planner', LayoutGrid, P.Planner]]],
  ['My day', [['my-calendar', 'Calendar', CalendarDays, P.Calendar], ['to-do', 'To-do list', ListChecks, P.Todo]]],
  ['Setup', [['data-sources', 'Data sources', Database, P.Sources]]],
];
const ALL = NAV.flatMap((g) => g[1]), TABS = ['ask', 'funnel', 'meta-ads', 'to-do'];
const hash = () => ALL.find((p) => p[0] === location.hash.slice(1))?.[0] || 'ask';

function DateFilter({ f, set, r, solo }) {
  const [open, setOpen] = useState(false), ref = useRef();
  useEffect(() => { const c = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current?.contains(e.target)) setOpen(false); }; addEventListener('pointerdown', c); addEventListener('keydown', c); return () => { removeEventListener('pointerdown', c); removeEventListener('keydown', c); }; }, []);
  const dates = (k) => <div className="dates">{['from', 'to'].map((x) => <label key={x}><span>{x === 'from' ? 'From' : 'To'}</span><input type="date" id={k + x} max={k === 'custom' ? today() : undefined} value={f[k][x]} onChange={(e) => e.target.value && set({ ...f, [k]: { ...f[k], [x]: e.target.value } })} /></label>)}</div>;
  return <div className="datef" ref={ref}>
    <button className="datebtn" aria-expanded={open} onClick={() => setOpen(!open)}><CalendarDays size={18} /><span><b>{PRESETS.find((p) => p[0] === f.preset)[1]}</b><small>{span(r.now)}{r.prev && !solo ? ` vs ${span(r.prev)}` : ''}</small></span><ChevronDown size={18} /></button>
    {open && <div className="pop" role="dialog" aria-label="Choose dates"><div><h3>Dates</h3><div className="pre">{PRESETS.map(([k, n]) => <button key={k} aria-pressed={f.preset === k} onClick={() => { set({ ...f, preset: k }); if (k !== 'custom' && innerWidth > 700) setOpen(false); }}>{n}{f.preset === k && <Check size={16} />}</button>)}</div>{f.preset === 'custom' && dates('custom')}</div>
      <div>{!solo && f.compare !== 'none' && <><h3>Compare with</h3><div className="pre">{[['prev', 'Period before'], ['year', 'Same dates last year'], ['custom', 'Custom dates']].map(([k, n]) => <button key={k} aria-pressed={f.compare === k} onClick={() => set({ ...f, compare: k })}>{n}{f.compare === k && <Check size={16} />}</button>)}</div>{f.compare === 'custom' && dates('cmp')}</>}<button className="cta done" onClick={() => setOpen(false)}>Done</button></div></div>}
  </div>;
}

const clock = (x) => new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(x));
function Login() {
  const [v, setV] = useState(''), [bad, setBad] = useState('');
  const go = async (e) => { e.preventDefault(); const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ passcode: v }) }).catch(() => null); if (r?.ok) location.reload(); else setBad(r?.status === 401 ? 'That passcode is not right.' : 'Could not sign in. Try again.'); };
  return <form className="login" onSubmit={go}><label htmlFor="passcode">Enter your passcode</label><input id="passcode" type="password" autoComplete="current-password" value={v} onChange={(e) => setV(e.target.value)} /><button className="cta">Open dashboard</button>{bad && <span>{bad}</span>}</form>;
}

// Comparisons stay off until this is pressed. The dates button then offers what to compare with.
export const CompareBtn = ({ f, set }) => <button className="cmp" aria-pressed={f.compare !== 'none'} onClick={() => set({ ...f, compare: f.compare === 'none' ? 'prev' : 'none' })}><GitCompareArrows size={18} />Compare{f.compare !== 'none' && <X size={16} aria-label="Turn off" />}</button>;

export default function App({ saved }) {
  const [page, setPage] = useState(hash), [more, setMore] = useState(false);
  const t = today(), [data, setData] = useState(null), [fail, setFail] = useState(null), [keep, setKeep] = useState(''), [log, setLog] = useState([]), api = useRef();
  const [db, setDb] = useState(() => Object.fromEntries(KINDS.map((k) => [k, []])));
  const [f, setF] = useState(() => saved.f || { preset: 'month', compare: 'none', custom: { from: monthStart(t), to: t }, cmp: { from: monthStart(t), to: t }, centre: 'All centres' });
  const [deck, setDeck] = useState(() => saved.deck || []);
  const r = useMemo(() => resolve(f, t), [f, t]);
  const state = useRef(); state.current = { f, deck };
  useEffect(() => { window.claude?.hot?.snapshot?.(() => state.current); const h = () => { setPage(hash()); setMore(false); scrollTo(0, 0); }; addEventListener('hashchange', h); return () => removeEventListener('hashchange', h); }, []);
  useEffect(() => {
    let on = true, timer, last = 0, busy = false;
    // Live site: refresh every two minutes while the dashboard is on screen, and at once when you come back to it.
    const load = async () => {
      clearTimeout(timer); if (busy) return; busy = true; let again = false;
      try { const d = await loadData(); if (on) { setData(d); setFail(null); last = Date.now(); again = !!d.live; } } catch (e) { if (on) { setFail(e.status || 1); again = e.status !== 401; } }
      busy = false; if (on && again && !document.hidden) timer = setTimeout(load, 120000);
    };
    const seen = () => { if (document.hidden) clearTimeout(timer); else if (last && import.meta.env.MODE !== 'preview') { clearTimeout(timer); if (Date.now() - last > 60000) load(); else timer = setTimeout(load, 120000); } };
    document.addEventListener('visibilitychange', seen);
    load(); openStore((k, rows) => on && setDb((d) => ({ ...d, [k]: rows })), (x) => on && setKeep(x)).then((x) => { if (on) api.current = x; else x?.close(); });
    return () => { on = false; document.removeEventListener('visibilitychange', seen); clearTimeout(timer); api.current?.close(); };
  }, []);
  const [, title, , Page, scoped] = ALL.find((p) => p[0] === page);
  const put = (k, fn) => setDb((d) => ({ ...d, [k]: fn(d[k]) })), bad = () => setKeep('error');
  const store = (k) => ({ rows: db[k],
    save: (v) => { const x = Object.fromEntries(Object.entries({ ...v, id: v.id || crypto.randomUUID() }).filter(([, y]) => y !== undefined)); put(k, (a) => (a.some((y) => y.id === x.id) ? a.map((y) => (y.id === x.id ? x : y)) : [...a, x])); api.current?.save(k, x).then(() => setKeep('ok'), bad); },
    remove: (id) => { put(k, (a) => a.filter((x) => x.id !== id)); api.current?.remove(k, id).catch(bad); } });
  const menu = <nav aria-label="Pages">{NAV.map(([g, items]) => <div key={g}>{g && <h3>{g}</h3>}{items.map(([k, n, I]) => <a key={k} href={'#' + k} aria-current={page === k ? 'page' : undefined}><I size={20} strokeWidth={1.8} />{n}</a>)}</div>)}</nav>;
  const REPORT_PAGES = ['funnel', 'visits', 'appointments', 'futwork', 'futwork-intel', 'agents', 'meta-ads', 'teacher-hiring'];
  const brand = <a className="brand" href="#ask"><img src={logo} alt="" width="36" height="44" /><span>artium<br />academy</span></a>;
  return <div className="app"><aside>{brand}{menu}</aside>
    <div className="mhead">{brand}<span>{title}</span></div>
    <main key={page} className={'pg-' + page}>
      {data && <div className={'sample' + (data.live ? ' live' : '')}>{data.live ? `Live from your Google Sheets, updated at ${clock(data.asOf)}` : `Your real numbers, copied from your sheets on ${short(data.asOf.slice(0, 10))} at ${clock(data.asOf)}. They do not update by themselves yet.`}</div>}
      {fail && data && <p className="note">The sheets could not be reached just now. These are the last numbers, and the page keeps trying.</p>}
      {data && ['error', 'off'].includes(keep) && <p className="note">{keep === 'off' ? 'Saving is not available in this view, so anything you add will be lost when you close the page.' : 'Your last change was not saved. Check your connection and save it again.'}</p>}
      {page !== 'ask' && <div className="top"><h1>{title}</h1><button className="pagesheets" title="Download every table on this page as an Excel file, one sheet per table" aria-label="Download this page as Excel sheets" onClick={() => { if (!savePageSheets(title, scoped ? `${short(r.now.from)} to ${short(r.now.to)}` : '')) alert('This page has no tables to download.'); }}><FileSpreadsheet size={18} /><span>Sheets</span></button>{scoped && <div className="filters"><DateFilter f={f} set={setF} r={r} solo={['change-history', 'campaigns', 'content-bank'].includes(page)} />{!['change-history', 'campaigns', 'content-bank'].includes(page) && <CompareBtn f={f} set={setF} />}{!['change-history', 'futwork-intel', 'agents'].includes(page) && <label className="sel"><span className="sr">Centre</span><select id="centre" value={f.centre} onChange={(e) => setF({ ...f, centre: e.target.value })}>{VIEWS.map((v) => <option key={v}>{v}</option>)}</select></label>}</div>}</div>}
      {data && REPORT_PAGES.includes(page) && <Picker key={page} page={page} />}
      {!data ? <p className="empty">{fail === 401 ? <Login /> : fail ? 'The numbers could not be loaded. The page keeps trying.' : 'Loading your numbers…'}</p> : <Page compare={<CompareBtn f={f} set={setF} />} data={data} r={r} centre={f.centre} store={store} db={db} t={t} f={f} setF={setF} deck={deck} setDeck={setDeck} log={log} setLog={setLog} />}
    </main>
    <div className="tabs" role="navigation" aria-label="Main pages">{TABS.map((k) => { const [, n, I] = ALL.find((p) => p[0] === k); return <a key={k} href={'#' + k} aria-current={page === k ? 'page' : undefined}><I size={22} strokeWidth={1.8} />{n.replace('Full funnel', 'Funnel').replace(' list', '')}</a>; })}<button onClick={() => setMore(true)} aria-current={!TABS.includes(page) ? 'page' : undefined}><Menu size={22} strokeWidth={1.8} />More</button></div>
    {more && <div className="sheet" onClick={(e) => e.target === e.currentTarget && setMore(false)}><div><button className="icon" aria-label="Close menu" onClick={() => setMore(false)}><X size={22} /></button>{menu}</div></div>}
  </div>;
}
