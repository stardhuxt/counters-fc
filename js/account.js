// Counters FC: player accounts (Supabase Auth) and match records.
// Sign up with email + password + game name + avatar. Log in with email OR game name.
// Only the project's public address and public key are used here: no secret key, no passwords stored.
import { ACCOUNT_CONFIG } from './net.js';

let sb = null;
export let me = null;            // { id, game_name, avatar, xp, design }
const listeners = [];
export function onAccountChange(fn) { listeners.push(fn); }
function changed() { listeners.forEach(fn => { try { fn(me); } catch (e) { /* ignore a broken listener */ } }); }

export function accountsReady() { return !!(ACCOUNT_CONFIG.url && window.supabase); }

export async function initAccounts() {
  if (!accountsReady()) return null;
  sb = window.supabase.createClient(ACCOUNT_CONFIG.url, ACCOUNT_CONFIG.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  sb.auth.onAuthStateChange((_ev, session) => { loadProfile(session).then(changed); });
  const { data } = await sb.auth.getSession();
  await loadProfile(data.session);
  changed();
  return me;
}

async function loadProfile(session) {
  if (!session) { me = null; return; }
  const { data } = await sb.from('game_profiles').select('id, game_name, avatar, xp, design').eq('id', session.user.id).maybeSingle();
  me = data || null;
}

const NAME_RX = /^[A-Za-z0-9_ ]{3,16}$/;
export function checkName(n) {
  if (!NAME_RX.test(n)) return 'Game names are 3 to 16 letters, numbers, spaces or _.';
  return null;
}

export async function nameTaken(n) {
  const { data, error } = await sb.from('game_profiles').select('id').ilike('game_name', n.replace(/[%_]/g, m => '\\' + m)).limit(1);
  if (error) throw new Error('Could not reach the game server. Check your internet.');
  return data.length > 0;
}

export async function signUp({ email, password, gameName, avatar }) {
  const bad = checkName(gameName);
  if (bad) throw new Error(bad);
  if (password.length < 8) throw new Error('Use a password of at least 8 characters.');
  if (await nameTaken(gameName)) throw new Error('That game name is taken. Try another.');
  // a small server function creates the account already confirmed and logs the player straight in
  const r = await fetch(ACCOUNT_CONFIG.url + '/functions/v1/signup-player', {
    method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ACCOUNT_CONFIG.key, Authorization: 'Bearer ' + ACCOUNT_CONFIG.key },
    body: JSON.stringify({ email, password, name: gameName, avatar })
  }).catch(() => null);
  if (!r) throw new Error('Could not reach the game server. Check your internet.');
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Could not create the account. Please try again.');
  if (!j.access_token) return { needsLogin: true };
  const { error } = await sb.auth.setSession({ access_token: j.access_token, refresh_token: j.refresh_token });
  if (error) return { needsLogin: true };
  return { needsLogin: false };
}

export async function signIn(who, password) {
  who = who.trim();
  if (who.includes('@')) {
    const { error } = await sb.auth.signInWithPassword({ email: who, password });
    if (error) throw new Error(friendly(error.message));
    return;
  }
  // log in with the game name: a small server function finds the email, so emails stay private
  const r = await fetch(ACCOUNT_CONFIG.url + '/functions/v1/login-by-name', {
    method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ACCOUNT_CONFIG.key, Authorization: 'Bearer ' + ACCOUNT_CONFIG.key },
    body: JSON.stringify({ name: who, password })
  }).catch(() => null);
  if (!r) throw new Error('Could not reach the game server. Check your internet.');
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(j.error || 'Wrong game name or password.');
  const { error } = await sb.auth.setSession({ access_token: j.access_token, refresh_token: j.refresh_token });
  if (error) throw new Error(friendly(error.message));
}

export async function signOut() { if (sb) await sb.auth.signOut(); me = null; changed(); }

export async function setAvatar(avatar) {
  if (!me) return;
  const { error } = await sb.from('game_profiles').update({ avatar }).eq('id', me.id);
  if (!error) { me.avatar = avatar; changed(); }
}

// ---------- levels and counter designs (checked by the database) ----------
export async function addXp(amount) {
  if (!me || !(amount > 0)) return null;
  const { data, error } = await sb.rpc('counters_add_xp', { p_amount: Math.round(amount) });
  if (error) throw error;
  me.xp = data; changed();
  return data;
}
export async function setDesign(design) {
  if (!me) return;
  const { error } = await sb.rpc('counters_set_design', { p_design: design });
  if (error) throw new Error(/locked/.test(error.message) ? 'Reach a higher level to unlock this design.' : 'Could not save. Check your internet.');
  me.design = design; changed();
}
// another player's public profile (for online matches)
export async function profileOf(id) {
  const { data } = await sb.from('game_profiles').select('id, game_name, avatar, xp, design').eq('id', id).maybeSingle();
  return data;
}

// ---------- match records ----------
export async function saveMatch({ guestId, hostGoals, guestGoals, pensHost, pensGuest, forfeit = false }) {
  if (!me || !guestId) return;
  let winner = null;
  if (hostGoals !== guestGoals) winner = hostGoals > guestGoals ? me.id : guestId;
  else if (pensHost != null && pensHost !== pensGuest) winner = pensHost > pensGuest ? me.id : guestId;
  const { error } = await sb.from('game_matches').insert({ host_id: me.id, guest_id: guestId, host_goals: hostGoals, guest_goals: guestGoals, pens_host: pensHost, pens_guest: pensGuest, winner, forfeit: !!forfeit });
  if (error) throw error;
}

// matches against the computer (saved for the logged-in player only)
export async function saveCpuMatch({ level, mode, myGoals, cpuGoals, myPens, cpuPens, forfeit = false }) {
  if (!me) return;
  let result = 'd';
  if (myGoals !== cpuGoals) result = myGoals > cpuGoals ? 'w' : 'l';
  else if (myPens != null && myPens !== cpuPens) result = myPens > cpuPens ? 'w' : 'l';
  const { error } = await sb.from('game_cpu_matches').insert({ player_id: me.id, level, mode, my_goals: myGoals, cpu_goals: cpuGoals, my_pens: myPens, cpu_pens: cpuPens, result, forfeit: !!forfeit });
  if (error) throw error;
}
export async function cpuRecord() {
  if (!me) return null;
  const { data } = await sb.from('game_cpu_matches').select('result').eq('player_id', me.id).limit(5000);
  const r = { w: 0, d: 0, l: 0 };
  for (const m of data || []) r[m.result]++;
  return r;
}
export async function recentCpuMatches() {
  if (!me) return [];
  const { data } = await sb.from('game_cpu_matches').select('level, mode, my_goals, cpu_goals, my_pens, cpu_pens, result, played_at')
    .eq('player_id', me.id).order('played_at', { ascending: false }).limit(6);
  return data || [];
}

function tally(rows, myId) {
  const r = { w: 0, d: 0, l: 0 };
  for (const m of rows) { if (!m.winner) r.d++; else if (m.winner === myId) r.w++; else r.l++; }
  return r;
}
export async function myRecord() {
  if (!me) return null;
  const { data } = await sb.from('game_matches').select('winner').or(`host_id.eq.${me.id},guest_id.eq.${me.id}`).limit(2000);
  return tally(data || [], me.id);
}
export async function headToHead(otherId) {
  if (!me || !otherId) return null;
  const { data } = await sb.from('game_matches').select('winner')
    .or(`and(host_id.eq.${me.id},guest_id.eq.${otherId}),and(host_id.eq.${otherId},guest_id.eq.${me.id})`).limit(2000);
  return tally(data || [], me.id);
}
export async function recentMatches() {
  if (!me) return [];
  const { data } = await sb.from('game_matches').select('host_id, guest_id, host_goals, guest_goals, pens_host, pens_guest, winner, played_at')
    .or(`host_id.eq.${me.id},guest_id.eq.${me.id}`).order('played_at', { ascending: false }).limit(6);
  if (!data || !data.length) return [];
  const ids = [...new Set(data.flatMap(m => [m.host_id, m.guest_id]))];
  const { data: names } = await sb.from('game_profiles').select('id, game_name, avatar').in('id', ids);
  const by = Object.fromEntries((names || []).map(n => [n.id, n]));
  return data.map(m => ({ ...m, host: by[m.host_id], guest: by[m.guest_id] }));
}

function friendly(msg) {
  if (/Invalid login/i.test(msg)) return 'Wrong email or password.';
  if (/Email not confirmed/i.test(msg)) return 'Please confirm your email first. Check your inbox.';
  if (/already registered/i.test(msg)) return 'That email already has an account. Log in instead.';
  if (/rate limit/i.test(msg)) return 'Too many tries. Please wait a minute and try again.';
  if (/password/i.test(msg)) return msg;
  return 'Something went wrong: ' + msg;
}
