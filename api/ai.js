import { allowed } from './_lib.js';
// Passes the dashboard's questions to Claude. Only for signed-in users; the key stays on the server.
export const config = { maxDuration: 60 };
const MODEL = process.env.AI_MODEL || 'claude-sonnet-5-5';
export default async function handler(req, res) {
  if (!allowed(req, res)) return;
  const key = process.env.ANTHROPIC_API_KEY || '';
  if (req.method === 'GET') return res.status(200).json({ ready: key.startsWith('sk-') });
  if (req.method !== 'POST') return res.status(405).end();
  if (!key) return res.status(503).json({ error: 'no key' });
  const { system, messages, tools, max_tokens } = req.body || {};
  if (!Array.isArray(messages) || !messages.length || messages.length > 40) return res.status(400).end();
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model: MODEL, max_tokens: Math.min(+max_tokens || 2000, 6000), ...(system ? { system } : {}), messages, ...(Array.isArray(tools) && tools.length ? { tools } : {}) }) });
    const j = await r.json();
    if (!r.ok) { console.error('ai failed:', r.status, j?.error?.type); return res.status(r.status === 429 ? 429 : 502).json({ error: j?.error?.type || 'ai' }); }
    res.status(200).json({ content: j.content, stop_reason: j.stop_reason });
  } catch (e) { console.error('ai failed:', e.message); res.status(502).json({ error: 'ai' }); }
}
