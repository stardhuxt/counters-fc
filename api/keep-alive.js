// Counters FC: a tiny daily visit to the database so the free Supabase project never pauses.
// Vercel calls this once a day (see "crons" in vercel.json). Uses only the public address and public key.
const URL = 'https://slqqvjiilxulhbnpvkhp.supabase.co';
const KEY = 'sb_publishable_icQe1mnmmCzWL0jErjK0nw_Vpjg4XeM';

module.exports = async (req, res) => {
  let status = 0;
  try {
    const r = await fetch(URL + '/rest/v1/game_profiles?select=id&limit=1', { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
    status = r.status;
  } catch (e) { status = 0; }
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ database: status === 200 ? 'reachable' : 'unreachable', status, at: new Date().toISOString() });
};
