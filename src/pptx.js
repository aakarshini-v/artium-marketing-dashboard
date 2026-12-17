import logo from './assets/logo.png';
const INK = '01073C', MUT = '5A587A', HEAD = '2E14A8', LINE = 'DDD8EE', TOT = 'EEEAFB', BG = 'FBFAFE', BLUE = '4101F7', PREV = 'A39DBD', font = 'Onest';
const asData = async (u) => (u.startsWith('data:') ? u : new Promise(async (ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(await (await fetch(u)).blob()); }));
const FMT = (c) => { const s = c.f(0.5); return s.includes('%') ? '0%' : s.includes('₹') ? '"₹"#,##0' : '#,##0'; };
export async function makePptx(title, slides, sample) {
  const P = (await import('pptxgenjs')).default, p = new P(), img = await asData(logo);
  p.layout = 'LAYOUT_WIDE'; p.title = title; p.company = 'Artium Academy'; p.theme = { headFontFace: font, bodyFontFace: font };
  slides.forEach((s, i) => {
    const x = p.addSlide(), t = (text, o) => x.addText(text, { fontFace: font, color: INK, margin: 0, valign: 'top', ...o });
    if (s.kind === 'cover') {
      x.background = { color: '2A009E' }; x.addImage({ data: img, x: 0.8, y: 0.7, w: 0.74, h: 0.91 });
      t(s.title, { x: 0.8, y: 2.6, w: 11.2, h: 1.8, fontSize: 48, bold: true, color: 'FFFFFF', valign: 'bottom', fit: 'shrink' }); t(s.sub, { x: 0.8, y: 4.6, w: 11, h: 0.5, fontSize: 22, color: 'F1B6FA' });
      if (sample) t('Sample numbers', { x: 0.8, y: 6.7, w: 6, h: 0.35, fontSize: 14, color: 'FDD485' });
      return;
    }
    x.background = { color: BG };
    t(s.title, { x: 0.6, y: 0.45, w: 11.2, h: 0.65, fontSize: 30, bold: true, fit: 'shrink', valign: 'middle' }); if (s.sub) t(s.sub, { x: 0.6, y: 1.12, w: 11.2, h: 0.35, fontSize: 16, color: MUT });
    x.addImage({ data: img, x: 12.2, y: 0.42, w: 0.5, h: 0.615 });
    const notes = s.kind !== 'text' && s.notes.length ? s.notes : null, W = notes ? 8.5 : 12.13, top = 1.75;
    if (s.stats) { const n = s.stats.length, w = (W - 0.25 * (n - 1)) / n; s.stats.forEach((k, j) => { const l = 0.6 + j * (w + 0.25); x.addShape('roundRect', { x: l, y: 2.3, w, h: 2.6, rectRadius: 0.15, fill: { color: 'FFFFFF' }, line: { color: LINE, width: 1 } }); t(k.label, { x: l + 0.25, y: 2.5, w: w - 0.5, h: 0.7, fontSize: 16, color: MUT }); t(k.v, { x: l + 0.25, y: 3.2, w: w - 0.5, h: 0.8, fontSize: 36, bold: true, fit: 'shrink', valign: 'middle' }); t(k.was, { x: l + 0.25, y: 4.1, w: w - 0.5, h: 0.6, fontSize: 14, color: MUT }); }); }
    if (s.head) {
      const n = s.head.length, rows = s.rows.length + 1 + (s.foot ? 1 : 0), long = Math.max(...s.rows.map((r) => r[0].length)) > 24, fs = Math.min(rows > 11 ? 14 : rows > 8 ? 16 : rows > 6 ? 18 : 22, n > 6 || notes ? 14 : n > 5 ? 16 : n > 4 ? 18 : 22), h = Math.min(0.8, 4.9 / rows), first = Math.max(W * (long ? 0.38 : n > 5 ? 0.2 : 0.28), W / n);
      const c = (v, j, o) => ({ text: String(v), options: { align: j ? 'right' : 'left', valign: 'middle', fontFace: font, fontSize: fs, color: INK, ...o } });
      x.addTable([s.head.map((v, j) => c(v, j, { bold: true, color: 'FFFFFF', fill: { color: HEAD } })), ...s.rows.map((r) => r.map((v, j) => c(v, j, { fill: { color: 'FFFFFF' } }))), ...(s.foot ? [s.foot.map((v, j) => c(v, j, { bold: true, fill: { color: TOT } }))] : [])], { x: 0.6, y: top, w: W, colW: [first, ...Array(n - 1).fill((W - first) / (n - 1))], rowH: h, border: { type: 'solid', pt: 0.75, color: LINE }, margin: [0.03, 0.12, 0.03, 0.12] });
    }
    if (s.chart) {
      const c = s.chart, bar = !c.date, val = (a) => a.map((v) => (v == null ? (c.line ? null : 0) : Math.round(v * 1e4) / 1e4)), d = [{ name: c.now, labels: c.labels, values: val(c.v) }]; if (c.p) d.push({ name: c.was, labels: c.labels, values: val(c.p) });
      x.addChart(c.date && c.line ? p.ChartType.line : p.ChartType.bar, d, { x: 0.5, y: top, w: W + 0.1, h: 4.9, barDir: bar ? 'bar' : 'col', barGapWidthPct: 60, chartColors: c.p ? [BLUE, PREV] : [BLUE], lineSize: 2.5, lineDataSymbol: 'none', showLegend: !!c.p, legendPos: 'b', legendFontFace: font, legendFontSize: 14, legendColor: MUT, catAxisLabelFontFace: font, valAxisLabelFontFace: font, catAxisLabelFontSize: 13, valAxisLabelFontSize: 13, catAxisLabelColor: INK, valAxisLabelColor: MUT, valAxisMinVal: 0, valAxisLabelFormatCode: FMT(c), dataLabelFormatCode: c.f(0.0123).includes('%') ? '0.0%' : FMT(c), showValue: bar, dataLabelFontFace: font, dataLabelFontSize: 13, dataLabelColor: INK, valAxisHidden: bar, catAxisOrientation: bar ? 'maxMin' : 'minMax', valGridLine: bar ? { style: 'none' } : { color: LINE, size: 0.75 }, catGridLine: { style: 'none' } });
    }
    const list = (a, o) => x.addText(a.map((b, j) => ({ text: b, options: { bullet: true, breakLine: j < a.length - 1 } })), { fontFace: font, color: INK, valign: 'top', paraSpaceAfter: 10, ...o });
    if (s.kind === 'text' && s.notes.length) list(s.notes, { x: 0.6, y: 1.6, w: 11.6, h: 4.9, fontSize: 22 });
    if (notes) { x.addShape('roundRect', { x: 9.4, y: top, w: 3.33, h: 4.6, rectRadius: 0.12, fill: { color: 'F1EEFB' } }); list(notes, { x: 9.55, y: top + 0.15, w: 3.03, h: 4.3, fontSize: 16 }); }
    t([s.more, sample && 'Sample numbers'].filter(Boolean).join('  '), { x: 0.6, y: 6.95, w: 10, h: 0.3, fontSize: 12, color: MUT }); t(String(i + 1), { x: 11.73, y: 6.95, w: 1, h: 0.3, fontSize: 12, color: MUT, align: 'right' });
  });
  return p.write({ outputType: 'blob' });
}
export async function saveFile(filename, data) {
  if (window.claude?.use) { const d = await window.claude.use('downloads'); if (!d) throw { code: 'no_download' }; return d.save({ filename, data }); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
