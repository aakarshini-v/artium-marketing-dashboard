import { useEffect, useRef, useState } from 'react';
import { X, Search } from 'lucide-react';

export function Delta({ now, prev, good = 'up', vs }) {
  if (prev == null || now == null) return vs ? <span className="delta flat">No earlier figure</span> : null;
  const c = prev === 0 ? null : (now - prev) / prev;
  if (c == null) return <span className="delta flat">{now ? 'Up from 0' : 'No change'}</span>;
  const flat = Math.abs(c) < 0.005, up = c > 0;
  const cls = flat || good === 'none' ? 'flat' : up === (good === 'up') ? 'good' : 'bad';
  return <span className={'delta ' + cls}>{flat ? 'No change' : `${up ? '▲' : '▼'} ${Math.abs(c * 100).toFixed(Math.abs(c) < 0.1 ? 1 : 0)}%`}</span>;
}
export function Stat({ label, v, p, f, good, hero, note, on, onClick }) {
  const T = onClick ? 'button' : 'div';
  return <T className={'stat' + (hero ? ' hero' : '') + (on ? ' on' : '')} onClick={onClick} aria-pressed={onClick ? !!on : undefined}>
    <span className="lab">{label}</span><b>{f(v)}</b>
    {note ? <small>{note}</small> : p !== undefined && p !== null ? <small><Delta now={v} prev={p} good={good} /> <span className="was">{f(p)} before</span></small> : null}
  </T>;
}
export const Card = ({ title, sub, right, children, className = '' }) => <section className={'card ' + className}>
  {title && <header><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>{right}</header>}{children}</section>;
export const Seg = ({ value, set, opts, label }) => <div className="seg" role="group" aria-label={label}>{opts.map((o) => { const [k, n] = Array.isArray(o) ? o : [o, o]; return <button key={k} aria-pressed={value === k} onClick={() => set(k)}>{n}</button>; })}</div>;
export const Pill = ({ children }) => <span className={'pill p-' + String(children).toLowerCase().replace(/[^a-z]/g, '')}><i />{children}</span>;
export const SearchBox = ({ value, set, label }) => <label className="search"><Search size={18} /><input aria-label={label} placeholder={label} value={value} onChange={(e) => set(e.target.value)} /></label>;
export const Empty = ({ children }) => <p className="empty">{children}</p>;

const nice = (m) => { if (m <= 0) return 1; const e = 10 ** Math.floor(Math.log10(m)); return [1, 2, 5, 10].find((k) => k * e >= m) * e; };
export function Chart({ data, f, name, kind = 'bar', h = 220 }) {
  const whole = kind === 'bar';
  const box = useRef(), [w, setW] = useState(600), [i, setI] = useState(null);
  useEffect(() => { const ro = new ResizeObserver(([e]) => setW(e.contentRect.width)); ro.observe(box.current); return () => ro.disconnect(); }, []);
  const hasP = data.some((d) => d.p != null), vals = data.flatMap((d) => [d.v, d.p]).filter((x) => x != null);
  const raw = nice(Math.max(...vals, 0.0001) / 4), step = whole ? Math.max(1, raw) : raw, n = Math.max(1, Math.ceil(Math.max(...vals, 0) / step - 1e-9)), top = step * n, L = 68, B = 24, T = 10, W = Math.max(w, 260) - L - 8, H = h - B - T;
  const band = W / data.length, x = (k) => L + band * (k + 0.5), y = (v) => T + H - (v / top) * H;
  const line = (k) => { let s = '', pen = false; data.forEach((d, j) => { if (d[k] == null) { pen = false; return; } s += `${pen ? 'L' : 'M'}${x(j).toFixed(1)} ${y(d[k]).toFixed(1)}`; pen = true; }); return s; };
  const every = Math.max(1, Math.ceil(data.length / (W / 62))), bw = Math.min(24, band * 0.64);
  const move = (e) => { const r = box.current.getBoundingClientRect(); setI(Math.max(0, Math.min(data.length - 1, Math.floor((e.clientX - r.left - L) / band)))); };
  const cur = i != null ? data[i] : null;
  return <><div className="chart" ref={box} tabIndex={0} role="img" aria-label={`${name}. Use the arrow keys to read each point, or open the table below.`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setI(null)} onBlur={() => setI(null)}
    onKeyDown={(e) => { const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (s) { e.preventDefault(); setI((k) => Math.max(0, Math.min(data.length - 1, (k ?? -1) + s))); } }}>
    <svg width="100%" height={h} aria-hidden="true">
      {Array.from({ length: n + 1 }, (_, k) => k).map((k) => <g key={k}><line x1={L} x2={L + W} y1={y(k * step)} y2={y(k * step)} className={k ? 'grid' : 'base'} /><text x={L - 8} y={y(k * step) + 4} textAnchor="end">{f(k * step)}</text></g>)}
      {cur && kind === 'line' && <line x1={x(i)} x2={x(i)} y1={T} y2={T + H} className="cross" />}
      {kind === 'bar' && data.map((d, k) => d.v > 0 && <path key={k} className={'bar' + (i === k ? ' hot' : '')} d={(() => { const a = x(k) - bw / 2, b = y(d.v), r = Math.min(4, bw / 2, T + H - b); return `M${a} ${T + H}V${b + r}Q${a} ${b} ${a + r} ${b}H${a + bw - r}Q${a + bw} ${b} ${a + bw} ${b + r}V${T + H}Z`; })()} />)}
      {hasP && <path d={line('p')} className="prev" />}
      {kind === 'line' && <path d={line('v')} className="now" />}
      {kind === 'line' && data.length === 1 && data[0].v != null && <circle cx={x(0)} cy={y(data[0].v)} r="5" className="dot" />}
      {cur && cur.v != null && kind === 'line' && <circle cx={x(i)} cy={y(cur.v)} r="5" className="dot" />}
      {data.map((d, k) => k % every === 0 && <text key={k} x={x(k) > L + W - 26 ? L + W + 6 : x(k)} y={h - 5} textAnchor={x(k) > L + W - 26 ? 'end' : 'middle'}>{d.label}</text>)}
    </svg>
    {cur && <div className="tip" style={{ left: Math.max(84, Math.min(w - 84, x(i))) }}><span>{cur.label}</span><b><i className="k1" />{f(cur.v)}</b>{hasP && <em><i className="k2" />{f(cur.p)}{cur.pl ? ` on ${cur.pl}` : ''}</em>}</div>}
  </div>
  <div className="under">{hasP && <div className="legend"><span><i className={kind === 'bar' ? 'sq' : 'k1'} />This period</span><span><i className="k2" />Compared with</span></div>}
    <details><summary>See as table</summary><div className="scroll"><table><thead><tr><th>Date</th><th className="n">{name}</th>{hasP && <th className="n">Compared with</th>}</tr></thead><tbody>{data.map((d, k) => <tr key={k}><td>{d.label}</td><td className="n">{f(d.v)}</td>{hasP && <td className="n">{f(d.p)}</td>}</tr>)}</tbody></table></div></details></div></>;
}
export function Bars({ rows, f, total }) {
  const m = Math.max(...rows.map((r) => r.v), 1);
  if (!rows.length) return <Empty>Nothing in these dates.</Empty>;
  return <ul className="bars">{rows.map((r) => <li key={r.name}><span>{r.name}</span><b>{f(r.v)}{total ? <small>{Math.round((r.v / total) * 100)}%</small> : null}</b><div><i style={{ width: `${(r.v / m) * 100}%` }} /></div></li>)}</ul>;
}
export function Table({ cols, rows, empty = 'Nothing in these dates.', foot, start }) {
  const [s, setS] = useState(start || null), [n, setN] = useState(25);
  if (!rows.length) return <Empty>{empty}</Empty>;
  const r = s ? [...rows].sort((a, b) => { const x = a[s[0]], y = b[s[0]]; if (x == null) return 1; if (y == null) return -1; return (x > y ? 1 : x < y ? -1 : 0) * s[1]; }) : rows;
  return <><div className="scroll"><table><thead><tr>{cols.map((c) => <th key={c.k} className={c.f ? 'n' : ''} aria-sort={s?.[0] === c.k ? (s[1] > 0 ? 'ascending' : 'descending') : undefined}><button onClick={() => setS(s?.[0] === c.k ? [c.k, -s[1]] : [c.k, c.f ? -1 : 1])}>{c.t}{s?.[0] === c.k ? (s[1] > 0 ? ' ↑' : ' ↓') : ''}</button></th>)}</tr></thead>
    <tbody>{r.slice(0, n).map((x, i) => <tr key={x.id ?? i}>{cols.map((c) => <td key={c.k} className={c.f ? 'n' : c.wide ? 'wide' : ''}>{c.r ? c.r(x) : c.f ? c.f(x[c.k]) : x[c.k] || '–'}</td>)}</tr>)}</tbody>
    {foot && <tfoot><tr>{cols.map((c) => <td key={c.k} className={c.f ? 'n' : ''}>{c.f ? c.f(foot[c.k]) : foot[c.k]}</td>)}</tr></tfoot>}</table></div>
    {rows.length > n && <button className="more" onClick={() => setN(n + 50)}>Show more ({rows.length - n} left)</button>}</>;
}
export function Form({ title, fields, value, onSave, onClose, onDelete }) {
  const [v, setV] = useState(value), ref = useRef();
  useEffect(() => { ref.current.showModal(); }, []);
  return <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}><form onSubmit={(e) => { e.preventDefault(); onSave(v); ref.current.close(); }}>
    <header><h2>{title}</h2><button type="button" className="icon" aria-label="Close" onClick={() => ref.current.close()}><X size={20} /></button></header>
    <div className="fields">{fields.map((f) => <label key={f.k} className={f.wide ? 'wide' : ''}><span>{f.t}</span>
      {f.opts ? <select value={v[f.k] ?? ''} onChange={(e) => setV({ ...v, [f.k]: e.target.value })}>{f.opts.map((o) => { const [k, n] = Array.isArray(o) ? o : [o, o]; return <option key={k} value={k}>{n}</option>; })}</select>
        : f.long ? <textarea rows={3} value={v[f.k] ?? ''} onChange={(e) => setV({ ...v, [f.k]: e.target.value })} />
          : <input type={f.type || 'text'} required={f.req} value={v[f.k] ?? ''} placeholder={f.ph} onChange={(e) => setV({ ...v, [f.k]: e.target.value })} />}</label>)}</div>
    <footer>{onDelete && <button type="button" className="ghost danger" onClick={() => { onDelete(); ref.current.close(); }}>Delete</button>}<button type="submit" className="cta">Save</button></footer></form></dialog>;
}
