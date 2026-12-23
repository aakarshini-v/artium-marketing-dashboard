import { allowed, sheets } from './_lib.js';
import { normalize } from '../src/normalize.js';
export const config = { maxDuration: 60 };
const GROUPS = [['leads', 'meta', 'google', 'apptAlwarpet', 'apptThoraipakkam', 'apptBangalore'], ['ads', 'adsDaily'], ['futVisits'], ['intel'], ['visitsAlwarpet', 'salesAlwarpet'], ['visitsThoraipakkam', 'salesThoraipakkam'], ['visitsBangalore', 'salesBangalore']];
let last = null, busy = null; // one read is shared by everyone who opens the page within 90 seconds
const load = async () => { const raw = Object.assign({}, ...(await Promise.all(GROUPS.map((names) => sheets({ action: 'read', names }).catch((e) => { if (['calls', 'futVisits', 'intel'].includes(names[0])) return {}; throw e; }))  /* the call log is optional: if it cannot be read, everything else still loads */))); const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()); last = { at: Date.now(), data: { ...normalize(raw, { names: true, pack: true, today }), asOf: new Date().toISOString() } }; return last.data; };
export default async function handler(req, res) {
  if (!allowed(req, res)) return;
  try { if (last && Date.now() - last.at < 90000) return res.status(200).json(last.data); busy ||= load().finally(() => { busy = null; }); res.status(200).json(await busy); }
  catch (e) { console.error('sheets read failed:', e.message); res.status(502).json({ error: 'sheets' }); }
}
