// Counters FC: the computer opponent.
// On its turn the computer tries many presses in a hidden copy of the pitch, scores how each
// turns out, checks the best ones against your strongest reply, fine-tunes the winner, and plays it.
import { L, W, BOX_HALF, GOAL_HALF } from './engine.js';

// Beginner: an easy, casual opponent that often picks a so-so press and aims loosely.
// Amateur: a fair, normal opponent. Professional: very strong (looks at many options, thinks about your reply).
export const LEVELS = {
  beginner: {
    name: 'Beginner', counters: 3, powers: [0.4, 0.65, 0.9], curves: [0],
    noise: 0.09, powerNoise: 0.12, mistake: 0.35, reply: 0, replyCounters: 1, refine: 0, think: 0.5
  },
  amateur: {
    name: 'Amateur', counters: 4, powers: [0.35, 0.55, 0.75, 0.92], curves: [0],
    noise: 0.04, powerNoise: 0.06, mistake: 0.12, reply: 3, replyCounters: 2, refine: 1, think: 0.5
  },
  professional: {
    name: 'Professional', counters: 6, powers: [0.26, 0.42, 0.58, 0.74, 0.9], curves: [0, -0.6, 0.6],
    noise: 0.002, powerNoise: 0.004, mistake: 0, reply: 12, replyCounters: 3, refine: 5, think: 0.5
  }
};

const STEP = 1 / 60;
export function speedFor(power, maxSpeed) { return maxSpeed * (0.08 + 0.92 * power); }

// The presses to try for one team. opts: { counters, powers, curves, goalOnly, only }
function makeCandidates(engine, team, opts) {
  const ball = engine.ball;
  const goalX = team === 0 ? L : 0;
  const ownX = team === 0 ? 0 : L;
  const mine = engine.counters().filter(b => b.team === team && (opts.only == null || b.id === opts.only));
  const outfield = mine.filter(b => opts.only != null || b.pos !== 'GK')
    .sort((a, b) => Math.hypot(a.x - ball.x, a.z - ball.z) - Math.hypot(b.x - ball.x, b.z - ball.z))
    .slice(0, opts.counters);
  const targets = [
    { x: goalX, z: W / 2 }, { x: goalX, z: W / 2 - GOAL_HALF * 0.65 }, { x: goalX, z: W / 2 + GOAL_HALF * 0.65 }
  ];
  if (opts.only != null) {
    // a set piece: aim for team-mates waiting near goal, as well as the goal itself
    for (const b of engine.counters()) if (b.team === team && b.id !== opts.only && Math.abs(b.x - goalX) < 260) targets.push({ x: b.x, z: b.z });
  }
  if (!opts.goalOnly) {
    targets.push({ x: (ball.x + goalX) / 2, z: W * 0.22 }, { x: (ball.x + goalX) / 2, z: W * 0.78 });
    const ahead = mine.filter(b => b.pos !== 'GK' && (team === 0 ? b.x > ball.x + 30 : b.x < ball.x - 30))
      .sort((a, b) => Math.abs(a.x - goalX) - Math.abs(b.x - goalX)).slice(0, 3);
    if (opts.only == null) for (const b of ahead) targets.push({ x: b.x, z: b.z });
  }
  if (opts.kickoff) {
    // kick-off: pass back to a team-mate in our own half
    targets.length = 0;
    for (const b of mine) if (b.pos !== 'GK' && (team === 0 ? b.x < ball.x - 60 : b.x > ball.x + 60)) targets.push({ x: b.x, z: b.z });
    targets.push({ x: (ball.x + ownX) / 2, z: W * 0.3 }, { x: (ball.x + ownX) / 2, z: W * 0.7 });
    const out = [];
    for (const c of outfield) for (const t of targets) {
      const bx = t.x - ball.x, bz = t.z - ball.z, bl = Math.hypot(bx, bz) || 1;
      const hx = ball.x - (bx / bl) * (c.r + ball.r) * 0.95, hz = ball.z - (bz / bl) * (c.r + ball.r) * 0.95;
      for (const p of [0.25, 0.35, 0.45]) out.push({ id: c.id, dx: hx - c.x, dz: hz - c.z, power: p, curve: 0, kickoff: true });
    }
    return out;
  }
  const out = [];
  for (const c of outfield) {
    targets.forEach((t, ti) => {
      const bx = t.x - ball.x, bz = t.z - ball.z, bl = Math.hypot(bx, bz) || 1;
      const hx = ball.x - (bx / bl) * (c.r + ball.r) * 0.95, hz = ball.z - (bz / bl) * (c.r + ball.r) * 0.95;
      const dx = hx - c.x, dz = hz - c.z;
      if (Math.hypot(dx, dz) < 1) return;
      const curves = ti < 3 ? opts.curves : [0];
      for (const p of opts.powers) for (const cv of curves) out.push({ id: c.id, dx, dz, power: p, curve: cv, shot: ti < 3 });
    });
    if (!opts.goalOnly) for (const p of opts.powers) out.push({ id: c.id, dx: ball.x - c.x, dz: ball.z - c.z, power: p, curve: 0 });
  }
  // the keeper: send him home when he has wandered
  if (!opts.goalOnly && opts.only == null) {
    const gk = engine.counters().find(b => b.team === team && b.pos === 'GK');
    if (gk) {
      const hx = ownX === 0 ? 30 : L - 30;
      if (Math.hypot(gk.x - hx, gk.z - W / 2) > 50) for (const p of [0.2, 0.32, 0.45, 0.6]) out.push({ id: gk.id, dx: hx - gk.x, dz: W / 2 - gk.z, power: p, curve: 0, keeper: true });
    }
  }
  return out;
}

// Play one press in a copy of the pitch. Returns the copy and what happened.
function simulate(engine, team, cand, maxSpeed, maxSteps = 420) {
  const e = engine.clone();
  const body = e.byId(cand.id);
  if (!body || body.removed) return null;
  const curveEff = cand.curve * (1 - 0.3 * Math.max(0, (cand.power - 0.45) / 0.55));
  e.takeEvents();
  e.fire(body, cand.dx, cand.dz, speedFor(cand.power, maxSpeed), curveEff);
  const r = { e, hitBall: false, foul: null, goal: null, goalkick: null, out: false, lastTouch: null, startX: engine.ball.x };
  for (let t = 0; t < maxSteps; t++) {
    e.step(STEP);
    for (const ev of e.takeEvents()) {
      if (ev.type === 'contact') {
        const a = e.byId(ev.a), b = e.byId(ev.b);
        const ballHit = a.kind === 'ball' ? b : b.kind === 'ball' ? a : null;
        if (ballHit) { r.lastTouch = ballHit; if (ballHit.id === body.id) r.hitBall = true; }
        else if (!r.hitBall && !r.foul && (a.id === body.id || b.id === body.id)) {
          const other = a.id === body.id ? b : a;
          if (other.team !== team) r.foul = { x: body.x, z: body.z };
        }
      } else if (ev.type === 'goal' && r.goal == null) r.goal = ev.side;
      else if (ev.type === 'goalkick' && r.goalkick == null) r.goalkick = ev.side;
      else if (ev.type === 'out' && ev.id === body.id) r.out = true;
    }
    if (r.goal != null || (t > 8 && e.settled())) break;
  }
  return r;
}

function scoreResult(r, team, cand) {
  if (!r) return -1e9;
  const e = r.e, opp = 1 - team;
  let score = 0;
  if (r.goal != null) {
    if (r.foul) score -= 400;
    else if (r.goal === opp) return 100000;          // a goal: nothing beats it
    else return -100000;                              // own goal
  }
  if (r.foul) score -= e.inBox(team, r.foul.x, r.foul.z) ? 6000 : 900;
  if (r.out) score -= 700;
  if (r.goalkick != null) {
    score -= 150;   // possession handed to the other keeper
  }
  if (!cand.keeper && !r.hitBall && !r.foul) score -= 250;
  const ball = e.ball;
  const ownGoalX = team === 0 ? 0 : L, goalX = team === 0 ? L : 0;
  score += (team === 0 ? ball.x / L : 1 - ball.x / L) * 700;
  // always play towards the opponent's goal: moving the ball back towards our own goal costs extra
  const backwards = team === 0 ? r.startX - ball.x : ball.x - r.startX;
  if (backwards > 20 && !cand.kickoff) score -= backwards * 1.5;
  const theirs = e.counters().filter(b => b.team === opp);
  const ours = e.counters().filter(b => b.team === team && b.pos !== 'GK');
  const theirNearest = Math.min(...theirs.map(b => Math.hypot(b.x - ball.x, b.z - ball.z)));
  const ourNearest = ours.length ? Math.min(...ours.map(b => Math.hypot(b.x - ball.x, b.z - ball.z))) : 999;
  const distOwn = Math.abs(ball.x - ownGoalX);
  if (distOwn < 420) score -= (420 - distOwn) * (theirNearest < ourNearest ? 2.2 : 0.9);
  score += Math.max(-300, Math.min(300, (theirNearest - ourNearest) * 1.2));
  const gk = e.counters().find(b => b.team === team && b.pos === 'GK');
  if (gk) score -= Math.min(400, Math.hypot(gk.x - (ownGoalX === 0 ? 28 : L - 28), gk.z - W / 2)) * 1.4;
  const distGoal = Math.abs(ball.x - goalX);
  if (distGoal < 300 && Math.abs(ball.z - W / 2) < BOX_HALF && ourNearest < theirNearest) score += 600 - distGoal;
  // an open path from the ball to our goal is dangerous: someone (keeper included) should stand in it
  {
    const gx = ownGoalX, gz = W / 2, vx = gx - ball.x, vz = gz - ball.z, len2 = vx * vx + vz * vz || 1;
    const blocked = e.counters().some(b => {
      if (b.team !== team) return false;
      const t = ((b.x - ball.x) * vx + (b.z - ball.z) * vz) / len2;
      if (t < 0.05 || t > 1) return false;
      const px = ball.x + vx * t, pz = ball.z + vz * t;
      return Math.hypot(b.x - px, b.z - pz) < b.r + 10;
    });
    if (!blocked && distOwn < 700) score -= (700 - distOwn) * 1.6;
  }
  // counters standing between the ball and our goal help defend
  const lineBlock = ours.filter(b => (team === 0 ? b.x < ball.x : b.x > ball.x) && Math.abs(b.z - ball.z) < 120).length;
  score += Math.min(4, lineBlock) * 40;
  return score;
}

// How dangerous is the opponent's best answer? (0 = harmless, 100000 = they score)
function replyThreat(e, opp, maxSpeed, nCounters) {
  const cands = makeCandidates(e, opp, { counters: nCounters, powers: [0.6, 0.9], curves: [0], goalOnly: true });
  let worst = 0;
  for (const c of cands) {
    const r = simulate(e, opp, c, maxSpeed, 240);
    if (!r) continue;
    if (r.goal != null && !r.foul && r.goal === 1 - opp) return 100000;
    const d = Math.abs(r.e.ball.x - (opp === 0 ? L : 0));
    const central = Math.abs(r.e.ball.z - W / 2) < BOX_HALF;
    worst = Math.max(worst, central ? Math.max(0, 320 - d) * 4 : 0);
  }
  return worst;
}

// The full search. Returns { id, dx, dz, power, curve } or null.
// Thinking time limit (ms), so the computer never keeps you waiting, even on a slow phone.
const BUDGET = { beginner: 350, amateur: 600, professional: 1000 };
const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function search(engine, team, level, maxSpeed, onlyId = null, kickoff = false) {
  const lv = LEVELS[level];
  const t0 = nowMs(), budget = BUDGET[level] || 600;
  const left = () => budget - (nowMs() - t0);
  const opts = { counters: onlyId != null ? 1 : lv.counters, powers: lv.powers, curves: lv.curves, only: onlyId, kickoff };
  const list = makeCandidates(engine, team, opts);
  const scored = [];
  for (const c of list) {
    if (scored.length >= 8 && left() < budget * 0.45) break;   // keep time for the checks below
    const r = simulate(engine, team, c, maxSpeed);
    scored.push({ c, s: scoreResult(r, team, c), r });
  }
  if (!scored.length) return null;
  scored.sort((a, b) => b.s - a.s);
  // think about your best reply to its top few ideas (unless one of them simply scores)
  const withReply = (it) => { if (left() > 0 && it.r && it.r.goal == null) it.s -= replyThreat(it.r.e, 1 - team, maxSpeed, lv.replyCounters) * 0.8; };
  if (scored[0].s < 100000) {
    scored.slice(0, lv.reply).forEach(withReply);
    scored.sort((a, b) => b.s - a.s);
  }
  // fine-tune the winners: small changes of angle and power, then check the best new ones against your reply too
  if (lv.refine && scored[0].s < 100000 && left() > budget * 0.25) {
    const extra = [];
    for (const it of scored.slice(0, lv.refine)) {
      const a0 = Math.atan2(it.c.dz, it.c.dx);
      for (const da of [-0.04, -0.02, 0.02, 0.04]) for (const dp of [-0.06, 0.06]) {
        if (left() < budget * 0.12) break;
        const c = { ...it.c, dx: Math.cos(a0 + da), dz: Math.sin(a0 + da), power: Math.min(1, Math.max(0.05, it.c.power + dp)) };
        const r = simulate(engine, team, c, maxSpeed);
        extra.push({ c, s: scoreResult(r, team, c), r });
      }
    }
    extra.sort((a, b) => b.s - a.s);
    extra.slice(0, 3).forEach(withReply);
    scored.push(...extra);
    scored.sort((a, b) => b.s - a.s);
  }
  let pick = scored[0];
  if (lv.mistake && Math.random() < lv.mistake) pick = scored[Math.min(scored.length - 1, 1 + Math.floor(Math.random() * (lv.counters <= 3 ? 10 : 5)))];
  const c = pick.c;
  const ang = Math.atan2(c.dz, c.dx) + (Math.random() - 0.5) * 2 * lv.noise;
  return { id: c.id, dx: Math.cos(ang), dz: Math.sin(ang), power: Math.min(1, Math.max(0.05, c.power + (Math.random() - 0.5) * 2 * lv.powerNoise)), curve: c.curve };
}

// Penalties against the computer: strong kickers, keepers that read you
export function cpuPenaltyKick(level) {
  const side = Math.random() < 0.5 ? (Math.random() < 0.5 ? 0 : 2) : Math.floor(Math.random() * 3);
  const ranges = { beginner: [0.3, 0.8], amateur: [0.32, 0.76], professional: [0.35, 0.74] };
  const [a, b] = ranges[level];
  return { side, power: a + Math.random() * (b - a) };
}
export function cpuPenaltyDive(level, history) {
  const read = { beginner: 0.35, amateur: 0.55, professional: 0.75 }[level];
  const total = history[0] + history[1] + history[2];
  if (total >= 1 && Math.random() < read) {
    let best = 0;
    for (let i = 1; i < 3; i++) if (history[i] > history[best]) best = i;
    return best;
  }
  return Math.floor(Math.random() * 3);
}

// Corners: which counters the computer sends into the box
export function cpuCornerPicks(engine, team, attacking, count, takerId, goalX) {
  return engine.counters().filter(b => b.team === team && b.pos !== 'GK' && b.id !== takerId)
    .sort((a, b) => (attacking ? (b.pos === 'FWD') - (a.pos === 'FWD') : (b.pos === 'DEF') - (a.pos === 'DEF')) || Math.abs(a.x - goalX) - Math.abs(b.x - goalX))
    .slice(0, count).map(b => b.id);
}
