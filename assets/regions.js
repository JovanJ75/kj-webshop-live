/* Serbia's districts (okrugi) as a tile map, roughly where each lies (north at top),
   and the postal-code prefix rules that place a delivery address in its district. */
window.KJREG = (() => {
  // id, name, seat, col, row
  const D = [
    ['sb', 'Severnobački', 'Subotica', 2, 0], ['sbn', 'Severnobanatski', 'Kikinda', 3, 0],
    ['zb', 'Zapadnobački', 'Sombor', 1, 1], ['jb', 'Južnobački', 'Novi Sad', 2, 1], ['srb', 'Srednjebanatski', 'Zrenjanin', 3, 1],
    ['sr', 'Sremski', 'Sr. Mitrovica', 1, 2], ['bg', 'Grad Beograd', 'Beograd', 2, 2], ['jbn', 'Južnobanatski', 'Pančevo', 3, 2],
    ['ma', 'Mačvanski', 'Šabac', 0, 3], ['ko', 'Kolubarski', 'Valjevo', 1, 3], ['po', 'Podunavski', 'Smederevo', 2, 3], ['br', 'Braničevski', 'Požarevac', 3, 3], ['bo', 'Borski', 'Bor', 4, 3],
    ['zl', 'Zlatiborski', 'Užice', 0, 4], ['mo', 'Moravički', 'Čačak', 1, 4], ['su', 'Šumadijski', 'Kragujevac', 2, 4], ['pm', 'Pomoravski', 'Jagodina', 3, 4], ['za', 'Zaječarski', 'Zaječar', 4, 4],
    ['ra', 'Raški', 'Kraljevo', 1, 5], ['rs', 'Rasinski', 'Kruševac', 2, 5], ['ni', 'Nišavski', 'Niš', 3, 5], ['pi', 'Pirotski', 'Pirot', 4, 5],
    ['km', 'Kosovo i Metohija', 'Priština', 1, 6], ['to', 'Toplički', 'Prokuplje', 2, 6], ['ja', 'Jablanički', 'Leskovac', 3, 6],
    ['pc', 'Pčinjski', 'Vranje', 3, 7],
  ];
  const byId = Object.fromEntries(D.map(d => [d[0], { id: d[0], name: d[1], seat: d[2], c: d[3], r: d[4] }]));
  function district(zip, city) {
    const z = String(zip || '').trim();
    if (!/^\d{5}$/.test(z)) {
      const c = (city || '').toLowerCase();
      if (c.includes('beograd')) return 'bg'; if (c.includes('novi sad')) return 'jb'; if (c === 'niš' || c === 'nis') return 'ni';
      return null;
    }
    const p2 = z.slice(0, 2), p3 = z.slice(0, 3), p4 = z.slice(0, 4);
    if (p2 === '11') return (p3 === '113' || p4 === '1142' || p4 === '1143') ? 'po' : 'bg';
    if (p2 === '18') return p3 === '183' ? 'pi' : p3 === '184' ? 'to' : 'ni';
    if (p2 === '19') return (p3 === '192' || p3 === '193') ? 'bo' : 'za';
    if (p2 === '23') return p3 === '233' ? 'sbn' : 'srb';
    if (p2 === '24') return p3 === '244' ? 'sbn' : 'sb';
    return { '12': 'br', '14': 'ko', '15': 'ma', '16': 'ja', '17': 'pc', '21': 'jb', '22': 'sr', '25': 'zb', '26': 'jbn', '31': 'zl', '32': 'mo', '34': 'su', '35': 'pm', '36': 'ra', '37': 'rs', '38': 'km' }[p2] || null;
  }
  return { D, byId, district };
})();
