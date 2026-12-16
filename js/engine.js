// Counters FC match engine: pitch, counters, ball, physics and events.
// World units: the pitch is L long (x) and W wide (z). Height is y.

export const L = 1000;
export const W = 640;
export const GOAL_HALF = 62;          // goal mouth is W/2 +/- GOAL_HALF
export const NET_DEPTH = 32;
export const POST_R = 4;
export const BOX_D = 165, BOX_HALF = 200;
export const SIX_D = 55, SIX_HALF = 100;
export const SPOT_D = 110;
export const CIRCLE_R = 90;
export const COUNTER_R = 19;
export const CURVE_RATE = 1.7; // radians per second at full curve
export const CURVE_MAX = 0.5; // the most a ball can bend in one shot (about 29 degrees)
export const BALL_R = 8;
export const COUNTER_H = 8;

export const MOUTH_A = W / 2 - GOAL_HALF;
export const MOUTH_B = W / 2 + GOAL_HALF;

// Formation slots: [depth from own goal line as fraction of L, z fraction, position, shirt number]
export const FORMATIONS = {
  '4-3-3': [
    [0.03, 0.5, 'GK', 1],
    [0.19, 0.15, 'DEF', 2], [0.19, 0.38, 'DEF', 5], [0.19, 0.62, 'DEF', 4], [0.19, 0.85, 'DEF', 3],
    [0.30, 0.25, 'MID', 8], [0.30, 0.5, 'MID', 6], [0.30, 0.75, 'MID', 10],
    [0.40, 0.18, 'FWD', 7], [0.42, 0.5, 'FWD', 9], [0.40, 0.82, 'FWD', 11]
  ],
  '4-4-2': [
    [0.03, 0.5, 'GK', 1],
    [0.19, 0.15, 'DEF', 2], [0.19, 0.38, 'DEF', 5], [0.19, 0.62, 'DEF', 4], [0.19, 0.85, 'DEF', 3],
    [0.30, 0.12, 'MID', 7], [0.30, 0.38, 'MID', 8], [0.30, 0.62, 'MID', 6], [0.30, 0.88, 'MID', 11],
    [0.41, 0.36, 'FWD', 9], [0.41, 0.64, 'FWD', 10]
  ],
  '4-3-2-1': [
    [0.03, 0.5, 'GK', 1],
    [0.19, 0.15, 'DEF', 2], [0.19, 0.38, 'DEF', 5], [0.19, 0.62, 'DEF', 4], [0.19, 0.85, 'DEF', 3],
    [0.28, 0.25, 'MID', 8], [0.28, 0.5, 'MID', 6], [0.28, 0.75, 'MID', 7],
    [0.36, 0.34, 'MID', 10], [0.36, 0.66, 'MID', 11],
    [0.44, 0.5, 'FWD', 9]
  ],
  '5-3-2': [
    [0.03, 0.5, 'GK', 1],
    [0.19, 0.1, 'DEF', 2], [0.19, 0.3, 'DEF', 5], [0.19, 0.5, 'DEF', 4], [0.19, 0.7, 'DEF', 6], [0.19, 0.9, 'DEF', 3],
    [0.30, 0.25, 'MID', 8], [0.30, 0.5, 'MID', 7], [0.30, 0.75, 'MID', 10],
    [0.40, 0.36, 'FWD', 9], [0.40, 0.64, 'FWD', 11]
  ]
};

// How well a keeper dives at a shot: reaction delay (s), dive speed, how far off his aim can be,
// how often he reacts at all (chance), and how often a save spills off him instead of being pushed clear (spill).
export const KEEPER_SKILL = {
  beginner: { react: 0.34, speed: 240, err: 46, chance: 0.5, spill: 0.2 },
  amateur: { react: 0.24, speed: 300, err: 32, chance: 0.72, spill: 0.1 },
  professional: { react: 0.15, speed: 370, err: 20, chance: 0.92, spill: 0.04 }
};
// ---- maths that gives exactly the same answer on every phone and browser ----
// (+ - * / and sqrt are exact everywhere; exp, sin, cos and hypot can differ in the last digit between browsers,
// which would make two phones' matches drift apart, so the physics uses these instead)
const hyp = (x, z) => Math.sqrt(x * x + z * z);
function dexp(x) {   // e^x for small x (|x| < 0.1)
  return 1 + x * (1 + x / 2 * (1 + x / 3 * (1 + x / 4 * (1 + x / 5 * (1 + x / 6)))));
}
function dsin(a) { const a2 = a * a; return a * (1 - a2 / 6 * (1 - a2 / 20 * (1 - a2 / 42 * (1 - a2 / 72 * (1 - a2 / 110))))); }
function dcos(a) { const a2 = a * a; return 1 - a2 / 2 * (1 - a2 / 12 * (1 - a2 / 30 * (1 - a2 / 56 * (1 - a2 / 90 * (1 - a2 / 132))))); }
// a small seeded random number generator, so both phones roll the same keeper dives
function rngNext(st) { st = (st + 0x6D2B79F5) | 0; let t = Math.imul(st ^ (st >>> 15), 1 | st); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return [st, ((t ^ (t >>> 14)) >>> 0) / 4294967296]; }

// is (x, z) inside the penalty box that team `side` defends?
function inBoxOf(side, x, z) { return Math.abs(z - W / 2) < BOX_HALF && (side === 0 ? x < BOX_D : x > L - BOX_D); }

export class Engine {
  constructor() {
    this.keeperSkill = [KEEPER_SKILL.amateur, KEEPER_SKILL.amateur];
    this.dive = [null, null];
    this.rng = 12345;
    this.bodies = [];
    this.ball = null;
    this.events = [];
    this.posts = [
      { x: 0, z: MOUTH_A }, { x: 0, z: MOUTH_B },
      { x: L, z: MOUTH_A }, { x: L, z: MOUTH_B }
    ];
  }

  // team 0 defends x = 0 and attacks to the right; team 1 defends x = L.
  buildTeams(teams) {
    this.bodies = [];
    let id = 0;
    teams.forEach((t, ti) => {
      const slots = FORMATIONS[t.formation];
      slots.forEach((s, si) => {
        const player = t.players[si];
        this.bodies.push({
          id: id++, kind: 'counter', team: ti, slot: si,
          num: player.num, name: player.name, pos: s[2],
          x: 0, z: 0, vx: 0, vz: 0, r: COUNTER_R,
          m: player.mass || 1, fric: player.fric || 1.7,
          removed: false, yellow: false, red: false
        });
      });
    });
    this.ball = { id: id++, kind: 'ball', x: L / 2, z: W / 2, vx: 0, vz: 0, r: BALL_R, m: 0.38, fric: 0.95, removed: false, inGoal: false, outOfPlay: false };
  }

  // a copy of the pitch the computer can test moves in without touching the real match
  clone() {
    const e = new Engine();
    e.bodies = this.bodies.map(b => ({ ...b }));
    e.ball = { ...this.ball };
    e.fricMul = this.fricMul;
    e.keeperSkill = this.keeperSkill;
    e.dive = this.dive.map(d => d && { ...d });
    e.saveRoll = this.saveRoll ? [...this.saveRoll] : [null, null];
    e.rng = this.rng;
    e.sub = 2; // the computer's test runs use a lighter physics step
    return e;
  }

  counters() { return this.bodies.filter(b => !b.removed); }
  all() { return [...this.counters(), this.ball]; }
  byId(id) { return id === this.ball.id ? this.ball : this.bodies.find(b => b.id === id); }

  formationPos(team, formation, slot) {
    const s = FORMATIONS[formation][slot];
    const x = team === 0 ? s[0] * L : L - s[0] * L;
    return { x, z: s[1] * W };
  }

  resetFormation(teams) {
    for (const b of this.bodies) {
      if (b.removed) continue;
      const p = this.formationPos(b.team, teams[b.team].formation, b.slot);
      b.x = p.x; b.z = p.z; b.vx = 0; b.vz = 0;
    }
    this.placeBall(L / 2, W / 2);
  }

  placeBall(x, z) {
    Object.assign(this.ball, { x, z, vx: 0, vz: 0, inGoal: false, outOfPlay: false, spin: 0, turned: 0, lt: null });
    // nudge any counter sitting on the ball spot
    for (const b of this.counters()) {
      const d = Math.hypot(b.x - x, b.z - z);
      const min = b.r + this.ball.r + 6;
      if (d < min) {
        const ang = d > 0.01 ? Math.atan2(b.z - z, b.x - x) : Math.PI / 2;
        b.x = Math.min(L - b.r, Math.max(b.r, x + Math.cos(ang) * min)); b.z = Math.min(W - b.r, Math.max(b.r, z + Math.sin(ang) * min));
      }
    }
  }

  rand() { const [st, v] = rngNext(this.rng | 0); this.rng = st; return v; }

  // The whole moving state, exactly, so another phone can carry on from it.
  exportState() {
    const bl = this.ball;
    return {
      b: this.bodies.map(b => [b.x, b.z, b.vx, b.vz, b.removed ? 1 : 0]),
      l: [bl.x, bl.z, bl.vx, bl.vz, bl.spin || 0, bl.turned || 0, bl.lt ?? -1, bl.inGoal ? 1 : 0, bl.outOfPlay ? 1 : 0],
      d: this.dive, sr: this.saveRoll, p: this.pressedId ?? null, c: this.curve || 0, cg: this.curveGiven ? 1 : 0, r: this.rng | 0
    };
  }
  importState(s) {
    if (!s || !Array.isArray(s.b) || s.b.length !== this.bodies.length) return false;
    this.bodies.forEach((b, i) => { const v = s.b[i]; b.x = +v[0]; b.z = +v[1]; b.vx = +v[2]; b.vz = +v[3]; b.removed = !!v[4]; });
    const bl = this.ball, l = s.l;
    bl.x = +l[0]; bl.z = +l[1]; bl.vx = +l[2]; bl.vz = +l[3]; bl.spin = +l[4]; bl.turned = +l[5];
    bl.lt = l[6] < 0 ? null : +l[6]; bl.inGoal = !!l[7]; bl.outOfPlay = !!l[8];
    this.dive = Array.isArray(s.d) ? s.d.map(d => d && typeof d === 'object' ? { ...d } : null) : [null, null];
    this.saveRoll = Array.isArray(s.sr) ? [...s.sr] : [null, null];
    this.pressedId = s.p; this.curve = +s.c || 0; this.curveGiven = !!s.cg; this.rng = s.r | 0;
    return true;
  }

  // curve: -1 (bends left) to 1 (bends right), passed to the ball when the pressed counter hits it.
  // seed: makes the keepers' random choices the same on both phones in an online match.
  fire(body, dx, dz, speed, curve = 0, seed = null) {
    this.rng = seed == null ? (Math.random() * 4294967296) | 0 : seed | 0;
    this.pressedId = body.id;
    this.curve = curve;
    this.curveGiven = false;
    this.ball.spin = 0; this.ball.turned = 0;
    this.dive = [null, null];   // each keeper may dive once per press
    this.saveRoll = [null, null];
    const len = hyp(dx, dz) || 1;
    body.vx = dx / len * speed;
    body.vz = dz / len * speed;
  }

  settled() {
    return this.all().every(b => b.vx === 0 && b.vz === 0);
  }

  snapshot() {
    const a = this.all();
    const out = new Float32Array(a.length * 2 + 1);
    out[0] = a.length;
    a.forEach((b, i) => { out[1 + i * 2] = b.x; out[2 + i * 2] = b.z; });
    return { ids: a.map(b => b.id), data: out };
  }

  // Keepers dive by themselves at a shot heading for their goal. They react after a short delay and aim
  // at where the ball will cross the line, with some error: sometimes they save it, sometimes not.
  keepers(dt) {
    const ball = this.ball;
    if (!ball) return;
    const live = !ball.inGoal && !ball.outOfPlay;
    for (const side of [0, 1]) {
      const gk = this.bodies.find(b => b.team === side && b.pos === 'GK' && !b.removed);
      if (!gk || this.pressedId === gk.id) continue;
      const sk = this.keeperSkill[side] || KEEPER_SKILL.amateur;
      let d = this.dive[side];
      if (d && d.done) {
        // stop the dive on the spot he was diving to
        if (d.moving) {
          const rem = hyp(d.tx - gk.x, d.tz - gk.z), sp = hyp(gk.vx, gk.vz);
          if (rem < sp * dt + 2 || (gk.vx * (d.tx - gk.x) + gk.vz * (d.tz - gk.z)) <= 0 || (d.t += dt) > 0.6) { gk.vx = 0; gk.vz = 0; d.moving = false; }
        }
        continue;
      }
      if (!live) continue;
      const gx = side === 0 ? 0 : L;
      const vx = ball.vx, toward = side === 0 ? vx < -120 : vx > 120;
      const dist = Math.abs(ball.x - gx);
      if (!d) {
        // he only reacts once the ball is inside his 18-yard box and heading for goal
        if (!toward || !inBoxOf(side, ball.x, ball.z) || hyp(ball.vx, ball.vz) < 160) continue;
        const t = dist / Math.abs(vx);
        const zc = ball.z + ball.vz * t;
        if (zc < MOUTH_A - 45 || zc > MOUTH_B + 45) continue;
        // sometimes he does not move at all
        if (this.rand() > (sk.chance ?? 1)) { this.dive[side] = { done: true, moving: false }; continue; }
        d = this.dive[side] = { wait: sk.react, z: zc + (this.rand() - 0.5) * 2 * sk.err };
      }
      d.wait -= dt;
      if (d.wait > 0) continue;
      // dive: towards the crossing point, a little off the line
      const tx = side === 0 ? gk.r + 6 : L - gk.r - 6;
      const tz = Math.min(MOUTH_B + 10, Math.max(MOUTH_A - 10, d.z));
      const ddx = tx - gk.x, ddz = tz - gk.z, len = hyp(ddx, ddz);
      if (len > 4) { gk.vx = ddx / len * sk.speed; gk.vz = ddz / len * sk.speed; }
      d.done = true; d.moving = len > 4; d.tx = tx; d.tz = tz; d.t = 0;
      this.events.push({ type: 'dive', team: side });
    }
  }

  step(dt) {
    this.keepers(dt);
    const sub = this.sub || 4;
    const h = dt / sub;
    for (let s = 0; s < sub; s++) this.substep(h);
  }

  substep(h) {
    const list = this.all();
    for (const b of list) {
      if (b.vx === 0 && b.vz === 0) continue;
      if (b.kind === 'ball' && b.spin) {
        // swerve: turn the ball's path a little each step, fading as it slows
        const sp0 = hyp(b.vx, b.vz);
        if (sp0 > 60 && Math.abs(b.turned) < CURVE_MAX) {
          const a = b.spin * CURVE_RATE * h * Math.min(1, sp0 / 400);
          const c = dcos(a), sn = dsin(a);
          const vx = b.vx * c - b.vz * sn, vz = b.vx * sn + b.vz * c;
          b.vx = vx; b.vz = vz;
          b.turned += a;
        }
        b.spin *= dexp(-0.6 * h);
      }
      b.x += b.vx * h; b.z += b.vz * h;
      const k = dexp(-b.fric * (this.fricMul || 1) * h);
      b.vx *= k; b.vz *= k;
      // rolling resistance so things come to a clean stop
      const sp = hyp(b.vx, b.vz);
      const drop = (b.kind === 'ball' ? 18 : 30) * h;
      if (sp <= drop || sp < 3) { b.vx = 0; b.vz = 0; }
      else { b.vx *= (sp - drop) / sp; b.vz *= (sp - drop) / sp; }
    }
    // body vs body
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) this.collide(list[i], list[j]);
    }
    // posts
    for (const b of list) for (const p of this.posts) this.collidePost(b, p);
    this.walls();
  }

  collide(a, b) {
    if ((a.kind === 'ball' && (a.inGoal || a.outOfPlay)) || (b.kind === 'ball' && (b.inGoal || b.outOfPlay))) return;
    const dx = b.x - a.x, dz = b.z - a.z;
    const min = a.r + b.r;
    const d2 = dx * dx + dz * dz;
    if (d2 >= min * min) return;
    const d = Math.sqrt(d2) || 0.001;
    const nx = dx / d, nz = dz / d;
    const overlap = min - d;
    const ima = 1 / a.m, imb = 1 / b.m;
    const tot = ima + imb;
    a.x -= nx * overlap * ima / tot; a.z -= nz * overlap * ima / tot;
    b.x += nx * overlap * imb / tot; b.z += nz * overlap * imb / tot;
    const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
    if (rv >= 0) return;
    const e = (a.kind === 'ball' || b.kind === 'ball') ? 0.86 : 0.8;
    const j = -(1 + e) * rv / tot;
    a.vx -= j * nx * ima; a.vz -= j * nz * ima;
    b.vx += j * nx * imb; b.vz += j * nz * imb;
    if (j > 8) this.events.push({ type: 'contact', a: a.id, b: b.id, strength: j });
    // a keeper in his own box who gets to a ball heading for his goal usually pushes it clear;
    // only now and then does it spill off him (and maybe in)
    {
      const ball = a.kind === 'ball' ? a : b.kind === 'ball' ? b : null;
      const gk = ball === a ? b : a;
      if (ball && gk.pos === 'GK' && inBoxOf(gk.team, gk.x, gk.z)) {
        const away = gk.team === 0 ? 1 : -1;
        if (ball.vx * away < 0 || Math.abs(ball.x - (gk.team === 0 ? 0 : L)) < 60) {
          if (!this.saveRoll) this.saveRoll = [null, null];
          if (this.saveRoll[gk.team] == null) this.saveRoll[gk.team] = this.rand() < ((this.keeperSkill[gk.team] || {}).spill ?? 0.1) ? 'spill' : 'clean';
          if (this.saveRoll[gk.team] === 'clean') {
            const sp = Math.max(160, hyp(ball.vx, ball.vz) * 0.5);
            let dz = ball.z - gk.z; dz = Math.max(-1, Math.min(1, dz / (gk.r + ball.r)));
            const ang = dz * 0.9;   // up to about 50 degrees to the side
            const ca = dcos(ang), sa = dsin(ang);
            ball.vx = away * ca * sp; ball.vz = sa * sp;
            ball.spin = 0;
            ball.x = gk.x + away * (gk.r + ball.r + 1) * ca; ball.z = gk.z + (gk.r + ball.r + 1) * sa;
            this.events.push({ type: 'save', team: gk.team });
          }
        }
      }
    }
    // remember which team touched the ball last (decides whether it bounces off the goal line)
    if (a.kind === 'ball' && b.kind === 'counter') a.lt = b.team;
    else if (b.kind === 'ball' && a.kind === 'counter') b.lt = a.team;
    // the pressed counter's first touch on the ball puts the curve on it
    if (!this.curveGiven && this.curve) {
      const ball = a.kind === 'ball' ? a : b.kind === 'ball' ? b : null;
      const other = ball === a ? b : a;
      if (ball && other.id === this.pressedId) { this.curveGiven = true; ball.spin = this.curve; ball.turned = 0; }
    }
  }

  collidePost(b, p) {
    const dx = b.x - p.x, dz = b.z - p.z;
    const min = b.r + POST_R;
    const d2 = dx * dx + dz * dz;
    if (d2 >= min * min) return;
    const d = Math.sqrt(d2) || 0.001;
    const nx = dx / d, nz = dz / d;
    b.x = p.x + nx * min; b.z = p.z + nz * min;
    const vn = b.vx * nx + b.vz * nz;
    if (vn < 0) { b.vx -= 1.7 * vn * nx; b.vz -= 1.7 * vn * nz; this.events.push({ type: 'post', id: b.id }); }
  }

  walls() {
    const ball = this.ball;
    const e = 0.72;
    if (!ball.outOfPlay) {
      // side walls: the ball always bounces back in
      if (ball.z < ball.r && !(ball.x < 0 || ball.x > L)) { ball.z = ball.r; if (ball.vz < 0) ball.vz = -ball.vz * e; this.events.push({ type: 'wall' }); }
      if (ball.z > W - ball.r && !(ball.x < 0 || ball.x > L)) { ball.z = W - ball.r; if (ball.vz > 0) ball.vz = -ball.vz * e; this.events.push({ type: 'wall' }); }
      for (const side of [0, 1]) {
        // no corners: a ball the defending team knocks over its own goal line (wide of the goal) bounces back in
        if (ball.lt === side && !ball.inGoal && !(ball.z > MOUTH_A && ball.z < MOUTH_B)) {
          if (side === 0 && ball.x < ball.r) { ball.x = ball.r; if (ball.vx < 0) ball.vx = -ball.vx * e; this.events.push({ type: 'wall' }); }
          if (side === 1 && ball.x > L - ball.r) { ball.x = L - ball.r; if (ball.vx > 0) ball.vx = -ball.vx * e; this.events.push({ type: 'wall' }); }
          continue;
        }
        const behind = side === 0 ? ball.x < 0 : ball.x > L;
        if (!behind) continue;
        const inMouth = ball.z > MOUTH_A && ball.z < MOUTH_B;
        if (inMouth || ball.inGoal) {
          // inside the net
          const back = side === 0 ? -NET_DEPTH + ball.r : L + NET_DEPTH - ball.r;
          if (side === 0 && ball.x < back) { ball.x = back; ball.vx = Math.abs(ball.vx) * 0.25; }
          if (side === 1 && ball.x > back) { ball.x = back; ball.vx = -Math.abs(ball.vx) * 0.25; }
          if (ball.z < MOUTH_A + ball.r) { ball.z = MOUTH_A + ball.r; ball.vz = Math.abs(ball.vz) * 0.3; }
          if (ball.z > MOUTH_B - ball.r) { ball.z = MOUTH_B - ball.r; ball.vz = -Math.abs(ball.vz) * 0.3; }
          const fully = side === 0 ? ball.x < -ball.r : ball.x > L + ball.r;
          if (fully && !ball.inGoal) {
            ball.inGoal = true;
            ball.vx *= 0.4; ball.vz *= 0.4;
            this.events.push({ type: 'goal', side });
          }
        } else {
          const fully = side === 0 ? ball.x < -ball.r : ball.x > L + ball.r;
          if (fully) {
            ball.outOfPlay = true; ball.vx = 0; ball.vz = 0;
            this.events.push({ type: 'goalkick', side });
          }
        }
      }
    }
    // every counter bounces off the edges of the pitch, just like the ball (none can leave it)
    const ce = 0.55;
    for (const b of this.counters()) {
      if (b.x < b.r) { b.x = b.r; if (b.vx < 0) b.vx = -b.vx * ce; }
      if (b.x > L - b.r) { b.x = L - b.r; if (b.vx > 0) b.vx = -b.vx * ce; }
      if (b.z < b.r) { b.z = b.r; if (b.vz < 0) b.vz = -b.vz * ce; }
      if (b.z > W - b.r) { b.z = W - b.r; if (b.vz > 0) b.vz = -b.vz * ce; }
    }
  }

  takeEvents() { const e = this.events; this.events = []; return e; }

  inBox(team, x, z) {
    // team's own penalty box
    const zIn = z > W / 2 - BOX_HALF && z < W / 2 + BOX_HALF;
    return zIn && (team === 0 ? x < BOX_D : x > L - BOX_D);
  }
}
