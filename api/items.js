import { allowed, sheets } from './_lib.js';
export default async function handler(req, res) {
  if (!allowed(req, res)) return;
  try {
    if (req.method === 'GET') return res.status(200).json(await sheets({ action: 'items' }));
    if (req.method !== 'POST') return res.status(405).end();
    const { action, kind, item, id } = req.body || {}; if (!['save', 'remove'].includes(action)) return res.status(400).end();
    res.status(200).json(await sheets({ action, kind, item, id }));
  } catch (e) { console.error('items failed:', e.message); res.status(502).json({ error: 'sheets' }); }
}
