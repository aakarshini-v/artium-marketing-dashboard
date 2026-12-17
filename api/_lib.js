import { createHmac, timingSafeEqual } from 'node:crypto';
const { DASHBOARD_PASSCODE = '', SHEETS_KEY = '', SHEETS_URL = '' } = process.env;
export const ready = () => DASHBOARD_PASSCODE.length >= 8 && SHEETS_KEY.length >= 32 && SHEETS_URL.startsWith('https://script.google.com/') || process.env.LOCAL_TEST === '1';
const sign = (x) => createHmac('sha256', SHEETS_KEY).update(x + '|' + DASHBOARD_PASSCODE).digest('hex');
const same = (a, b) => { const h = (x) => createHmac('sha256', 'cmp').update(String(x)).digest(); return timingSafeEqual(h(a), h(b)); };
export const passOk = (x) => typeof x === 'string' && same(x, DASHBOARD_PASSCODE);
export const ticket = () => { const end = Date.now() + 30 * 864e5; return `artium=${end}.${sign(String(end))}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${30 * 86400}`; };
export function allowed(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!ready()) { res.status(503).json({ error: 'not set up' }); return false; }
  const [end, sig] = (String(req.headers.cookie || '').match(/(?:^|; )artium=([^;]+)/)?.[1] || '').split('.');
  if (end && sig && +end > Date.now() && same(sig, sign(end))) return true;
  res.status(401).json({ error: 'sign in' }); return false;
}
export async function sheets(body) {
  const r = await fetch(SHEETS_URL, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ ...body, key: SHEETS_KEY }) });
  const j = JSON.parse(await r.text()); if (j.error) throw new Error(j.error); return j;
}
