// Counters FC: the computer opponent.
// On its turn the computer tries many presses in a hidden copy of the pitch,
// scores how each one turns out, and plays the best (with a little human error).
import { L, W, SIX_D, BOX_D, BOX_HALF, GOAL_HALF } from './engine.js';

export const LEVELS = {
  beginner:     { name: 'Beginner',     counters: 3, powers: [0.4, 0.75],             curves: [0],            noise: 0.13, mistake: 0.25, think: [1.1, 1.7] },
  amateur:      { name: 'Amateur',      counters: 4, powers: [0.35, 0.6, 0.85],       curves: [0, -0.6, 0.6], noise: 0.05, mistake: 0.08, think: [0.9, 1.5] },
  professional: { name: 'Professional', counters: 5, powers: [0.28, 0.48, 0.68, 0.88], curves: [0, -0.8, 0.8], noise: 0.014, mistake: 0, think: [0.8, 1.3] }
};

const STEP = 1 / 60; // coarser than the real match: close enough to judge a press, twice as quick

// Build the list of presses to try. Each is { id, dx, dz, power, curve }.
export function candidates(engine, team, level, maxSpeed) {
  const lv = LEVELS[level];
  const ball = engine.ball;
  const goalX = team === 0 ? L : 0;           // goal the computer attacks
  const ownX = team === 0 ? 0 : L;
  const mine = engine.counters().filter(b => b.team === team);
  const outfield = mine.filter(b => b.pos !== 'GK')
    .sort((a, b) => Math.hypot(a.x - ball.x, a.z - ball.z) - Math.hypot(b.x - ball.x, b.z - ball.z))
    .slice(0, lv.counters);
  // places the computer may want to send the ball
  const targets = [
    { x: goalX, z: W / 2 }, { x: goalX, z: W / 2 - GOAL_HALF * 0.6 }, { x: goalX, z: W / 2 + GOAL_HALF * 0.6 },
    { x: (ball.x + goalX) / 2, z: W * 0.2 }, { x: (ball.x + goalX) / 2, z: W * 0.8 }
  ];
  for (const b of mine) if (b.pos !== 'GK' && (team === 0 ? b.x > ball.x : b.x < ball.x)) targets.push({ x: b.x, z: b.z });
  const out = [];
  for (const c of outfield) {
    for (const [ti, t] of targets.slice(0, 7).entries()) {
      // to send the ball towards t, hit it from the opposite side
      const bx = t.x - ball.x, bz = t.z - ball.z, bl = Math.hypot(bx, bz) || 1;
      const hx = ball.x - (bx / bl) * (c.r + ball.r) * 0.95, hz = ball.z - (bz / bl) * (c.r + ball.r) * 0.95;
      const dx = hx - c.x, dz = hz - c.z;
      if (Math.hypot(dx, dz) < 1) continue;
      // curve is only worth trying on shots at goal
      for (const p of lv.powers) for (const cv of (ti < 3 ? lv.curves : [0])) out.push({ id: c.id, dx, dz, power: p, curve: cv });
    }
    // straight at the ball as well
    for (const p of lv.powers) out.push({ id: c.id, dx: ball.x - c.x, dz: ball.z - c.z, power: p, curve: 0 });
  }
  // the keeper: shoot him back to the middle of his goal when he has wandered
  const gk = mine.find(b => b.pos === 'GK');
  if (gk && level !== 'beginner') {
    const hx = ownX === 0 ? 30 : L - 30;
    const d = Math.hypot(gk.x - hx, gk.z - W / 2);
    if (d > 60) for (const p of [0.25, 0.4, 0.6]) out.push({ id: gk.id, dx: hx - gk.x, dz: W / 2 - gk.z, power: p, curve: 0, keeper: true });
  }
  return out;
}

export function speedFor(power, maxSpeed) { return maxSpeed * (0.08 + 0.92 * power); }

// Play one press in a copy of the pitch and score what happens.
export function evaluate(engine, team, cand, maxSpeed) {
  const e = engine.clone();
  const body = e.byId(cand.id);
  if (!body || body.removed) return -1e9;
  const curveEff = cand.curve * (1 - 0.6 * Math.max(0, (cand.power - 0.45) / 0.55));
  e.takeEvents();
  e.fire(body, cand.dx, cand.dz, speedFor(cand.power, maxSpeed), curveEff);
  let hitBall = false, foul = null, goal = null, goalkick = null, out = false, lastTouch = null;
  for (let t = 0; t < 420; t++) {
    e.step(STEP);
    for (const ev of e.takeEvents()) {
      if (ev.type === 'contact') {
        const a = e.byId(ev.a), b = e.byId(ev.b);
        const ballHit = a.kind === 'ball' ? b : b.kind === 'ball' ? a : null;
        if (ballHit) { lastTouch = ballHit; if (ballHit.id === body.id) hitBall = true; }
        else if (!hitBall && !foul && (a.id === body.id || b.id === body.id)) {
          const other = a.id === body.id ? b : a;
          if (other.team !== team) foul = { x: body.x, z: body.z };
        }
      } else if (ev.type === 'goal' && goal == null) goal = ev.side;
      else if (ev.type === 'goalkick' && goalkick == null) goalkick = ev.side;
      else if (ev.type === 'out' && ev.id === body.id) out = true;
    }
    if (goal != null || (t > 10 && e.settled())) break;
  }
  const opp = 1 - team;
  const ownSide = team;                        // the goal line side index the computer defends
  let score = 0;
  if (goal != null) {
    if (foul) score -= 400;
    else if (goal === opp) score += 2000;       // ball in the opponent's goal
    else score -= 3000;                         // own goal
  }
  if (foul) score -= e.inBox(team, foul.x, foul.z) ? 1500 : 450;
  if (out) score -= 350;
  if (goalkick != null) {
    if (goalkick === ownSide && lastTouch && lastTouch.team === team) score -= 500; // corner given away
    else score -= 60;
  }
  if (!cand.keeper && !hitBall && !foul) score -= 120;   // a wasted press
  const ball = e.ball;
  // where the ball ends up: further up the pitch is better
  const progress = team === 0 ? ball.x / L : 1 - ball.x / L;
  score += progress * 500;
  // danger: the ball near our goal with their counters close to it
  const ownGoalX = team === 0 ? 0 : L;
  const theirNearest = Math.min(...e.counters().filter(b => b.team === opp).map(b => Math.hypot(b.x - ball.x, b.z - ball.z)));
  const ourNearest = Math.min(...e.counters().filter(b => b.team === team && b.pos !== 'GK').map(b => Math.hypot(b.x - ball.x, b.z - ball.z)));
  const distOwn = Math.abs(ball.x - ownGoalX);
  if (distOwn < 380) score -= (380 - distOwn) * (theirNearest < ourNearest ? 1.4 : 0.6);
  // their next press: a free run at our goal is bad, our blockers help
  score += Math.max(-200, Math.min(200, (theirNearest - ourNearest) * 0.8));
  // keeper at home is good
  const gk = e.counters().find(b => b.team === team && b.pos === 'GK');
  if (gk) {
    const homeX = ownGoalX === 0 ? 30 : L - 30;
    score -= Math.min(300, Math.hypot(gk.x - homeX, gk.z - W / 2)) * 0.9;
  }
  // a dangerous chance next turn: ball close to their goal and our counter near it
  const distGoal = Math.abs(ball.x - (team === 0 ? L : 0));
  if (distGoal < 250 && Math.abs(ball.z - W / 2) < BOX_HALF && ourNearest < theirNearest) score += 250;
  return score;
}

// Penalties against the computer
export function cpuPenaltyKick(level) {
  const side = Math.floor(Math.random() * 3);
  const ranges = { beginner: [0.25, 0.95], amateur: [0.28, 0.86], professional: [0.32, 0.78] };
  const [a, b] = ranges[level];
  return { side, power: a + Math.random() * (b - a) };
}
// history: how often the human kicked left, middle, right
export function cpuPenaltyDive(level, history) {
  const read = { beginner: 0, amateur: 0.25, professional: 0.55 }[level];
  const total = history[0] + history[1] + history[2];
  if (total >= 2 && Math.random() < read) {
    let best = 0;
    for (let i = 1; i < 3; i++) if (history[i] > history[best]) best = i;
    return best;
  }
  return Math.floor(Math.random() * 3);
}
