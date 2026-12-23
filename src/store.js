import { unpackRows } from './normalize.js';
// Where the things you type are kept: private storage in the preview, your Google Sheet on the live site.
export const KINDS = ['campaigns', 'content', 'changes', 'creatives', 'posts', 'events', 'todos'];
export async function openStore(onRows, onState) {
  if (window.claude?.use) {
    const db = await window.claude.use('db'); if (!db) return onState('off'), null;
    const offs = KINDS.map((k) => db.collection(k).onSnapshot((s) => { onRows(k, s.docs.map((x) => ({ ...x.data(), id: x.id }))); onState('ok'); }, () => onState('error')));
    return { save: (k, { id, ...v }) => db.doc(`${k}/${id}`).set(v), remove: (k, id) => db.doc(`${k}/${id}`).delete(), close: () => offs.forEach((f) => f?.()) };
  }
  if (import.meta.env?.MODE === 'preview') return onState('off'), null;
  const call = async (body) => { const r = await fetch('/api/items', body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}); if (!r.ok) throw new Error(r.status); return r.json(); };
  try { const all = await call(); KINDS.forEach((k) => onRows(k, all[k] || [])); onState('ok'); } catch { onState('error'); }
  return { save: (kind, item) => call({ action: 'save', kind, item }), remove: (kind, id) => call({ action: 'remove', kind, id }), close() {} };
}
export async function loadData() {
  if (import.meta.env?.MODE === 'preview') return (await import('./snapshot.json')).default;
  const r = await fetch('/api/data', { cache: 'no-store' });
  if (!r.ok) throw Object.assign(new Error('data'), { status: r.status });
  const d = await r.json();
  for (const k of ['intel', 'intelDays']) if (d[k]) d[k] = unpackRows(d[k]);
  return { ...d, live: true };
}
