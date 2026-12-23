import { useEffect, useRef, useState } from 'react';
import { LayoutGrid, Table2, LineChart, BarChart3, PieChart, MapPin, Music, Users, Headset, IndianRupee, Gauge, CalendarDays, Megaphone, Sparkles, UserCheck, Repeat, PhoneCall, ChevronLeft } from 'lucide-react';

// Report tiles at the top of a page. Nothing opens until one is picked; then only that report shows.
const ICONS = [
  [/assistant|ask/i, Sparkles], [/caller|agent/i, Headset], [/call|outcome|pick/i, PhoneCall], [/centre|center|where/i, MapPin],
  [/course/i, Music], [/age|names|people|leads called/i, Users], [/spend|cost|cpl|budget|collection|₹/i, IndianRupee],
  [/day|month|trend|week|over time/i, CalendarDays], [/resched/i, Repeat], [/came|show|visit/i, UserCheck], [/\bads?\b|campaign|creative/i, Megaphone], [/headline|numbers/i, Gauge],
];
function iconFor(title, el) {
  for (const [re, I] of ICONS) if (re.test(title)) return I;
  if (el.querySelector('.pie')) return PieChart;
  if (el.querySelector('svg[class*=chart], .chart svg')) return LineChart;
  if (el.querySelector('table')) return Table2;
  if (el.querySelector('.sbars, .bars')) return BarChart3;
  return Gauge;
}
const kindOf = (els) => { const has = (q) => els.some((e) => e.querySelector(q)); return has('.stat') && !has('table') ? 'Numbers' : has('table') ? 'Table' : has('svg') ? 'Chart' : 'Report'; };

function scan(main) {
  const blocks = [], seen = new Set(), all = [...main.querySelectorAll('section.card, .sec, .stats')];
  for (const el of all) {
    if (seen.has(el) || el.closest('.picker')) continue;
    if (el.matches('section.card') && el.parentElement.closest('section.card')) continue;
    if (el.matches('.stats') && (el.closest('section.card') || el.closest('.picker'))) continue;
    let els = [el], title = '';
    if (el.matches('.sec')) { title = el.querySelector('h2')?.innerText?.trim() || ''; let n = el.nextElementSibling; while (n && n.matches('.stats, .seg, .bar:not(.filters), p.note2')) { els.push(n); n = n.nextElementSibling; } }
    else if (el.matches('.stats')) { const first = el.querySelector('.lab')?.innerText?.trim(); title = blocks.some((b) => b.title === 'Headline numbers') && first ? `Numbers: ${first}` : 'Headline numbers'; }
    else title = (el.querySelector(':scope > h2, :scope > header h2, :scope > div > h2')?.innerText || '').trim();
    els.forEach((e) => seen.add(e));
    if (!title) continue;
    title = title.replace(/\s+/g, ' ').slice(0, 70);
    let key = title, k = 2; while (blocks.some((b) => b.key === key)) key = `${title} (${k++})`;
    blocks.push({ key, title, els, kind: kindOf(els), Icon: iconFor(title, el) });
  }
  return blocks;
}

export function Picker({ page }) {
  const ref = useRef(), [blocks, setBlocks] = useState([]), [sel, setSel] = useState(null);
  useEffect(() => {
    const main = ref.current?.parentElement; if (!main) return;
    let t; const run = () => { clearTimeout(t); t = setTimeout(() => setBlocks(scan(main)), 60); };
    const mo = new MutationObserver(run); mo.observe(main, { childList: true, subtree: true }); run();
    return () => { mo.disconnect(); clearTimeout(t); };
  }, [page]);
  const on = blocks.length > 1;
  useEffect(() => {
    for (const b of blocks) for (const e of b.els) e.hidden = on && b.key !== sel && sel !== '*';
    ref.current?.parentElement.classList.toggle('only', on && !!sel && sel !== '*');
  }, [blocks, sel, on]);
  if (!on) return <div ref={ref} className="picker none" />;
  const pick = (k) => { setSel(k); requestAnimationFrame(() => ref.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })); };
  if (!sel) return <div ref={ref} className="picker"><p className="plab">{blocks.length} reports on this page. Pick one to open it.</p>
    <div className="ptiles">{blocks.map(({ key, title, kind, Icon }) => <button key={key} onClick={() => pick(key)}><span className="pic"><Icon size={22} /></span><b>{title}</b><small>{kind}</small></button>)}
      <button className="pall" onClick={() => pick('*')}><span className="pic"><LayoutGrid size={22} /></span><b>Open all reports</b><small>{blocks.length} reports</small></button></div></div>;
  return <div ref={ref} className="picker open"><button className="pback" onClick={() => setSel(null)}><ChevronLeft size={18} />All reports</button>
    <div className="pchips">{blocks.map(({ key, title, Icon }) => <button key={key} aria-pressed={sel === key} onClick={() => pick(key)}><Icon size={16} />{title}</button>)}</div></div>;
}
