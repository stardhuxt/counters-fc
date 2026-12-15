// Counters FC: player avatars. Ghanaian legends (drawn as friendly cartoon badges, not portraits)
// and Adinkra symbols, each with its meaning.

const SKIN = '#8A5A3C', SKIN2 = '#6B4430';
const face = (cx = 50, cy = 50, r = 17) => `
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="${SKIN}"/>
  <ellipse cx="${cx - r * 0.38}" cy="${cy - 1}" rx="2.4" ry="3" fill="#1A1210"/><ellipse cx="${cx + r * 0.38}" cy="${cy - 1}" rx="2.4" ry="3" fill="#1A1210"/>
  <circle cx="${cx - r * 0.38 + 0.8}" cy="${cy - 2}" r=".9" fill="#fff"/><circle cx="${cx + r * 0.38 + 0.8}" cy="${cy - 2}" r=".9" fill="#fff"/>
  <path d="M${cx - 6} ${cy + 7} q6 5 12 0" stroke="#3A1E14" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
const badge = (bg1, bg2, inner) => `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs><radialGradient id="g" cx="50%" cy="35%" r="70%"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></radialGradient></defs>
  <circle cx="50" cy="50" r="48" fill="url(#g)"/><circle cx="50" cy="50" r="46" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="2"/>${inner}</svg>`;
const KENTE = (y, h) => `<rect x="18" y="${y}" width="64" height="${h}" fill="#F2B632"/><rect x="18" y="${y}" width="64" height="${h / 3}" fill="#1E7A4C"/><rect x="18" y="${y + h * 0.66}" width="64" height="${h / 3}" fill="#C8402E"/>
  ${[22, 34, 46, 58, 70].map(x => `<rect x="${x}" y="${y}" width="5" height="${h}" fill="#1A1A2E" opacity=".55"/>`).join('')}`;
const SYMBOL = (bg1, bg2, path) => badge(bg1, bg2, `<g fill="none" stroke="#FFE27A" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">${path}</g>`);

export const AVATARS = [
  { id: 'ananse', name: 'Kweku Ananse', note: 'The clever spider of Akan folk stories', svg: badge('#7A4FD6', '#2E1A6E', `
    <g stroke="#1A1210" stroke-width="3.5" stroke-linecap="round" fill="none">${[-1, 1].map(s => `<path d="M${50 + s * 12} 58 q${s * 18} -4 ${s * 26} 12"/><path d="M${50 + s * 13} 63 q${s * 20} 4 ${s * 24} 20"/><path d="M${50 + s * 12} 52 q${s * 20} -12 ${s * 28} -2"/><path d="M${50 + s * 10} 68 q${s * 14} 10 ${s * 16} 22"/>`).join('')}</g>
    <ellipse cx="50" cy="64" rx="15" ry="13" fill="#2A1E15"/>${face(50, 42, 15)}
    <path d="M33 33 q17 -16 34 0 z" fill="#C8402E"/><rect x="30" y="31" width="40" height="5" rx="2.5" fill="#F2B632"/>`) },
  { id: 'yaa', name: 'Yaa Asantewaa', note: 'Queen Mother of Ejisu who led the 1900 fight for the Golden Stool', svg: badge('#E8A13C', '#8A4A12', `
    ${KENTE(66, 22)}<path d="M26 92 q24 -30 48 0 z" fill="#1E7A4C" opacity=".0"/>
    ${face(50, 48, 17)}
    <path d="M30 36 q20 -26 40 0 l-4 4 q-16 -12 -32 0 z" fill="#1A1A2E"/>
    <path d="M32 30 l6 -12 l6 10 l6 -14 l6 14 l6 -10 l6 12 z" fill="#FFD23F" stroke="#B5650A" stroke-width="1.5"/>
    <circle cx="50" cy="22" r="2.5" fill="#C8402E"/>`) },
  { id: 'anokye', name: 'Okomfo Anokye', note: 'The priest who, by tradition, called down the Golden Stool', svg: badge('#2FA36A', '#0B4A30', `
    <path d="M22 92 q28 -34 56 0 z" fill="#F4F1E8"/>${face(50, 46, 17)}
    <path d="M33 37 q17 -14 34 0" stroke="#F4F1E8" stroke-width="5" fill="none"/>
    <g transform="translate(50 80)"><rect x="-14" y="-6" width="28" height="5" rx="2" fill="#FFD23F"/><rect x="-9" y="-1" width="18" height="7" fill="#E8B42A"/><rect x="-14" y="6" width="28" height="4" rx="2" fill="#FFD23F"/></g>`) },
  { id: 'agokoli', name: 'Togbe Agokoli', note: 'Ewe king of Notsie in the old stories of the Ewe migration', svg: badge('#3B7BE0', '#14306E', `
    ${KENTE(68, 22)}${face(50, 48, 17)}
    <path d="M32 34 l2 -12 l8 7 l8 -10 l8 10 l8 -7 l2 12 z" fill="#FFD23F" stroke="#B5650A" stroke-width="1.5"/>
    <line x1="80" y1="30" x2="80" y2="88" stroke="#E8B42A" stroke-width="4" stroke-linecap="round"/><circle cx="80" cy="28" r="5" fill="#FFD23F"/>`) },
  { id: 'oseitutu', name: 'Osei Tutu', note: 'Founder of the Asante kingdom, around 1700', svg: badge('#D9402A', '#6E120D', `
    ${KENTE(66, 24)}${face(50, 46, 17)}
    <path d="M30 34 q20 -18 40 0 l0 -6 q-20 -12 -40 0 z" fill="#1A1A2E"/>
    <circle cx="50" cy="24" r="4" fill="#FFD23F"/><path d="M38 64 h24" stroke="#FFD23F" stroke-width="3"/>`) },
  { id: 'nsoromma', name: 'Nsoromma', note: 'Adinkra: child of the heavens, guardianship', svg: SYMBOL('#24395E', '#0A1238', `
    <circle cx="50" cy="50" r="9" fill="#FFE27A"/>${Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return `<path d="M${50 + Math.cos(a) * 14} ${50 + Math.sin(a) * 14} L${50 + Math.cos(a) * 32} ${50 + Math.sin(a) * 32}"/>`; }).join('')}`) },
  { id: 'sankofa', name: 'Sankofa', note: 'Adinkra: go back and fetch it, learn from the past', svg: SYMBOL('#1E7A4C', '#0B3A24', `
    <path d="M50 78 q-30 -20 -26 -40 q4 -16 18 -12 q8 4 8 14"/><path d="M50 78 q30 -20 26 -40 q-4 -16 -18 -12 q-8 4 -8 14"/>
    <path d="M38 34 q-8 4 -6 12 q6 4 10 -2"/><path d="M62 34 q8 4 6 12 q-6 4 -10 -2"/>`) },
  { id: 'dwennimmen', name: 'Dwennimmen', note: 'Adinkra: ram\'s horns, strength with humility', svg: SYMBOL('#7A1F35', '#3A0C18', `
    <path d="M50 30 q-26 -14 -26 8 q0 10 10 8 q6 -2 4 -8"/><path d="M50 30 q26 -14 26 8 q0 10 -10 8 q-6 -2 -4 -8"/>
    <path d="M50 70 q-26 14 -26 -8 q0 -10 10 -8 q6 2 4 8"/><path d="M50 70 q26 14 26 -8 q0 -10 -10 -8 q-6 2 -4 8"/><path d="M50 30 v40"/>`) },
  { id: 'adinkrahene', name: 'Adinkrahene', note: 'Adinkra: chief of the symbols, greatness and leadership', svg: SYMBOL('#B5650A', '#4A2405', `
    <circle cx="50" cy="50" r="28"/><circle cx="50" cy="50" r="17"/><circle cx="50" cy="50" r="6" fill="#FFE27A"/>`) },
  { id: 'akoma', name: 'Akoma', note: 'Adinkra: the heart, patience and endurance', svg: SYMBOL('#C8402E', '#5A120C', `
    <path d="M50 76 q-30 -20 -28 -38 q3 -16 17 -14 q8 2 11 12 q3 -10 11 -12 q14 -2 17 14 q2 18 -28 38 z"/>`) },
  { id: 'nkyinkyim', name: 'Nkyinkyim', note: 'Adinkra: the twisting path, initiative and resilience', svg: SYMBOL('#2F6BFF', '#0E2466', `
    <path d="M30 24 h14 v12 h-14 v12 h14 v12 h-14 v12 h14"/><path d="M56 28 h14 v12 h-14 v12 h14 v12 h-14 v12 h14"/>`) },
  { id: 'nyamedua', name: 'Nyame Dua', note: 'Adinkra: God\'s tree, His presence and protection', svg: SYMBOL('#5A6B2A', '#22290E', `
    <path d="M50 24 v52 M24 50 h52"/><path d="M38 38 l24 24 M62 38 l-24 24"/><circle cx="50" cy="50" r="7" fill="#FFE27A"/>`) }
];
export function avatarById(id) { return AVATARS.find(a => a.id === id) || AVATARS[0]; }
// each SVG needs its own gradient id when many are on one page
export function avatarSVG(id, uid) {
  const a = avatarById(id);
  const k = 'g' + (uid || Math.random().toString(36).slice(2, 7));
  return a.svg.replace(/id="g"/, `id="${k}"`).replace(/url\(#g\)/, `url(#${k})`);
}
