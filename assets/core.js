/* Keramika Jovanović – shared data model for dashboard and calendar.
   Sources: /api/data (order emails, detailed), data/snapshot.json (store snapshot 15.01.–08.12.2026, no items),
   data/woo_daily.json (official WooCommerce daily revenue report, for control). */
window.KJ = (() => {
  const TZ = 'Europe/Belgrade', VAT = 0.20;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf2 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nf0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const pct = (a, b) => b ? nf1.format(a / b * 100) + '%' : '–';
  const short = v => Math.abs(v) >= 1e6 ? nf1.format(v / 1e6) + 'M' : Math.abs(v) >= 1e3 ? nf0.format(v / 1e3) + 'k' : nf0.format(v);
  const dn = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5 };
  const ds = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const dd = n => { const [, m, d] = ds(n).split('-'); return d + '.' + m + '.' };
  const ddy = n => dd(n) + ds(n).slice(0, 4) + '.';
  const MON = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'avg', 'sep', 'okt', 'nov', 'dec'];
  const WD = ['nedelja', 'ponedeljak', 'utorak', 'sreda', 'četvrtak', 'petak', 'subota'];
  const nowB = () => { const p = {}; for (const x of new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date())) p[x.type] = x.value; return p };
  const today = () => { const p = nowB(); return p.year + '-' + p.month + '-' + p.day };

  /* Categories as on keramikajovanovic.rs; first matching rule wins. */
  const CATS = [
    ['Lepkovi i fug mase', /lepak|lepkovi|fug|hidroizol|silikon|prajmer|impregnac|nivelac/i],
    ['Lajsne za pločice', /lajsn|profil|krstić/i],
    ['Baterije i tuševi', /baterij|slavin|tuš set|tuš ruž|ruža|ručic|usponsk|hidromasažn|crevo za tuš|držač za tuš|tuš sistem/i],
    ['Galanterija za kupatilo', /dozer|čaša|drža[čl]|četka za wc|polic|prostirk|stolic|kant[ae]|cveć|kukic|kozmetičk|sapun|wc papir/i],
    ['Ogledala', /ogledal/i],
    ['Kupatilski nameštaj', /ormar|donji deo|gornji deo|komod|vertikal|nameštaj|umivaonikom|lavabo sa ormar/i],
    ['Kade i tuš kabine', /kabin|paravan|tuš kad|\bkad[ae]\b|samostoj/i],
    ['Sanitarije', /wc šolj|šolja|monoblok|bide|pisoar|lavabo|umivaonik|daska za wc/i],
    ['Vodokotlići', /vodokotl|tipk[ae]/i],
    ['Bojleri', /bojler/i],
    ['Radijatori i sušači', /radijator|sušač/i],
    ['Slivnici i sifoni', /slivnik|rešetk|sifon/i],
    ['Kompozitni podovi', /\bspc\b|laminat|myfloor|rooms|superior|progress|kompozit/i],
    ['Keramičke pločice', /\d+([.,]\d+)?\s*[x×]\s*\d+|pločic|rect|rektif|dekor|mozaik|granitn|porcelan/i],
  ];
  const category = name => { for (const [c, r] of CATS) if (r.test(name)) return c; return 'Ostalo' };
  /* One family for near-identical items: "Madera Beige 33x33" + "Madera Beige Vintage 33x33" -> "Madera Beige". */
  const STOP = /\b(vintage|mat|sjaj|polished|lappato|rect\.?|rektifikovan[a-z]*|srebro|zlato|crn[aio]|bel[aio]|siv[aio]|fi\s*\d+)\b/gi;
  const family = name => {
    let s = name.split(/,| - | – /)[0];
    s = s.replace(/\(.*?\)/g, ' ').replace(/\d+([.,]\d+)?\s*[x×]\s*\d+([.,]\d+)?(\s*cm)?/gi, ' ').replace(/\d+([.,]\d+)?\s*(kg|g|ml|l|cm|mm|m2|kom)\b/gi, ' ').replace(STOP, ' ');
    s = s.replace(/\s+/g, ' ').trim().split(' ').slice(0, 4).join(' ');
    return s || name;
  };
  const SRC = [['Google oglasi', /izvor: (google|cpc)/i], ['Google organski', /organski: google|googlequicksearch|google\.com/i], ['Meta (FB/IG)', /meta|facebook|\bfb\b|\big\b|instagram/i], ['AI (ChatGPT…)', /chatgpt|perplexity|gemini|copilot|claude/i], ['Email / newsletter', /android\.gm|sendgrid|messagio|newsletter|mail/i], ['Direktno', /^direktno/i], ['Bing / ostali pretraživači', /bing|duckduckgo|yahoo/i]];
  const source = r => { if (!r || /^\w+:\s*$/.test(r)) return 'Nepoznato'; for (const [n, re] of SRC) if (re.test(r)) return n; return 'Ostalo (' + r.replace(/^(Izvor|Preporuka|Organski):\s*/i, '').slice(0, 24) + ')' };
  const isCard = p => /kartic/i.test(p || '');

  let cancelled = new Set(), snapshot = [], woo = [], wooOrders = [], refById = {}, email = [], meta = {};
  async function getJSON(u) { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json() }
  async function loadStatic() {
    [snapshot, woo, wooOrders] = await Promise.all([getJSON('/data/snapshot.json').catch(() => []), getJSON('/data/woo_daily.json').then(j => j.rows).catch(() => []), getJSON('/data/woo_orders.json').then(j => j.rows).catch(() => [])]);
    wooOrders.forEach(o => { refById[o.id] = o.src });
  }
  async function loadLive() {
    const j = await getJSON('/api/data');
    cancelled = new Set((j.cancelled || []).map(Number)); email = (j.orders || []).filter(o => !cancelled.has(+o.id)); meta = { updated: j.updated, updated_ms: j.updated_ms, live_error: j.live_error };
  }
  /* Orders: store snapshot before the first email day, emails from then on. */
  function orders() {
    const first = email.length ? email.map(o => o.time).sort()[0].slice(0, 10) : '9999';
    const a = snapshot.filter(o => o.time.slice(0, 10) < first && !cancelled.has(+o.id)).map(o => ({ items: [], city: null, ...o }));
    return a.concat(email.map(o => ({ ref: refById[o.id] || null, ...o, src: 'email' }))).sort((x, y) => x.time.localeCompare(y.time));
  }
  /* Periods shared by every page. A key is a preset id or a custom range 'c:YYYY-MM-DD:YYYY-MM-DD'. */
  const PER = { today: ['Danas', 1], yest: ['Juče', 1], d7: ['7 dana', 7], d14: ['14 dana', 14], d30: ['Mesec (30 dana)', 30], d90: ['Kvartal (90 dana)', 90], d182: ['6 meseci', 182], d365: ['Godina (365 dana)', 365] };
  const CUSTOM_RE = /^c:(\d{4}-\d{2}-\d{2}):(\d{4}-\d{2}-\d{2})$/;
  const isPeriod = k => !!k && (k in PER || CUSTOM_RE.test(k));
  const customKey = (a, b) => 'c:' + a + ':' + b;
  /* -> {key,label,start,end,len,custom}; T = today's day number. A custom end never passes today. */
  function resolvePeriod(key, T) {
    const m = CUSTOM_RE.exec(key || '');
    if (m) { let s = dn(m[1]), e = dn(m[2]); if (e < s) [s, e] = [e, s]; e = Math.min(e, T); if (s > e) s = e; return { key, label: 'Prilagođeno', start: s, end: e, len: e - s + 1, custom: true } }
    const p = key in PER ? key : 'today', [label, len] = PER[p], end = p === 'yest' ? T - 1 : T;
    return { key: p, label, start: end - len + 1, end, len, custom: false };
  }
  /* Earliest recorded order across every source – the lower bound of the custom picker; grows with the data. */
  const firstDate = () => { const a = [...snapshot.map(o => o.time.slice(0, 10)), ...email.map(o => o.time.slice(0, 10)), ...wooOrders.map(o => o.d)].filter(Boolean); return a.length ? a.reduce((m, x) => x < m ? x : m) : today() };
  return { TZ, VAT, esc, nf0, nf1, nf2, pct, short, dn, ds, dd, ddy, MON, WD, nowB, today, category, family, isCard, CATS, source, wooOrders: () => wooOrders.map(o => cancelled.has(+o.id) && o.status !== 'Otkazano' ? { ...o, status: 'Otkazano' } : o), cancelled: () => cancelled,
    loadStatic, loadLive, orders, woo: () => woo, meta: () => meta, emailStart: () => email.length ? email.map(o => o.time).sort()[0].slice(0, 10) : null,
    PER, isPeriod, customKey, resolvePeriod, firstDate };
})();
