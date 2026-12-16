// Counters FC: player levels (1 to 100, Rookie to Legend) and counter designs unlocked by level.
// The same level formula runs in the database (public.counters_level), which checks every design change.

export const MAX_LEVEL = 100;
// total XP needed to reach a level: 40 x (level - 1) ^ 1.5   (level 10 = 1,080 XP, level 100 = about 39,400 XP)
export function xpForLevel(n) { return Math.round(40 * Math.pow(Math.max(0, n - 1), 1.5)); }
export function levelFromXp(xp) { return Math.min(MAX_LEVEL, Math.floor(Math.pow(Math.max(0, xp || 0) / 40, 2 / 3) + 1e-9) + 1); }

export const RANKS = [
  { from: 1, name: 'Rookie' }, { from: 10, name: 'Amateur' }, { from: 25, name: 'Semi-Pro' }, { from: 40, name: 'Pro' },
  { from: 60, name: 'Star' }, { from: 80, name: 'Superstar' }, { from: 100, name: 'Legend' }
];
export function rankOf(level) { let r = RANKS[0]; for (const x of RANKS) if (level >= x.from) r = x; return r.name; }

// how far through the current level (0 to 1), and XP still needed for the next
export function levelProgress(xp) {
  const lv = levelFromXp(xp);
  if (lv >= MAX_LEVEL) return { lv, frac: 1, toNext: 0 };
  const a = xpForLevel(lv), b = xpForLevel(lv + 1);
  return { lv, frac: Math.max(0, Math.min(1, (xp - a) / (b - a))), toNext: b - xp };
}

export const DESIGNS = [
  { id: 'classic', name: 'Classic', level: 1, note: 'Your team colour' },
  { id: 'stripes', name: 'Stripes', level: 5, note: 'Jersey stripes' },
  { id: 'avatar', name: 'My avatar', level: 10, note: 'Your avatar on every counter, like a jersey' },
  { id: 'kente', name: 'Kente', level: 20, note: 'Gold, green and red kente weave' },
  { id: 'gold', name: 'Gold', level: 35, note: 'Shining gold top' },
  { id: 'chrome', name: 'Chrome', level: 50, note: 'Polished silver' },
  { id: 'galaxy', name: 'Galaxy', level: 75, note: 'Night sky with stars' },
  { id: 'legend', name: 'Legend', level: 100, note: 'Glowing gold, for Legends only' }
];
export function designById(id) { return DESIGNS.find(d => d.id === id) || DESIGNS[0]; }

// small round preview of a design (SVG) for the picker
export function designPreview(id, main, avatarSvg) {
  const rim = `<circle cx="50" cy="50" r="46" fill="${main}"/>`;
  const inner = {
    classic: `<circle cx="50" cy="50" r="34" fill="${main}" stroke="rgba(0,0,0,.25)" stroke-width="3"/>`,
    stripes: `<clipPath id="cs"><circle cx="50" cy="50" r="36"/></clipPath><g clip-path="url(#cs)"><rect x="0" y="0" width="100" height="100" fill="${main}"/>${[22, 42, 62].map(x => `<rect x="${x}" y="0" width="10" height="100" fill="#fff" opacity=".55"/>`).join('')}</g>`,
    kente: `<clipPath id="ck"><circle cx="50" cy="50" r="36"/></clipPath><g clip-path="url(#ck)"><rect width="100" height="100" fill="#F2B632"/>${[14, 38, 62, 86].map(y => `<rect x="0" y="${y - 6}" width="100" height="7" fill="#1E7A4C"/><rect x="0" y="${y + 2}" width="100" height="4" fill="#C8302A"/>`).join('')}${[20, 44, 68].map(x => `<rect x="${x}" y="0" width="6" height="100" fill="#1A1A2E" opacity=".55"/>`).join('')}</g>`,
    gold: `<defs><radialGradient id="cg" cx="40%" cy="35%"><stop offset="0" stop-color="#FFF3B0"/><stop offset=".55" stop-color="#F2B632"/><stop offset="1" stop-color="#A9741A"/></radialGradient></defs><circle cx="50" cy="50" r="36" fill="url(#cg)"/>`,
    chrome: `<defs><linearGradient id="cc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".45" stop-color="#AEB6BD"/><stop offset=".55" stop-color="#E8ECEF"/><stop offset="1" stop-color="#6E7780"/></linearGradient></defs><circle cx="50" cy="50" r="36" fill="url(#cc)"/>`,
    galaxy: `<defs><radialGradient id="cy" cx="40%" cy="40%"><stop offset="0" stop-color="#6B3FD1"/><stop offset="1" stop-color="#120A2E"/></radialGradient></defs><circle cx="50" cy="50" r="36" fill="url(#cy)"/>${[[38, 34], [60, 42], [46, 62], [66, 60], [30, 52], [54, 26]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 2 ? 1.6 : 2.4}" fill="#fff"/>`).join('')}`,
    legend: `<defs><radialGradient id="cl" cx="40%" cy="35%"><stop offset="0" stop-color="#FFFBE0"/><stop offset=".5" stop-color="#FFC93C"/><stop offset="1" stop-color="#C77A0A"/></radialGradient></defs><circle cx="50" cy="50" r="49" fill="none" stroke="#FFE27A" stroke-width="3" opacity=".8"/><circle cx="50" cy="50" r="36" fill="url(#cl)"/><path d="M50 30l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill="#fff" opacity=".85"/>`,
    avatar: avatarSvg ? avatarSvg.replace('<svg ', '<svg x="13" y="13" width="74" height="74" ') : `<circle cx="50" cy="50" r="36" fill="#333"/>`
  }[id] || '';
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${rim}${inner}</svg>`;
}
