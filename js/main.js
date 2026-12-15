// Counters FC: game controller (screens, turns, rules, penalties).
import { Engine, L, W, SIX_D, SIX_HALF, FORMATIONS, BOX_HALF, CURVE_RATE, BALL_R } from './engine.js';
import { Renderer, TEAM_STYLE, PALETTE, setTeamColour } from './render.js';
import { drawPenalty } from './penalty.js';
import { sfx, setVolume, setCrowd, unlock } from './audio.js';
import { pickNames } from './names.js';
import { LEVELS, candidates, evaluate, cpuPenaltyKick, cpuPenaltyDive } from './ai.js';

const $ = id => document.getElementById(id);
const STEP = 1 / 120;
const MAX_SPEED = 1100;
const TURN_TIME = 20;
const PEN_TIME = 10;
// XP for objectives in a match (same table as the design document)
const XP = { press: 1, pressCap: 10, touch: 2, goal: 30, assist: 15, save: 10, onTarget: 5, perfectCurve: 25, cleanSheet: 25, win: 20, motm: 25 };
const OBJ_LABEL = { goal: 'Goals', assist: 'Assists', onTarget: 'Shots on target', perfectCurve: 'Perfect curves', save: 'Saves', cleanSheet: 'Clean sheet', win: 'Win', motm: 'Man of the match' };
let curve = 0;

const STADIUMS = [
  { name: 'Baba Yara Sports Stadium', city: 'Kumasi', theme: 'stadium' },
  { name: 'Accra Sports Stadium', city: 'Accra', theme: 'stadium' },
  { name: 'Aliu Mahama Sports Stadium', city: 'Tamale', theme: 'stadium' },
  { name: 'Cape Coast Sports Stadium', city: 'Cape Coast', theme: 'stadium' },
  { name: 'Essipong Sports Stadium', city: 'Sekondi-Takoradi', theme: 'stadium' },
  { name: 'El Wak Stadium', city: 'Accra', theme: 'stadium' },
  { name: 'Dining Hall Table', city: 'Classic', theme: 'hall' },
  { name: 'Compound Floor', city: 'Chalk lines', theme: 'compound' }
];

// ---------- settings ----------
const DEFAULT_SETTINGS = { sens: 7, aim: true, vibrate: true, sfx: 80, crowd: true };
function loadSettings() {
  try { return Object.assign({}, DEFAULT_SETTINGS, JSON.parse(localStorage.getItem('cfc-settings') || '{}')); }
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
}
function hideScreens() { document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden')); }

// ---------- home ----------
document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => {
  unlock();
  const was = setup.mode;
  setup.mode = b.dataset.mode;
  $('typeBlock').classList.toggle('hidden', setup.mode === 'shootout');
  $('levelRow').classList.toggle('hidden', setup.mode !== 'cpu');
  if (setup.mode === 'cpu' && was !== 'cpu') setup.teams[1].name = 'Computer';
  if (setup.mode !== 'cpu' && setup.teams[1].name === 'Computer') setup.teams[1].name = 'Akwaaba United';
  buildSetup();
  showScreen('setup');
}));
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => {
  const to = b.dataset.go;
  if (to === 'settings') openSettings('home');
  else showScreen(to);
}));

// ---------- setup screen ----------
function buildSetup() {
  const st = $('stadiums');
  st.innerHTML = '';
  STADIUMS.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = 'stad' + (i === setup.stadium ? ' on' : '');
    b.innerHTML = `<div class="th ${s.theme === 'stadium' ? '' : s.theme}"></div><b>${s.name}</b><span>${s.city}</span>`;
    b.addEventListener('click', () => { setup.stadium = i; buildSetup(); });
    st.appendChild(b);
  });
  const tp = $('timedPills'), fp = $('firstPills');
  tp.innerHTML = ''; fp.innerHTML = '';
  [2, 5, 10].forEach(m => {
    const b = document.createElement('button');
    b.className = 'pill' + (setup.kind === 'timed' && setup.minutes === m ? ' on' : '');
    b.textContent = m + ' min';
    b.addEventListener('click', () => { setup.kind = 'timed'; setup.minutes = m; buildSetup(); });
    tp.appendChild(b);
  });
  [3, 5, 10].forEach(g => {
    const b = document.createElement('button');
    b.className = 'pill' + (setup.kind === 'first' && setup.goals === g ? ' on' : '');
    b.innerHTML = `${g} goals<br><span class="tiny muted">${g} min</span>`;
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
    sel.onchange = () => { setup.teams[i].formation = sel.value; };
  });
}
$('toPrematch').addEventListener('click', () => { buildPrematch(); showScreen('prematch'); });

// ---------- prematch ----------
let coinTeam = 0;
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
function buildPrematch() {
  applyTeamColours();
  const st = STADIUMS[setup.stadium];
  $('pmStadium').textContent = st.theme === 'stadium' ? `${st.name}, ${st.city}` : st.name;
  $('pmInfo').textContent = setup.mode === 'shootout' ? 'Penalty shootout · five kicks each' :
    setup.kind === 'timed' ? `${setup.minutes} min · two halves of ${fmtTime(setup.minutes * 30)}` : `First to ${setup.goals} goals · ${setup.minutes} min limit`;
  ['A', 'B'].forEach((k, i) => {
    const el = $('pm' + k);
    const t = setup.teams[i];
    el.innerHTML = `<div class="tt"><span class="badge" style="background:${TEAM_STYLE[i].main};color:${TEAM_STYLE[i].text}">${shortName(t.name)}</span><b>${escapeHtml(t.name)}</b><span class="tiny muted">${i ? (setup.mode === 'cpu' ? 'Computer · ' + LEVELS[setup.level].name : 'Player 2') : 'Player 1'}</span></div>`;
    miniFormation(i, t.formation, el);
    const s = document.createElement('span'); s.className = 'small muted'; s.textContent = t.formation; el.appendChild(s);
  });
  coinTeam = Math.random() < 0.5 ? 0 : 1;
  const coin = $('coin');
  coin.classList.remove('flip'); void coin.offsetWidth; coin.classList.add('flip');
  coin.textContent = shortName(setup.teams[coinTeam].name);
  $('coinText').textContent = `Coin toss: ${setup.teams[coinTeam].name} ${setup.mode === 'shootout' ? 'kick first' : 'kick off'}`;
}
function escapeHtml(s) { return s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
$('kickoffBtn').addEventListener('click', () => { unlock(); startMatch(); });

// ---------- match setup ----------
function newStats() { return { presses: 0, touches: 0, shots: 0, onTarget: 0, saves: 0, fouls: 0, goals: 0 }; }

function startMatch() {
  const st = STADIUMS[setup.stadium];
  renderer.setStadium(st);
  renderer.setWeather(setup.weather);
  applyTeamColours();
  renderer.resize();
  const avoid = [];
  const teams = setup.teams.map((t, ti) => {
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
  const halfLen = setup.minutes * 30;
  M = {
    engine, teams, mode: setup.mode, kind: setup.kind, target: setup.kind === 'first' ? setup.goals : null,
    score: [0, 0], half: 1, halfLen, clock: halfLen, kickoffFirst: coinTeam,
    cpuTeam: setup.mode === 'cpu' ? 1 : null, level: setup.level, cpu: null, penHistory: [0, 0, 0],
    fouls: [0, 0], stats: [[newStats(), newStats()], [newStats(), newStats()]],
    players: {}, goals: [], touches: [], phase: 'aim', turn: null, shot: null, frames: [],
    calls: [], callTimer: 0, afterCalls: null, replayIdx: 0, pen: null, so: null, paused: false
  };
  engine.bodies.forEach(b => { M.players[b.id] = { touches: 0, goals: 0, assists: 0, presses: 0, xp: 0 }; });
  M.obj = [{}, {}];
  hideScreens();
  screenStack = ['home'];
  $('badgeA').textContent = teams[0].short; $('badgeB').textContent = teams[1].short;
  if (M.mode === 'shootout') { startShootout(coinTeam); return; }
  $('hud').classList.remove('hidden');
  sfx.whistle(true);
  setTurn(coinTeam, 1);
}

function setTurn(team, presses) {
  M.turn = { team, presses, timer: TURN_TIME };
  M.phase = 'aim';
  selectedId = null; aim = null;
  setCurve(0);
  resetPlunger();
  M.cpu = team === M.cpuTeam ? { stage: 'wait', t: thinkTime(), list: null, i: 0, best: null, bestScore: -1e12, scores: [] } : null;
}
function isCpuTurn() { return !!(M && M.cpu); }
function thinkTime() { const [a, b] = LEVELS[M.level].think; return a + Math.random() * (b - a); }

// ---------- the computer's turn ----------
// It waits a moment, tries its presses a few at a time (so the screen never freezes),
// shows its choice with the aim line, then presses.
function cpuUpdate(dt) {
  const c = M.cpu, lv = LEVELS[M.level];
  if (c.stage === 'wait') {
    c.t -= dt;
    if (c.t <= 0.6 && !c.list) { c.list = candidates(M.engine, M.turn.team, M.level, MAX_SPEED); c.stage = 'think'; }
    return;
  }
  if (c.stage === 'think') {
    const t0 = performance.now();
    while (c.i < c.list.length && performance.now() - t0 < 9) {
      const cand = c.list[c.i++];
      const sc = evaluate(M.engine, M.turn.team, cand, MAX_SPEED);
      c.scores.push([sc, cand]);
    }
    c.t -= dt;
    if (c.i >= c.list.length && c.t <= 0) {
      c.scores.sort((a, b) => b[0] - a[0]);
      let pick = c.scores[0];
      if (lv.mistake && Math.random() < lv.mistake) pick = c.scores[Math.floor(Math.random() * Math.max(1, Math.ceil(c.scores.length * 0.3)))];
      if (!pick) { c.stage = 'done'; return; }
      const cand = { ...pick[1] };
      // human-like error in the aim
      const ang = Math.atan2(cand.dz, cand.dx) + (Math.random() - 0.5) * 2 * lv.noise;
      c.choice = { id: cand.id, dx: Math.cos(ang), dz: Math.sin(ang), power: Math.min(1, Math.max(0.05, cand.power + (Math.random() - 0.5) * lv.noise)), curve: cand.curve };
      selectedId = c.choice.id; aim = { x: c.choice.dx, z: c.choice.dz };
      setCurve(c.choice.curve);
      c.stage = 'show'; c.t = 0.7;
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
  if (!M || M.paused || M.phase !== 'aim' || isCpuTurn()) return;
  canvas.setPointerCapture(e.pointerId);
  const own = M.engine.counters().filter(b => b.team === M.turn.team);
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
canvas.addEventListener('pointermove', e => { if (pointerMode === 'aim') aimAt(e.clientX, e.clientY); });
canvas.addEventListener('pointerup', () => { pointerMode = null; });
canvas.addEventListener('pointercancel', () => { pointerMode = null; });

function aimAt(x, y) {
  const b = M.engine.byId(selectedId);
  if (!b) return;
  const p = renderer.unproject(x, y);
  if (!p) return;
  const dx = p.x - b.x, dz = p.z - b.z;
  if (Math.hypot(dx, dz) < b.r * 1.2) return;
  aim = norm2(dx, dz);
}
function norm2(x, z) { const l = Math.hypot(x, z) || 1; return { x: x / l, z: z / l }; }

// ---------- plunger ----------
const knob = $('knob'), track = $('track');
let pull = null;
function fullAt() { return 1 - (settings.sens - 1) * 0.06; }
function plungerEnabled() {
  if (!M || M.paused) return false;
  if (M.phase === 'aim') return selectedId != null && !isCpuTurn();
  if (M.phase === 'penalty') return M.pen && M.pen.stage === 'kick-pull';
  return false;
}
function setKnob(frac) {
  const th = track.clientHeight;
  knob.style.top = (frac * (th - 16) - 6) + 'px';
  $('trackShade').style.top = (frac * th) + 'px';
  $('spring').style.height = Math.max(0, frac * th - 4) + 'px';
  const power = Math.min(1, frac / fullAt());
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
  const r = curveTrack.clientWidth / 2 - 14;
  $('curveBall').style.transform = `translateX(${curve * Math.max(0, r)}px)`;
  $('curveVal').textContent = curve === 0 ? 'Straight' : `Bends ${curve < 0 ? 'left' : 'right'} ${Math.round(Math.abs(curve) * 100)}%`;
  curveTrack.setAttribute('aria-valuenow', String(Math.round(curve * 100)));
}
function curveEnabled() { return M && !M.paused && M.phase === 'aim' && selectedId != null && !isCpuTurn(); }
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
function firePress(power) {
  const b = M.engine.byId(selectedId);
  if (!b || !aim) return;
  const speed = MAX_SPEED * (0.08 + 0.92 * power);
  M.engine.takeEvents();
  // hard presses bend less: full power keeps only 40% of the curve, so long-range curlers are hard
  const curveEff = curve * (1 - 0.6 * Math.max(0, (power - 0.45) / 0.55));
  M.engine.fire(b, aim.x, aim.z, speed, curveEff);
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
  if (moved.length) queueCall('6-YARD BOX', `Only the keeper can stay in his own 6-yard box. ${moved.map(label).join(', ')} moved to the edge of the box.`, 'gold');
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
  M.callTimer = c.long ? 2.6 : 2.0;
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
    if (E.inBox(team, shot.foul.x, shot.foul.z)) {
      penaltyFor = opp;
      queueCall('PENALTY!', `${label(me)} hit an opponent before the ball, inside the 18-yard box.`, 'orange');
    } else if (opp === 0 ? shot.foul.x > L * 2 / 3 : shot.foul.x < L / 3) {
      freeKick = { x: shot.foul.x, z: shot.foul.z };
      queueCall('FREE KICK', `${label(me)} hit an ${M.teams[opp].name} counter before the ball, near goal. ${M.teams[team].name} set a wall.`, 'orange');
    } else {
      twoPresses = true;
      queueCall('FOUL!', `${label(me)} hit an ${M.teams[opp].name} counter before the ball. ${M.teams[opp].name} get 2 presses.`, 'orange');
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
      queueCall('NO GOAL', 'The goal does not count because of the foul.', 'red');
      const defending = shot.goal;
      E.placeBall(defending === 0 ? SIX_D : L - SIX_D, W / 2);
      return runCalls(() => afterPlay(penaltyFor, () => setTurn(opp, 2)));
    }
    const scorerTeam = shot.goal === 0 ? 1 : 0;
    return scoreGoal(scorerTeam, penaltyFor);
  }
  // only keepers may stay in their own 6-yard box
  clearSixYardBoxes();
  // ball over the goal line: corner if the defending team touched it last, else goal kick
  let next;
  if (shot.goalkick != null) {
    const defending = shot.goalkick;
    const lastId = M.touches[M.touches.length - 1];
    const last = lastId != null ? E.byId(lastId) : null;
    if (last && last.team === defending) {
      const attacking = 1 - defending;
      const cx = defending === 0 ? BALL_R + 2 : L - BALL_R - 2;
      const cz = E.ball.z < W / 2 ? BALL_R + 2 : W - BALL_R - 2;
      E.placeBall(cx, cz);
      queueCall('CORNER', `${label(last)} put it behind their own goal line. Corner to ${M.teams[attacking].name}.`, 'blue');
      next = () => setTurn(attacking, twoPresses && attacking === opp ? 2 : 1);
    } else {
      E.placeBall(defending === 0 ? SIX_D : L - SIX_D, W / 2);
      queueCall('GOAL KICK', `Ball over the goal line. ${M.teams[defending].name} restart from their 6-yard box.`, 'blue');
      next = () => setTurn(defending, twoPresses && defending === opp ? 2 : 1);
    }
  } else if (freeKick) {
    setupFreeKick(freeKick, opp);
    next = () => setTurn(opp, 1);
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
  M.calls.unshift(perfect ? { title: 'PERFECT CURVE!', text: text + ' What a bend! +' + XP.perfectCurve + ' XP', style: 'orange', long: true } : { title: 'GOAL!', text, style: '', long: true });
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
  if (M.clock <= 0) { endHalf(); return; }
  M.engine.resetFormation(M.teams);
  sfx.whistle();
  setTurn(team, 1);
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
$('skipReplay').addEventListener('click', () => { if (M && M.phase === 'replay') endReplay(); });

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
  queueCall('TIME UP', `No press in ${TURN_TIME} seconds. ${M.teams[opp].name} get 2 presses.`, 'orange');
  runCalls(() => afterPlay(null, () => setTurn(opp, 2)));
}

// ---------- halves ----------
function endHalf() {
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
$('startSecond').addEventListener('click', () => {
  hideScreens();
  M.half = 2; M.clock = M.halfLen; M.fouls = [0, 0];
  M.engine.resetFormation(M.teams);
  $('hud').classList.remove('hidden');
  sfx.whistle(true);
  setTurn(1 - M.kickoffFirst, 1);
});

function fullTime(afterShootout) {
  sfx.whistle(true);
  M.phase = 'fulltime';
  $('hud').classList.add('hidden');
  $('penUI').classList.add('hidden');
  if (!afterShootout && M.mode !== 'shootout' && M.score[0] === M.score[1]) {
    $('drawScore').textContent = `${M.teams[0].name} ${M.score[0]} : ${M.score[1]} ${M.teams[1].name}`;
    $('drawEndText').textContent = `The result stays ${M.score[0]} : ${M.score[1]}`;
    showScreen('draw');
    return;
  }
  showResults();
}
$('drawPens').addEventListener('click', () => { hideScreens(); startShootout(M.kickoffFirst); });
$('drawEnd').addEventListener('click', () => { showResults(); });

function finishObjectives() {
  if (M.xpDone) return;
  M.xpDone = true;
  const s = M.score;
  let winner = null;
  if (M.so) winner = M.so.winner; else if (s[0] !== s[1]) winner = s[0] > s[1] ? 0 : 1;
  for (const t of [0, 1]) {
    const mine = M.engine.bodies.filter(b => b.team === t && !b.removed);
    if (winner === t) { M.obj[t].win = 1; mine.forEach(b => { M.players[b.id].xp += XP.win; }); }
    if (s[1 - t] === 0) { const gk = mine.find(b => b.pos === 'GK'); objective(t, 'cleanSheet', gk); }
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
  return h + '<span class="tiny muted">XP is counted per counter. It will save to your squad once accounts are added.</span></div>';
}

function showResults() {
  const s = M.score;
  let title;
  if (M.so) {
    const w = M.so.winner;
    title = `${M.teams[w].name.toUpperCase()} WIN ON PENALTIES`;
  } else if (s[0] === s[1]) title = 'DRAW';
  else title = `${M.teams[s[0] > s[1] ? 0 : 1].name.toUpperCase()} WIN`;
  $('ftTitle').textContent = title;
  $('ftStadium').textContent = 'FULL TIME · ' + STADIUMS[setup.stadium].name.toUpperCase();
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
    $('motmCap').textContent = '-'; $('motmName').textContent = 'NOT AWARDED'; $('motmText').textContent = 'Nobody touched the ball';
  }
  $('ftGoals').insertAdjacentHTML('beforeend', objectivesHTML());
  showScreen('fulltime');
}
$('playAgain').addEventListener('click', () => { buildPrematch(); showScreen('prematch'); });

// ---------- penalties ----------
function startPenalty(kickTeam, context, then) {
  const E = M.engine;
  const kicker = E.counters().find(b => b.team === kickTeam && b.num === 9) || E.counters().find(b => b.team === kickTeam && b.pos === 'FWD') || E.counters().find(b => b.team === kickTeam && b.pos !== 'GK') || E.counters().find(b => b.team === kickTeam);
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
  if (M.cpuTeam === kickTeam) {
    // the computer kicks: it chooses in secret, then you pick your dive
    const k = cpuPenaltyKick(M.level);
    M.pen.kickSide = k.side; M.pen.power = k.power;
    M.pen.stage = 'keeper';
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
  const keeperStage = p.stage === 'keeper';
  const labels = keeperStage ? ['Dive left', 'Stay middle', 'Dive right'] : ['Left', 'Middle', 'Right'];
  btns.forEach((b, i) => { b.textContent = labels[i]; b.classList.toggle('on', (keeperStage ? p.keeperSide : p.kickSide) === i); });
  const sidesVisible = p.stage === 'kick-side' || p.stage === 'kick-pull' || p.stage === 'keeper';
  $('penSides').classList.toggle('hidden', !sidesVisible);
  $('penTimer').classList.toggle('hidden', !sidesVisible);
  $('plunger').classList.toggle('hidden', p.stage !== 'kick-pull');
  if (keeperStage) {
    $('penWho').textContent = `${keepT.name} keeper #${p.keeperNum}`;
    $('penHelp').textContent = M.cpuTeam === p.kickTeam ? 'The computer has chosen its kick. Where will you dive?' : 'Where will you dive? The kicker has already chosen and cannot see your choice.';
  } else {
    $('penWho').textContent = `Kicker: ${label(p.kicker)} (${kickT.short})`;
    $('penHelp').textContent = p.stage === 'kick-side' ? 'Pick a side first.' : 'Pull the spring and let go. The harder you pull, the higher it goes. Into the red and it flies over the bar.';
  }
  p.zoneLabels = keeperStage ? ['DIVE LEFT', 'STAY MIDDLE', 'DIVE RIGHT'] : ['LEFT', 'MIDDLE', 'RIGHT'];
  p.showZone = keeperStage ? p.keeperSide : p.kickSide;
}
$('penSides').querySelectorAll('button').forEach(btn => btn.addEventListener('click', () => {
  if (!M || !M.pen) return;
  const p = M.pen, side = +btn.dataset.side;
  if (p.stage === 'kick-side' || p.stage === 'kick-pull') { p.kickSide = side; p.stage = 'kick-pull'; sfx.tick(); }
  else if (p.stage === 'keeper') { p.keeperSide = side; sfx.tick(); launchPenalty(); return; }
  updatePenaltyUI();
}));
function penaltyKick(power) {
  const p = M.pen;
  if (p.kickSide == null) return;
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
    M.engine.placeBall(d === 0 ? SIX_D : L - SIX_D, W / 2);
    queueCall('GOAL KICK', `${M.teams[d].name} restart from their 6-yard box.`, 'blue');
    runCalls(() => { if (M.clock <= 0) endHalf(); else setTurn(d, 1); });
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
$('pauseBtn').addEventListener('click', () => { if (!M) return; M.paused = true; showScreen('pause'); });
$('resumeBtn').addEventListener('click', () => { hideScreens(); M.paused = false; lastT = performance.now(); });
$('quitBtn').addEventListener('click', () => {
  M = null; selectedId = null;
  $('hud').classList.add('hidden'); $('penUI').classList.add('hidden'); $('call').classList.add('hidden');
  setHudForPenalty(false);
  showScreen('home');
});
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
  if (M.turn) {
    const t = M.teams[M.turn.team];
    setText('turnName', M.cpu ? 'COMPUTER IS THINKING...' : `${t.name.toUpperCase()} TO PLAY`);
    setText('turnPresses', M.turn.presses > 1 && M.phase === 'aim' ? `${M.turn.presses} presses ·` : '');
    setText('turnTimer', M.cpu ? '...' : Math.ceil(Math.max(0, M.turn.timer)) + 's');
    $('turnBar').style.width = (Math.max(0, M.turn.timer) / TURN_TIME * 100) + '%';
    $('turnBar').style.background = TEAM_STYLE[M.turn.team].light;
  }
  const sel = selectedId != null ? M.engine.byId(selectedId) : null;
  const chipCap = $('chipCap');
  if (sel) {
    setText('chipName', `${label(sel)} · ${sel.pos}`);
    setText('chipHint', M.cpu ? 'The computer is about to press.' : 'Drag on the pitch to aim, then pull the spring and let go.');
    chipCap.textContent = sel.num;
    chipCap.style.setProperty('--c', sel.pos === 'GK' ? TEAM_STYLE[sel.team].keeper : TEAM_STYLE[sel.team].main);
    chipCap.style.color = sel.pos === 'GK' ? TEAM_STYLE[sel.team].keeperText : TEAM_STYLE[sel.team].text;
  } else {
    setText('chipName', M.cpu ? 'The computer is choosing its press...' : M.phase === 'aim' ? `${M.teams[M.turn.team].name}: tap one of your counters` : M.phase === 'moving' ? 'In play...' : '');
    setText('chipHint', M.cpu ? 'Watch its aim line, then it presses.' : 'Tap a counter, aim, pull the spring, let go.');
    chipCap.textContent = M.turn ? M.teams[M.turn.team].short : '';
    chipCap.style.setProperty('--c', M.turn ? TEAM_STYLE[M.turn.team].main : '#1E7A4C');
    chipCap.style.color = M.turn ? TEAM_STYLE[M.turn.team].text : '#fff';
  }
  $('plunger').classList.toggle('disabled', !plungerEnabled());
  $('curve').classList.toggle('disabled', !curveEnabled());
}

// ---------- main loop ----------
function update(dt) {
  if (!M || M.paused) return;
  const ph = M.phase;
  const clockRuns = ph === 'aim' || ph === 'moving';
  if (clockRuns && M.clock > 0) M.clock -= dt;
  if (ph === 'aim') {
    if (M.clock <= 0) { endHalf(); return; }
    if (M.cpu) { cpuUpdate(dt); return; }
    M.turn.timer -= dt;
    if (M.turn.timer <= 0) { selectedId = null; M.phase = 'call'; timeout(); }
  } else if (ph === 'moving') {
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 12) {
      M.engine.step(STEP);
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
    if (p.stage === 'kick-side' || p.stage === 'kick-pull' || p.stage === 'keeper') {
      p.timer -= dt;
      setText('penTime', Math.ceil(Math.max(0, p.timer)) + 's');
      if (p.timer <= 0) {
        if (p.stage === 'keeper') { p.keeperSide = 1; launchPenalty(); }
        else { if (p.kickSide == null) p.kickSide = 1; pull = null; resetPlunger(); penaltyKick(0.3); }
      }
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
  if (M) {
    if (M.pen && (M.phase === 'penalty' || M.phase === 'call')) {
      drawPenalty(renderer, { ...M.pen, keeperGlow: M.pen.stage === 'keeper' });
    } else {
      renderer.draw({
        bodies: M.engine.bodies, ball: M.engine.ball, time: now / 1000,
        selectedId: M.phase === 'aim' ? selectedId : null,
        aim: settings.aim && M.phase === 'aim' && selectedId != null ? aim : null,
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

// test hook used by the automated checks
window.__cfc = {
  get M() { return M; }, setup, settings,
  cpuUpdate(dt) { if (M && M.cpu) cpuUpdate(dt); },
  select(id) { selectedId = id; const b = M.engine.byId(id); aim = norm2(M.engine.ball.x - b.x, M.engine.ball.z - b.z); },
  aimDir(x, z) { aim = norm2(x, z); },
  setCurve(v) { setCurve(v); },
  press(power) { firePress(power); },
  penSide(s) { const p = M.pen; if (p.stage === 'keeper') { p.keeperSide = s; launchPenalty(); } else { p.kickSide = s; p.stage = 'kick-pull'; updatePenaltyUI(); } },
  penKick(power) { penaltyKick(power); }
};
