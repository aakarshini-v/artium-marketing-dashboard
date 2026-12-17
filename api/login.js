import { passOk, ready, ticket } from './_lib.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  if (!ready()) return res.status(503).json({ error: 'not set up' });
  await new Promise((r) => setTimeout(r, 700)); // slows down guessing
  if (!passOk(req.body?.passcode)) return res.status(401).json({ error: 'wrong passcode' });
  res.setHeader('Set-Cookie', ticket()); res.status(200).json({ ok: true });
}
