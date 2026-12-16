// Draws the match in an angled 3D stadium view on a 2D canvas.
import { L, W, MOUTH_A, MOUTH_B, NET_DEPTH, BOX_D, BOX_HALF, SIX_D, SIX_HALF, SPOT_D, CIRCLE_R, COUNTER_H } from './engine.js';

const UP = [0, 1, 0];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };

// Counter colours a team can choose. Each has a keeper colour that stands out from it.
export const PALETTE = [
  { name: 'Green', main: '#1E7A4C', dark: '#0F4A2D', light: '#3FA36A', text: '#FFFFFF', keeper: '#2F5FA8', keeperDark: '#1A3A6E', keeperText: '#FFFFFF' },
  { name: 'Red', main: '#C8402E', dark: '#7A2418', light: '#E06A55', text: '#FFFFFF', keeper: '#7B3FA0', keeperDark: '#4A2263', keeperText: '#FFFFFF' },
  { name: 'Blue', main: '#2456B8', dark: '#14336E', light: '#4E7FD8', text: '#FFFFFF', keeper: '#E07A1F', keeperDark: '#8A4A12', keeperText: '#FFFFFF' },
  { name: 'Yellow', main: '#F2C230', dark: '#A07C12', light: '#F7D86A', text: '#1A1A1A', keeper: '#22262A', keeperDark: '#0A0C0E', keeperText: '#FFFFFF' },
  { name: 'White', main: '#ECEFEA', dark: '#9AA39C', light: '#FFFFFF', text: '#1A1A1A', keeper: '#C8402E', keeperDark: '#7A2418', keeperText: '#FFFFFF' },
  { name: 'Black', main: '#24282C', dark: '#0B0D0F', light: '#4A5057', text: '#FFFFFF', keeper: '#F2C230', keeperDark: '#A07C12', keeperText: '#1A1A1A' },
  { name: 'Orange', main: '#E07A1F', dark: '#8A4A12', light: '#F29E52', text: '#FFFFFF', keeper: '#1E7A4C', keeperDark: '#0F4A2D', keeperText: '#FFFFFF' },
  { name: 'Purple', main: '#6B3FA0', dark: '#3F2163', light: '#8E66C2', text: '#FFFFFF', keeper: '#F2C230', keeperDark: '#A07C12', keeperText: '#1A1A1A' },
  { name: 'Sky blue', main: '#3BA3D9', dark: '#1D6890', light: '#74C2EA', text: '#FFFFFF', keeper: '#24282C', keeperDark: '#0B0D0F', keeperText: '#FFFFFF' },
  { name: 'Maroon', main: '#7A1F35', dark: '#45101D', light: '#A23D56', text: '#FFFFFF', keeper: '#ECEFEA', keeperDark: '#9AA39C', keeperText: '#1A1A1A' }
];
export const TEAM_STYLE = [{ ...PALETTE[0] }, { ...PALETTE[1] }];
export function setTeamColour(team, index) { TEAM_STYLE[team] = { ...PALETTE[index] }; }
// counter designs (unlocked by player level). The keeper always keeps his plain keeper colours.
export const TEAM_DESIGN = [{ id: 'classic' }, { id: 'classic' }];
export function setTeamDesign(team, id, avatarSvg) {
  const d = { id: id || 'classic' };
  if (d.id === 'avatar') {
    if (avatarSvg) { d.img = new Image(); d.img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(avatarSvg.replace('<svg ', '<svg width="128" height="128" ')); }
    else d.id = 'classic';
  }
  TEAM_DESIGN[team] = d;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.stadium = 'Baba Yara Sports Stadium';
    this.city = 'Kumasi';
    this.theme = 'stadium';
    this.fanPattern = null;
    this.resize();
  }

  setWeather(w) { this.weather = w || 'day'; }

  setStadium(st) { this.stadium = st.name; this.city = st.city; this.theme = st.theme || 'stadium'; }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w; this.h = h;
    this.setupCamera();
    this.fanPattern = this.makeFanPattern();
  }

  setupCamera() {
    // try many camera heights and distances; keep the one where the pitch covers the most screen,
    // without looking straight down (it must still feel like a stadium view)
    let best = null;
    for (const hgt of [520, 620, 720, 840, 960, 1100])
      for (const back of [560, 700, 860, 1040, 1250]) {
        if (Math.atan2(hgt, back + W * 0.58) > 0.86) continue;   // no steeper than about 49 degrees
        const fit = this.fitCamera(hgt, back);
        if (!best || fit.area > best.area * 1.01) best = fit;
      }
    Object.assign(this, best);
    this.farY = this.project([0, 0, 0])[1];
    // pixels per world unit around the centre spot
    this.k = Math.abs(this.project([L / 2 + 10, 0, W / 2])[0] - this.project([L / 2, 0, W / 2])[0]) / 10;
  }

  fitCamera(hgt, back = 640) {
    const C = [L / 2, hgt, W + back];
    const T = [L / 2, 0, W * 0.42];
    const f = norm(sub(T, C)), r = norm(cross(f, UP)), u = cross(r, f);
    const raw = p => { const d = sub(p, C); const z = dot(d, f); return [dot(d, r) / z, -dot(d, u) / z, z]; };
    const pts = [[-38, 0, -6], [L + 38, 0, -6], [-38, 0, W + 14], [L + 38, 0, W + 14]].map(raw);
    const minX = Math.min(...pts.map(p => p[0])), maxX = Math.max(...pts.map(p => p[0]));
    const minY = Math.min(...pts.map(p => p[1])), maxY = Math.max(...pts.map(p => p[1]));
    const areaL = 4, areaR = this.w - 88, areaT = Math.max(40, this.h * 0.105), areaB = this.h - 2;
    const S = Math.min((areaR - areaL) / (maxX - minX), (areaB - areaT) / (maxY - minY));
    const ox = (areaL + areaR) / 2 - S * (minX + maxX) / 2;
    const used = S * (maxY - minY), spare = (areaB - areaT) - used;
    const oy = areaB - Math.max(0, spare * 0.35) - S * maxY;
    // screen area covered by the pitch itself
    const q = [[0, 0, 0], [L, 0, 0], [L, 0, W], [0, 0, W]].map(raw).map(p => [ox + S * p[0], oy + S * p[1]]);
    let area = 0;
    for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; area += a[0] * b[1] - b[0] * a[1]; }
    return { C, f, r, u, S, ox, oy, area: Math.abs(area) / 2 };
  }

  rawProject(p) {
    const d = sub(p, this.C);
    const zc = dot(d, this.f);
    return [dot(d, this.r) / zc, -dot(d, this.u) / zc, zc];
  }

  project(p) {
    const q = this.rawProject(p);
    return [q[0] * this.S + this.ox, q[1] * this.S + this.oy, q[2]];
  }

  // screen point to ground point (y = 0)
  unproject(X, Y) {
    const sx = (X - this.ox) / this.S, sy = (Y - this.oy) / this.S;
    const dir = [this.r[0] * sx - this.u[0] * sy + this.f[0], this.r[1] * sx - this.u[1] * sy + this.f[1], this.r[2] * sx - this.u[2] * sy + this.f[2]];
    if (dir[1] >= 0) return null;
    const t = -this.C[1] / dir[1];
    return { x: this.C[0] + dir[0] * t, z: this.C[2] + dir[2] * t };
  }

  makeFanPattern() {
    const c = document.createElement('canvas');
    c.width = 28; c.height = 24;
    const g = c.getContext('2d');
    g.fillStyle = '#22302B'; g.fillRect(0, 0, 28, 24);
    const skins = ['#C98E5E', '#8A5A3C', '#6B4430', '#A8724C'];
    const shirts = ['#1E7A4C', '#F2B632', '#C8402E', '#1B1F22', '#2F5FA8', '#E07A1F'];
    let k = 0;
    for (const [x, y] of [[7, 6], [21, 6], [0, 18], [14, 18], [28, 18]]) {
      g.fillStyle = shirts[(k + 2) % shirts.length];
      g.beginPath(); g.ellipse(x, y + 9, 6, 6, 0, Math.PI, 0); g.fill();
      g.fillStyle = skins[k % skins.length];
      g.beginPath(); g.arc(x, y + 1, 3.6, 0, Math.PI * 2); g.fill();
      k++;
    }
    return this.ctx.createPattern(c, 'repeat');
  }

  poly(points, fill, stroke, lw) {
    const ctx = this.ctx;
    ctx.beginPath();
    points.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }

  groundRect(x0, z0, x1, z1, fill, stroke, lw) {
    this.poly([[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]].map(p => this.project(p)), fill, stroke, lw);
  }

  groundLine(pts, color, lw) {
    const ctx = this.ctx;
    ctx.beginPath();
    pts.forEach((p, i) => { const q = this.project([p[0], p[2] || 0, p[1]]); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); });
    ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke();
  }

  circlePts(cx, cz, r, n = 40, a0 = 0, a1 = Math.PI * 2, y = 0) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const a = a0 + (a1 - a0) * i / n;
      out.push(this.project([cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]));
    }
    return out;
  }

  drawBackground(time) {
    const ctx = this.ctx, w = this.w, h = this.h;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    if (this.weather === 'harmattan') { sky.addColorStop(0, '#8C7656'); sky.addColorStop(0.5, '#6E5B42'); sky.addColorStop(1, '#4A3E2E'); }
    else { sky.addColorStop(0, '#060D0A'); sky.addColorStop(0.35, '#0E1C16'); sky.addColorStop(1, '#14251E'); }
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    if (this.theme === 'stadium') {
      // far stand with fans
      const standTop = 0, standBot = this.farY - 18;
      ctx.fillStyle = this.fanPattern; ctx.fillRect(0, standTop, w, Math.max(0, standBot - standTop));
      const shade = ctx.createLinearGradient(0, 0, 0, standBot);
      shade.addColorStop(0, 'rgba(6,13,10,0.45)'); shade.addColorStop(1, 'rgba(6,13,10,0)');
      ctx.fillStyle = shade; ctx.fillRect(0, 0, w, standBot);
      // banner
      const bg = ctx.createLinearGradient(0, 0, w, 0);
      bg.addColorStop(0, '#0F5132'); bg.addColorStop(0.25, '#C8402E'); bg.addColorStop(0.5, '#0F5132'); bg.addColorStop(0.75, '#B8862A'); bg.addColorStop(1, '#0F5132');
      ctx.fillStyle = bg; ctx.fillRect(0, standBot, w, 16);
      ctx.fillStyle = '#FFFFFF'; ctx.font = '800 9px Inter, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      const label = (this.stadium + '  ·  ' + this.city + '  ·  COUNTERS FC').toUpperCase();
      for (const x of [w * 0.3, w * 0.7]) ctx.fillText(label, x, standBot + 8.5);
      // floodlights
      for (const fx of [26, w - 70]) {
        const glow = ctx.createRadialGradient(fx + 22, 6, 2, fx + 22, 6, 120);
        glow.addColorStop(0, 'rgba(255,248,220,0.55)'); glow.addColorStop(1, 'rgba(255,248,220,0)');
        ctx.fillStyle = glow; ctx.fillRect(fx - 100, -100, 250, 230);
        ctx.fillStyle = '#FFF8DC'; ctx.fillRect(fx, 0, 44, 10);
      }
    } else if (this.theme === 'hall') {
      ctx.fillStyle = '#3B2A1E'; ctx.fillRect(0, 0, w, this.farY);
      ctx.fillStyle = 'rgba(255,240,200,0.06)';
      for (let x = 0; x < w; x += 60) ctx.fillRect(x, 0, 30, this.farY);
    } else {
      ctx.fillStyle = '#4A463F'; ctx.fillRect(0, 0, w, this.farY);
    }
  }

  drawPitch() {
    const theme = this.theme;
    // surround
    if (theme === 'hall') this.groundRect(-90, -60, L + 90, W + 60, '#7A4E2D');
    else if (theme === 'compound') this.groundRect(-90, -60, L + 90, W + 60, '#5D5A52');
    else this.groundRect(-90, -50, L + 90, W + 50, '#22874C');
    // fans behind the goals
    if (theme === 'stadium') {
      for (const gx of [-80, L + 80]) {
        const pts = [[gx, 0, 60], [gx, 0, W - 60], [gx, 38, W - 60], [gx, 38, 60]].map(p => this.project(p));
        this.poly(pts, this.fanPattern);
        this.poly(pts, 'rgba(6,13,10,0.25)');
      }
    }
    const a = theme === 'hall' ? ['#9A6B43', '#8F6139'] : theme === 'compound' ? ['#6E6A60', '#67635A'] : ['#35A862', '#2E9A58'];
    const n = 14;
    for (let i = 0; i < n; i++) this.groundRect(i * L / n, 0, (i + 1) * L / n, W, a[i % 2]);
    if (theme === 'stadium') {
      // cross-mowing: lighter squares across the stripes, and a soft shade at the far side
      for (let i = 0; i < n; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2 === 0) this.groundRect(i * L / n, j * W / 6, (i + 1) * L / n, (j + 1) * W / 6, 'rgba(255,255,255,0.035)');
      this.groundRect(0, 0, L, W * 0.18, 'rgba(0,0,0,0.05)');
    }
    const lc = theme === 'stadium' ? 'rgba(255,255,255,0.82)' : 'rgba(255,255,255,0.7)';
    const lw = Math.max(1.2, this.k * 2.2);
    this.groundRect(0, 0, L, W, null, lc, lw);
    this.groundLine([[L / 2, 0], [L / 2, W]], lc, lw);
    this.poly(this.circlePts(L / 2, W / 2, CIRCLE_R, 48), null, lc, lw);
    for (const side of [0, 1]) {
      const x0 = side ? L : 0, sgn = side ? -1 : 1;
      this.groundLine([[x0, W / 2 - BOX_HALF], [x0 + sgn * BOX_D, W / 2 - BOX_HALF], [x0 + sgn * BOX_D, W / 2 + BOX_HALF], [x0, W / 2 + BOX_HALF]], lc, lw);
      this.groundLine([[x0, W / 2 - SIX_HALF], [x0 + sgn * SIX_D, W / 2 - SIX_HALF], [x0 + sgn * SIX_D, W / 2 + SIX_HALF], [x0, W / 2 + SIX_HALF]], lc, lw);
      const sx = x0 + sgn * SPOT_D;
      this.poly(this.circlePts(sx, W / 2, 3.5, 10), lc);
      // penalty arc outside the box
      const ang = Math.acos((BOX_D - SPOT_D) / 80);
      const ctx = this.ctx;
      const pts = side ? this.circlePts(sx, W / 2, 80, 20, Math.PI - ang, Math.PI + ang) : this.circlePts(sx, W / 2, 80, 20, -ang, ang);
      ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
      ctx.strokeStyle = lc; ctx.lineWidth = lw; ctx.stroke();
    }
    this.poly(this.circlePts(L / 2, W / 2, 3.5, 10), lc);
    // corner arcs
    for (const [cx, cz, a0] of [[0, 0, 0], [L, 0, Math.PI / 2], [L, W, Math.PI], [0, W, Math.PI * 1.5]]) {
      const pts = this.circlePts(cx, cz, 14, 8, a0, a0 + Math.PI / 2);
      const ctx = this.ctx;
      ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
      ctx.strokeStyle = lc; ctx.lineWidth = lw; ctx.stroke();
    }
  }

  // corner flags, drawn after the pitch so they stand up over it
  drawFlags(time) {
    const ctx = this.ctx;
    for (const [cx, cz] of [[0, 0], [L, 0], [L, W], [0, W]]) {
      const b = this.project([cx, 0, cz]), t = this.project([cx, 42, cz]);
      ctx.strokeStyle = '#F4F4F0'; ctx.lineWidth = Math.max(1.5, this.k * 1.6);
      ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(t[0], t[1]); ctx.stroke();
      const wave = Math.sin(time * 4 + cx) * 2;
      const f1 = this.project([cx + (cx ? -1 : 1) * 18, 38 + wave, cz]), f2 = this.project([cx, 30, cz]);
      ctx.fillStyle = '#F2B632';
      ctx.beginPath(); ctx.moveTo(t[0], t[1]); ctx.lineTo(f1[0], f1[1]); ctx.lineTo(f2[0], f2[1]); ctx.closePath(); ctx.fill();
    }
  }

  drawGoal(side, part) {
    const x0 = side ? L : 0, back = side ? L + NET_DEPTH : -NET_DEPTH;
    const H = 30, HB = 10;
    const P = (x, y, z) => this.project([x, y, z]);
    const ctx = this.ctx;
    if (part === 'back') {
      ctx.save();
      const net = 'rgba(255,255,255,0.22)';
      // floor of the net
      this.poly([P(x0, 0, MOUTH_A), P(back, 0, MOUTH_A), P(back, 0, MOUTH_B), P(x0, 0, MOUTH_B)], 'rgba(0,0,0,0.25)');
      // back panel and sides
      const backPanel = [P(back, 0, MOUTH_A), P(back, HB, MOUTH_A), P(back, HB, MOUTH_B), P(back, 0, MOUTH_B)];
      this.poly(backPanel, 'rgba(230,235,235,0.12)', net, 1);
      for (const z of [MOUTH_A, MOUTH_B]) this.poly([P(x0, 0, z), P(x0, H, z), P(back, HB, z), P(back, 0, z)], 'rgba(230,235,235,0.10)', net, 1);
      this.poly([P(x0, H, MOUTH_A), P(back, HB, MOUTH_A), P(back, HB, MOUTH_B), P(x0, H, MOUTH_B)], 'rgba(230,235,235,0.08)', net, 1);
      // net mesh lines
      ctx.strokeStyle = net; ctx.lineWidth = 0.8;
      for (let z = MOUTH_A; z <= MOUTH_B; z += 11) {
        const a = P(x0, H, z), b = P(back, HB, z), c = P(back, 0, z);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
      }
      ctx.restore();
    } else {
      const lw = Math.max(2.5, this.k * 4.5);
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = lw; ctx.lineCap = 'round';
      const a = P(x0, 0, MOUTH_A), b = P(x0, H, MOUTH_A), c = P(x0, H, MOUTH_B), d = P(x0, 0, MOUTH_B);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.stroke();
      ctx.lineCap = 'butt';
    }
  }

  drawCounter(b, opts) {
    const st = TEAM_STYLE[b.team];
    const isGK = b.pos === 'GK';
    const main = isGK ? st.keeper : st.main;
    const dark = isGK ? st.keeperDark : st.dark;
    const special = opts && opts.special;
    const ctx = this.ctx;
    const n = 36;
    const bottom = [], top = [], inner = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      const rr = b.r * (i % 2 ? 0.93 : 1);
      bottom.push(this.project([b.x + Math.cos(a) * b.r, 0, b.z + Math.sin(a) * b.r]));
      top.push(this.project([b.x + Math.cos(a) * rr, COUNTER_H, b.z + Math.sin(a) * rr]));
      inner.push(this.project([b.x + Math.cos(a) * b.r * 0.62, COUNTER_H, b.z + Math.sin(a) * b.r * 0.62]));
    }
    // shadow
    const sh = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; sh.push(this.project([b.x + 4 + Math.cos(a) * b.r * 1.08, 0, b.z + 5 + Math.sin(a) * b.r * 1.08])); }
    this.poly(sh, 'rgba(0,0,0,0.28)');
    // body: stack a few dark rings to give the cap its thickness
    this.poly(bottom, dark);
    for (const hh of [COUNTER_H * 0.35, COUNTER_H * 0.7]) {
      const ring = [];
      for (let i = 0; i < n; i += 2) { const a = i / n * Math.PI * 2; ring.push(this.project([b.x + Math.cos(a) * b.r, hh, b.z + Math.sin(a) * b.r])); }
      this.poly(ring, dark);
    }
    const face = special ? '#F2B632' : main;
    this.poly(top, face);
    const c = this.project([b.x, COUNTER_H, b.z]);
    const pr = Math.abs(this.project([b.x + b.r, COUNTER_H, b.z])[0] - c[0]);
    const design = !isGK && !special ? TEAM_DESIGN[b.team] : null;
    const styled = design && design.id !== 'classic';
    if (styled) this.drawDesign(b, design, c, pr, n);
    // shine
    const g = ctx.createRadialGradient(c[0] - pr * 0.35, c[1] - pr * 0.25, 0, c[0], c[1], pr * 1.1);
    g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(0.45, 'rgba(255,255,255,0)');
    this.poly(top, g);
    this.poly(inner, null, 'rgba(0,0,0,0.25)', Math.max(1, pr * 0.08));
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (styled) {
      // number with a dark outline so it reads on any design (smaller and lower on the avatar design)
      const av = design.id === 'avatar';
      const fs = Math.max(7, pr * (av ? 0.62 : 0.9));
      ctx.font = `800 ${fs}px "Archivo Black", Inter, sans-serif`;
      ctx.lineWidth = Math.max(2, fs * 0.22); ctx.strokeStyle = 'rgba(10,12,30,0.9)'; ctx.lineJoin = 'round';
      const y = c[1] + (av ? pr * 0.5 : pr * 0.04);
      ctx.strokeText(String(b.num), c[0], y);
      ctx.fillStyle = '#fff'; ctx.fillText(String(b.num), c[0], y);
    } else {
      ctx.fillStyle = special ? '#0D1F17' : (isGK ? st.keeperText : st.text);
      ctx.font = `800 ${Math.max(7, pr * 0.95)}px "Archivo Black", Inter, sans-serif`;
      ctx.fillText(String(b.num), c[0], c[1] + pr * 0.04);
    }
    if (b.yellow) {
      ctx.fillStyle = '#F2C230';
      ctx.fillRect(c[0] + pr * 0.7, c[1] - pr * 1.5, pr * 0.45, pr * 0.62);
    }
  }

  // the inside of the counter top (a team-colour rim stays round it so teams are easy to tell apart)
  drawDesign(b, d, c, pr, n) {
    const ctx = this.ctx;
    const pts = [];
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; pts.push(this.project([b.x + Math.cos(a) * b.r * 0.76, COUNTER_H, b.z + Math.sin(a) * b.r * 0.76])); }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    ctx.save();
    ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath();
    ctx.clip();
    const fill = st => { ctx.fillStyle = st; ctx.fillRect(x0 - 1, y0 - 1, w + 2, h + 2); };
    if (d.id === 'stripes') {
      for (let k = -2; k <= 2; k += 2) { ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(cx + k * w * 0.16 - w * 0.07, y0, w * 0.14, h); }
    } else if (d.id === 'avatar') {
      fill('#1A1A2E');
      if (d.img && d.img.complete && d.img.naturalWidth !== 0) ctx.drawImage(d.img, x0 - w * 0.04, y0 - h * 0.04, w * 1.08, h * 1.08);
    } else if (d.id === 'kente') {
      fill('#F2B632');
      for (let k = 0; k < 4; k++) {
        const y = y0 + h * (k + 0.2) / 4;
        ctx.fillStyle = '#1E7A4C'; ctx.fillRect(x0, y, w, h * 0.09);
        ctx.fillStyle = '#C8302A'; ctx.fillRect(x0, y + h * 0.11, w, h * 0.05);
      }
      ctx.fillStyle = 'rgba(26,26,46,0.55)';
      for (let k = 0; k < 3; k++) ctx.fillRect(x0 + w * (0.2 + k * 0.25), y0, w * 0.06, h);
    } else if (d.id === 'gold' || d.id === 'legend') {
      const g = ctx.createRadialGradient(cx - w * 0.15, cy - h * 0.2, 0, cx, cy, w * 0.6);
      g.addColorStop(0, '#FFF3B0'); g.addColorStop(0.55, d.id === 'legend' ? '#FFC93C' : '#F2B632'); g.addColorStop(1, '#A9741A');
      fill(g);
    } else if (d.id === 'chrome') {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.45, '#AEB6BD'); g.addColorStop(0.55, '#E8ECEF'); g.addColorStop(1, '#6E7780');
      fill(g);
    } else if (d.id === 'galaxy') {
      const g = ctx.createRadialGradient(cx - w * 0.1, cy - h * 0.1, 0, cx, cy, w * 0.6);
      g.addColorStop(0, '#6B3FD1'); g.addColorStop(1, '#120A2E');
      fill(g);
      ctx.fillStyle = '#fff';
      for (let k = 0; k < 7; k++) {
        const a = (b.id * 37 + k * 71) % 360 * Math.PI / 180, r = ((b.id * 13 + k * 29) % 10) / 10 * 0.45;
        ctx.fillRect(cx + Math.cos(a) * w * r, cy + Math.sin(a) * h * r, Math.max(1, pr * 0.08), Math.max(1, pr * 0.08));
      }
    }
    ctx.restore();
    if (d.id === 'legend') {
      // a soft pulsing glow round the rim
      const t = (performance.now() / 600) % (Math.PI * 2);
      ctx.save(); ctx.strokeStyle = `rgba(255,226,122,${0.45 + 0.35 * Math.sin(t)})`; ctx.lineWidth = Math.max(1.5, pr * 0.14);
      ctx.beginPath(); ctx.ellipse(cx, cy, w * 0.68, h * 0.68, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
  }

  drawBall(ball) {
    if (ball.removed) return;
    const ctx = this.ctx;
    const s = this.project([ball.x + 3, 0, ball.z + 4]);
    const c = this.project([ball.x, ball.r, ball.z]);
    const pr = Math.abs(this.project([ball.x + ball.r, ball.r, ball.z])[0] - c[0]);
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath(); ctx.ellipse(s[0], s[1], pr * 1.1, pr * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createRadialGradient(c[0] - pr * 0.4, c[1] - pr * 0.4, 0, c[0], c[1], pr);
    g.addColorStop(0, '#FFFFFF'); g.addColorStop(1, '#C9D0D3');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(c[0], c[1], pr, 0, Math.PI * 2); ctx.fill();
  }

  drawRing(b, color, scale = 1.75, width = 2.5) {
    const pts = this.circlePts(b.x, b.z, b.r * scale, 40);
    this.poly(pts, null, color, width);
  }

  drawAim(from, dir, length, color) {
    const ctx = this.ctx;
    ctx.save();
    ctx.setLineDash([6, 7]);
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12 * length;
      pts.push(this.project([from.x + dir.x * (from.r + 6 + t), 1, from.z + dir.z * (from.r + 6 + t)]));
    }
    ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.stroke();
    ctx.setLineDash([]);
    // arrow head
    const end = pts[pts.length - 1], prev = pts[pts.length - 2];
    const a = Math.atan2(end[1] - prev[1], end[0] - prev[0]);
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(end[0] + Math.cos(a) * 8, end[1] + Math.sin(a) * 8);
    ctx.lineTo(end[0] + Math.cos(a + 2.5) * 7, end[1] + Math.sin(a + 2.5) * 7);
    ctx.lineTo(end[0] + Math.cos(a - 2.5) * 7, end[1] + Math.sin(a - 2.5) * 7);
    ctx.fill();
    ctx.restore();
  }

  // a dotted preview of how the ball will bend after it is hit
  drawCurvePath(ball, c) {
    const ctx = this.ctx;
    let x = ball.x, z = ball.z, dx = c.dir.x, dz = c.dir.z;
    const pts = [this.project([x, 1, z])];
    let turned = 0;
    const max = c.max || 0.5;
    for (let i = 0; i < 26; i++) {
      let a = c.amount * c.rate * 0.03;
      if (Math.abs(turned + a) > max) a = Math.sign(a) * Math.max(0, max - Math.abs(turned));
      turned += a;
      const nx = dx * Math.cos(a) - dz * Math.sin(a), nz = dx * Math.sin(a) + dz * Math.cos(a);
      dx = nx; dz = nz; x += dx * 12; z += dz * 12;
      pts.push(this.project([x, 1, z]));
    }
    ctx.save();
    ctx.setLineDash([3, 6]);
    ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    ctx.strokeStyle = 'rgba(240,140,60,0.95)'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.restore();
  }

  drawGhost(x, z) {
    this.poly(this.circlePts(x, z, 19, 24), null, 'rgba(255,255,255,0.6)', 1.5);
  }

  // Full frame. state: {bodies, ball, selectedId, aim, specialIds, ghosts, time}
  // The stands, pitch and back of the goals never move, so they are drawn once into a stored picture
  // and that picture is copied onto the screen each frame (much less work for the phone).
  drawStatic() {
    const key = [this.canvas.width, this.canvas.height, this.w, this.h, this.theme, this.weather, this.stadium, this.city, this.S, this.ox, this.oy].join('|');
    if (key !== this.staticKey) {
      const c = this.staticCanvas || (this.staticCanvas = document.createElement('canvas'));
      c.width = this.canvas.width; c.height = this.canvas.height;
      const g = c.getContext('2d'), main = this.ctx;
      g.setTransform(this.canvas.width / this.w, 0, 0, this.canvas.height / this.h, 0, 0);
      g.clearRect(0, 0, this.w, this.h);
      this.ctx = g;
      try {
        this.fanPattern = this.makeFanPattern();
        this.drawBackground(0);
        this.drawPitch();
        this.drawGoal(0, 'back'); this.drawGoal(1, 'back');
      } finally { this.ctx = main; }
      this.staticKey = key;
    }
    this.ctx.drawImage(this.staticCanvas, 0, 0, this.w, this.h);
  }

  draw(state) {
    this.drawStatic();
    for (const gh of state.ghosts || []) this.drawGhost(gh.x, gh.z);
    const sel = state.bodies.find(b => b.id === state.selectedId);
    if (sel) this.drawRing(sel, '#F2B632', 1.8, 3);
    for (const pk of state.picks || []) { const b = state.bodies.find(x => x.id === pk.id); if (b) this.drawRing(b, pk.color, 1.6, 2.5); }
    if (sel && state.aim) this.drawAim(sel, state.aim, 150, '#FFE08A');
    if (sel && state.curve && state.curve.amount) this.drawCurvePath(state.ball, state.curve);
    const items = [...state.bodies.filter(b => !b.removed), state.ball].sort((a, b) => a.z - b.z);
    for (const it of items) {
      if (it.kind === 'ball') this.drawBall(it);
      else this.drawCounter(it, { special: state.specialIds && state.specialIds.has(it.id) });
    }
    this.drawGoal(0, 'front'); this.drawGoal(1, 'front');
    if (this.theme === 'stadium') this.drawFlags(state.time || 0);
    this.drawWeather(state.time || 0);
  }

  // night, harmattan haze and rain, drawn over everything
  drawWeather(time) {
    const ctx = this.ctx, w = this.w, h = this.h, wx = this.weather;
    if (wx === 'night') {
      ctx.fillStyle = 'rgba(2,8,20,0.2)'; ctx.fillRect(0, 0, w, h);
      for (const fx of [0.08, 0.92]) {
        const g = ctx.createRadialGradient(w * fx, 0, 10, w * fx, h * 0.5, h * 0.95);
        g.addColorStop(0, 'rgba(255,250,225,0.12)'); g.addColorStop(1, 'rgba(255,250,225,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      }
      for (const fx of [0.05, 0.95]) { ctx.fillStyle = '#FFFBE6'; ctx.fillRect(w * fx - 24, 2, 48, 9); }
    } else if (wx === 'harmattan') {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(214,176,120,0.55)'); g.addColorStop(0.45, 'rgba(214,176,120,0.3)'); g.addColorStop(1, 'rgba(214,176,120,0.08)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    } else if (wx === 'rain') {
      ctx.fillStyle = 'rgba(20,30,40,0.22)'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(210,225,240,0.35)'; ctx.lineWidth = 1;
      ctx.beginPath();
      const n = Math.round(w * h / 5000);
      for (let i = 0; i < n; i++) {
        const sx = (i * 97.3 + time * 60) % (w + 40) - 20;
        const sy = ((i * 53.7) % h + time * 700 * (0.8 + (i % 5) * 0.08)) % (h + 30) - 15;
        ctx.moveTo(sx, sy); ctx.lineTo(sx - 4, sy + 14);
      }
      ctx.stroke();
    }
  }

  screenOf(b) { return this.project([b.x, COUNTER_H, b.z]); }
}
