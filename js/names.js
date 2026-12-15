// Name pool for automatically naming counters.
// Mostly local Ghanaian names from many ethnic groups, topped up with
// surnames carried by Black Stars legends and a few English names.

export const NAME_POOL = {
  akan: ['Kofi', 'Kwame', 'Kwasi', 'Kwesi', 'Kojo', 'Kwadwo', 'Kwabena', 'Kwaku', 'Kweku', 'Yaw', 'Ekow', 'Fiifi', 'Kwamena', 'Kwamina', 'Ebow', 'Ato', 'Kuuku', 'Abeiku'],
  nzema: ['Kaku', 'Kwamla', 'Ackah', 'Blay', 'Nokoe'],
  ewe: ['Selorm', 'Edem', 'Mawuli', 'Kafui', 'Kodzo', 'Komla', 'Atsu', 'Senyo', 'Mawuko', 'Sena', 'Koku', 'Kwami', 'Nukunu', 'Elikem'],
  ga: ['Nii', 'Tetteh', 'Lartey', 'Nortey', 'Kotei', 'Quaye', 'Ayitey', 'Odoi', 'Nartey', 'Aryee', 'Lamptey', 'Laryea', 'Sowah', 'Ankrah', 'Quartey', 'Dodoo'],
  dagaaba: ['Dery', 'Dakurah', 'Ziema', 'Suglo', 'Naa', 'Mornaa'],
  dagomba: ['Wunpini', 'Andani', 'Napare', 'Kasi', 'Dikpong', 'Timtooni', 'Banzu', 'Shagba'],
  frafra: ['Ayamga', 'Akurugu', 'Adongo', 'Atiah', 'Akologo', 'Yindongo', 'Nyaaba', 'Akuriba', 'Awine', 'Bukari'],
  kasena: ['Wepouli', 'Webedouh', 'Wettelne'],
  legends: ['Yeboah', 'Ayew', 'Gyan', 'Essien', 'Mfum', 'Kingston', 'Paintsil', 'Odametey', 'Mensah', 'Kuffour', 'Razak', 'Acquah', 'Sunday', 'Kudus', 'Appiah', 'Muntari', 'Boateng', 'Partey', 'Asamoah', 'Polo'],
  english: ['Daniel', 'Emmanuel', 'Isaac', 'Samuel', 'Joseph', 'Michael', 'Prince', 'Godfred']
};

const LOCAL_GROUPS = ['akan', 'nzema', 'ewe', 'ga', 'dagaaba', 'dagomba', 'frafra', 'kasena', 'legends'];

function shuffle(list, rand) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Picks `count` different names, spread across groups so every squad is mixed.
// About 1 in 10 names is English; the rest are local.
export function pickNames(count, rand = Math.random, avoid = []) {
  const used = new Set(avoid);
  const out = [];
  let groups = shuffle(LOCAL_GROUPS, rand);
  let g = 0;
  while (out.length < count) {
    const useEnglish = rand() < 0.1;
    const group = useEnglish ? 'english' : groups[g % groups.length];
    g++;
    if (g % groups.length === 0) groups = shuffle(LOCAL_GROUPS, rand);
    const options = NAME_POOL[group].filter(n => !used.has(n));
    if (!options.length) continue;
    const name = options[Math.floor(rand() * options.length)];
    used.add(name);
    out.push(name);
  }
  return out;
}
