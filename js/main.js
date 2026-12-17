// Counters FC: game controller (screens, turns, rules, penalties).
import { Engine, KEEPER_SKILL, L, W, SIX_D, SIX_HALF, FORMATIONS, BOX_HALF, BOX_D, CURVE_RATE, BALL_R, SPOT_D, COUNTER_R } from './engine.js';
import { Renderer, TEAM_STYLE, PALETTE, setTeamColour, setTeamDesign } from './render.js';
import { HELP } from './help.js';
import { DESIGNS, designById, designPreview, levelFromXp, levelProgress, rankOf } from './designs.js';
import { drawPenalty } from './penalty.js';
import { sfx, setVolume, setCrowd, unlock } from './audio.js';
import { pickNames } from './names.js';
import { openRoom, makeCode, cleanCode } from './net.js';
import { AVATARS, avatarById, avatarSVG } from './avatars.js';
import { initAccounts, accountsReady, onAccountChange, me as _me, signUp, signIn, signOut, setAvatar, saveMatch, myRecord, headToHead, recentMatches, saveCpuMatch, cpuRecord, recentCpuMatches, addXp, setDesign, profileOf } from './account.js';
import * as ACC from './account.js';
import { LEVELS, search, cpuPenaltyKick, cpuPenaltyDive, cpuCornerPicks } from './ai.js';

const $ = id => document.getElementById(id);
const STEP = 1 / 120;
const MAX_SPEED = 1100;
const TURN_TIME = 30;
const PEN_TIME = 10;
// XP for objectives in a match (same table as the design document)
const XP = { press: 1, pressCap: 10, touch: 2, goal: 30, assist: 15, save: 10, onTarget: 5, perfectCurve: 25, cleanSheet: 25, win: 20, motm: 25 };
const OBJ_LABEL = { goal: 'Goals', assist: 'Assists', onTarget: 'Shots on target', perfectCurve: 'Perfect curves', save: 'Saves', cleanSheet: 'Clean sheet', win: 'Win', motm: 'Man of the match' };
let curve = 0;

// seat: colour of the stands, roof: colour of the roof line, sky: the picture's sky
const STADIUMS = [
  { name: 'Baba Yara Sports Stadium', city: 'Kumasi', theme: 'stadium', seat: '#C8402E', roof: '#E8E2D0', sky: '#3B6FB0' },
  { name: 'Accra Sports Stadium', city: 'Accra', theme: 'stadium', seat: '#2456B8', roof: '#F2B632', sky: '#4A87C8' },
  { name: 'Aliu Mahama Sports Stadium', city: 'Tamale', theme: 'stadium', seat: '#1E7A4C', roof: '#D9D4C4', sky: '#C98A4B' },
  { name: 'Cape Coast Sports Stadium', city: 'Cape Coast', theme: 'stadium', seat: '#3BA3D9', roof: '#FFFFFF', sky: '#5FA0D6' },
  { name: 'Essipong Sports Stadium', city: 'Sekondi-Takoradi', theme: 'stadium', seat: '#F2C230', roof: '#24282C', sky: '#2F5E96' },
  { name: 'El Wak Stadium', city: 'Accra', theme: 'stadium', seat: '#7A1F35', roof: '#ECEFEA', sky: '#24395E' },
  { name: 'Dining Hall Table', city: 'Classic', theme: 'hall' },
  { name: 'Compound Floor', city: 'Chalk lines', theme: 'compound' }
];

// ---------- settings ----------
const DEFAULT_SETTINGS = { v: 2, sens: 3, aim: true, vibrate: true, sfx: 80, crowd: true };
function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem('cfc-settings') || '{}');
    // older versions saved a sharp spring (7): start everyone on the new, gentler default
    if (saved.v !== DEFAULT_SETTINGS.v) { delete saved.sens; saved.v = DEFAULT_SETTINGS.v; }
    return Object.assign({}, DEFAULT_SETTINGS, saved);
  }
  catch (e) { return Object.assign({}, DEFAULT_SETTINGS); }
}
function saveSettings() { try { localStorage.setItem('cfc-settings', JSON.stringify(settings)); } catch (e) { /* storage unavailable */ } }
const settings = loadSettings();
setVolume(settings.sfx / 100); setCrowd(settings.crowd);

// ---------- setup ----------
const setup = {
  mode: 'dininghall', stadium: 0, kind: 'timed', minutes: 5, goals: 3,
  teams: [
    { name: 'Kaneshie Falcons', formation: '4-3-3', colour: 0 },
    { name: 'Akwaaba United', formation: '4-4-2', colour: 1 }
  ],
  weather: 'day', level: 'amateur'
};
const WEATHER = [['day', 'Day'], ['night', 'Night'], ['harmattan', 'Harmattan'], ['rain', 'Rain']];

function applyTeamColours() {
  setup.teams.forEach((t, i) => setTeamColour(i, t.colour));
  ['badgeA', 'badgeB'].forEach((id, i) => { const el = $(id); el.style.background = TEAM_STYLE[i].main; el.style.color = TEAM_STYLE[i].text; });
}

function shortName(name) {
  const w = name.trim().split(/\s+/).filter(Boolean);
  if (!w.length) return '??';
  return (w.length > 1 ? w[0][0] + w[1][0] : w[0].slice(0, 2)).toUpperCase();
}

// ---------- rendering ----------
const canvas = $('game');
const renderer = new Renderer(canvas);
window.addEventListener('resize', () => renderer.resize());

let M = null;              // current match
let screenStack = ['home'];
let lastT = performance.now();
let acc = 0;
let selectedId = null;
let aim = null;

function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('hidden', s.id !== id));
  if (id) screenStack.push(id);
  const el = id && $(id);
  if (el && NET && NET.role === 'host' && M && ['halftime', 'fulltime', 'draw'].includes(id)) hostSendScreen(id);
  if (el) { fitScreen(el); requestAnimationFrame(() => fitScreen(el)); setTimeout(() => fitScreen(el), 400); }
}
// shrink a screen that is taller (or wider) than the phone so nothing needs scrolling
function fitScreen(el) {
  let s = 1;
  el.style.setProperty('--s', 1);
  for (let i = 0; i < 5; i++) {
    const over = Math.max(el.scrollHeight / el.clientHeight, el.scrollWidth / el.clientWidth);
    if (over <= 1.005) break;
    s = Math.max(0.55, s / over * 0.995);
    el.style.setProperty('--s', s);
  }
}
window.addEventListener('resize', () => document.querySelectorAll('.screen:not(.hidden)').forEach(fitScreen));
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => document.querySelectorAll('.screen:not(.hidden)').forEach(fitScreen));
function hideScreens() { document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden')); }

// ---------- home ----------
document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => {
  unlock();
  const was = setup.mode;
  setup.mode = b.dataset.mode;
  $('typeBlock').classList.remove('hidden');
  ['timedPills', 'firstPills'].forEach(id => $(id).parentElement.classList.toggle('hidden', setup.mode === 'shootout'));
  $('levelRow').classList.toggle('hidden', setup.mode !== 'cpu' && setup.mode !== 'shootout');
  const vsCpu = setup.mode === 'cpu' || setup.mode === 'shootout';
  if (vsCpu) setup.teams[1].name = 'Computer';
  if (!vsCpu && setup.teams[1].name === 'Computer') setup.teams[1].name = 'Akwaaba United';
  buildSetup();
  showScreen('setup');
}));
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => {
  const to = b.dataset.go;
  if (to === 'home') { if (NET) netLeave(); if (M && (M.phase === 'fulltime' || M.online)) { M = null; $('hud').classList.add('hidden'); } }
  if (to === 'settings') openSettings('home');
  else showScreen(to);
}));

// ---------- setup screen ----------
// a small drawn picture of each ground for the stadium cards
function stadiumArt(st) {
  if (st.theme === 'hall') return `<svg viewBox="0 0 120 60" aria-hidden="true"><rect width="120" height="60" fill="#3A2A1E"/><rect y="40" width="120" height="20" fill="#2A1E15"/>
    <polygon points="12,52 108,52 96,18 24,18" fill="#9A6B43"/><polygon points="12,52 108,52 108,56 12,56" fill="#6E4A2C"/>
    <line x1="60" y1="18" x2="60" y2="52" stroke="#E8DCC8" stroke-width="1" opacity=".7"/><rect x="26" y="8" width="68" height="6" rx="2" fill="#E8DCC8" opacity=".25"/>
    ${[[40, 30, '#1E7A4C'], [52, 40, '#1E7A4C'], [70, 28, '#C8402E'], [80, 42, '#C8402E']].map(([x, y, c]) => `<ellipse cx="${x}" cy="${y}" rx="5" ry="3" fill="${c}" stroke="#000" stroke-opacity=".3"/>`).join('')}
    <circle cx="61" cy="36" r="1.8" fill="#fff"/></svg>`;
  if (st.theme === 'compound') return `<svg viewBox="0 0 120 60" aria-hidden="true"><rect width="120" height="60" fill="#B98A5C"/><rect y="0" width="120" height="18" fill="#D8B48A"/>
    <rect x="0" y="12" width="120" height="6" fill="#9C6E48"/><polygon points="6,58 114,58 98,22 22,22" fill="#77736A"/>
    <g stroke="#F4F1E8" stroke-width="1.2" fill="none" opacity=".9"><polygon points="12,54 108,54 95,25 25,25"/><line x1="60" y1="25" x2="60" y2="54"/><ellipse cx="60" cy="38" rx="9" ry="4"/></g>
    <rect x="96" y="4" width="14" height="12" fill="#7A4E2D"/><rect x="99" y="7" width="4" height="5" fill="#3A2A1E"/></svg>`;
  const fans = Array.from({ length: 22 }, (_, i) => `<circle cx="${4 + i * 5.3}" cy="${17 + (i % 2) * 3}" r="1.6" fill="${['#F2B632', '#fff', '#1E7A4C', st.seat][i % 4]}"/>`).join('');
  return `<svg viewBox="0 0 120 60" aria-hidden="true"><defs><linearGradient id="sk${st.city.length}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${st.sky}"/><stop offset="1" stop-color="#0D1F17"/></linearGradient></defs>
    <rect width="120" height="60" fill="url(#sk${st.city.length})"/>
    <path d="M-4 30 Q60 2 124 30 L124 40 L-4 40 Z" fill="${st.seat}"/><path d="M-4 30 Q60 2 124 30" stroke="${st.roof}" stroke-width="3" fill="none"/>${fans}
    <g fill="#E8E2D0"><rect x="6" y="2" width="2" height="26"/><rect x="2" y="1" width="10" height="4" rx="1"/><rect x="112" y="2" width="2" height="26"/><rect x="108" y="1" width="10" height="4" rx="1"/></g>
    <polygon points="4,60 116,60 100,32 20,32" fill="#2E9A58"/><polygon points="30,60 46,60 48,32 40,32" fill="#35A862"/><polygon points="74,60 90,60 80,32 72,32" fill="#35A862"/>
    <g stroke="#fff" stroke-width="1" fill="none" opacity=".85"><polygon points="10,58 110,58 97,34 23,34"/><line x1="60" y1="34" x2="60" y2="58"/><ellipse cx="60" cy="45" rx="9" ry="4"/></g></svg>`;
}

function buildSetup() {
  const st = $('stadiums');
  st.innerHTML = '';
  STADIUMS.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = 'stad' + (i === setup.stadium ? ' on' : '');
    b.innerHTML = `<div class="th">${stadiumArt(s)}</div><b>${s.name}</b><span>${s.city}</span>`;
    b.addEventListener('click', () => { setup.stadium = i; buildSetup(); });
    st.appendChild(b);
  });
  const tp = $('timedPills'), fp = $('firstPills');
  tp.innerHTML = ''; fp.innerHTML = '';
  [3, 5, 10].forEach(m => {
    const b = document.createElement('button');
    b.className = 'pill' + (setup.kind === 'timed' && setup.minutes === m ? ' on' : '');
    b.innerHTML = `${m} min<br><span class="tiny muted">each half</span>`;
    b.addEventListener('click', () => { setup.kind = 'timed'; setup.minutes = m; buildSetup(); });
    tp.appendChild(b);
  });
  [3, 5, 10].forEach(g => {
    const b = document.createElement('button');
    b.className = 'pill' + (setup.kind === 'first' && setup.goals === g ? ' on' : '');
    b.innerHTML = `${g} goals<br><span class="tiny muted">${g} min halves</span>`;
    b.addEventListener('click', () => { setup.kind = 'first'; setup.goals = g; setup.minutes = g; buildSetup(); });
    fp.appendChild(b);
  });
  const lp = $('levelPills');
  lp.innerHTML = '';
  Object.entries(LEVELS).forEach(([key, lv]) => {
    const b = document.createElement('button');
    b.className = 'pill' + (setup.level === key ? ' on' : '');
    b.textContent = lv.name;
    b.addEventListener('click', () => { setup.level = key; buildSetup(); });
    lp.appendChild(b);
  });
  const wp = $('weatherPills');
  wp.innerHTML = '';
  WEATHER.forEach(([key, lab]) => {
    const b = document.createElement('button');
    b.className = 'pill' + (setup.weather === key ? ' on' : '');
    b.textContent = lab;
    b.addEventListener('click', () => { setup.weather = key; buildSetup(); });
    wp.appendChild(b);
  });
  ['A', 'B'].forEach((k, i) => {
    const sw = $('col' + k), col = PALETTE[setup.teams[i].colour];
    sw.style.background = col.main;
    sw.setAttribute('aria-label', `Team ${k} counter colour: ${col.name}. Tap to change.`);
    sw.title = col.name;
    sw.onclick = () => {
      let c = setup.teams[i].colour;
      do { c = (c + 1) % PALETTE.length; } while (c === setup.teams[1 - i].colour);
      setup.teams[i].colour = c; buildSetup();
    };
  });
  ['A', 'B'].forEach((k, i) => {
    const inp = $('name' + k), sel = $('form' + k);
    inp.value = setup.teams[i].name;
    inp.oninput = () => { setup.teams[i].name = inp.value || (i ? 'Team B' : 'Team A'); };
    sel.innerHTML = Object.keys(FORMATIONS).map(f => `<option${f === setup.teams[i].formation ? ' selected' : ''}>${f}</option>`).join('');
    sel.onchange = () => { setup.teams[i].formation = sel.value; hostLobbySync(); };
    // online: the away team (your friend) picks its own formation, and its name is their game name
    const away = i === 1 && NET && NET.role === 'host';
    sel.disabled = away; inp.disabled = away;
    sel.title = away ? 'Your friend picks their own formation' : '';
  });
  hostLobbySync();
}
$('toPrematch').addEventListener('click', () => { buildPrematch(); showScreen('prematch'); hostLobbySync(); });

// ---------- prematch ----------
let coinTeam = 0;
// a fair random number in [0, 1) from the browser's secure random source (falls back to Math.random)
function fairRandom() {
  try { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; } catch (e) { return Math.random(); }
}
function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(fairRandom() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
function miniFormation(team, formation, el) {
  const div = document.createElement('div');
  div.className = 'mini';
  FORMATIONS[formation].forEach(s => {
    const i = document.createElement('i');
    const x = team === 0 ? s[0] * 100 / 1 : 100 - s[0] * 100;
    i.style.left = x + '%'; i.style.top = (s[1] * 100) + '%';
    i.style.background = s[2] === 'GK' ? TEAM_STYLE[team].keeper : TEAM_STYLE[team].main;
    i.textContent = s[3];
    div.appendChild(i);
  });
  el.appendChild(div);
}
// Which teams may this phone change? Online: only your own. On one phone: both (the computer's team too).
function canEditTeam(i) {
  if (NET) return i === (NET.role === 'host' ? 0 : 1);
  return true;
}
function buildPrematch(coin = null) {
  applyTeamColours();
  const st = STADIUMS[setup.stadium];
  $('pmStadium').textContent = st.theme === 'stadium' ? `${st.name}, ${st.city}` : st.name;
  const h2h = NET && NET.role === 'host' && NET.h2h ? ` · Head to head: you ${NET.h2h.w}, draws ${NET.h2h.d}, ${setup.teams[1].name} ${NET.h2h.l}` : NET && NET.role === 'guest' && NET.h2hText ? ' · ' + NET.h2hText : '';
  const wx = (WEATHER.find(w => w[0] === setup.weather) || [0, ''])[1];
  $('pmInfo').textContent = (setup.mode === 'shootout' ? 'Penalty shootout · five kicks each' :
    setup.kind === 'timed' ? `Two halves of ${setup.minutes} min` : `First to ${setup.goals} goals · halves of ${setup.minutes} min`) + (wx ? ' · ' + wx : '') + h2h;
  ['A', 'B'].forEach((k, i) => {
    const el = $('pm' + k);
    const t = setup.teams[i];
    const who = NET ? (i === 0 ? 'Home' : 'Away') + (i === (NET.role === 'host' ? 0 : 1) ? ' · You' : '') : i ? (setup.mode === 'cpu' || setup.mode === 'shootout' ? 'Computer · ' + LEVELS[setup.level].name : 'Player 2') : 'Player 1';
    el.innerHTML = `<div class="tt"><span class="badge" style="background:${TEAM_STYLE[i].main};color:${TEAM_STYLE[i].text}">${shortName(t.name)}</span><b>${escapeHtml(t.name)}</b><span class="tiny muted">${who}</span></div>`;
    miniFormation(i, t.formation, el);
    if (canEditTeam(i)) {
      // team management: pick a formation and see the line-up change straight away
      const row = document.createElement('label'); row.className = 'pmform';
      row.innerHTML = `<span class="tiny muted">Formation</span><select aria-label="${escapeHtml(t.name)} formation">${Object.keys(FORMATIONS).map(f => `<option${f === t.formation ? ' selected' : ''}>${f}</option>`).join('')}</select>`;
      row.querySelector('select').addEventListener('change', e => {
        t.formation = e.target.value;
        if (NET && NET.role === 'guest') NET.room.send({ t: 'form', f: t.formation });
        buildPrematch(coinTeam); hostLobbySync();
      });
      el.appendChild(row);
    } else {
      const s2 = document.createElement('span'); s2.className = 'small muted'; s2.textContent = t.formation; el.appendChild(s2);
    }
  });
  coinTeam = coin != null ? coin : fairRandom() < 0.5 ? 0 : 1;
  const cn = $('coin');
  if (coin == null) { cn.classList.remove('flip'); void cn.offsetWidth; cn.classList.add('flip'); }
  cn.textContent = shortName(setup.teams[coinTeam].name);
  $('coinText').textContent = `Coin toss: ${setup.teams[coinTeam].name} ${setup.mode === 'shootout' ? 'kick first' : 'kick off'}`;
  updateOnlineButtons();
}
// ---------- online lobby: the home team (host) sets up, the away team (guest) sees it all live ----------
function lobbyView() {
  const onPrematch = !$('prematch').classList.contains('hidden');
  return { stage: onPrematch ? 'prematch' : 'setup', coin: coinTeam,
    setup: { stadium: setup.stadium, mode: 'online', kind: setup.kind, minutes: setup.minutes, goals: setup.goals, weather: setup.weather,
      teams: setup.teams.map(t => ({ name: t.name, colour: t.colour, formation: t.formation })) } };
}
function hostLobbySync() {
  if (!NET || NET.role !== 'host' || M || !NET.guestName) return;
  NET.room.send({ t: 'lobbyview', v: lobbyView() });
}
function guestLobby(v) {
  if (!v || !v.setup) return;
  if (M) { M = null; NET.ready = false; NET.sim = null; NET.restTarget = null; $('rematchBar').classList.add('hidden'); $('hud').classList.add('hidden'); }
  const s2 = v.setup;
  if (STADIUMS[s2.stadium]) setup.stadium = s2.stadium;
  if (['timed', 'first'].includes(s2.kind)) setup.kind = s2.kind;
  if ([3, 5, 10].includes(s2.minutes)) setup.minutes = s2.minutes;
  if ([3, 5, 10].includes(s2.goals)) setup.goals = s2.goals;
  if (WEATHER.some(w => w[0] === s2.weather)) setup.weather = s2.weather;
  setup.mode = 'online';
  (s2.teams || []).slice(0, 2).forEach((t, i) => {
    if (PALETTE[t.colour]) setup.teams[i].colour = t.colour;
    setup.teams[i].name = String(t.name || setup.teams[i].name).slice(0, 20);
    // the away team's formation is ours: keep what we picked
    if (i === 0 && FORMATIONS[t.formation]) setup.teams[0].formation = t.formation;
  });
  NET.lobbyStage = v.stage;
  buildPrematch(v.coin === 1 ? 1 : 0);
  if ($('prematch').classList.contains('hidden')) showScreen('prematch');
}
$('pmLeave').addEventListener('click', () => { if (NET) { NET.room.send({ t: 'forfeit' }); netLeave(); } M = null; showScreen('home'); });
// the kick-off button: the guest says READY; the host can only kick off once the guest is ready
function updateOnlineButtons() {
  const kb = $('kickoffBtn'), cs = $('prematch').querySelector('[data-go="setup"]');
  $('pmLeave').classList.toggle('hidden', !NET);
  if (!NET) { kb.textContent = 'KICK OFF'; kb.disabled = false; if (cs) cs.classList.remove('hidden'); $('pmHint').textContent = ''; return; }
  if (NET.role === 'guest') {
    if (cs) cs.classList.add('hidden');
    kb.disabled = false;
    kb.textContent = NET.ready ? 'NOT READY' : 'READY';
    $('pmHint').textContent = NET.ready ? `Waiting for ${setup.teams[0].name}...` : '';
  } else {
    if (cs) cs.classList.remove('hidden');
    kb.disabled = !NET.guestReady;
    kb.textContent = NET.guestReady ? 'KICK OFF' : 'WAITING...';
    $('pmHint').textContent = NET.guestReady ? `${setup.teams[1].name} is ready` : `Waiting for ${setup.teams[1].name}...`;
  }
}
function escapeHtml(s) { return s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
$('kickoffBtn').addEventListener('click', () => {
  if (NET && NET.role === 'guest') { NET.ready = !NET.ready; NET.room.send({ t: 'ready', v: NET.ready, f: setup.teams[1].formation }); updateOnlineButtons(); return; }
  if (NET && NET.role === 'host' && !NET.guestReady) return;
  unlock(); startMatch();
});

// ---------- counter designs for a match ----------
function cleanDesign(d) {
  if (!d || !DESIGNS.some(x => x.id === d.d)) return null;
  return { d: d.d, av: AVATARS.some(a => a.id === d.av) ? d.av : 'ananse' };
}
function localDesigns() {
  const mine = ACC.me ? cleanDesign({ d: ACC.me.design || 'classic', av: ACC.me.avatar }) : null;
  if (NET && NET.role === 'host') return [mine, cleanDesign(NET.guestDesign)];
  return [mine, null];
}
// ---------- rematch (online) ----------
function showRematch() {
  if (!NET) { $('rematchBar').classList.add('hidden'); return; }
  NET.rm = NET.rm || [false, false];
  $('rematchBar').classList.remove('hidden');
  const me = myTeam(), them = 1 - me;
  const other = M ? M.teams[them].name : 'Your friend';
  $('rematchBtn').disabled = NET.rm[me];
  $('rematchText').textContent = NET.rm[me] && NET.rm[them] ? 'Starting...' : NET.rm[me] ? `Waiting for ${other}...` : NET.rm[them] ? `${other} wants a rematch!` : 'Play again with the same friend';
}
function rematchVote(team) {
  if (!NET) return;
  NET.rm = NET.rm || [false, false];
  NET.rm[team] = true;
  if (NET.role === 'host') {
    NET.room.send({ t: 'rematch', rm: NET.rm });
    if (NET.rm[0] && NET.rm[1]) {
      NET.rm = [false, false];
      coinTeam = fairRandom() < 0.5 ? 0 : 1;
      setTimeout(() => { if (NET) { unlock(); startMatch(); } }, 600);
    }
  }
  showRematch();
}
$('rematchBtn').addEventListener('click', () => {
  if (!NET) return;
  if (NET.role === 'guest') { NET.room.send({ t: 'rematch' }); NET.rm = NET.rm || [false, false]; NET.rm[1] = true; showRematch(); }
  else rematchVote(0);
});

// ---------- match setup ----------
function newStats() { return { presses: 0, touches: 0, shots: 0, onTarget: 0, saves: 0, fouls: 0, goals: 0 }; }

function startMatch(preset) {
  if (preset) {
    // the friend's phone in an online match: use exactly what the host chose
    Object.assign(setup, preset.setup);
    setup.teams = preset.setup.teams;
    coinTeam = preset.coin;
  }
  const st = STADIUMS[setup.stadium];
  renderer.setStadium(st);
  renderer.setWeather(setup.weather);
  applyTeamColours();
  renderer.resize();
  const avoid = [];
  const teams = preset ? preset.teams : setup.teams.map((t, ti) => {
    const slots = FORMATIONS[t.formation];
    const names = pickNames(slots.length, Math.random, avoid);
    avoid.push(...names);
    return {
      name: t.name, short: shortName(t.name), formation: t.formation,
      players: slots.map((s, i) => ({ num: s[3], name: names[i] }))
    };
  });
  const engine = new Engine();
  engine.buildTeams(teams);
  engine.fricMul = setup.weather === 'rain' ? 1.35 : 1;
  engine.resetFormation(teams);
  const halfLen = setup.minutes * 60;   // the chosen minutes are for EACH half
  M = {
    engine, teams, mode: setup.mode, kind: setup.kind, target: setup.kind === 'first' ? setup.goals : null,
    score: [0, 0], half: 1, halfLen, clock: halfLen, kickoffFirst: coinTeam,
    cpuTeam: setup.mode === 'cpu' || setup.mode === 'shootout' ? 1 : null, autoKeeper: false, online: !!NET, level: setup.level, cpu: null, penHistory: [0, 0, 0],
    fouls: [0, 0], stats: [[newStats(), newStats()], [newStats(), newStats()]],
    players: {}, goals: [], touches: [], phase: 'aim', turn: null, shot: null, frames: [],
    calls: [], callTimer: 0, afterCalls: null, replayIdx: 0, pen: null, so: null, paused: false
  };
  engine.bodies.forEach(b => { M.players[b.id] = { touches: 0, goals: 0, assists: 0, presses: 0, xp: 0 }; });
  M.obj = [{}, {}];
  // counter designs: each logged-in player's own design (the computer and guests without accounts use Classic)
  const designs = preset && preset.designs ? preset.designs.map(cleanDesign) : localDesigns();
  designs.forEach((d, t) => setTeamDesign(t, d ? d.d : 'classic', d && d.d === 'avatar' ? avatarSVG(d.av, 'cd' + t) : null));
  M.designs = designs;
  // keepers dive by themselves: the computer's keeper as good as its level, everyone else's at Amateur standard
  engine.keeperSkill = [KEEPER_SKILL.amateur, M.cpuTeam === 1 ? KEEPER_SKILL[M.level] : KEEPER_SKILL.amateur];
  hideScreens();
  $('rematchBar').classList.add('hidden');
  if (NET) { NET.rm = [false, false]; NET.ready = false; NET.guestReady = false; }
  screenStack = ['home'];
  $('badgeA').textContent = teams[0].short; $('badgeB').textContent = teams[1].short;
  if (NET) {
    $('netBadge').classList.remove('hidden');
    $('netBadge').textContent = `Online · code ${NET.code}`;
    if (NET.role === 'host') NET.room.send({ t: 'start', teams, coin: coinTeam, designs, setup: { stadium: setup.stadium, weather: setup.weather, kind: setup.kind, minutes: setup.minutes, goals: setup.goals, mode: 'online', teams: setup.teams } });
    else { $('hud').classList.remove('hidden'); M.phase = 'wait'; sfx.whistle(true); return; }
  }
  if (M.mode === 'shootout') { startShootout(coinTeam); return; }
  $('hud').classList.remove('hidden');
  sfx.whistle(true);
  kickoffTurn(coinTeam);
}

function setTurn(team, presses) {
  M.turnCount = (M.turnCount || 0) + 1;
  M.turn = { team, presses, timer: TURN_TIME };
  M.phase = 'aim';
  selectedId = null; aim = null;
  setCurve(0);
  resetPlunger();
  M.cpu = team === M.cpuTeam ? { stage: 'wait', t: 0, started: false, choice: undefined } : null;
}
function isCpuTurn() { return !!(M && M.cpu); }
// ---------- the computer's turn ----------
// Its thinking runs in a background worker so the screen never freezes.
// It waits at least a moment, shows its aim line, then presses.
let aiWorker = null, aiJob = 0;
try {
  aiWorker = new Worker(new URL('./ai-worker.js', import.meta.url), { type: 'module' });
  aiWorker.onmessage = ev => {
    if (!M || !M.cpu || ev.data.job !== M.cpu.job) return;
    M.cpu.choice = ev.data.choice;
  };
  aiWorker.onerror = () => { aiWorker = null; };
} catch (e) { aiWorker = null; }

function startCpuThinking() {
  const c = M.cpu;
  c.job = ++aiJob;
  const msg = { bodies: M.engine.bodies, ball: M.engine.ball, fricMul: M.engine.fricMul, team: M.turn.team, level: M.level, maxSpeed: MAX_SPEED, onlyId: M.turn.onlyId ?? null, kickoff: !!M.turn.kickoff, keeperSkill: M.engine.keeperSkill, job: c.job };
  if (aiWorker) {
    try { aiWorker.postMessage(JSON.parse(JSON.stringify(msg))); return; } catch (e) { aiWorker = null; }
  }
  // no worker available: think on the main thread (a short pause)
  setTimeout(() => { if (M && M.cpu && M.cpu.job === msg.job) M.cpu.choice = search(M.engine, msg.team, msg.level, MAX_SPEED, msg.onlyId, msg.kickoff); }, 30);
}

function cpuUpdate(dt) {
  const c = M.cpu;
  if (c.stage === 'wait') {
    c.t += dt;
    if (!c.started) { c.started = true; startCpuThinking(); }
    if (c.choice !== undefined && c.t >= LEVELS[M.level].think) {
      if (!c.choice) { M.cpu = null; M.turn.timer = 0; return; }
      selectedId = c.choice.id; aim = { x: c.choice.dx, z: c.choice.dz };
      setCurve(c.choice.curve);
      c.stage = 'show'; c.t = 0.55;
    }
    return;
  }
  if (c.stage === 'show') {
    c.t -= dt;
    if (c.t <= 0) {
      const ch = c.choice;
      M.cpu = null;
      selectedId = ch.id; aim = { x: ch.dx, z: ch.dz };
      curve = ch.curve;
      firePress(ch.power);
    }
  }
}

// ---------- input on the pitch ----------
let pointerMode = null;
canvas.addEventListener('pointerdown', e => {
  if (M && !M.paused && M.phase === 'setpiece' && M.sp) { if (spGrab(e.clientX, e.clientY)) { canvas.setPointerCapture(e.pointerId); pointerMode = 'sp'; } return; }
  if (!M || M.paused || M.phase !== 'aim' || isCpuTurn() || notMyTurn()) return;
  canvas.setPointerCapture(e.pointerId);
  if (gkGrab(e.clientX, e.clientY)) { pointerMode = 'gk'; return; }
  const own = M.engine.counters().filter(b => b.team === M.turn.team && (M.turn.onlyId == null || b.id === M.turn.onlyId));
  let best = null, bd = 1e9;
  for (const b of own) {
    const s = renderer.screenOf(b);
    const d = Math.hypot(s[0] - e.clientX, s[1] - e.clientY);
    if (d < bd) { bd = d; best = b; }
  }
  const pick = Math.max(26, renderer.k * 30);
  if (best && bd < pick) {
    if (selectedId !== best.id) {
      selectedId = best.id;
      const ball = M.engine.ball;
      aim = norm2(ball.x - best.x, ball.z - best.z);
      sfx.tick();
    }
    pointerMode = 'aim';
    return;
  }
  if (selectedId != null) { pointerMode = 'aim'; aimAt(e.clientX, e.clientY); }
});
canvas.addEventListener('pointermove', e => { if (pointerMode === 'gk') gkMove(e.clientX, e.clientY); else if (pointerMode === 'aim') aimAt(e.clientX, e.clientY); else if (pointerMode === 'sp' && M && M.sp) spMove(e.clientX, e.clientY); });
canvas.addEventListener('pointerup', () => { if (pointerMode === 'sp' && M && M.sp) spDrop(); if (pointerMode === 'gk' && NET && NET.role === 'guest' && M) gkSend(); gkDrag = null; pointerMode = null; });
canvas.addEventListener('pointercancel', () => { pointerMode = null; });

function aimAt(x, y) {
  const b = M.engine.byId(selectedId);
  if (!b) return;
  const p = renderer.unproject(x, y);
  if (!p) return;
  const dx = p.x - b.x, dz = p.z - b.z;
  if (Math.hypot(dx, dz) < b.r * 1.2) return;
  aim = kickoffAim(norm2(dx, dz));
}
function norm2(x, z) { const l = Math.hypot(x, z) || 1; return { x: x / l, z: z / l }; }

// ---------- plunger ----------
const knob = $('knob'), track = $('track');
let pull = null;
// How the spring turns a pull into power. Sensitivity 3 (the default) is gentle and even: pull halfway for about half power.
// Higher sensitivity reaches full power with a shorter pull.
function fullAt() { return 1 - (settings.sens - 1) * 0.05; }
function pullCurve() { return Math.max(0.85, 1.2 - (settings.sens - 1) * 0.04); }
// the lever shows only when this phone has something to pull (one rule, checked every frame, so it can never get stuck hidden)
function leverForPenalty(p) {
  if (!p) return false;
  if (p.stage === 'kick-pull') return penMine(p);
  if (p.stage === 'kick-side') return penMine(p);
  if (p.stage === 'both') return penRole(p) === 'kick' && !p.kickSent;
  return false;
}
// The aim arrow belongs only to the player whose turn it is. When your turn starts, the counter nearest the ball
// is picked for you with the arrow pointing at the ball (tap another counter to change it).
function syncSelection() {
  if (!M || M.phase !== 'aim' || !M.turn || M.paused) return;
  if (M.cpu) return;
  if (notMyTurn()) { if (selectedId != null && pointerMode !== 'aim') { selectedId = null; aim = null; } return; }
  if (NET && NET.waiting) return;
  const E = M.engine, t = M.turn.team;
  const cur = selectedId != null ? E.byId(selectedId) : null;
  if (cur && !cur.removed && cur.team === t) { if (!aim) aim = kickoffAim(norm2(E.ball.x - cur.x, E.ball.z - cur.z)); return; }
  let b = M.turn.onlyId != null ? E.byId(M.turn.onlyId) : null;
  if (!b) b = E.counters().filter(c => c.team === t && !c.removed && c.pos !== 'GK')
    .sort((a, c) => Math.hypot(a.x - E.ball.x, a.z - E.ball.z) - Math.hypot(c.x - E.ball.x, c.z - E.ball.z))[0];
  if (!b) return;
  selectedId = b.id;
  aim = kickoffAim(norm2(E.ball.x - b.x, E.ball.z - b.z));
}
function syncLever() {
  if (!M) return;
  syncSelection();
  const show = M.phase === 'penalty' ? leverForPenalty(M.pen) : !M.pen;
  $('plunger').classList.toggle('hidden', !show);
  $('plunger').classList.toggle('disabled', !plungerEnabled());
}
function plungerEnabled() {
  if (!M || M.paused) return false;
  if (M.phase === 'aim') return selectedId != null && !isCpuTurn() && !notMyTurn();
  if (M.phase === 'penalty') return !!M.pen && (M.pen.stage === 'kick-pull' && penMine(M.pen) || leverForPenalty(M.pen) && M.pen.kickSide != null);
  return false;
}
function setKnob(frac) {
  const th = track.clientHeight;
  knob.style.top = (frac * (th - 16) - 6) + 'px';
  $('trackShade').style.top = (frac * th) + 'px';
  $('spring').style.height = Math.max(0, frac * th - 4) + 'px';
  const power = Math.pow(Math.min(1, frac / fullAt()), pullCurve());
  $('powerPct').textContent = Math.round(power * 100) + '%';
  knob.setAttribute('aria-valuenow', String(Math.round(power * 100)));
  return power;
}
function resetPlunger() {
  knob.style.transition = 'top .18s cubic-bezier(.3,1.6,.5,1)';
  setKnob(0);
  setTimeout(() => { knob.style.transition = ''; }, 200);
}
track.addEventListener('pointerdown', e => {
  if (!plungerEnabled()) return;
  e.preventDefault();
  track.setPointerCapture(e.pointerId);
  knob.style.transition = '';
  pull = { frac: 0, power: 0 };
});
track.addEventListener('pointermove', e => {
  if (!pull) return;
  const r = track.getBoundingClientRect();
  pull.frac = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
  pull.power = setKnob(pull.frac);
});
function endPull() {
  if (!pull) return;
  const p = pull; pull = null;
  resetPlunger();
  if (p.frac < 0.06) return;          // pushed back to the top: cancelled
  if (M.phase === 'aim') firePress(p.power);
  else if (M.phase === 'penalty') penaltyKick(p.power);
}
track.addEventListener('pointerup', endPull);
track.addEventListener('pointercancel', endPull);
knob.addEventListener('keydown', e => {
  // keyboard: arrow down to build power, Enter to release
  if (!plungerEnabled()) return;
  if (!pull) pull = { frac: 0, power: 0 };
  if (e.key === 'ArrowDown') { pull.frac = Math.min(1, pull.frac + 0.08); pull.power = setKnob(pull.frac); e.preventDefault(); }
  if (e.key === 'ArrowUp') { pull.frac = Math.max(0, pull.frac - 0.08); pull.power = setKnob(pull.frac); e.preventDefault(); }
  if (e.key === 'Enter' || e.key === ' ') { endPull(); e.preventDefault(); }
});

// ---------- curve control ----------
const curveTrack = $('curveTrack');
let curveDrag = false;
function setCurve(v) {
  curve = Math.abs(v) < 0.08 ? 0 : Math.max(-1, Math.min(1, v));
  const r = curveTrack.clientWidth / 2 - 11;
  $('curveBall').style.transform = `translateX(${curve * Math.max(0, r)}px)`;
  $('curveVal').textContent = curve === 0 ? 'Straight' : `${curve < 0 ? 'Left' : 'Right'} ${Math.round(Math.abs(curve) * 100)}%`;
  curveTrack.setAttribute('aria-valuenow', String(Math.round(curve * 100)));
}
function curveEnabled() { return M && !M.paused && M.phase === 'aim' && selectedId != null && !isCpuTurn() && !notMyTurn(); }
function curveFromX(x) {
  const r = curveTrack.getBoundingClientRect();
  setCurve(((x - r.left) / r.width - 0.5) * 2 * 1.08);
}
curveTrack.addEventListener('pointerdown', e => {
  if (!curveEnabled()) return;
  e.preventDefault(); curveTrack.setPointerCapture(e.pointerId); curveDrag = true; curveFromX(e.clientX);
});
curveTrack.addEventListener('pointermove', e => { if (curveDrag) curveFromX(e.clientX); });
curveTrack.addEventListener('pointerup', () => { curveDrag = false; });
curveTrack.addEventListener('pointercancel', () => { curveDrag = false; });
curveTrack.addEventListener('dblclick', () => { if (curveEnabled()) setCurve(0); });
curveTrack.addEventListener('keydown', e => {
  if (!curveEnabled()) return;
  if (e.key === 'ArrowLeft') { setCurve(curve - 0.1); e.preventDefault(); }
  if (e.key === 'ArrowRight') { setCurve(curve + 0.1); e.preventDefault(); }
});

// ---------- pressing a counter ----------
// how hard and how bent a press is (the same sums on both phones in an online match)
function pressParams(power, crv) {
  // hard presses bend a little less: full power keeps 70% of the curve
  return { speed: MAX_SPEED * (0.08 + 0.92 * power), curveEff: crv * (1 - 0.3 * Math.max(0, (power - 0.45) / 0.55)) };
}
function newSeed() { return (fairRandom() * 4294967296) | 0; }

function firePress(power, seed = null) {
  const b = M.engine.byId(selectedId);
  if (!b || !aim) return;
  aim = kickoffAim(aim);
  if (NET && NET.role === 'guest') {
    // online, your own press starts moving on your phone at once; the host's phone checks it
    const E = M.engine, pp = pressParams(power, curve), sd = newSeed();
    if (NET.restTarget) { E.importState(NET.restTarget); NET.restTarget = null; }
    E.takeEvents();
    E.fire(b, aim.x, aim.z, pp.speed, pp.curveEff, sd);
    NET.sim = { seed: sd, k: 0, acc: 0, hist: new Map(), pend: new Map(), own: true, at: performance.now(), done: false };
    NET.room.send({ t: 'press', id: b.id, dx: aim.x, dz: aim.z, power, curve, seed: sd });
    sfx.press();
    selectedId = null; NET.waiting = true;
    return;
  }
  const { speed, curveEff } = pressParams(power, curve);
  M.engine.takeEvents();
  const sd = seed == null ? newSeed() : seed | 0;
  const before = NET && NET.role === 'host' ? M.engine.exportState() : null;
  M.engine.fire(b, aim.x, aim.z, speed, curveEff, sd);
  if (before) {
    // tell the friend's phone exactly what was pressed, so it plays the same move straight away
    NET.room.send({ t: 'shot', seed: sd, id: b.id, dx: aim.x, dz: aim.z, speed, curve: curveEff, s: before });
    NET.k = 0;
  }
  M.shot = {
    team: b.team, pressed: b.id, hitBall: false, foul: null, goal: null, goalkick: null,
    outs: [], keeperTouch: false, enteredBox: false, time: 0, curve, keeper: null
  };
  const pp = M.players[b.id]; pp.presses++; if (pp.presses <= XP.pressCap) pp.xp += XP.press;
  M.turn.presses--;
  M.stats[b.team][M.half - 1].presses++;
  M.frames = [];
  M.phase = 'moving';
  selectedId = null;
  sfx.press();
  if (settings.vibrate && navigator.vibrate) navigator.vibrate(25);
}

function processEvents() {
  const E = M.engine, shot = M.shot;
  for (const ev of E.takeEvents()) {
    if (ev.type === 'contact') {
      const a = E.byId(ev.a), b = E.byId(ev.b);
      sfx.click(ev.strength);
      const ballHit = a.kind === 'ball' ? b : b.kind === 'ball' ? a : null;
      if (ballHit) {
        M.stats[ballHit.team][M.half - 1].touches++;
        M.players[ballHit.id].touches++;
        M.players[ballHit.id].xp += XP.touch;
        M.touches.push(ballHit.id);
        if (M.touches.length > 6) M.touches.shift();
        if (ballHit.id === shot.pressed) shot.hitBall = true;
        if (ballHit.pos === 'GK' && ballHit.team !== shot.team && shot.enteredBox) { shot.keeperTouch = true; shot.keeper = ballHit; }
      } else if (!shot.foul && !shot.hitBall && (a.id === shot.pressed || b.id === shot.pressed)) {
        const other = a.id === shot.pressed ? b : a;
        const me = a.id === shot.pressed ? a : b;
        if (other.team !== me.team) shot.foul = { x: me.x, z: me.z, victim: other.id };
      }
    } else if (ev.type === 'goal') { if (shot.goal == null) { shot.goal = ev.side; shot.goalAt = M.frames.length; } }
    else if (ev.type === 'goalkick') { if (shot.goalkick == null) shot.goalkick = ev.side; sfx.ooh(); }
    else if (ev.type === 'out') { shot.outs.push(ev.id); }
    else if (ev.type === 'wall') sfx.wall();
    else if (ev.type === 'post') sfx.post();
  }
  // shot detection: ball moving into the opposing box towards goal
  const ball = E.ball;
  const att = shot.team;
  const towards = att === 0 ? ball.vx > 150 : ball.vx < -150;
  if (towards && E.inBox(1 - att, ball.x, ball.z)) shot.enteredBox = true;
}

// ---------- corner kicks ----------
// A winger comes to take it. Six counters from each side are placed in the box for you; you can then
// drag any of them anywhere inside the 18-yard box (never into the 6-yard box). Only the taker may press.
const SP_ATTACK = [[118, -45], [132, 52], [96, -128], [146, -2], [100, 118], [150, -96]];  // [in from the goal line, across]
const SP_DEFEND = [[80, -62], [80, 62], [86, 0], [112, -96], [112, 96], [128, 22]];
const SP_COUNT = 6;
function startCorner(att, def, cx, cz) {
  const E = M.engine;
  const x0 = def === 0 ? 0 : L, sgn = def === 0 ? 1 : -1;
  const side = cz < W / 2 ? -1 : 1;
  const outfield = E.counters().filter(b => b.team === att && b.pos !== 'GK');
  const wingers = outfield.filter(b => b.num === 7 || b.num === 11);
  const pool = wingers.length ? wingers : outfield;
  const taker = pool.slice().sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz))[0];
  const tx = x0 + sgn * SPOT_D, tz = W / 2;
  const d = Math.hypot(tx - cx, tz - cz) || 1;
  taker.x = cx - (tx - cx) / d * (taker.r + BALL_R + 1);
  taker.z = cz - (tz - cz) / d * (taker.r + BALL_R + 1);
  taker.vx = taker.vz = 0;
  M.sp = { att, def, takerId: taker.id, x0, sgn, side, stage: 'attack', picks: [], timer: 30, cx, cz, drag: null };
  M.cornerLive = true; M.cornerDef = def;
  M.phase = 'setpiece';
  selectedId = null;
  spStage();
}
// inside the 18-yard box but outside the 6-yard box?
function spAllowed(x, z) {
  const sp = M.sp, r = COUNTER_R;
  const inX = sp.sgn * (x - sp.x0);
  const inBox = inX > r && inX < BOX_D - r && Math.abs(z - W / 2) < BOX_HALF - r;
  const inSix = inX < SIX_D + r + 1 && Math.abs(z - W / 2) < SIX_HALF + r;
  return inBox && !inSix;
}
function spClamp(x, z) {
  const sp = M.sp, r = COUNTER_R;
  let inX = Math.min(BOX_D - r - 1, Math.max(r + 1, sp.sgn * (x - sp.x0)));
  let dz = Math.min(BOX_HALF - r - 1, Math.max(-(BOX_HALF - r - 1), z - W / 2));
  if (inX < SIX_D + r + 1 && Math.abs(dz) < SIX_HALF + r) {
    // nearest way out of the 6-yard box: forwards or sideways
    const fwd = SIX_D + r + 2 - inX, sideways = SIX_HALF + r + 2 - Math.abs(dz);
    if (fwd <= sideways) inX = SIX_D + r + 2; else dz = Math.sign(dz || 1) * (SIX_HALF + r + 2);
  }
  return { x: sp.x0 + sp.sgn * inX, z: W / 2 + dz };
}
function spFree(b, x, z) {
  // the closest allowed spot to (x, z) that does not sit on another counter or the ball
  const E = M.engine;
  for (let ring = 0; ring < 14; ring++) {
    const steps = ring ? ring * 8 : 1;
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      const p = spClamp(x + Math.cos(a) * ring * 9, z + Math.sin(a) * ring * 9);
      const clash = E.all().some(o => o !== b && Math.hypot(o.x - p.x, o.z - p.z) < o.r + b.r + 1);
      if (!clash) return p;
    }
  }
  return spClamp(x, z);
}
function spPlace(team, spots) {
  const E = M.engine, sp = M.sp;
  const ids = cpuCornerPicks(E, team, team === sp.att, SP_COUNT, sp.takerId, sp.x0);
  ids.forEach((id, i) => {
    const b = E.byId(id);
    b.x = -999; b.z = -999;   // lift it off the pitch while we find its spot
    const p = spFree(b, sp.x0 + sp.sgn * spots[i][0], W / 2 + spots[i][1] * -sp.side);
    b.x = p.x; b.z = p.z; b.vx = b.vz = 0;
  });
  sp.picks = ids;
}
function spStage() {
  const sp = M.sp;
  const team = sp.stage === 'attack' ? sp.att : sp.def;
  spPlace(team, sp.stage === 'attack' ? SP_ATTACK : SP_DEFEND);
  sp.timer = 30;
  if (team === M.cpuTeam) { spConfirm(); return; }
  if (NET && team !== myTeam()) { $('spPanel').classList.add('hidden'); return; }   // the other phone sets this side up
  $('spPanel').classList.remove('hidden');
  $('spTitle').textContent = sp.stage === 'attack' ? 'CORNER KICK' : 'DEFEND THE CORNER';
  $('spText').textContent = `${M.teams[team].name}: drag your counters into place, then tap Done.`;
  $('spDone').disabled = false;
}
function spGrab(x, y) {
  const sp = M.sp;
  const team = sp.stage === 'attack' ? sp.att : sp.def;
  let best = null, bd = 1e9;
  for (const b of M.engine.counters()) {
    if (b.team !== team || b.pos === 'GK' || b.id === sp.takerId) continue;
    const p = renderer.screenOf(b);
    const dd = Math.hypot(p[0] - x, p[1] - y);
    if (dd < bd) { bd = dd; best = b; }
  }
  if (!best || bd > Math.max(26, renderer.k * 32)) return false;
  if (NET && team !== myTeam()) return false;
  sp.drag = best.id;
  sfx.tick();
  return true;
}
function spMove(x, y) {
  const sp = M.sp;
  const b = M.engine.byId(sp.drag);
  const p = renderer.unproject(x, y);
  if (!b || !p) return;
  const c = spClamp(p.x, p.z);
  b.x = c.x; b.z = c.z;
}
function spDrop() {
  const sp = M.sp;
  const b = M.engine.byId(sp.drag);
  sp.drag = null;
  if (!b) return;
  const p = spFree(b, b.x, b.z);
  b.x = p.x; b.z = p.z;
  if (!sp.picks.includes(b.id)) sp.picks.push(b.id);
}
function spConfirm() {
  const sp = M.sp;
  $('spPanel').classList.add('hidden');
  if (sp.stage === 'attack') { sp.stage = 'defend'; spStage(); return; }
  const E = M.engine;
  const taker = E.byId(sp.takerId);
  M.sp = null;
  setTurn(sp.att, 1);
  M.turn.onlyId = taker.id;
  if (!M.cpu) { selectedId = taker.id; aim = norm2(sp.x0 + sp.sgn * SPOT_D - taker.x, W / 2 - taker.z); }
}
$('spAuto').addEventListener('click', () => { if (!M || !M.sp) return; if (NET && NET.role === 'guest') NET.room.send({ t: 'spreset' }); else spStage(); });
$('spDone').addEventListener('click', () => {
  if (!M || !M.sp) return;
  if (NET && NET.role === 'guest') {
    const mine = M.engine.counters().filter(b => b.team === 1).map(b => [b.id, Math.round(b.x * 10) / 10, Math.round(b.z * 10) / 10]);
    NET.room.send({ t: 'sp', pos: mine });
    $('spPanel').classList.add('hidden'); NET.spSent = true;
    return;
  }
  spConfirm();
});

// ---------- goal kicks ----------
// The keeper always takes a goal kick. A normal goal kick keeps everyone where they are.
// After a missed or saved penalty, both teams first go back to a mixed-up version of their formation.

// Push apart any counters that sit on top of each other (keepers stay put).
function separateCounters() {
  const E = M.engine;
  for (let pass = 0; pass < 30; pass++) {
    let moved = false;
    const all = E.counters();
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01, min = a.r + b.r + 4;
      if (d >= min) continue;
      const push = (min - d) / 2, nx = dx / d, nz = dz / d;
      if (a.pos !== 'GK') { a.x -= nx * push; a.z -= nz * push; }
      if (b.pos !== 'GK') { b.x += nx * push; b.z += nz * push; }
      for (const c of [a, b]) { c.x = Math.min(L - c.r, Math.max(c.r, c.x)); c.z = Math.min(W - c.r, Math.max(c.r, c.z)); }
      moved = true;
    }
    if (!moved) break;
  }
}
// Goal kicks: no outfield counter may wait inside the kicking team's 18-yard box. Any that are there move out
// to the edge of the box (the line), keeping roughly their place along it.
function clearBoxForGoalKick(team) {
  const E = M.engine;
  for (let round = 0; round < 4; round++) {
    let moved = 0;
    for (const b of E.counters()) {
      if (b.pos === 'GK') continue;
      const inZ = Math.abs(b.z - W / 2) < BOX_HALF + b.r;
      const inX = team === 0 ? b.x < BOX_D + b.r : b.x > L - BOX_D - b.r;
      if (!inZ || !inX) continue;
      b.x = team === 0 ? BOX_D + b.r + 3 + fairRandom() * 12 : L - BOX_D - b.r - 3 - fairRandom() * 12;
      b.z = Math.min(W - b.r, Math.max(b.r, b.z + (fairRandom() - 0.5) * 40));
      b.vx = b.vz = 0; moved++;
    }
    if (!moved) break;
    separateCounters();
  }
}

// Formation positions shaken up a little, with at most one outfield counter per team inside each penalty box.
function spreadFormation() {
  const E = M.engine;
  E.resetFormation(M.teams);
  const outfield = E.counters().filter(b => b.pos !== 'GK');
  for (const b of outfield) {
    b.x = Math.min(L - 60, Math.max(60, b.x + (fairRandom() - 0.5) * 150));
    b.z = Math.min(W - 30, Math.max(30, b.z + (fairRandom() - 0.5) * 150));
  }
  const inBoxOf = (b, side) => Math.abs(b.z - W / 2) < BOX_HALF + b.r && (side === 0 ? b.x < BOX_D + b.r : b.x > L - BOX_D - b.r);
  for (const side of [0, 1]) for (const team of [0, 1]) {
    const inside = shuffle(outfield.filter(b => b.team === team && inBoxOf(b, side)));
    for (const b of inside.slice(1)) {
      b.x = side === 0 ? BOX_D + b.r + 15 + fairRandom() * 90 : L - BOX_D - b.r - 15 - fairRandom() * 90;
    }
  }
  separateCounters();
}
function setupGoalKick(team, reset) {
  const E = M.engine;
  if (reset) spreadFormation();
  clearBoxForGoalKick(team);
  const gx = team === 0 ? SIX_D : L - SIX_D;
  E.placeBall(gx, W / 2);
  const gk = E.counters().find(b => b.team === team && b.pos === 'GK');
  if (gk) {
    // the keeper starts on his goal line, a little way behind the ball; both can be dragged round the 6-yard box
    gk.x = team === 0 ? gk.r + 2 : L - gk.r - 2;
    gk.z = W / 2; gk.vx = gk.vz = 0;
  }
  return gk;
}
function goalKickTurn(team, gk, presses) {
  setTurn(team, presses);
  if (!gk || gk.removed) return;
  M.turn.onlyId = gk.id; M.turn.gk = true;
  if (!M.cpu) { selectedId = gk.id; aim = norm2(M.engine.ball.x - gk.x, M.engine.ball.z - gk.z); }
}
// ---------- goal kick: drag the keeper or the ball anywhere inside the 6-yard box ----------
function sixClamp(team, x, z, r) {
  const x0 = team === 0 ? r : L - SIX_D, x1 = team === 0 ? SIX_D : L - r;
  return { x: Math.min(x1, Math.max(x0, x)), z: Math.min(W / 2 + SIX_HALF - r, Math.max(W / 2 - SIX_HALF + r, z)) };
}
// move the keeper ('gk') or the ball to (x, z); refused if the two would overlap
function gkPlace(what, x, z) {
  const E = M.engine, gk = E.byId(M.turn.onlyId), ball = E.ball;
  if (!gk) return false;
  const body = what === 'ball' ? ball : gk, other = what === 'ball' ? gk : ball;
  const p = sixClamp(M.turn.team, x, z, body.r);
  if (Math.hypot(p.x - other.x, p.z - other.z) < body.r + other.r + 2) return false;
  if (E.counters().some(o => o !== gk && o !== body && Math.hypot(o.x - p.x, o.z - p.z) < o.r + body.r + 1)) return false;
  body.x = p.x; body.z = p.z; body.vx = body.vz = 0;
  if (selectedId === gk.id) aim = norm2(ball.x - gk.x, ball.z - gk.z);
  return true;
}
let gkDrag = null;
function gkGrab(cx, cy) {
  if (!M.turn || !M.turn.gk || M.cpu || notMyTurn()) return false;
  const E = M.engine, gk = E.byId(M.turn.onlyId);
  if (!gk) return false;
  const pick = Math.max(24, renderer.k * 26);
  const sb = renderer.screenOf(E.ball), sg = renderer.screenOf(gk);
  const db = Math.hypot(sb[0] - cx, sb[1] - cy), dg = Math.hypot(sg[0] - cx, sg[1] - cy);
  if (Math.min(db, dg) > pick) return false;
  gkDrag = { what: db < dg ? 'ball' : 'gk', sent: 0 };
  selectedId = gk.id;
  return true;
}
function gkMove(cx, cy) {
  const p = renderer.unproject(cx, cy);
  if (!p || !gkDrag) return;
  gkPlace(gkDrag.what, p.x, p.z);
  if (NET && NET.role === 'guest') {
    const now = performance.now();
    if (now - gkDrag.sent > 90) { gkDrag.sent = now; gkSend(); }
  }
}
function gkSend() {
  const E = M.engine, gk = E.byId(M.turn.onlyId);
  if (gk) NET.room.send({ t: 'gkpos', gx: gk.x, gz: gk.z, bx: E.ball.x, bz: E.ball.z });
}

// ---------- free kick with a wall ----------
// The ball goes where the foul happened. Three counters of the team that fouled form a wall between the ball and their goal.
function setupFreeKick(fk, kickTeam) {
  const E = M.engine, wallTeam = 1 - kickTeam;
  const bx = Math.min(L - 20, Math.max(20, fk.x)), bz = Math.min(W - 20, Math.max(20, fk.z));
  E.placeBall(bx, bz);
  const gx = kickTeam === 0 ? L : 0, gz = W / 2;
  const dist = Math.hypot(gx - bx, gz - bz) || 1;
  const dx = (gx - bx) / dist, dz = (gz - bz) / dist;
  const gap = Math.min(70, dist - 40);
  const cx = bx + dx * gap, cz = bz + dz * gap;
  const px = -dz, pz = dx;
  const wall = E.counters().filter(b => b.team === wallTeam && b.pos !== 'GK')
    .sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz)).slice(0, 3);
  wall.forEach((b, i) => {
    const off = (i - 1) * (b.r * 2 + 2);
    b.x = Math.min(L - b.r, Math.max(b.r, cx + px * off)); b.z = Math.min(W - b.r, Math.max(b.r, cz + pz * off));
    b.vx = 0; b.vz = 0;
  });
  // keep the kicking team's counters off the wall spots
  for (const b of E.counters()) {
    if (wall.includes(b)) continue;
    for (const w of wall) {
      const d = Math.hypot(b.x - w.x, b.z - w.z);
      if (d < b.r * 2) { const k = (b.r * 2 + 2) / (d || 1); b.x = Math.min(L - b.r, Math.max(b.r, w.x + (b.x - w.x) * k)); b.z = Math.min(W - b.r, Math.max(b.r, w.z + (b.z - w.z) * k)); }
    }
  }
  // the free-kick taker: the kicking team's nearest outfield counter stands just behind the ball, facing goal
  const ball = E.ball;
  const taker = E.counters().filter(b => b.team === kickTeam && b.pos !== 'GK' && !wall.includes(b))
    .sort((a, b) => Math.hypot(a.x - bx, a.z - bz) - Math.hypot(b.x - bx, b.z - bz))[0];
  if (!taker) return null;
  const back = taker.r + ball.r + 6;
  taker.x = Math.min(L - taker.r, Math.max(taker.r, bx - dx * back)); taker.z = Math.min(W - taker.r, Math.max(taker.r, bz - dz * back));
  taker.vx = taker.vz = 0;
  // nobody else may stand on the taker's spot
  for (const b of E.counters()) {
    if (b === taker) continue;
    const d = Math.hypot(b.x - taker.x, b.z - taker.z), min = b.r + taker.r + 3;
    if (d < min) { const k = min / (d || 1); b.x = Math.min(L - b.r, Math.max(b.r, taker.x + (b.x - taker.x) * (d ? k : 1) + (d ? 0 : min))); b.z = Math.min(W - b.r, Math.max(b.r, taker.z + (b.z - taker.z) * (d ? k : 1))); }
  }
  return taker;
}
function freeKickTurn(team, taker) {
  setTurn(team, 1);
  if (!taker || taker.removed) return;
  M.turn.onlyId = taker.id;
  if (!M.cpu && !notMyTurn()) { selectedId = taker.id; aim = norm2(M.engine.ball.x - taker.x, M.engine.ball.z - taker.z); }
}

// ---------- 6-yard box rule ----------
// Only the goalkeeper may stay in his own 6-yard box. Any other counter that stops there is moved to the edge of the box.
function inOwnSix(b) {
  const inZ = Math.abs(b.z - W / 2) < SIX_HALF;
  return inZ && (b.team === 0 ? b.x < SIX_D + b.r : b.x > L - SIX_D - b.r);
}
function clearSixYardBoxes() {
  const E = M.engine;
  const moved = [];
  for (const b of E.counters()) {
    if (b.pos === 'GK' || !inOwnSix(b)) continue;
    b.x = b.team === 0 ? SIX_D + b.r + 3 : L - SIX_D - b.r - 3;
    // slide along the line until it does not sit on another counter or the ball
    for (let tries = 0; tries < 20; tries++) {
      const clash = E.all().some(o => o !== b && Math.hypot(o.x - b.x, o.z - b.z) < o.r + b.r + 1);
      if (!clash) break;
      const step = (tries % 2 ? -1 : 1) * (Math.floor(tries / 2) + 1) * (b.r * 2 + 2);
      b.z = Math.min(W - b.r, Math.max(b.r, b.z + step));
    }
    moved.push(b);
  }
}

// ---------- objectives and XP ----------
function objective(team, key, body) {
  M.obj[team][key] = (M.obj[team][key] || 0) + 1;
  if (body && M.players[body.id]) M.players[body.id].xp += XP[key];
}
function shooterOf(team) {
  for (let i = M.touches.length - 1; i >= 0; i--) {
    const b = M.engine.byId(M.touches[i]);
    if (b && b.team === team) return b;
  }
  return M.engine.byId(M.shot.pressed);
}

// ---------- calls (banners) ----------
function queueCall(title, text, style) { M.calls.push({ title, text, style }); }
function runCalls(then) {
  M.afterCalls = then;
  if (!M.calls.length) { const f = M.afterCalls; M.afterCalls = null; f(); return; }
  M.phase = 'call';
  showCall(M.calls.shift());
}
function showCall(c) {
  const el = $('call');
  el.className = c.style || '';
  $('callTitle').textContent = c.title;
  $('callText').textContent = c.text || '';
  el.classList.remove('hidden');
  void el.offsetWidth;
  M.callTimer = c.long ? 2.3 : 1.4;
  if (c.style === 'red') sfx.card();
}
function nextCall() {
  if (M.calls.length) { showCall(M.calls.shift()); return; }
  $('call').classList.add('hidden');
  const f = M.afterCalls; M.afterCalls = null;
  if (f) f();
}

// ---------- resolving a press ----------
function label(b) { return `#${b.num} ${b.name}`; }

function resolveShot() {
  const E = M.engine, shot = M.shot, team = shot.team, opp = 1 - team;
  const st = M.stats;
  let penaltyFor = null, penaltyNote = '';
  // counters that went off the pitch
  const seen = new Set();
  const outs = shot.goal != null && !shot.foul ? [] : shot.outs;
  for (const id of outs) {
    if (seen.has(id)) continue; seen.add(id);
    const b = E.byId(id);
    M.fouls[b.team]++;
    st[b.team][M.half - 1].fouls++;
    if (M.fouls[b.team] >= 3) {
      M.fouls[b.team] = 0;
      penaltyFor = 1 - b.team;
      if (b.pos === 'GK') {
        queueCall('PENALTY', `Third foul this half by ${M.teams[b.team].name}. Goalkeepers do not get cards. ${M.teams[1 - b.team].name} take a penalty.`, 'orange');
      } else if (M.half === 1 && !b.yellow) {
        b.yellow = true;
        queueCall('PENALTY + YELLOW', `Third foul this half. ${label(b)} is booked. ${M.teams[1 - b.team].name} take a penalty.`, 'gold');
      } else {
        b.removed = true;
        queueCall('PENALTY + RED', `${M.half === 1 ? 'Second yellow card' : 'Third foul of the second half'}. ${label(b)} is sent off. ${M.teams[1 - b.team].name} take a penalty.`, 'red');
      }
    } else {
      queueCall('COUNTER OUT', `${label(b)} left the pitch and is back beside the line. ${M.teams[b.team].name} fouls this half: ${M.fouls[b.team]} of 3.`, 'gold');
    }
  }
  // contact foul by the pressed counter
  let twoPresses = false, freeKick = null;
  if (shot.foul) {
    const me = E.byId(shot.pressed);
    st[team][M.half - 1].fouls++;
    // every contact foul counts towards the three fouls in a half
    M.fouls[team]++;
    if (M.fouls[team] >= 3) {
      M.fouls[team] = 0;
      penaltyFor = opp;
      if (me.pos === 'GK') queueCall('PENALTY', `Third foul · ${M.teams[opp].name}`, 'orange');
      else if (M.half === 1 && !me.yellow) { me.yellow = true; queueCall('PENALTY + YELLOW', `Third foul · ${label(me)} booked`, 'gold'); }
      else { me.removed = true; queueCall('PENALTY + RED', `${label(me)} sent off`, 'red'); }
    } else if (E.inBox(team, shot.foul.x, shot.foul.z)) {
      penaltyFor = opp;
      queueCall('PENALTY!', `Foul in the box · ${label(me)}`, 'orange');
    } else if (opp === 0 ? shot.foul.x > L * 2 / 3 : shot.foul.x < L / 3) {
      freeKick = { x: shot.foul.x, z: shot.foul.z };
      queueCall('FREE KICK', `${M.teams[opp].name} · fouls ${M.fouls[team]}/3`, 'orange');
    } else {
      twoPresses = true;
      queueCall('FOUL!', `2 presses to ${M.teams[opp].name} · fouls ${M.fouls[team]}/3`, 'orange');
    }
  }
  // stats
  if (shot.enteredBox || shot.goal != null) {
    st[team][M.half - 1].shots++;
    if (shot.goal === opp || shot.keeperTouch) st[team][M.half - 1].onTarget++;
    if (shot.keeperTouch && shot.goal == null) {
      st[opp][M.half - 1].saves++;
      objective(opp, 'save', shot.keeper);
    }
    if (shot.goal === opp || shot.keeperTouch) objective(team, 'onTarget', shooterOf(team));
  }
  // a goal
  if (shot.goal != null) {
    if (shot.foul) {
      queueCall('NO GOAL', 'Foul before the goal', 'red');
      const defending = shot.goal;
      E.placeBall(defending === 0 ? SIX_D : L - SIX_D, W / 2);
      return runCalls(() => afterPlay(penaltyFor, () => setTurn(opp, 2)));
    }
    const scorerTeam = shot.goal === 0 ? 1 : 0;
    return scoreGoal(scorerTeam, penaltyFor);
  }
  // only keepers may stay in their own 6-yard box
  clearSixYardBoxes();
  // ball over the goal line wide of the goal (only an attacker's touch can send it there: the
  // defending team's own touches bounce back in). Goal kick to the defending keeper; everyone stays where they are.
  let next;
  if (shot.goalkick != null) {
    const defending = shot.goalkick;
    const gk = setupGoalKick(defending, false);
    queueCall('GOAL KICK', M.teams[defending].name, 'blue');
    next = () => goalKickTurn(defending, gk, twoPresses && defending === opp ? 2 : 1);
  } else if (freeKick) {
    const taker = setupFreeKick(freeKick, opp);
    next = () => freeKickTurn(opp, taker);
  } else if (twoPresses) {
    next = () => setTurn(opp, 2);
  } else if (M.turn.presses > 0) {
    next = () => setTurn(team, M.turn.presses);
  } else {
    next = () => setTurn(opp, 1);
  }
  runCalls(() => afterPlay(penaltyFor, next));
}

// after a press is fully settled: half time, penalty or next turn
function afterPlay(penaltyFor, next) {
  if (penaltyFor != null) { startPenalty(penaltyFor, 'match', () => afterPlay(null, null)); return; }
  if (M.clock <= 0) { endHalf(); return; }
  if (next) next();
}

function scoreGoal(scorerTeam, penaltyFor, byPenaltyKicker) {
  const E = M.engine;
  M.score[scorerTeam]++;
  M.stats[scorerTeam][M.half - 1].goals++;
  let scorer = null, assist = null, own = false;
  if (byPenaltyKicker) scorer = byPenaltyKicker;
  else {
    const last = M.touches.length ? E.byId(M.touches[M.touches.length - 1]) : null;
    if (last && last.team === scorerTeam) {
      scorer = last;
      for (let i = M.touches.length - 2; i >= 0; i--) {
        const p = E.byId(M.touches[i]);
        if (p && p.id !== last.id) { if (p.team === scorerTeam) assist = p; break; }
      }
    } else if (last) { scorer = last; own = true; }
  }
  if (scorer && !own) { M.players[scorer.id].goals++; objective(scorerTeam, 'goal', scorer); }
  if (assist) { M.players[assist.id].assists++; objective(scorerTeam, 'assist', assist); }
  const ball = E.ball;
  const perfect = !byPenaltyKicker && !own && M.shot && M.shot.team === scorerTeam && Math.abs(ball.turned || 0) > 0.17;
  if (perfect) objective(scorerTeam, 'perfectCurve', scorer);
  const time = fmtTime(M.halfLen - Math.max(0, M.clock) + (M.half - 1) * M.halfLen);
  M.goals.push({ team: scorerTeam, scorer: scorer ? label(scorer) : 'Unknown', assist: assist ? label(assist) : null, own, half: M.half, time, pen: !!byPenaltyKicker });
  M.touches = [];
  sfx.goal();
  setTimeout(() => sfx.drums(), 500);
  const text = scorer ? (own ? `Own goal by ${label(scorer)}.` : `Number ${scorer.num}, ${scorer.name}, scores!${assist ? ` Assist: number ${assist.num}, ${assist.name}.` : ''}`) : '';
  M.calls.unshift(perfect ? { title: 'PERFECT CURVE!', text: text + ' +' + XP.perfectCurve + ' XP', style: 'orange', long: true } : { title: 'GOAL!', text, style: '', long: true });
  const conceding = 1 - scorerTeam;
  runCalls(() => {
    const finish = () => {
      if (M.target && M.score[scorerTeam] >= M.target) { fullTime(); return; }
      if (penaltyFor != null) { startPenalty(penaltyFor, 'match', () => kickoffAfterGoal(conceding)); return; }
      kickoffAfterGoal(conceding);
    };
    if (!byPenaltyKicker && M.frames.length > 20) startReplay(finish);
    else finish();
  });
}

function kickoffAfterGoal(team) {
  if (M) M.cornerLive = false;
  if (M.clock <= 0) { endHalf(); return; }
  M.engine.resetFormation(M.teams);
  sfx.whistle();
  kickoffTurn(team);
}

// ---------- kick-off ----------
// The kick-off taker stands on the far side of the ball and must pass it BACK into his own half.
// Only he may press, and only backwards. After that, normal play.
function kickoffTurn(team) {
  const E = M.engine, ball = E.ball, sx = team === 0 ? 1 : -1;   // sx: the way this team attacks
  const mine = E.counters().filter(b => b.team === team && b.pos !== 'GK');
  const taker = mine.find(b => b.num === 9) || mine.sort((a, b) => Math.hypot(a.x - ball.x, a.z - ball.z) - Math.hypot(b.x - ball.x, b.z - ball.z))[0];
  if (taker) {
    taker.x = ball.x + sx * (taker.r + ball.r + 3); taker.z = ball.z; taker.vx = taker.vz = 0;
    // the other team waits outside the centre circle
    for (const b of E.counters()) {
      if (b.team === team || b.pos === 'GK') continue;
      if (Math.hypot(b.x - ball.x, b.z - ball.z) < 95) b.x = ball.x + sx * 100;
    }
  }
  setTurn(team, 1);
  if (!taker) return;
  M.turn.onlyId = taker.id; M.turn.kickoff = true;
  if (!M.cpu) { selectedId = taker.id; aim = { x: -sx * 0.8, z: 0.6 }; }
}
// On a kick-off the aim must point back towards your own goal.
function kickoffAim(a) {
  if (!a || !M || !M.turn || !M.turn.kickoff) return a;
  const back = M.turn.team === 0 ? -1 : 1;
  // at most about 55 degrees off straight back, so the taker always meets the ball
  if (a.x * back >= 0.57) return a;
  const zs = a.z >= 0 ? 1 : -1;
  return { x: back * 0.57, z: zs * Math.sqrt(1 - 0.57 * 0.57) };
}

// ---------- instant replay ----------
function startReplay(then) {
  M.phase = 'replay';
  const g = M.shot && M.shot.goalAt != null ? M.shot.goalAt : M.frames.length;
  M.frames = M.frames.slice(Math.max(0, g - 480), Math.min(M.frames.length, g + 90));
  M.replayIdx = 0;
  M.afterReplay = then;
  $('replayTag').classList.remove('hidden');
}
function endReplay() {
  $('replayTag').classList.add('hidden');
  M.frames = [];
  const f = M.afterReplay; M.afterReplay = null;
  if (f) f();
}
$('skipReplay').addEventListener('click', () => { if (NET && NET.role === 'guest') { NET.room.send({ t: 'skip' }); return; } if (M && M.phase === 'replay') endReplay(); });

function applyFrame(fr) {
  const E = M.engine;
  fr.ids.forEach((id, i) => {
    const b = E.byId(id); if (!b) return;
    b.x = fr.data[1 + i * 2]; b.z = fr.data[2 + i * 2];
  });
}

// ---------- time out ----------
function timeout() {
  const opp = 1 - M.turn.team;
  queueCall('TIME UP', `2 presses to ${M.teams[opp].name}`, 'orange');
  runCalls(() => afterPlay(null, () => setTurn(opp, 2)));
}

// ---------- halves ----------
function endHalf() {
  if (M) M.cornerLive = false;
  sfx.whistle(true);
  selectedId = null;
  if (M.half === 1) {
    M.phase = 'halftime';
    $('hud').classList.add('hidden');
    $('htStadium').textContent = STADIUMS[setup.stadium].name.toUpperCase();
    $('htScore').textContent = `${M.teams[0].name} ${M.score[0]} : ${M.score[1]} ${M.teams[1].name}`;
    $('htGoals').textContent = goalsLine(1);
    renderStats($('htStats'), 0);
    showScreen('halftime');
  } else fullTime();
}
function goalsLine(half) {
  const g = M.goals.filter(x => !half || x.half === half);
  if (!g.length) return 'No goals yet.';
  return 'Goals: ' + g.map(x => `${x.scorer}${x.own ? ' (own goal)' : ''}${x.pen ? ' (pen)' : ''}, ${x.time}`).join('; ');
}
function renderStats(el, halfIndex) {
  const rows = [['Shots', 'shots'], ['Shots on target', 'onTarget'], ['Presses', 'presses'], ['Ball touches', 'touches'], ['Saves', 'saves'], ['Fouls', 'fouls']];
  const val = (t, k) => halfIndex == null ? M.stats[t][0][k] + M.stats[t][1][k] : M.stats[t][halfIndex][k];
  el.innerHTML = rows.map(([lab, k]) => {
    const a = val(0, k), b = val(1, k);
    const tot = a + b || 1;
    return `<div class="statrow"><div class="top"><b>${a}</b><span>${lab}</span><b>${b}</b></div><div class="bars"><i style="flex:${a || (a + b ? 0 : 1)}"></i><i style="flex:${b || (a + b ? 0 : 1)}"></i></div></div>`;
  }).join('');
}
$('startSecond').addEventListener('click', startSecondHalf);
function startSecondHalf() {
  if (!M || M.phase !== 'halftime') return;
  hideScreens();
  M.half = 2; M.clock = M.halfLen; M.fouls = [0, 0];
  M.engine.resetFormation(M.teams);
  $('hud').classList.remove('hidden');
  sfx.whistle(true);
  kickoffTurn(1 - M.kickoffFirst);
}

function fullTime(afterShootout) {
  sfx.whistle(true);
  M.phase = 'fulltime';
  $('hud').classList.add('hidden');
  $('penUI').classList.add('hidden');
  if (!afterShootout && M.mode !== 'shootout' && M.score[0] === M.score[1]) {
    $('drawScore').textContent = `${M.teams[0].name} ${M.score[0]} : ${M.score[1]} ${M.teams[1].name}`;
    $('drawEndText').textContent = `The result stays ${M.score[0]} : ${M.score[1]}`;
    $('drawVotes').textContent = '';
    if (NET) { M.drawVote = { v: [null, null], left: 20 }; drawVoteText(); }
    showScreen('draw');
    return;
  }
  showResults();
}
$('drawPens').addEventListener('click', () => { if (NET && NET.role === 'host') drawVote(0, 'pens'); else if (!NET) drawChoice('pens'); });
$('drawEnd').addEventListener('click', () => { if (NET && NET.role === 'host') drawVote(0, 'end'); else if (!NET) drawChoice('end'); });
// online: both players vote. Same choice: done. Different choices: 10 seconds, then the game picks one at random.
function drawVote(team, c) {
  const dv = M && M.drawVote;
  if (!dv || M.drawDone) return;
  dv.v[team] = c;
  if (dv.v[0] && dv.v[1]) {
    if (dv.v[0] === dv.v[1]) { M.drawVote = null; drawChoice(c); return; }
    dv.left = Math.min(dv.left, 10); dv.split = true;
  }
  drawVoteText();
}
function drawVoteTick(dt) {
  const dv = M.drawVote;
  dv.left -= dt;
  if (dv.left <= 0) {
    const votes = dv.v.filter(Boolean);
    const pick = votes.length ? votes[Math.floor(fairRandom() * votes.length)] : (fairRandom() < 0.5 ? 'pens' : 'end');
    M.drawVote = null;
    drawChoice(pick);
    return;
  }
  drawVoteText();
}
function drawVoteText() {
  const dv = M.drawVote; if (!dv) return;
  const say = c => c === 'pens' ? 'Penalties' : c === 'end' ? 'End as a draw' : 'choosing...';
  const t = `${M.teams[0].name}: ${say(dv.v[0])} · ${M.teams[1].name}: ${say(dv.v[1])} · ${dv.split ? 'You disagree: random pick in ' : ''}${Math.ceil(dv.left)}s`;
  if (t !== M.drawVoteLast) { M.drawVoteLast = t; $('drawVotes').textContent = t; }
}
function drawChoice(c) {
  if (!M || M.phase !== 'fulltime' || M.so || M.drawDone) return;
  M.drawDone = true;
  if (c === 'pens') { hideScreens(); startShootout(M.kickoffFirst); } else showResults();
}

function finishObjectives() {
  if (M.xpDone) return;
  M.xpDone = true;
  const s = M.score;
  let winner = null;
  if (M.so) winner = M.so.winner; else if (s[0] !== s[1]) winner = s[0] > s[1] ? 0 : 1;
  for (const t of [0, 1]) {
    const mine = M.engine.bodies.filter(b => b.team === t && !b.removed);
    if (winner === t) { M.obj[t].win = 1; mine.forEach(b => { M.players[b.id].xp += XP.win; }); }
    if (s[1 - t] === 0 && M.mode !== 'shootout') { const gk = mine.find(b => b.pos === 'GK'); objective(t, 'cleanSheet', gk); }
  }
}
function objectivesHTML() {
  let h = '<div class="objlist">';
  for (const t of [0, 1]) {
    const o = M.obj[t];
    const rows = Object.keys(OBJ_LABEL).filter(k => o[k]).map(k => `<div><span>${OBJ_LABEL[k]}${o[k] > 1 ? ' x' + o[k] : ''}</span><b>+${o[k] * XP[k]} XP</b></div>`);
    const total = M.engine.bodies.filter(b => b.team === t).reduce((a, b) => a + M.players[b.id].xp, 0);
    h += `<h4>${escapeHtml(M.teams[t].name).toUpperCase()} OBJECTIVES · ${total} XP IN ALL</h4>` + (rows.join('') || '<div><span class="muted">None this match</span></div>');
  }
  return h + '<span class="tiny muted">XP is counted per counter. Your team XP is added to your player level when you are logged in.</span></div>';
}

function showResults() {
  $('ftXp').textContent = '';
  $('ftSaved').textContent = !NET && M.cpuTeam != null && !ACC.me && accountsReady() ? 'Log in to save your results.' : '';
  // a match against the computer: save the result to the player's account
  if (!NET && M.cpuTeam != null && !M.saved && ACC.me) {
    M.saved = true;
    const human = 1 - M.cpuTeam;
    saveCpuMatch({ level: M.level, mode: M.mode === 'shootout' ? 'shootout' : 'match', myGoals: M.score[human], cpuGoals: M.score[M.cpuTeam],
      myPens: M.so ? M.so.made[human] : null, cpuPens: M.so ? M.so.made[M.cpuTeam] : null, forfeit: !!M.forfeit })
      .then(() => { refreshMe(); $('ftSaved').textContent = 'Result saved to your profile.'; })
      .catch(() => { $('ftSaved').textContent = 'Could not save this result (check your internet).'; });
  }
  if (NET && NET.role === 'host' && !M.saved && NET.guestUid && ACC.me) {
    M.saved = true;
    saveMatch({ guestId: NET.guestUid, hostGoals: M.score[0], guestGoals: M.score[1], pensHost: M.so ? M.so.made[0] : null, pensGuest: M.so ? M.so.made[1] : null, forfeit: !!M.forfeit })
      .then(() => { refreshMe(); if (NET) NET.room.send({ t: 'saved' }); }).catch(() => {});
  }
  const s = M.score;
  let title;
  if (M.forfeit) title = `${M.teams[1 - M.forfeit.loser].name.toUpperCase()} WIN · FORFEIT`;
  else if (M.so) {
    const w = M.so.winner;
    title = `${M.teams[w].name.toUpperCase()} WIN ON PENALTIES`;
  } else if (s[0] === s[1]) title = 'DRAW';
  else title = `${M.teams[s[0] > s[1] ? 0 : 1].name.toUpperCase()} WIN`;
  $('ftTitle').textContent = title;
  $('ftStadium').textContent = (M.forfeit ? `${M.teams[M.forfeit.loser].name.toUpperCase()} LEFT THE MATCH · ` : 'FULL TIME · ') + STADIUMS[setup.stadium].name.toUpperCase();
  $('ftScore').textContent = `${M.teams[0].short} ${s[0]} : ${s[1]} ${M.teams[1].short}` + (M.so ? `  (pens ${M.so.made[0]} : ${M.so.made[1]})` : '');
  $('ftGoals').innerHTML = M.goals.length ? M.goals.map(g => `<div><b style="color:${g.team ? '#F7A98F' : '#9FE0B5'}">${escapeHtml(g.scorer)}</b> ${g.own ? '(own goal) ' : ''}${g.pen ? '(pen) ' : ''}<span class="muted">${g.time}${g.assist ? ' · assist ' + escapeHtml(g.assist) : ''}</span></div>`).join('') : '<span class="muted">No goals</span>';
  renderStats($('ftStats'), null);
  finishObjectives();
  // man of the match
  let best = null, bestScore = -1;
  for (const b of M.engine.bodies) {
    const p = M.players[b.id];
    const sc = p.goals * 10 + p.assists * 5 + p.touches;
    if (sc > bestScore) { bestScore = sc; best = b; }
  }
  if (best && bestScore > 0) {
    const p = M.players[best.id];
    $('motmCap').textContent = best.num;
    $('motmCap').style.setProperty('--c', best.pos === 'GK' ? TEAM_STYLE[best.team].keeper : TEAM_STYLE[best.team].main);
    $('motmCap').style.color = best.pos === 'GK' ? TEAM_STYLE[best.team].keeperText : TEAM_STYLE[best.team].text;
    $('motmName').textContent = best.name.toUpperCase();
    if (!M.motmDone) { M.motmDone = true; objective(best.team, 'motm', best); }
    $('motmText').textContent = `${M.teams[best.team].short} · ${p.goals} goal${p.goals === 1 ? '' : 's'} · ${p.touches} touches · +${p.xp} XP`;
  } else {
    $('motmCap').textContent = '-'; $('motmName').textContent = 'NOT AWARDED'; $('motmText').textContent = M.mode === 'shootout' ? 'Penalty shootout only' : 'Nobody touched the ball';
  }
  $('ftGoals').insertAdjacentHTML('beforeend', objectivesHTML());
  // XP: the logged-in player's team XP goes to their level (online, the host also sends the friend theirs)
  if (!M.xpGiven) {
    M.xpGiven = true;
    const teamXp = t => M.engine.bodies.filter(b => b.team === t).reduce((a, b) => a + M.players[b.id].xp, 0);
    if (NET && NET.role === 'host') NET.room.send({ t: 'xp', a: Math.min(600, teamXp(1)) });
    if (!NET || NET.role === 'host') awardXp(Math.min(600, teamXp(0)));
  }
  showScreen('fulltime');
  if (NET) { const pa = $('playAgain'); if (pa) { pa.classList.toggle('hidden', NET.role !== 'host'); pa.textContent = 'CHANGE SETUP'; } showRematch(); } else $('playAgain').textContent = 'PLAY AGAIN';
}
$('playAgain').addEventListener('click', () => { if (NET && NET.role === 'guest') return; $('rematchBar').classList.add('hidden'); if (NET) { M = null; NET.guestReady = false; } buildPrematch(); showScreen('prematch'); hostLobbySync(); });

// add match XP to the logged-in player and show the new level on the full-time screen
function awardXp(amount) {
  if (!ACC.me) { if (accountsReady() && amount > 0) setXpLine(`+${amount} XP this match. Log in to keep it and level up.`); return; }
  const before = levelFromXp(ACC.me.xp || 0);
  if (!(amount > 0)) { setXpLine(`No XP this match · Level ${before} ${rankOf(before)}`); return; }
  addXp(amount).then(xp => {
    const lv = levelFromXp(xp);
    const unlocked = DESIGNS.filter(d => d.level > before && d.level <= lv).map(d => d.name);
    let t = `+${amount} XP · Level ${lv} ${rankOf(lv)}`;
    if (lv > before) t = `<b class="gold">LEVEL UP! Level ${lv} ${rankOf(lv)}</b> · +${amount} XP` + (unlocked.length ? ` · New counter design: ${unlocked.join(', ')}` : '');
    setXpLine(t);
    if (lv > before) sfx.goal();
  }).catch(() => setXpLine('Could not save your XP (check your internet).'));
}
function setXpLine(html) {
  $('ftXp').innerHTML = html;
  if (NET && NET.role === 'guest') NET.xpText = html;
}

// ---------- penalties ----------
// Every counter takes a turn, in a random order, before anyone kicks again (outfield players first, keeper last).
function nextKicker(team) {
  const E = M.engine;
  if (!M.penOrder) M.penOrder = [[], []];
  for (let tries = 0; tries < 2; tries++) {
    const order = M.penOrder[team];
    while (order.length) {
      const b = E.byId(order.shift());
      if (b && !b.removed) return b;
    }
    const mine = E.counters().filter(b => b.team === team);
    M.penOrder[team] = [...shuffle(mine.filter(b => b.pos !== 'GK').map(b => b.id)), ...mine.filter(b => b.pos === 'GK').map(b => b.id)];
  }
  return E.counters().find(b => b.team === team);
}
function startPenalty(kickTeam, context, then) {
  if (M) M.cornerLive = false;
  const E = M.engine;
  const kicker = nextKicker(kickTeam);
  const keeper = E.counters().find(b => b.team !== kickTeam && b.pos === 'GK') || E.counters().find(b => b.team !== kickTeam);
  M.pen = {
    kickTeam, keeperTeam: 1 - kickTeam, kicker, keeper, kickerNum: kicker.num, keeperNum: keeper.num,
    stage: 'kick-side', kickSide: null, power: 0, keeperSide: null, timer: PEN_TIME, t: 0,
    showZone: null, zoneLabels: ['LEFT', 'MIDDLE', 'RIGHT'], context, then
  };
  M.phase = 'penalty';
  selectedId = null;
  $('hud').classList.remove('hidden');
  $('hud').classList.add('penmode');
  setHudForPenalty(true);
  $('penUI').classList.remove('hidden');
  // online: both players choose at the same time on their own phones
  if (NET) M.pen.stage = 'both';
  if (M.cpuTeam === kickTeam) {
    // the computer kicks: it chooses in secret, then you pick your dive
    const k = cpuPenaltyKick(M.level);
    M.pen.kickSide = k.side; M.pen.power = k.power;
    M.pen.stage = 'keeper';
    // Penalty Shootout mode: your keeper dives by himself
    if (M.autoKeeper) { M.pen.stage = 'autokeep'; M.pen.autoT = 1.1; }
  }
  updatePenaltyUI();
  sfx.whistle();
}
function setHudForPenalty(on) {
  ['scorebox', 'foulbox', 'turnbox', 'chip', 'curve'].forEach(id => $(id).classList.toggle('hidden', on));
}
function updatePenaltyUI() {
  const p = M.pen;
  const kickT = M.teams[p.kickTeam], keepT = M.teams[p.keeperTeam];
  $('penTitle').textContent = p.context === 'shootout' ? `SHOOTOUT · KICK ${M.so.kicks[p.kickTeam].length + 1}` : 'PENALTY';
  $('penScore').textContent = p.context === 'shootout' ? `${M.teams[0].short} ${M.so.made[0]} : ${M.so.made[1]} ${M.teams[1].short}` : `${M.teams[0].short} ${M.score[0]} : ${M.score[1]} ${M.teams[1].short}`;
  const btns = $('penSides').querySelectorAll('button');
  if (p.stage === 'both') {
    const kick = penRole(p) === 'kick';
    const mine = kick ? p.kickSide : p.keeperSide;
    const labels = kick ? ['Left', 'Middle', 'Right'] : ['Dive left', 'Stay middle', 'Dive right'];
    btns.forEach((b, i) => { b.textContent = labels[i]; b.classList.toggle('on', mine === i); });
    const choosing = !(kick && p.kickSent);
    $('penSides').classList.toggle('hidden', !choosing);
    $('penTimer').classList.toggle('hidden', !choosing);
    $('penWho').textContent = kick ? `Kicker: ${label(p.kicker)} (${kickT.short})` : `${keepT.name} keeper #${p.keeperNum}`;
    const otherReady = kick ? (p.keeperSide != null || p.keeperPicked) : p.kickSent;
    $('penHelp').textContent = kick ? (p.kickSent ? 'Waiting for the keeper...' : '') : (mine != null ? (otherReady ? '' : 'Waiting for the kick...') : '');
    p.zoneLabels = kick ? ['LEFT', 'MIDDLE', 'RIGHT'] : ['DIVE LEFT', 'STAY MIDDLE', 'DIVE RIGHT'];
    p.showZone = mine;
    return;
  }
  const keeperStage = p.stage === 'keeper';
  const labels = keeperStage ? ['Dive left', 'Stay middle', 'Dive right'] : ['Left', 'Middle', 'Right'];
  btns.forEach((b, i) => { b.textContent = labels[i]; b.classList.toggle('on', (keeperStage ? p.keeperSide : p.kickSide) === i); });
  const sidesVisible = (p.stage === 'kick-side' || p.stage === 'kick-pull' || p.stage === 'keeper') && penMine(p);
  $('penSides').classList.toggle('hidden', !sidesVisible);
  $('penTimer').classList.toggle('hidden', !sidesVisible);
  $('plunger').classList.toggle('hidden', p.stage !== 'kick-pull' || !penMine(p));
  if (p.stage === 'autokeep') {
    $('penWho').textContent = `Kicker: ${label(p.kicker)} (${kickT.short})`;
    $('penHelp').textContent = '';
  } else if (keeperStage) {
    $('penWho').textContent = `${keepT.name} keeper #${p.keeperNum}`;
    $('penHelp').textContent = '';
  } else {
    $('penWho').textContent = `Kicker: ${label(p.kicker)} (${kickT.short})`;
    $('penHelp').textContent = '';
  }
  if (NET && !penMine(p) && p.stage !== 'anim' && p.stage !== 'result') {
    $('penHelp').textContent = `Waiting for ${M.teams[1 - myTeam()].name}...`;
    $('penTimer').classList.add('hidden');
  }
  p.zoneLabels = keeperStage ? ['DIVE LEFT', 'STAY MIDDLE', 'DIVE RIGHT'] : ['LEFT', 'MIDDLE', 'RIGHT'];
  p.showZone = keeperStage ? p.keeperSide : p.kickSide;
  if (p.stage === 'autokeep') p.showZone = null;
  if (NET && !penMine(p) && p.stage !== 'anim') p.showZone = null;
}
$('penSides').querySelectorAll('button').forEach(btn => btn.addEventListener('click', () => {
  if (!M || !M.pen || !penMine(M.pen)) return;
  const side = +btn.dataset.side;
  if (NET && NET.role === 'guest' && M.pen.stage === 'both') {
    const p = M.pen;
    if (penRole(p) === 'kick') { if (p.kickSent) return; p.kickSide = side; } else p.keeperSide = side;
    NET.room.send({ t: 'pen', side });
    sfx.tick(); updatePenaltyUI();
    return;
  }
  if (NET && NET.role === 'guest') {
    NET.room.send({ t: 'pen', side });
    if (M.pen.stage === 'kick-side' || M.pen.stage === 'kick-pull') { M.pen.kickSide = side; M.pen.stage = 'kick-pull'; updatePenaltyUI(); }
    sfx.tick();
    return;
  }
  penChoose(side);
}));
// online: which part of the penalty is this phone doing?
function penRole(p) { return p.kickTeam === myTeam() ? 'kick' : 'keep'; }
// online: once the kick is in and the keeper has chosen, play it
function penBothReady() {
  const p = M.pen;
  if (p && p.stage === 'both' && p.kickSent && p.kickSide != null && p.keeperSide != null) launchPenalty();
}
// host: a choice made on the friend's phone (they are kicker or keeper)
function penFromGuest(m) {
  const p = M.pen;
  if (!p || p.stage !== 'both') return;
  const role = p.kickTeam === 1 ? 'kick' : 'keep';
  if (m.side != null) {
    const sd = Math.max(0, Math.min(2, m.side | 0));
    if (role === 'kick' && !p.kickSent) p.kickSide = sd;
    if (role === 'keep') p.keeperSide = sd;
  }
  if (m.kick != null && role === 'kick' && p.kickSide != null && !p.kickSent) { p.power = Math.max(0, Math.min(1, +m.kick)); p.kickSent = true; sfx.press(); }
  penBothReady();
}
function penChoose(side) {
  const p = M.pen;
  if (!p) return;
  if (p.stage === 'both') {
    // the host's own choice (kicker or keeper)
    if (penRole(p) === 'kick') { if (!p.kickSent) p.kickSide = side; } else p.keeperSide = side;
    sfx.tick(); updatePenaltyUI(); penBothReady();
    return;
  }
  if (p.stage === 'kick-side' || p.stage === 'kick-pull') { p.kickSide = side; p.stage = 'kick-pull'; sfx.tick(); }
  else if (p.stage === 'keeper') { p.keeperSide = side; sfx.tick(); launchPenalty(); return; }
  updatePenaltyUI();
}
// is this penalty decision ours to make on this phone?
function penMine(p) {
  if (!NET) return true;
  if (p.stage === 'both') return true;   // both phones have something to choose
  if (p.stage === 'kick-side' || p.stage === 'kick-pull') return p.kickTeam === myTeam();
  if (p.stage === 'keeper') return p.keeperTeam === myTeam();
  return false;
}
function penaltyKick(power) {
  const p = M.pen;
  if (p.kickSide == null) return;
  if (p.stage === 'both') {
    if (penRole(p) !== 'kick' || p.kickSent) return;
    sfx.press();
    p.kickSent = true;
    if (NET.role === 'guest') NET.room.send({ t: 'pen', kick: power });
    else { p.power = power; penBothReady(); }
    updatePenaltyUI();
    return;
  }
  if (NET && NET.role === 'guest') { NET.room.send({ t: 'pen', kick: power }); sfx.press(); p.stage = 'sent'; updatePenaltyUI(); return; }
  p.power = power;
  sfx.press();
  if (M.cpuTeam === p.keeperTeam) {
    // the computer keeper guesses (Professional learns your favourite side)
    M.penHistory[p.kickSide]++;
    p.keeperSide = cpuPenaltyDive(M.level, M.penHistory);
    $('plunger').classList.add('hidden');
    launchPenalty();
    return;
  }
  if (NET) {
    // online: the other phone picks the dive; nothing to hide on one screen
    p.stage = 'keeper'; p.timer = PEN_TIME; p.showZone = null;
    $('plunger').classList.add('hidden');
    updatePenaltyUI();
    return;
  }
  // two players on one phone: hide the kick and hand over to the keeper
  p.stage = 'pass';
  p.showZone = null;
  $('penUI').classList.add('hidden');
  $('plunger').classList.add('hidden');
  $('passTitle').textContent = 'PASS THE PHONE';
  $('passText').textContent = `${M.teams[p.kickTeam].name} have chosen their kick. Hand the phone to ${M.teams[p.keeperTeam].name} to choose where the keeper dives.`;
  showScreen('pass');
}
$('passReady').addEventListener('click', () => {
  hideScreens();
  const p = M.pen;
  p.stage = 'keeper'; p.timer = PEN_TIME;
  $('penUI').classList.remove('hidden');
  updatePenaltyUI();
});
function launchPenalty() {
  const p = M.pen;
  p.stage = 'anim'; p.t = 0;
  p.over = p.power > 0.82;
  p.saved = !p.over && p.keeperSide === p.kickSide;
  $('penSides').classList.add('hidden'); $('penTimer').classList.add('hidden');
  $('penWho').textContent = `${label(p.kicker)} steps up...`;
  $('penHelp').textContent = '';
}
function penaltyResult() {
  const p = M.pen;
  p.stage = 'result';
  const scored = !p.over && !p.saved;
  if (p.context === 'shootout') {
    M.so.kicks[p.kickTeam].push(scored);
    if (scored) M.so.made[p.kickTeam]++;
  }
  let title, text, style;
  if (scored) { title = 'GOAL!'; text = `${label(p.kicker)} scores from the spot.`; style = ''; sfx.goal(); }
  else if (p.over) { title = 'OVER THE BAR'; text = `${label(p.kicker)} pulled too hard.`; style = 'red'; sfx.ooh(); }
  else { title = 'SAVED!'; text = `${M.teams[p.keeperTeam].name} keeper #${p.keeperNum} guessed right. +${XP.save} XP`; style = 'blue'; sfx.ooh(); objective(p.keeperTeam, 'save', p.keeper); }
  M.calls.push({ title, text, style });
  M.phase = 'call';
  M.afterCalls = () => finishPenalty(scored);
  showCall(M.calls.shift());
}
function finishPenalty(scored) {
  const p = M.pen;
  M.pen = null;
  $('penUI').classList.add('hidden');
  $('plunger').classList.remove('hidden');
  setHudForPenalty(false);
  $('hud').classList.remove('penmode');
  if (p.context === 'shootout') { nextShootoutKick(); return; }
  if (scored) {
    M.phase = 'aim';
    scoreGoalFromPenalty(p);
  } else {
    // saved or missed: goal kick to the keeper's team
    const d = p.keeperTeam;
    const gk = setupGoalKick(d, true);
    queueCall('GOAL KICK', M.teams[d].name, 'blue');
    runCalls(() => { if (M.clock <= 0) endHalf(); else goalKickTurn(d, gk, 1); });
  }
}
function scoreGoalFromPenalty(p) {
  M.score[p.kickTeam]++;
  M.stats[p.kickTeam][M.half - 1].goals++;
  M.players[p.kicker.id].goals++;
  objective(p.kickTeam, 'goal', p.kicker);
  M.goals.push({ team: p.kickTeam, scorer: label(p.kicker), assist: null, own: false, half: M.half, time: fmtTime(M.halfLen - Math.max(0, M.clock) + (M.half - 1) * M.halfLen), pen: true });
  if (M.target && M.score[p.kickTeam] >= M.target) { fullTime(); return; }
  kickoffAfterGoal(p.keeperTeam);
}

// ---------- shootout ----------
function startShootout(firstTeam) {
  M.so = { first: firstTeam, kicks: [[], []], made: [0, 0], winner: null, order: 0 };
  M.penOrder = [[], []];   // a fresh random order of takers for the shootout
  $('hud').classList.remove('hidden');
  nextShootoutKick();
}
function shootoutDecided() {
  const so = M.so;
  const n0 = so.kicks[0].length, n1 = so.kicks[1].length;
  const left0 = Math.max(0, 5 - n0), left1 = Math.max(0, 5 - n1);
  if (n0 <= 5 && n1 <= 5) {
    if (so.made[0] > so.made[1] + left1) return 0;
    if (so.made[1] > so.made[0] + left0) return 1;
    if (n0 === 5 && n1 === 5 && so.made[0] !== so.made[1]) return so.made[0] > so.made[1] ? 0 : 1;
    return null;
  }
  // sudden death: after equal numbers of kicks
  if (n0 === n1 && so.made[0] !== so.made[1]) return so.made[0] > so.made[1] ? 0 : 1;
  return null;
}
function nextShootoutKick() {
  const so = M.so;
  const w = shootoutDecided();
  if (w != null) { so.winner = w; fullTime(true); return; }
  const n0 = so.kicks[0].length, n1 = so.kicks[1].length;
  let team;
  if (n0 === n1) team = so.first; else team = n0 < n1 ? 0 : 1;
  startPenalty(team, 'shootout', null);
}

// ---------- pause and settings ----------
// ---------- install as an app (works offline against the computer) ----------
let installEvent = null;
const isInstalled = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
function refreshInstallBtn() { $('installBtn').classList.toggle('hidden', isInstalled()); }
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; refreshInstallBtn(); });
window.addEventListener('appinstalled', () => { installEvent = null; refreshInstallBtn(); });
async function doInstall() {
  if (installEvent) {
    // Android and computers: the browser's own install box
    installEvent.prompt();
    try { await installEvent.userChoice; } catch (e) { /* closed */ }
    installEvent = null; refreshInstallBtn();
    return;
  }
  const ua = navigator.userAgent || '';
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const iosOther = ios && /CriOS|FxiOS|EdgiOS/.test(ua);
  $('ihText').innerHTML = ios
    ? (iosOther ? 'On iPhone, open this page in <b>Safari</b> first. Then tap the <b>Share</b> button (the square with an arrow), scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.'
                : 'Tap the <b>Share</b> button (the square with an arrow) at the bottom or top of Safari, scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>. Counters FC will appear on your home screen like any other app.')
    : 'Open your browser menu (the <b>three dots</b> at the top right) and tap <b>Install app</b> or <b>Add to Home screen</b>. Counters FC will appear on your home screen like any other app.';
  $('installHelp').classList.remove('hidden');
}
$('installBtn').addEventListener('click', doInstall);
$('ihClose').addEventListener('click', () => $('installHelp').classList.add('hidden'));
$('installHelp').addEventListener('click', e => { if (e.target === $('installHelp')) $('installHelp').classList.add('hidden'); });
refreshInstallBtn();

// ---------- help ----------
let helpReturn = 'home', helpTopic = 'play';
function openHelp(from, topic) {
  helpReturn = from; if (topic) helpTopic = topic;
  const tabs = $('helpTabs');
  tabs.innerHTML = '';
  for (const h of HELP) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = h.title; b.className = h.id === helpTopic ? 'on' : '';
    b.addEventListener('click', () => { helpTopic = h.id; showHelpTopic(); tabs.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); });
    tabs.appendChild(b);
  }
  showHelpTopic();
  if (from === 'pause') { $('pause').classList.add('hidden'); }
  showScreen('help');
}
function showHelpTopic() {
  const h = HELP.find(x => x.id === helpTopic) || HELP[0];
  const body = $('helpBody');
  body.innerHTML = h.html;
  body.scrollTop = 0;
  const box = body.querySelector('#helpInstallBox');
  if (box) {
    if (isInstalled()) box.innerHTML = '<p><b>Counters FC is installed on this phone.</b></p>';
    else { box.innerHTML = '<button class="bigbtn" type="button">INSTALL NOW</button>'; box.querySelector('button').addEventListener('click', doInstall); }
  }
}
$('helpBtn').addEventListener('click', () => openHelp('home', 'play'));
$('pauseHelp').addEventListener('click', () => openHelp('pause'));
$('helpBack').addEventListener('click', () => { if (helpReturn === 'pause') showScreen('pause'); else showScreen('home'); });

// coming back to the game (phone unlocked, app switched back): refresh timing, and online ask the host for the latest
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  lastT = performance.now();
  if (NET && NET.role === 'guest' && NET.room) {
    NET.room.send({ t: 'sync' });
    if (NET.sim && !NET.sim.own) NET.sim = null;
  }
});
// ---------- pause and leaving ----------
// Offline: pause any time. Online: you may pause only on your own turn, once in each half (two in a match),
// for up to 20 seconds; the game then carries on by itself, and your turn clock continues where it stopped.
const PAUSE_SECS = 20;
function toast(text) {
  const t = $('toast'); t.textContent = text; t.classList.remove('hidden');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.add('hidden'), 2600);
}
function pauseRefusal() {
  if (!M || !M.turn) return 'You can only pause during play.';
  if (notMyTurn() || M.phase !== 'aim' || NET.waiting) return 'You can only pause on your turn.';
  const used = (M.pauseUsed || [[0, 0], [0, 0]])[myTeam()];
  if (used[0] && used[1]) return 'You have used both of your pauses.';
  if (used[Math.min(2, M.half) - 1]) return 'You have used your pause for this half.';
  return null;
}
function showPauseMenu() {
  const online = !!NET, pz = M && M.pz;
  const mine = pz && pz.team === myTeam();
  $('pauseTitle').textContent = !online || pz ? 'PAUSED' : 'MENU';
  // online: RESUME for the player who paused; BACK TO GAME when the menu was opened without pausing;
  // nothing to tap while the other player has paused (it carries on by itself)
  $('resumeBtn').classList.toggle('hidden', !!(online && pz && !mine));
  $('resumeBtn').textContent = online && !pz ? 'BACK TO GAME' : 'RESUME';
  $('pauseInfo').innerHTML = !online ? '' : pz ? (mine ? `The game carries on by itself in <b>${Math.ceil(pz.left)}s</b>.` : `<b>${escapeHtml(M.teams[pz.team].name)}</b> paused the game. It carries on in <b>${Math.ceil(pz.left)}s</b>.`) : 'The match is still going.';
  if ($('pause').classList.contains('hidden')) showScreen('pause');
}
$('pauseBtn').addEventListener('click', () => {
  if (!M) return;
  if (!NET) { M.paused = true; showPauseMenu(); return; }
  if (M.pz) { showPauseMenu(); return; }
  const no = pauseRefusal();
  if (no) { toast(no); NET.menuOpen = true; showPauseMenu(); return; }
  if (NET.role === 'host') hostPause(0); else NET.room.send({ t: 'pause' });
  NET.menuOpen = true;
});
$('resumeBtn').addEventListener('click', () => {
  if (!M) return;
  if (NET) {
    if (M.pz && M.pz.team === myTeam()) { if (NET.role === 'host') hostResume(0); else NET.room.send({ t: 'resume' }); }
    NET.menuOpen = false; hideScreens(); return;
  }
  hideScreens(); M.paused = false; lastT = performance.now();
});
// host: start or end a pause
function hostPause(team) {
  if (!M || M.pz || M.phase !== 'aim' || !M.turn || M.turn.team !== team) return;
  M.pauseUsed = M.pauseUsed || [[0, 0], [0, 0]];
  const h = Math.min(2, M.half) - 1;
  if (M.pauseUsed[team][h]) return;
  M.pauseUsed[team][h] = 1;
  M.pz = { team, left: PAUSE_SECS, until: performance.now() + PAUSE_SECS * 1000 };
  M.paused = true;
}
function hostResume(team) {
  if (!M || !M.pz || M.pz.team !== team) return;
  M.pz = null; M.paused = false; lastT = performance.now();
}
// every frame online: show or hide the pause screen to match the game
function syncPause() {
  if (!M || !NET) return;
  if (M.phase === 'fulltime' || !$('fulltime').classList.contains('hidden') || !$('halftime').classList.contains('hidden')) { M.pz = null; return; }
  const open = !$('pause').classList.contains('hidden');
  if (M.pz) { if (!open || !NET.pzShown) { NET.pzShown = true; } showPauseMenu(); }
  else if (NET.pzShown) { NET.pzShown = false; if (open && !NET.menuOpen) hideScreens(); else if (open) showPauseMenu(); }
  else if (open) showPauseMenu();
}

// leaving a match early counts as a 3-0 loss (or the real score, if the other side was already further ahead)
function forfeitScore(loser) {
  const w = 1 - loser, sc = M.score;
  if (sc[w] - sc[loser] < 3) { sc[w] = 3; sc[loser] = 0; }
  M.so = null; M.forfeit = { loser };
}
function endMatchView() {
  $('hud').classList.add('hidden'); $('penUI').classList.add('hidden'); $('call').classList.add('hidden');
  setHudForPenalty(false);
}
function goHomeFromMatch() {
  M = null; selectedId = null;
  endMatchView();
  $('rematchBar').classList.add('hidden');
  showScreen('home');
}
$('quitBtn').addEventListener('click', () => {
  if (!M) return;
  const over = M.phase === 'fulltime';
  const counts = !over && (NET || (M.cpuTeam != null && ACC.me));
  $('laText').textContent = counts ? `It counts as a 3-0 ${NET ? 'win for ' + M.teams[1 - myTeam()].name : 'loss'}.` : '';
  $('leaveAsk').classList.remove('hidden');
});
$('laStay').addEventListener('click', () => $('leaveAsk').classList.add('hidden'));
$('laGo').addEventListener('click', () => {
  $('leaveAsk').classList.add('hidden');
  if (!M) return;
  if (M.phase === 'fulltime') { netLeave(); goHomeFromMatch(); return; }
  if (NET && NET.role === 'host') {
    // the host leaves: save the forfeit, show the friend the result, then go
    forfeitScore(0); M.phase = 'fulltime'; endMatchView();
    showResults(); hostSendScreen('fulltime');
    NET.room.send({ t: 'forfeit', loser: 0 });
    const was = NET; setTimeout(() => { if (NET === was) netLeave(); }, 600);
    goHomeFromMatch();
    return;
  }
  if (NET) { NET.room.send({ t: 'forfeit', loser: 1 }); const was = NET; setTimeout(() => { if (NET === was) netLeave(); }, 400); goHomeFromMatch(); return; }
  if (M.cpuTeam != null && ACC.me && !M.saved) {
    // against the computer: a 3-0 loss on your record
    const human = 1 - M.cpuTeam; forfeitScore(human); M.saved = true;
    saveCpuMatch({ level: M.level, mode: M.mode === 'shootout' ? 'shootout' : 'match', myGoals: M.score[human], cpuGoals: M.score[M.cpuTeam], myPens: null, cpuPens: null, forfeit: true }).then(refreshMe).catch(() => {});
  }
  goHomeFromMatch();
});
// host: the friend left during the match, so the host wins
function hostForfeitWin(note) {
  if (!M || M.phase === 'fulltime') return;
  forfeitScore(1); M.phase = 'fulltime'; M.pz = null; M.paused = false; endMatchView();
  showResults(); showScreen('fulltime');
  toast(note || `${M.teams[1].name} left the match. You win 3-0.`);
}
// friend's phone: the host left without a result reaching us
function guestForfeitWin(note) {
  if (!M) return;
  M.pz = null; M.paused = false;
  forfeitScore(0); M.phase = 'fulltime'; endMatchView();
  showResults(); showScreen('fulltime');
  $('ftSaved').textContent = 'The other player left the match.';
  toast(note || `${M.teams[0].name} left the match. You win 3-0.`);
}
$('pauseSettings').addEventListener('click', () => openSettings('pause'));
let settingsReturn = 'home';
function openSettings(from) {
  settingsReturn = from;
  $('sens').value = settings.sens; $('sensVal').textContent = settings.sens;
  $('sfx').value = settings.sfx; $('sfxVal').textContent = settings.sfx + '%';
  $('aimToggle').checked = settings.aim; $('vibToggle').checked = settings.vibrate; $('crowdToggle').checked = settings.crowd;
  showScreen('settings');
}
$('settingsBack').addEventListener('click', () => showScreen(settingsReturn));
$('sens').addEventListener('input', e => { settings.sens = +e.target.value; $('sensVal').textContent = settings.sens; saveSettings(); });
$('sfx').addEventListener('input', e => { settings.sfx = +e.target.value; $('sfxVal').textContent = settings.sfx + '%'; setVolume(settings.sfx / 100); saveSettings(); });
$('aimToggle').addEventListener('change', e => { settings.aim = e.target.checked; saveSettings(); });
$('vibToggle').addEventListener('change', e => { settings.vibrate = e.target.checked; saveSettings(); });
$('crowdToggle').addEventListener('change', e => { settings.crowd = e.target.checked; setCrowd(settings.crowd); saveSettings(); });

// ---------- HUD ----------
function fmtTime(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function dots(n, team) {
  let h = M.teams[team].short + ' ';
  for (let i = 0; i < 3; i++) h += `<i class="${i < n ? 'on' : ''}"></i>`;
  const yc = M.engine.bodies.filter(b => b.team === team && b.yellow && !b.removed).length;
  for (let i = 0; i < yc; i++) h += '<span class="yc"></span>';
  return h;
}
let hudCache = {};
function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
function setHTML(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).innerHTML = v; } }
function updateHud() {
  if (!M || M.phase === 'penalty') return;
  setText('score', `${M.score[0]} : ${M.score[1]}`);
  setText('halfLabel', M.half === 1 ? '1ST HALF' : '2ND HALF');
  setText('clock', fmtTime(M.clock));
  setHTML('foulsA', dots(M.fouls[0], 0));
  setHTML('foulsB', dots(M.fouls[1], 1));
  if (M.phase === 'setpiece' && M.sp) {
    setText('turnName', M.sp.stage === 'attack' ? 'CORNER KICK · ATTACK' : 'CORNER KICK · DEFEND');
    setText('turnPresses', '');
    setText('turnTimer', Math.ceil(Math.max(0, M.sp.timer)) + 's');
    $('turnBar').style.width = (Math.max(0, M.sp.timer) / 30 * 100) + '%';
    setText('chipName', NET && (M.sp.stage === 'attack' ? M.sp.att : M.sp.def) !== myTeam() ? 'Your opponent is setting up...' : 'Drag your counters into place');
    $('chipHint').style.display = 'none';
  } else if (M.turn) {
    const t = M.teams[M.turn.team];
    setText('turnName', M.cpu ? 'COMPUTER IS THINKING...' : `${t.name.toUpperCase()} TO PLAY`);
    setText('turnPresses', M.turn.presses > 1 && M.phase === 'aim' ? `${M.turn.presses} presses ·` : '');
    setText('turnTimer', M.cpu ? '...' : Math.ceil(Math.max(0, M.turn.timer)) + 's');
    $('turnBar').style.width = (Math.max(0, M.turn.timer) / TURN_TIME * 100) + '%';
    $('turnBar').style.background = TEAM_STYLE[M.turn.team].light;
  }
  const sel = selectedId != null ? M.engine.byId(selectedId) : null;
  const chipCap = $('chipCap');
  if (M.phase === 'setpiece' && M.sp) { /* set above */ }
  else if (sel) {
    setText('chipName', `${label(sel)} · ${sel.pos}`);
    setText('chipHint', '');
    chipCap.textContent = sel.num;
    chipCap.style.setProperty('--c', sel.pos === 'GK' ? TEAM_STYLE[sel.team].keeper : TEAM_STYLE[sel.team].main);
    chipCap.style.color = sel.pos === 'GK' ? TEAM_STYLE[sel.team].keeperText : TEAM_STYLE[sel.team].text;
  } else {
    setText('chipName', M.cpu ? 'Computer to play' : M.phase === 'aim' && M.turn ? `${M.teams[M.turn.team].name} to play` : '');
    setText('chipHint', '');
    chipCap.textContent = M.turn ? M.teams[M.turn.team].short : '';
    chipCap.style.setProperty('--c', M.turn ? TEAM_STYLE[M.turn.team].main : '#1E7A4C');
    chipCap.style.color = M.turn ? TEAM_STYLE[M.turn.team].text : '#fff';
  }
  $('plunger').classList.toggle('disabled', !plungerEnabled());
  if (!(M.phase === 'setpiece' && M.sp)) $('chipHint').style.display = (M.turnCount || 0) <= 4 || (M.turn && M.turn.gk && !M.cpu) ? '' : 'none';
  $('curve').classList.toggle('disabled', !curveEnabled());
}

// ---------- main loop ----------
function update(dt) {
  if (M && NET && NET.role === 'guest') { guestUpdate(dt); return; }
  if (M && NET && M.pz) { M.pz.left = Math.max(0, (M.pz.until - performance.now()) / 1000); if (M.pz.left <= 0) { M.pz = null; M.paused = false; lastT = performance.now(); } return; }
  if (!M || M.paused) return;
  if (M.drawVote) drawVoteTick(dt);
  const ph = M.phase;
  const clockRuns = ph === 'aim' || ph === 'moving';
  if (clockRuns && M.clock > 0) M.clock -= dt;
  if (ph === 'aim') {
    if (M.clock <= 0) { endHalf(); return; }
    if (M.cpu) { cpuUpdate(dt); return; }
    M.turn.timer -= dt;
    if (M.turn.timer <= 0) { selectedId = null; M.phase = 'call'; timeout(); }
  } else if (ph === 'setpiece') {
    if (M.sp) { M.sp.timer -= dt; if (M.sp.timer <= 0) spConfirm(); }
  } else if (ph === 'moving') {
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 12) {
      M.engine.step(STEP);
      if (NET && NET.role === 'host') { NET.k = (NET.k || 0) + 1; if (NET.k % 24 === 0) NET.room.send({ t: 'ck', k: NET.k, s: M.engine.exportState() }); }
      processEvents();
      M.frames.push(M.engine.snapshot());
      if (M.frames.length > 4000) M.frames.shift();
      M.shot.time += STEP;
      acc -= STEP; n++;
    }
    const goalDone = M.shot.goalAt != null && M.frames.length - M.shot.goalAt > 120;
    const tooLong = M.shot.time > 15;
    if ((M.shot.time > 0.15 && M.engine.settled()) || goalDone || tooLong) {
      acc = 0; M.phase = 'resolving';
      if (goalDone || tooLong) M.engine.bodies.concat([M.engine.ball]).forEach(b => { b.vx = 0; b.vz = 0; });
      resolveShot();
    }
  } else if (ph === 'call') {
    M.callTimer -= dt;
    if (M.callTimer <= 0) nextCall();
  } else if (ph === 'replay') {
    M.replayIdx += dt * 120 * 0.5;
    if (M.replayIdx >= M.frames.length - 1) endReplay();
    else applyFrame(M.frames[Math.floor(M.replayIdx)]);
  } else if (ph === 'penalty') {
    const p = M.pen;
    if (!p) return;
    if (p.stage === 'both') {
      p.timer -= dt;
      setText('penTime', Math.ceil(Math.max(0, p.timer)) + 's');
      if (p.timer <= 0) {
        // time is up: whatever was not chosen is chosen for them
        if (p.kickSide == null) p.kickSide = Math.floor(fairRandom() * 3);
        if (p.keeperSide == null) p.keeperSide = Math.floor(fairRandom() * 3);
        if (!p.kickSent) { p.power = 0.45; p.kickSent = true; }
        pull = null; resetPlunger();
        launchPenalty();
      }
    } else if (p.stage === 'kick-side' || p.stage === 'kick-pull' || p.stage === 'keeper') {
      p.timer -= dt;
      setText('penTime', Math.ceil(Math.max(0, p.timer)) + 's');
      if (p.timer <= 0) {
        if (p.stage === 'keeper') { p.keeperSide = 1; launchPenalty(); }
        else { if (p.kickSide == null) p.kickSide = 1; pull = null; resetPlunger(); penaltyKick(0.3); }
      }
    } else if (p.stage === 'autokeep') {
      p.autoT -= dt;
      if (p.autoT <= 0) { p.keeperSide = Math.floor(Math.random() * 3); launchPenalty(); }
    } else if (p.stage === 'anim') {
      p.t += dt / 0.9;
      if (p.t >= 1) { p.t = 1; penaltyResult(); }
    }
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  update(dt);
  syncLever();
  syncPause();
  if (M && NET && NET.role === 'host') hostTick(now);
  if (M) {
    if (M.pen && (M.phase === 'penalty' || M.phase === 'call')) {
      drawPenalty(renderer, { ...M.pen, keeperGlow: M.pen.stage === 'keeper' });
    } else {
      renderer.draw({
        bodies: M.engine.bodies, ball: M.engine.ball, time: now / 1000,
        selectedId: M.phase === 'aim' ? selectedId : null,
        aim: settings.aim && M.phase === 'aim' && selectedId != null ? aim : null,
        picks: M.sp ? M.sp.picks.map(id => ({ id, color: M.sp.drag === id ? '#FFFFFF' : M.sp.stage === 'attack' ? '#FFC83D' : '#6FC3FF' })).concat([{ id: M.sp.takerId, color: '#FFFFFF' }]) : null,
        curve: M.phase === 'aim' && selectedId != null && aim ? { dir: aim, amount: curve, rate: CURVE_RATE } : null
      });
    }
    updateHud();
  } else {
    drawIdle(now);
  }
  requestAnimationFrame(frame);
}
// Front page: the real game plays itself under floodlights behind the menu
let demo = null;
function drawIdle(now) {
  if (!demo) {
    const teams = [{ formation: '4-3-3', players: FORMATIONS['4-3-3'].map(s => ({ num: s[3], name: '' })) },
                   { formation: '4-4-2', players: FORMATIONS['4-4-2'].map(s => ({ num: s[3], name: '' })) }];
    const e = new Engine(); e.buildTeams(teams); e.resetFormation(teams);
    demo = { e, teams, next: now + 1200 };
  }
  renderer.setStadium(STADIUMS[0]);
  renderer.setWeather('night');
  const e = demo.e;
  if (now > demo.next && e.settled()) {
    if (e.ball.inGoal || e.ball.outOfPlay) e.resetFormation(demo.teams);
    else {
      const team = Math.random() < 0.5 ? 0 : 1;
      const own = e.counters().filter(b => b.team === team).sort((a, b) => Math.hypot(a.x - e.ball.x, a.z - e.ball.z) - Math.hypot(b.x - e.ball.x, b.z - e.ball.z));
      const b = own[Math.floor(Math.random() * 3)];
      e.fire(b, e.ball.x - b.x + (Math.random() - 0.5) * 20, e.ball.z - b.z + (Math.random() - 0.5) * 20, 380 + Math.random() * 420, (Math.random() - 0.5) * 1.2);
    }
    demo.next = now + 1600;
  }
  for (let i = 0; i < 2; i++) e.step(1 / 120);
  e.takeEvents();
  renderer.draw({ bodies: e.bodies, ball: e.ball, time: now / 1000 });
}
requestAnimationFrame(frame);

// =====================================================================
// ONLINE PLAY
// The host's phone runs the real match. It streams positions (20 a second, sent in small batches)
// and the scoreboard to the friend's phone, which sends back its presses and choices.
// =====================================================================
let NET = null;
function myTeam() { return NET && NET.role === 'guest' ? 1 : 0; }
function notMyTurn() { return !!(NET && M && M.turn && M.turn.team !== myTeam()); }
function netStatus(text, kind) { const el = $('onStatus'); el.textContent = text; el.className = 'onstatus' + (kind ? ' ' + kind : ''); }

$('onBack').addEventListener('click', () => { netLeave(); showScreen('home'); });
$('onCreate').addEventListener('click', () => {
  netLeave();
  const code = makeCode();
  NET = { role: 'host', code, peers: 1, guestName: null, lastState: '', lastSend: 0, lastRest: '', lastRestAt: 0, k: 0 };
  NET.room = openRoom(code, 'host', hostMsg, n => { if (NET && (NET.guestName || n >= 2)) peersChanged(n); else if (NET) NET.peers = n; });
  $('onCreateBox').classList.add('hidden'); $('onCodeBox').classList.remove('hidden');
  $('onCodeBig').textContent = code;
  $('onShare').href = 'https://wa.me/?text=' + encodeURIComponent(`Play me at Counters FC! Open ${location.origin} , tap Online Play, then Join with code ${code}`);
  netStatus('Waiting for your friend to join with this code...', '');
});
$('onCopy').addEventListener('click', () => { try { navigator.clipboard.writeText(NET ? NET.code : ''); netStatus('Code copied. Send it to your friend.', 'ok'); } catch (e) { netStatus('Copy did not work here. Read the code out to your friend.', 'bad'); } });
$('onCode').addEventListener('input', e => { e.target.value = cleanCode(e.target.value); });
$('onJoin').addEventListener('click', () => {
  const code = cleanCode($('onCode').value);
  if (code.length !== 5) { netStatus('The code has 5 letters and numbers. Check it and try again.', 'bad'); return; }
  netLeave();
  const name = ($('onName').value || 'Away Stars').trim().slice(0, 20);
  NET = { role: 'guest', code, joined: false, sim: null, restTarget: null, lastState: null };
  NET.room = openRoom(code, 'guest', guestMsg, n => { if (!NET) return; NET.peers = n; if (n >= 2 && !NET.joined) { NET.joined = true; NET.room.send({ t: 'join', name: ACC.me ? ACC.me.game_name : name, uid: ACC.me ? ACC.me.id : null, avatar: ACC.me ? ACC.me.avatar : null }); } if (NET.joined) peersChanged(n); });
  netStatus('Looking for the match...', '');
  setTimeout(() => { if (NET && NET.role === 'guest' && !NET.lobby && !M) netStatus('No match found with that code yet. Check the code, and that your friend has created the match.', 'bad'); }, 9000);
});

function netLeave() {
  if (!NET) return;
  try { NET.room.send({ t: 'leave' }); NET.room.close(); } catch (e) { /* already closed */ }
  NET = null;
  $('netBadge').classList.add('hidden');
  $('onCreateBox').classList.remove('hidden'); $('onCodeBox').classList.add('hidden');
}
// the other player is gone: in the lobby just say so; in a match they lose 3-0
function lobbyLeft() {
  if (!NET) return;
  if (NET.role === 'host') {
    NET.guestName = null; NET.guestUid = null; NET.guestReady = false;
    showScreen('online'); netStatus('Your friend left. Share the code again to play someone else.', 'bad');
    $('onCreateBox').classList.add('hidden'); $('onCodeBox').classList.remove('hidden');
  } else { netLeave(); showScreen('online'); netStatus('The match was closed by the other player.', 'bad'); }
}
function peerLeft() {
  if (!NET) return;
  if (!M) { lobbyLeft(); return; }
  if (M.phase === 'fulltime' || !$('fulltime').classList.contains('hidden')) {
    // after the final whistle: nothing to decide, just no rematch
    $('rematchBar').classList.add('hidden');
    toast('The other player has left.');
    return;
  }
  if (NET.role === 'host') hostForfeitWin();
  else guestForfeitWin();
}
// a dropped connection gets 30 seconds to come back before it counts as leaving
function peersChanged(n) {
  if (!NET) return;
  NET.peers = n;
  if (!M || M.phase === 'fulltime') { if (n < 2 && !M && (NET.role === 'guest' ? NET.joined : NET.guestName)) lobbyLeft(); return; }
  if (n < 2 && !NET.dropAt) { NET.dropAt = performance.now(); toast('Connection lost. Waiting up to 30 seconds for the other player...'); }
  if (n >= 2 && NET.dropAt) { NET.dropAt = 0; toast('Reconnected.'); if (NET.role === 'guest') NET.room.send({ t: 'sync' }); }
}
setInterval(() => { if (NET && NET.dropAt && performance.now() - NET.dropAt > 30000) { NET.dropAt = 0; peerLeft(); } }, 1000);

// ---------- host side ----------
function hostMsg(m) {
  if (!NET || !m) return;
  if (m.t === 'leave') { peerLeft(); return; }
  if (m.t === 'join') {
    if (M) return;
    NET.guestName = String(m.name || 'Away Stars').slice(0, 20);
    NET.guestUid = typeof m.uid === 'string' && /^[0-9a-f-]{36}$/i.test(m.uid) ? m.uid : null;
    setup.mode = 'online';
    if (ACC.me) setup.teams[0].name = ACC.me.game_name;
    setup.teams[1].name = NET.guestName;
    NET.h2h = null; NET.guestReady = false;
    NET.guestDesign = null;
    if (NET.guestUid) profileOf(NET.guestUid).then(p => { if (NET && p) NET.guestDesign = { d: p.design, av: p.avatar }; }).catch(() => {});
    if (ACC.me && NET.guestUid) headToHead(NET.guestUid).then(r => { if (!NET) return; NET.h2h = r; NET.room.send({ t: 'h2h', w: r.l, d: r.d, l: r.w }); }).catch(() => {});
    if (setup.teams[1].colour === setup.teams[0].colour) setup.teams[1].colour = (setup.teams[0].colour + 1) % PALETTE.length;
    $('typeBlock').classList.remove('hidden'); $('levelRow').classList.add('hidden'); ['timedPills', 'firstPills'].forEach(id => $(id).parentElement.classList.remove('hidden'));
    buildSetup();
    showScreen('setup');
    NET.room.send({ t: 'lobby', host: setup.teams[0].name });
    netStatus(`${NET.guestName} joined! Choose the stadium and kick off.`, 'ok');
    return;
  }
  if (!M && (m.t === 'form' || m.t === 'ready')) {
    if (FORMATIONS[m.f]) setup.teams[1].formation = m.f;
    if (m.t === 'ready') NET.guestReady = !!m.v;
    if (!$('prematch').classList.contains('hidden')) buildPrematch(coinTeam);
    else if (!$('setup').classList.contains('hidden')) buildSetup();
    updateOnlineButtons();
    return;
  }
  if (m.t === 'sync') { NET.lastRest = ''; NET.lastState = ''; NET.lastRestAt = 0; NET.lastSend = 0; return; }
  if (m.t === 'pause') { hostPause(1); return; }
  if (m.t === 'resume') { hostResume(1); return; }
  if (m.t === 'forfeit') { if (M) hostForfeitWin(); else lobbyLeft(); return; }
  if (!M) return;
  if (m.t === 'press' && M.phase === 'aim' && M.turn && M.turn.team === 1) {
    const b = M.engine.byId(m.id);
    if (!b || b.team !== 1 || (M.turn.onlyId != null && b.id !== M.turn.onlyId)) return;
    const dx = +m.dx, dz = +m.dz, len = Math.hypot(dx, dz);
    if (!Number.isFinite(len) || len < 0.9 || len > 1.1) return;
    selectedId = b.id; aim = { x: dx, z: dz }; curve = Math.max(-1, Math.min(1, +m.curve || 0));
    firePress(Math.max(0, Math.min(1, +m.power || 0)), Number.isFinite(+m.seed) ? +m.seed : null);
  } else if (m.t === 'pen' && M.pen && M.pen.stage === 'both') {
    penFromGuest(m);
  } else if (m.t === 'pen' && M.pen) {
    const p = M.pen;
    if (m.side != null && ((p.stage === 'kick-side' || p.stage === 'kick-pull') && p.kickTeam === 1 || p.stage === 'keeper' && p.keeperTeam === 1)) penChoose(Math.max(0, Math.min(2, m.side | 0)));
    else if (m.kick != null && p.stage === 'kick-pull' && p.kickTeam === 1) penaltyKick(Math.max(0, Math.min(1, +m.kick)));
  } else if (m.t === 'sp' && M.sp && (M.sp.stage === 'attack' ? M.sp.att : M.sp.def) === 1) {
    for (const [id, x, z] of m.pos || []) {
      const b = M.engine.byId(id);
      if (!b || b.team !== 1 || b.pos === 'GK' || b.id === M.sp.takerId) continue;
      const p = spFree(b, +x, +z); b.x = p.x; b.z = p.z;
    }
    spConfirm();
  } else if (m.t === 'gkpos' && M.phase === 'aim' && M.turn && M.turn.team === 1 && M.turn.gk) {
    if ([m.gx, m.gz, m.bx, m.bz].every(v => Number.isFinite(+v))) { gkPlace('gk', +m.gx, +m.gz); gkPlace('ball', +m.bx, +m.bz); }
  } else if (m.t === 'rematch' && $('rematchBar') && !$('fulltime').classList.contains('hidden')) rematchVote(1);
  else if (m.t === 'spreset' && M.sp) spStage();
  else if (m.t === 'skip' && M.phase === 'replay') endReplay();
  else if (m.t === 'start2') startSecondHalf();
  else if (m.t === 'draw') drawVote(1, m.c === 'pens' ? 'pens' : 'end');
}

function hostTick(now) {
  const E = M.engine;
  // While the counters are still, send their exact places whenever they change (fouls, set pieces, replays...).
  // While a press is moving, the friend's phone works the movement out itself (with check-ins every 0.2 s).
  if (M.phase !== 'moving' && now - (NET.lastRestAt || 0) >= 50) {
    const st = E.exportState();
    const key = JSON.stringify(st.b) + JSON.stringify(st.l);
    // send when something moved, and every 3 seconds anyway (in case a message was lost on a weak connection)
    if (key !== NET.lastRest || now - NET.lastRestAt > 3000) { NET.lastRest = key; NET.lastRestAt = now; NET.room.send({ t: 'rest', s: st }); }
  }
  if (M.phase === 'moving') NET.lastRest = '';
  // the scoreboard and what is happening, whenever it changes
  const st = hostState();
  const js = JSON.stringify(st);
  if ((js !== NET.lastState && (now - NET.lastSend > 80 || NET.lastPh !== st.ph)) || now - NET.lastSend > 2000) { NET.lastState = js; NET.lastSend = now; NET.lastPh = st.ph; NET.room.send({ t: 'st', s: st }); }
}

function hostState() {
  const pzs = M.pz ? { tm: M.pz.team, l: Math.ceil(M.pz.left) } : null;
  const p = M.pen, sp = M.sp;
  const callOn = !$('call').classList.contains('hidden');
  let pen = null;
  if (p) {
    const reveal = p.stage === 'anim' || p.stage === 'result';
    pen = { kt: p.kickTeam, ki: p.kicker.id, ke: p.keeper.id, st: p.stage === 'pass' ? 'keeper' : p.stage, ctx: p.context, tm: Math.ceil(p.timer || 0),
      ks: reveal || p.kickTeam === 1 ? p.kickSide : null, kps: reveal || (p.stage === 'both' && p.keeperTeam === 1) ? p.keeperSide : null, pw: reveal ? p.power : 0, over: reveal ? p.over : false, saved: reveal ? p.saved : false,
      kr: p.kickSent ? 1 : 0, kp: p.keeperSide != null ? 1 : 0,
      so: M.so ? { made: M.so.made, n: [M.so.kicks[0].length, M.so.kicks[1].length] } : null };
  }
  return {
    ph: M.phase, sc: M.score, h: M.half, ck: Math.ceil(Math.max(0, M.clock)), fo: M.fouls,
    tn: M.turn ? { tm: M.turn.team, p: M.turn.presses, tr: Math.ceil(Math.max(0, M.turn.timer)), o: M.turn.onlyId ?? null, k: M.turn.kickoff ? 1 : 0, g: M.turn.gk ? 1 : 0 } : null,
    call: callOn ? { ti: $('callTitle').textContent, tx: $('callText').textContent, st: $('call').className } : null,
    rp: M.phase === 'replay', hud: !$('hud').classList.contains('hidden'), penui: !$('penUI').classList.contains('hidden'),
    rm: M.engine.bodies.filter(b => b.removed).map(b => b.id), yl: M.engine.bodies.filter(b => b.yellow).map(b => b.id),
    pen, sp: sp ? { st: sp.stage, att: sp.att, def: sp.def, tk: sp.takerId, x0: sp.x0, sgn: sp.sgn, side: sp.side, picks: sp.picks, tm: Math.ceil(sp.timer) } : null,
    sel: M.turn && M.turn.team === 0 ? selectedId : null,
    dvt: M.drawVote ? $('drawVotes').textContent : '',
    pz: pzs, pu: M.pauseUsed || [[0, 0], [0, 0]]
  };
}
// send a results screen (half time, draw choice, full time) to the friend's phone
function hostSendScreen(id) {
  if (!NET || NET.role !== 'host') return;
  let html = $(id).innerHTML;
  if (id === 'fulltime') { const tmp = document.createElement('div'); tmp.innerHTML = html; ['#ftSaved', '#ftXp'].forEach(q => { const el = tmp.querySelector(q); if (el) el.textContent = ''; }); html = tmp.innerHTML; }
  NET.room.send({ t: 'screen', id, html });
}

// ---------- guest side ----------
function guestMsg(m) {
  if (!NET || !m) return;
  if (m.t === 'forfeit') { if (!M) lobbyLeft(); else NET.hostForfeited = true; return; }   // the full-time screen follows (or already came)
  if (m.t === 'leave') { peerLeft(); return; }
  if (m.t === 'saved') { refreshMe(); return; }
  if (m.t === 'rematch') { NET.rm = Array.isArray(m.rm) ? [!!m.rm[0], !!m.rm[1]] : NET.rm; showRematch(); return; }
  if (m.t === 'xp' && M && !M.xpGiven) { M.xpGiven = true; awardXp(Math.max(0, Math.min(600, +m.a || 0))); return; }
  if (m.t === 'neterror') { netStatus('Connection problem. Check your internet and try again.', 'bad'); return; }
  if (m.t === 'lobby') { NET.lobby = true; NET.hostName = String(m.host || 'Your friend').slice(0, 20); netStatus(`Connected! ${NET.hostName} is choosing the stadium. The match starts soon.`, 'ok'); return; }
  if (m.t === 'lobbyview') { guestLobby(m.v); return; }
  if (m.t === 'h2h') { const w = +m.w | 0, d = +m.d | 0, l = +m.l | 0; NET.h2hText = `Head to head: you ${w}, draws ${d}, ${NET.hostName || 'them'} ${l}`; if (!$('prematch').classList.contains('hidden')) buildPrematch(coinTeam); netStatus(`Connected! ${NET.hostName || 'Your friend'} is choosing the stadium. Head to head: you ${w} · draws ${d} · ${NET.hostName || 'them'} ${l}.`, 'ok'); return; }
  if (m.t === 'start') {
    unlock();
    NET.sim = null; NET.restTarget = null; NET.lastState = null;
    NET.xpText = null;
    startMatch({ teams: m.teams, coin: m.coin, setup: m.setup, designs: Array.isArray(m.designs) ? m.designs.slice(0, 2) : null });
    return;
  }
  if (!M) return;
  if (m.t === 'shot') guestShot(m);
  else if (m.t === 'ck') guestCheck(m);
  else if (m.t === 'rest') guestRest(m.s);
  else if (m.t === 'st') guestApplyState(m.s);
  else if (m.t === 'screen' && ['halftime', 'fulltime', 'draw'].includes(m.id)) {
    $(m.id).innerHTML = safeHTML(m.html);
    if (m.id !== 'draw' && M) { M.pz = null; M.paused = false; NET.pzShown = false; NET.menuOpen = false; }
    if (m.id === 'fulltime') { const pa = $('playAgain'); if (pa) pa.classList.add('hidden'); if (NET.xpText) $('ftXp').innerHTML = NET.xpText; showRematch(); }
    $('hud').classList.add('hidden');
    showScreen(m.id);
  }
}
// screens from the other phone are shown without any script or links
function safeHTML(html) {
  const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
  doc.querySelectorAll('script,iframe,object,embed,link,style,a').forEach(n => n.remove());
  doc.querySelectorAll('*').forEach(n => { for (const a of [...n.attributes]) if (/^on/i.test(a.name) || /^(href|src|srcdoc|action|formaction)$/i.test(a.name)) n.removeAttribute(a.name); });
  return doc.body.innerHTML;
}
// buttons on screens received from the host are answered by sending a message
document.addEventListener('click', e => {
  if (!NET || NET.role !== 'guest' || !M) return;
  const id = e.target.closest('button') && e.target.closest('button').id;
  if (id === 'startSecond') NET.room.send({ t: 'start2' });
  else if (id === 'drawPens') NET.room.send({ t: 'draw', c: 'pens' });
  else if (id === 'drawEnd') NET.room.send({ t: 'draw', c: 'end' });
  else if (id === 'ftHome' || (e.target.closest('[data-go="home"]') && $('fulltime').contains(e.target))) { netLeave(); M = null; showScreen('home'); }
});

function guestApplyState(s) {
  const prev = NET.lastState;
  NET.lastState = s;
  M.score = s.sc; M.half = s.h; M.clock = s.ck; M.fouls = s.fo;
  const was = M.phase;
  M.phase = s.ph;
  if (s.tn) {
    const newTurn = !M.turn || M.turn.team !== s.tn.tm || M.turn.presses !== s.tn.p || (prev && prev.ph !== 'aim' && s.ph === 'aim');
    M.turn = { team: s.tn.tm, presses: s.tn.p, timer: s.tn.tr, onlyId: s.tn.o, kickoff: !!s.tn.k, gk: !!s.tn.g };
    if (newTurn && s.ph === 'aim') {
      NET.waiting = false; selectedId = null; aim = null; setCurve(0); resetPlunger();
      if (s.tn.tm === 1 && s.tn.o != null) { selectedId = s.tn.o; }
    }
  }
  if (s.ph !== 'aim') NET.waiting = false;
  for (const b of M.engine.bodies) { b.removed = s.rm.includes(b.id); b.yellow = s.yl.includes(b.id); }
  M.pz = s.pz && (s.pz.tm === 0 || s.pz.tm === 1) ? { team: s.pz.tm, left: +s.pz.l || 0, until: performance.now() + (+s.pz.l || 0) * 1000 } : null;
  M.paused = !!M.pz;
  if (Array.isArray(s.pu)) M.pauseUsed = s.pu;
  // pop-ups
  const ck = s.call ? s.call.ti + '|' + s.call.tx : '';
  if (ck !== NET.callKey) {
    NET.callKey = ck;
    if (s.call) {
      const el = $('call'); el.className = s.call.st || ''; $('callTitle').textContent = s.call.ti; $('callText').textContent = s.call.tx; el.classList.remove('hidden');
      if (/GOAL|CURVE/.test(s.call.ti)) { sfx.goal(); setTimeout(() => sfx.drums(), 500); } else if (/RED/.test(s.call.ti)) sfx.card(); else sfx.whistle();
    } else $('call').classList.add('hidden');
  }
  $('replayTag').classList.toggle('hidden', !s.rp);
  // results screens close once play starts again
  if (['aim', 'moving', 'call', 'penalty', 'setpiece', 'replay'].includes(s.ph)) {
    if (!$('halftime').classList.contains('hidden') || !$('fulltime').classList.contains('hidden') || !$('draw').classList.contains('hidden')) hideScreens();
  }
  $('hud').classList.toggle('hidden', !s.hud);
  // penalties
  if (s.pen) {
    const p = s.pen, E = M.engine;
    const kicker = E.byId(p.ki), keeper = E.byId(p.ke);
    const old = M.pen;
    M.pen = Object.assign(old && old.ki === p.ki && old.ctxKey === p.ctx ? old : {}, {
      ki: p.ki, ctxKey: p.ctx, kickTeam: p.kt, keeperTeam: 1 - p.kt, kicker, keeper, kickerNum: kicker.num, keeperNum: keeper.num, context: p.ctx,
      timer: p.tm, over: p.over, saved: p.saved, zoneLabels: ['LEFT', 'MIDDLE', 'RIGHT']
    });
    const mp = M.pen;
    if (p.st === 'both') {
      if (mp.stage !== 'both') { mp.kickSide = null; mp.keeperSide = null; mp.kickSent = false; }
      mp.kickSent = mp.kickSent || !!p.kr; mp.keeperPicked = !!p.kp;
      if (mp.kickSide == null && p.ks != null && penRole(mp) === 'kick') mp.kickSide = p.ks;
      if (mp.keeperSide == null && p.kps != null && penRole(mp) === 'keep') mp.keeperSide = p.kps;
    }
    if (!(mp.stage === 'sent' && p.st === 'kick-pull')) mp.stage = p.st;
    if (p.st !== 'both' && (p.ks != null || p.st === 'anim')) mp.kickSide = p.ks;
    if (p.st === 'anim') { mp.keeperSide = p.kps; mp.power = p.pw; if (!old || old.stage !== 'anim') mp.t = 0; }
    if (p.st === 'kick-side') { mp.kickSide = null; }
    if (p.so) M.so = { made: p.so.made, kicks: [Array(p.so.n[0]).fill(0), Array(p.so.n[1]).fill(0)] };
    setHudForPenalty(true);
    $('hud').classList.add('penmode');
    $('penUI').classList.toggle('hidden', !s.penui);
    updatePenaltyUI();
    $('penTime').textContent = p.tm + 's';
    if (p.st === 'anim' || p.st === 'result') { $('penSides').classList.add('hidden'); $('penTimer').classList.add('hidden'); }
  } else if (M.pen) {
    M.pen = null; M.so = null; setHudForPenalty(false); $('hud').classList.remove('penmode'); $('penUI').classList.add('hidden');
  }
  // corners
  if (s.dvt != null && $('drawVotes')) $('drawVotes').textContent = s.dvt;
  if (s.sp) {
    const old = M.sp;
    M.sp = { stage: s.sp.st, att: s.sp.att, def: s.sp.def, takerId: s.sp.tk, x0: s.sp.x0, sgn: s.sp.sgn, side: s.sp.side, picks: s.sp.picks, timer: s.sp.tm, drag: old && old.drag };
    const myStage = (s.sp.st === 'attack' ? s.sp.att : s.sp.def) === 1;
    if (!old || old.stage !== s.sp.st) NET.spSent = false;
    const show = myStage && !NET.spSent;
    $('spPanel').classList.toggle('hidden', !show);
    if (show) { $('spTitle').textContent = s.sp.st === 'attack' ? 'CORNER KICK' : 'DEFEND THE CORNER'; $('spText').textContent = 'Drag your counters into place, then tap Done.'; $('spDone').disabled = false; }
  } else if (M.sp) { M.sp = null; $('spPanel').classList.add('hidden'); }
  if (was !== s.ph && s.ph === 'moving') sfx.press();
}

// ---- the friend's phone: run each press locally, kept exact by the host's check-ins ----
function guestShot(m) {
  const E = M.engine;
  if (NET.sim && NET.sim.seed === (m.seed | 0)) { NET.sim.confirmed = true; return; }   // our own press, already playing
  if (!E.importState(m.s)) return;
  const b = E.byId(m.id);
  if (!b) return;
  E.takeEvents();
  E.fire(b, +m.dx, +m.dz, +m.speed, +m.curve, m.seed | 0);
  NET.sim = { seed: m.seed | 0, k: 0, acc: 0, hist: new Map(), pend: new Map(), own: false, at: performance.now(), confirmed: true, done: false };
  NET.restTarget = null;
  sfx.press();
}
function sameState(a, b) {
  if (!a || !b) return false;
  for (let i = 0; i < a.b.length; i++) for (let j = 0; j < 4; j++) if (Math.abs(a.b[i][j] - b.b[i][j]) > 0.05) return false;
  for (let j = 0; j < 4; j++) if (Math.abs(a.l[j] - b.l[j]) > 0.05) return false;
  return true;
}
function guestCheck(m) {
  const sim = NET.sim, k = m.k | 0;
  if (!sim) return;
  sim.lastCk = { k, at: performance.now() };
  if (k <= sim.k) {
    // we are already past that moment: if we drifted, go back to the host's state and catch up again
    if (!sameState(sim.hist.get(k), m.s)) resync(m.s, k);
  } else sim.pend.set(k, m.s);
}
function resync(state, k) {
  const E = M.engine, sim = NET.sim, ahead = sim.k - k;
  NET.fixes = (NET.fixes || 0) + 1;
  if (!E.importState(state)) return;
  for (let i = 0; i < ahead; i++) E.step(STEP);
  E.takeEvents();
  sim.hist.clear();
}
function guestRest(state) {
  if (NET.sim && !NET.sim.done) { NET.restLater = { s: state, at: performance.now() }; return; }
  NET.sim = null;
  NET.restTarget = state;
}
function guestStep() {
  const E = M.engine, sim = NET.sim;
  E.step(STEP);
  sim.k++;
  for (const ev of E.takeEvents()) {
    if (ev.type === 'contact') sfx.click(ev.strength);
  }
  if (sim.k % 24 === 0) sim.hist.set(sim.k, E.exportState());
  const p = sim.pend.get(sim.k);
  if (p) { sim.pend.delete(sim.k); if (!sameState(sim.hist.get(sim.k), p)) { NET.fixes = (NET.fixes || 0) + 1; E.importState(p); sim.hist.set(sim.k, p); } }
  if (sim.k > 9 && E.settled()) sim.done = true;
}
function guestUpdate(dt) {
  const E = M.engine, now = performance.now();
  const sim = NET.sim;
  if (sim) {
    if (!sim.done) {
      sim.acc += dt;
      // if the host is ahead of us (late message), catch up a little faster
      let target = sim.k;
      if (sim.lastCk) target = sim.lastCk.k + Math.floor((now - sim.lastCk.at) / 1000 / STEP);
      const extra = target - sim.k > 6 ? 2 : 0;
      let n = 0;
      const due = Math.floor(sim.acc / STEP);
      sim.acc -= due * STEP;
      const todo = Math.min(14, due + extra);
      while (n < todo && !sim.done) { guestStep(); n++; }
    }
    // a press of ours the host never accepted (e.g. time ran out): drop it
    if (sim.own && !sim.confirmed && now - sim.at > 2500) { NET.sim = null; if (NET.restLater) { NET.restTarget = NET.restLater.s; NET.restLater = null; } }
    // the host has finished: once we have too (or after a short wait), take its exact final places
    else if (NET.restLater && (sim.done || now - NET.restLater.at > 1500)) { NET.sim = null; NET.restTarget = NET.restLater.s; NET.restLater = null; }
  }
  // glide smoothly to the host's resting places, then lock them in exactly
  const settingUp = M.sp && (M.sp.stage === 'attack' ? M.sp.att : M.sp.def) === 1 && !NET.spSent;
  if (!NET.sim && NET.restTarget && !settingUp && pointerMode !== 'gk') {
    const t = NET.restTarget, f = 1 - Math.exp(-dt * 18);
    let far = 0;
    E.bodies.forEach((b, i) => { const v = t.b[i]; if (!v) return; b.x += (v[0] - b.x) * f; b.z += (v[1] - b.z) * f; b.vx = 0; b.vz = 0; far = Math.max(far, Math.abs(v[0] - b.x), Math.abs(v[1] - b.z)); });
    const l = t.l; E.ball.x += (l[0] - E.ball.x) * f; E.ball.z += (l[1] - E.ball.z) * f; far = Math.max(far, Math.abs(l[0] - E.ball.x), Math.abs(l[1] - E.ball.z));
    if (far < 0.3) { E.importState(t); NET.restTarget = null; }
  }
  if (M.pen && M.pen.stage === 'anim') M.pen.t = Math.min(1, (M.pen.t || 0) + dt / 0.9);
  if (M.pz) { M.pz.left = Math.max(0, (M.pz.until - performance.now()) / 1000); return; }
  if (M.turn && M.phase === 'aim') M.turn.timer = Math.max(0, M.turn.timer - dt);
}

// =====================================================================
// ACCOUNTS: log in / sign up, avatar, profile, records
// =====================================================================
let signupAvatar = 'ananse';
function avatarGrid(el, current, onPick) {
  el.innerHTML = AVATARS.map(a => `<button type="button" data-av="${a.id}" class="${a.id === current ? 'on' : ''}" title="${a.name}" aria-label="${a.name}">${avatarSVG(a.id, 'grid' + a.id + el.id)}</button>`).join('');
  el.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { el.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); onPick(b.dataset.av); }));
}
function showAvatarInfo(id) {
  const a = avatarById(id);
  $('accAvatarBig').innerHTML = avatarSVG(a.id, 'big');
  $('accAvatarName').textContent = a.name;
  $('accAvatarNote').textContent = a.note;
}
function accMsg(text, kind) { const el = $('accMsg'); el.textContent = text; el.className = 'onstatus' + (kind ? ' ' + kind : ''); el.classList.toggle('hidden', !text); fitScreen($('account')); }
function setTab(signup) {
  $('tabLogin').classList.toggle('on', !signup); $('tabSignup').classList.toggle('on', signup);
  $('loginForm').classList.toggle('hidden', signup); $('signupForm').classList.toggle('hidden', !signup);
  accMsg('');
  showAvatarInfo(signup ? signupAvatar : (ACC.me ? ACC.me.avatar : 'ananse'));
  fitScreen($('account'));
}
$('tabLogin').addEventListener('click', () => setTab(false));
$('tabSignup').addEventListener('click', () => setTab(true));
avatarGrid($('suAvGrid'), signupAvatar, id => { signupAvatar = id; showAvatarInfo(id); });
$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  accMsg('Logging in...');
  try { await signIn($('liWho').value, $('liPass').value); $('liPass').value = ''; accMsg(''); showScreen('home'); }
  catch (err) { accMsg(err.message, 'bad'); }
});
$('signupForm').addEventListener('submit', async e => {
  e.preventDefault();
  accMsg('Creating your account...');
  try {
    const r = await signUp({ email: $('suEmail').value.trim(), password: $('suPass').value, gameName: $('suName').value.trim(), avatar: signupAvatar });
    $('suPass').value = '';
    if (r.needsLogin) { accMsg('Account created! Please log in.', 'ok'); setTab(false); }
    else { accMsg(''); showScreen('home'); }
  } catch (err) { accMsg(err.message, 'bad'); }
});
// show or hide the password while typing
document.querySelectorAll('[data-eye]').forEach(btn => btn.addEventListener('click', () => {
  const inp = $(btn.dataset.eye);
  const show = inp.type === 'password';
  inp.type = show ? 'text' : 'password';
  btn.classList.toggle('on', show);
  btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
}));
$('accSkip').addEventListener('click', () => { try { localStorage.setItem('cfc-guest', '1'); } catch (e) { /* storage unavailable */ } showScreen('home'); });
$('loginChip').addEventListener('click', () => { setTab(false); showScreen('account'); });
$('meChip').addEventListener('click', openProfile);
$('logoutBtn').addEventListener('click', async () => { await signOut(); setTab(false); showScreen('account'); });

async function refreshMe() {
  const u = ACC.me;
  const can = accountsReady();
  $('meChip').classList.toggle('hidden', !u);
  $('loginChip').classList.toggle('hidden', !!u || !can);
  if (u) {
    $('meAv').innerHTML = avatarSVG(u.avatar, 'chip');
    $('meName').textContent = u.game_name;
    const lv = levelFromXp(u.xp || 0);
    $('meLv').textContent = `Level ${lv} · ${rankOf(lv)}`;
    $('meRec').textContent = '';
    const [r, c] = await Promise.all([myRecord().catch(() => null), cpuRecord().catch(() => null)]);
    const t = { w: (r?.w || 0) + (c?.w || 0), d: (r?.d || 0) + (c?.d || 0), l: (r?.l || 0) + (c?.l || 0) };
    if ((r || c) && ACC.me === u) $('meRec').textContent = `W ${t.w} · D ${t.d} · L ${t.l}`;
    $('onName').value = u.game_name;
  }
  onlineGate();
}
onAccountChange(() => refreshMe());

async function openProfile() {
  const u = ACC.me; if (!u) return;
  $('pfAv').innerHTML = avatarSVG(u.avatar, 'pf');
  $('pfName').textContent = u.game_name;
  avatarGrid($('pfAvGrid'), u.avatar, async id => { $('pfAvNote').textContent = avatarById(id).name + ': ' + avatarById(id).note; await setAvatar(id); $('pfAv').innerHTML = avatarSVG(id, 'pf'); designGrid(ACC.me); });
  $('pfAvNote').textContent = avatarById(u.avatar).name + ': ' + avatarById(u.avatar).note;
  showLevel(u);
  designGrid(u);
  showScreen('profile');
  const [r, c] = await Promise.all([myRecord().catch(() => null), cpuRecord().catch(() => null)]);
  const set = (p, x) => { $(p + 'W').textContent = x ? x.w : 0; $(p + 'D').textContent = x ? x.d : 0; $(p + 'L').textContent = x ? x.l : 0; };
  set('pf', r); set('pc', c);
  const [online, vsCpu] = await Promise.all([recentMatches().catch(() => []), recentCpuMatches().catch(() => [])]);
  const rows = [
    ...online.map(m => {
      const amHost = m.host_id === u.id;
      const opp = (amHost ? m.guest : m.host) || { game_name: 'Player' };
      const mine = amHost ? m.host_goals : m.guest_goals, theirs = amHost ? m.guest_goals : m.host_goals;
      const res = !m.winner ? 'd' : m.winner === u.id ? 'w' : 'l';
      const pens = m.pens_host != null ? ` (pens ${amHost ? m.pens_host : m.pens_guest}:${amHost ? m.pens_guest : m.pens_host})` : '';
      return { at: m.played_at, html: `<div class="rm"><span class="res ${res}">${res.toUpperCase()}</span><span>${mine} : ${theirs}${pens} vs <b>${escapeHtml(opp.game_name)}</b></span></div>` };
    }),
    ...vsCpu.map(m => {
      const lv = { beginner: 'Beginner', amateur: 'Amateur', professional: 'Professional' }[m.level] || '';
      const score = m.mode === 'shootout' ? `Shootout ${m.my_pens}:${m.cpu_pens}` : `${m.my_goals} : ${m.cpu_goals}${m.my_pens != null ? ` (pens ${m.my_pens}:${m.cpu_pens})` : ''}`;
      return { at: m.played_at, html: `<div class="rm"><span class="res ${m.result}">${m.result.toUpperCase()}</span><span>${score} vs <b>Computer</b> <span class="muted">(${lv})</span></span></div>` };
    })
  ].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 6);
  if (rows.length) $('pfRecent').innerHTML = rows.map(x => x.html).join('');
  fitScreen($('profile'));
}

// level badge and XP bar on the profile
function showLevel(u) {
  const xp = u.xp || 0, pg = levelProgress(xp);
  $('pfLv').textContent = pg.lv;
  $('pfRank').textContent = `Level ${pg.lv} · ${rankOf(pg.lv)}`;
  $('pfXpFill').style.width = Math.round(pg.frac * 100) + '%';
  $('pfXpText').textContent = pg.lv >= 100 ? `${xp} XP · the top level` : `${xp} XP · ${pg.toNext} XP to level ${pg.lv + 1}`;
}
// counter designs: unlocked ones can be picked, locked ones show the level needed
function designGrid(u) {
  const g = $('pfDesignGrid');
  const lv = levelFromXp(u.xp || 0);
  const main = TEAM_STYLE[0].main;
  g.innerHTML = '';
  for (const d of DESIGNS) {
    const b = document.createElement('button');
    b.type = 'button';
    const open = lv >= d.level;
    b.className = (u.design || 'classic') === d.id ? 'on' : open ? '' : 'locked';
    b.innerHTML = designPreview(d.id, main, d.id === 'avatar' ? avatarSVG(u.avatar, 'dp') : null) + (open ? '' : `<span class="lk">Lv ${d.level}</span>`);
    b.setAttribute('aria-label', `${d.name}${open ? '' : ', unlocks at level ' + d.level}`);
    b.addEventListener('click', async () => {
      if (!open) { $('pfDesignNote').textContent = `${d.name}: ${d.note}. Unlocks at level ${d.level}.`; return; }
      $('pfDesignNote').textContent = 'Saving...';
      try { await setDesign(d.id); $('pfDesignNote').textContent = `${d.name}: ${d.note}.`; designGrid(ACC.me); }
      catch (e) { $('pfDesignNote').textContent = e.message; }
    });
    g.appendChild(b);
  }
  const cur = designById(u.design);
  $('pfDesignNote').textContent = `${cur.name}: ${cur.note}.`;
}

// online play needs an account, so wins and head-to-head can be kept
function onlineGate() {
  const localTest = location.hostname === 'localhost' && /local/.test(location.search);
  const need = accountsReady() && !ACC.me && !localTest;
  $('onCreate').disabled = need; $('onJoin').disabled = need;
  $('onName').disabled = !!ACC.me;
  if (need && !NET) netStatus('Log in (or sign up) to play online. Your wins and head-to-head records are saved to your account.', 'bad');
}

if (accountsReady()) {
  initAccounts().then(u => {
    let guest = false; try { guest = localStorage.getItem('cfc-guest') === '1'; } catch (e) { /* storage unavailable */ }
    if (location.hostname === 'localhost' && !/login/.test(location.search)) guest = true;   // local test runs skip the login screen
    if (!u && !guest && !M && !$('home').classList.contains('hidden')) { setTab(false); showScreen('account'); }
    refreshMe();
  }).catch(() => refreshMe());
} else { refreshMe(); }

// test hook used by the automated checks
window.__cfc = {
  get M() { return M; }, setup, settings,
  cpuUpdate(dt) { if (M && M.cpu) cpuUpdate(dt); },
  select(id) { selectedId = id; const b = M.engine.byId(id); aim = norm2(M.engine.ball.x - b.x, M.engine.ball.z - b.z); },
  aimDir(x, z) { aim = norm2(x, z); },
  setCurve(v) { setCurve(v); },
  press(power) { firePress(power); },
  penSide(s) { const p = M.pen; if (p.stage === 'both') { document.querySelector(`#penSides button[data-side="${s}"]`).click(); return; } if (p.stage === 'keeper') { p.keeperSide = s; launchPenalty(); } else { p.kickSide = s; p.stage = 'kick-pull'; updatePenaltyUI(); } },
  penKick(power) { penaltyKick(power); },
  penalty(team) { startPenalty(team, 'match', () => afterPlay(null, null)); },
  setKnob(frac) { return setKnob(frac); },
  screenAt(x, z) { return renderer.screenOf({ x, z }); },
  netFixes() { return NET ? NET.fixes || 0 : null; },
  netRole() { return NET ? NET.role : null; },
  hasArrow() { return selectedId != null && !!aim; },
  netWaiting() { return !!(NET && NET.waiting); },
  goalKick(team) { const gk = setupGoalKick(team, false); goalKickTurn(team, gk, 1); }
};
