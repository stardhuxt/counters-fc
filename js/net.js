// Counters FC: online rooms.
// Two phones meet in a "room" named by a short code. Messages go through Supabase Realtime
// (a free online relay). For testing on one computer, add ?local=1 to the address: the two
// tabs then talk through the browser itself, with no internet needed.

// The project's public address and public (anon) key. These are safe to publish: they only allow
// joining rooms. No password or secret key ever goes in this file.
export const NET_CONFIG = {
  url: 'https://slqqvjiilxulhbnpvkhp.supabase.co',
  key: 'sb_publishable_icQe1mnmmCzWL0jErjK0nw_Vpjg4XeM'
};

// Player accounts and match records (a separate Supabase project). Public address and public key only.
export const ACCOUNT_CONFIG = {
  url: 'https://slqqvjiilxulhbnpvkhp.supabase.co',
  key: 'sb_publishable_icQe1mnmmCzWL0jErjK0nw_Vpjg4XeM'
};

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // no 0/O or 1/I/L, so codes are easy to read out
export function makeCode() {
  let c = '';
  for (let i = 0; i < 5; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return c;
}
export function cleanCode(s) { return (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); }

function useLocal() {
  try { return new URLSearchParams(location.search).has('local') || !NET_CONFIG.url || !window.supabase; } catch (e) { return true; }
}
export function onlineReady() { return !!NET_CONFIG.url || useLocal(); }

// open a room. onMsg(msg) gets every message from the other phone; onPeers(n) how many phones are in the room.
export function openRoom(code, role, onMsg, onPeers) {
  return useLocal() ? openLocal(code, role, onMsg, onPeers) : openSupabase(code, role, onMsg, onPeers);
}

function openSupabase(code, role, onMsg, onPeers) {
  const sb = window.supabase.createClient(NET_CONFIG.url, NET_CONFIG.key, { realtime: { params: { eventsPerSecond: 20 } } });
  const ch = sb.channel('cfc-' + code, { config: { broadcast: { self: false }, presence: { key: role + '-' + Math.random().toString(36).slice(2, 7) } } });
  let open = false;
  ch.on('broadcast', { event: 'm' }, ({ payload }) => onMsg(payload));
  ch.on('presence', { event: 'sync' }, () => onPeers(Object.keys(ch.presenceState()).length));
  ch.subscribe(status => {
    if (status === 'SUBSCRIBED') { open = true; ch.track({ role, at: Date.now() }); }
    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') onMsg({ t: 'neterror', status });
  });
  return {
    send(msg) { if (open) ch.send({ type: 'broadcast', event: 'm', payload: msg }); },
    close() { try { ch.unsubscribe(); sb.removeChannel(ch); } catch (e) { /* already closed */ } }
  };
}

function openLocal(code, role, onMsg, onPeers) {
  const bc = new BroadcastChannel('cfc-' + code);
  // for testing only: ?lag=150&jit=80 delays every message like a slow internet line (keeping their order)
  let lag = 0, jit = 0, last = 0;
  try { const q = new URLSearchParams(location.search); lag = +q.get('lag') || 0; jit = +q.get('jit') || 0; } catch (e) { /* no address */ }
  const deliver = fn => {
    if (!lag && !jit) return fn();
    const at = Math.max(last, performance.now() + lag + Math.random() * jit); last = at;
    setTimeout(fn, at - performance.now());
  };
  const me = role + '-' + Math.random().toString(36).slice(2, 7);
  const peers = new Map();
  bc.onmessage = ev => {
    const m = ev.data;
    if (m.__ping) { peers.set(m.from, Date.now()); onPeers(peers.size + 1); if (!m.reply) bc.postMessage({ __ping: 1, reply: 1, from: me }); return; }
    if (m.__bye) { peers.delete(m.from); onPeers(peers.size + 1); return; }
    deliver(() => onMsg(m.payload));
  };
  setTimeout(() => { onPeers(1); bc.postMessage({ __ping: 1, from: me }); }, 50);
  return {
    send(msg) { bc.postMessage({ payload: msg }); },
    close() { bc.postMessage({ __bye: 1, from: me }); bc.close(); }
  };
}
