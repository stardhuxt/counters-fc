// Front-on penalty view: goal, keeper, ball and kicker.
import { TEAM_STYLE } from './render.js';

export function penaltyLayout(w, h) {
  const gw = Math.min(w * 0.44, 400);
  const gh = gw * 0.38;
  const gx = (w - gw) / 2;
  const gy = Math.max(70, h * 0.2);
  const line = gy + gh;
  const spot = { x: w / 2, y: line + (h - line) * 0.3 };
  return { gw, gh, gx, gy, line, spot };
}

function zoneX(lay, side) { return lay.gx + lay.gw * (side * 2 + 1) / 6; }

// pen: {kickTeam, keeperTeam, kickerNum, keeperNum, showZone (0..2 or null), zoneLabels, keeperSide, kickSide, power, t (0..1 animation), stage}
export function drawPenalty(r, pen) {
  const ctx = r.ctx, w = r.w, h = r.h;
  const lay = penaltyLayout(w, h);
  // stands
  ctx.fillStyle = r.fanPattern; ctx.fillRect(0, 0, w, lay.line - 14);
  const shade = ctx.createLinearGradient(0, 0, 0, lay.line);
  shade.addColorStop(0, 'rgba(6,13,10,0.7)'); shade.addColorStop(1, 'rgba(6,13,10,0.15)');
  ctx.fillStyle = shade; ctx.fillRect(0, 0, w, lay.line - 14);
  const bg = ctx.createLinearGradient(0, 0, w, 0);
  bg.addColorStop(0, '#0F5132'); bg.addColorStop(0.3, '#C8402E'); bg.addColorStop(0.55, '#0F5132'); bg.addColorStop(0.8, '#B8862A'); bg.addColorStop(1, '#0F5132');
  ctx.fillStyle = bg; ctx.fillRect(0, lay.line - 26, w, 12);
  // grass
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 ? '#24804A' : '#2B8A52';
    ctx.fillRect(i * w / 12, lay.line - 14, w / 12 + 1, h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, lay.line); ctx.lineTo(w, lay.line); ctx.stroke();
  // six yard and box (in perspective)
  const sixW = lay.gw * 1.8, boxW = lay.gw * 3.2;
  ctx.beginPath();
  ctx.moveTo(w / 2 - sixW / 2, lay.line); ctx.lineTo(w / 2 - sixW / 2 - 10, lay.line + (lay.spot.y - lay.line) * 0.45);
  ctx.lineTo(w / 2 + sixW / 2 + 10, lay.line + (lay.spot.y - lay.line) * 0.45); ctx.lineTo(w / 2 + sixW / 2, lay.line); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w / 2 - boxW / 2, lay.line); ctx.lineTo(w / 2 - boxW / 2 - 40, h);
  ctx.moveTo(w / 2 + boxW / 2, lay.line); ctx.lineTo(w / 2 + boxW / 2 + 40, h); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(lay.spot.x, lay.spot.y + 4, 5, 2.5, 0, 0, Math.PI * 2); ctx.fill();
  // net
  ctx.fillStyle = 'rgba(10,20,16,0.55)'; ctx.fillRect(lay.gx, lay.gy, lay.gw, lay.gh);
  ctx.save(); ctx.beginPath(); ctx.rect(lay.gx, lay.gy, lay.gw, lay.gh); ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1;
  for (let x = -lay.gh; x < lay.gw + lay.gh; x += 10) {
    ctx.beginPath(); ctx.moveTo(lay.gx + x, lay.gy); ctx.lineTo(lay.gx + x + lay.gh, lay.gy + lay.gh); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(lay.gx + x + lay.gh, lay.gy); ctx.lineTo(lay.gx + x, lay.gy + lay.gh); ctx.stroke();
  }
  // zones
  if (pen.zoneLabels) {
    for (let i = 0; i < 3; i++) {
      const zx = lay.gx + lay.gw * i / 3;
      if (pen.showZone === i) { ctx.fillStyle = 'rgba(242,182,50,0.28)'; ctx.fillRect(zx, lay.gy, lay.gw / 3, lay.gh); ctx.strokeStyle = '#F2B632'; ctx.lineWidth = 2; ctx.strokeRect(zx + 1, lay.gy + 1, lay.gw / 3 - 2, lay.gh - 2); }
      if (i > 0) { ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.moveTo(zx, lay.gy); ctx.lineTo(zx, lay.gy + lay.gh); ctx.stroke(); ctx.setLineDash([]); }
      ctx.fillStyle = pen.showZone === i ? '#FFE08A' : 'rgba(255,255,255,0.7)';
      ctx.font = '800 10px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(pen.zoneLabels[i], zx + lay.gw / 6, lay.gy + 8);
    }
  }
  ctx.restore();
  // frame
  ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 7; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(lay.gx, lay.line); ctx.lineTo(lay.gx, lay.gy); ctx.lineTo(lay.gx + lay.gw, lay.gy); ctx.lineTo(lay.gx + lay.gw, lay.line); ctx.stroke();

  const t = pen.t || 0;
  const ease = x => 1 - Math.pow(1 - x, 3);
  // keeper
  const ks = TEAM_STYLE[pen.keeperTeam];
  let kx = w / 2, ky = lay.line - 6;
  if (pen.stage === 'anim' || pen.stage === 'result') {
    const tx = zoneX(lay, pen.keeperSide);
    kx = w / 2 + (tx - w / 2) * ease(Math.min(1, t * 1.6));
    ky = lay.line - 6 - (pen.keeperSide === 1 ? 0 : lay.gh * 0.12 * Math.sin(Math.min(1, t * 1.6) * Math.PI));
  }
  drawCap(ctx, kx, ky, 26, ks.keeper, ks.keeperDark, pen.keeperNum, ks.keeperText, pen.keeperGlow);
  // ball
  let bx = lay.spot.x, by = lay.spot.y - 6, br = 8;
  if (pen.stage === 'anim' || pen.stage === 'result') {
    const p = ease(Math.min(1, t));
    const tx = zoneX(lay, pen.kickSide) + (pen.kickSide === 1 ? 0 : (pen.kickSide === 0 ? -lay.gw * 0.04 : lay.gw * 0.04));
    let ty;
    if (pen.power > 0.82) ty = lay.gy - 34;
    else if (pen.power > 0.55) ty = lay.gy + lay.gh * 0.28;
    else ty = lay.line - lay.gh * 0.2;
    let fx = tx, fy = ty;
    if (pen.saved) { fx = kx + (pen.kickSide - 1) * 4; fy = Math.min(ty, ky - 10); }
    bx = lay.spot.x + (fx - lay.spot.x) * p;
    by = lay.spot.y - 6 + (fy - (lay.spot.y - 6)) * p;
    br = 8 - 3 * p;
  }
  // kicker
  const ts = TEAM_STYLE[pen.kickTeam];
  drawCap(ctx, lay.spot.x, lay.spot.y + 26, 30, ts.main, ts.dark, pen.kickerNum, ts.text, false);
  const g = ctx.createRadialGradient(bx - br * 0.4, by - br * 0.4, 0, bx, by, br);
  g.addColorStop(0, '#fff'); g.addColorStop(1, '#C9D0D3');
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(bx, Math.max(by + br, lay.line) + 2, br, br * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
  return lay;
  if (r.drawWeather) r.drawWeather(performance.now() / 1000);
}

function drawCap(ctx, x, y, rw, main, dark, num, text, glow) {
  const rh = rw * 0.42;
  if (glow) { ctx.fillStyle = 'rgba(242,182,50,0.35)'; ctx.beginPath(); ctx.ellipse(x, y, rw * 1.35, rh * 1.6, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 7, rw, rh, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(x, y + 4, rw, rh, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(x - rw, y, rw * 2, 4);
  ctx.fillStyle = main; ctx.beginPath(); ctx.ellipse(x, y, rw, rh, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(x, y, rw * 0.62, rh * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = text; ctx.font = `800 ${Math.round(rh * 1.1)}px "Archivo Black", Inter, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(num), x, y + 1);
}
