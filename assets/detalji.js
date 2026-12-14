/* Detalji: per-order details from WooCommerce (data/woo_detail.json) and products with stock (data/woo_products.json).
   Everything here is synced nightly by scripts/woo_sync.py; orders are the Woo orders themselves, not the e-mail feed. */
{
const K = window.KJ;
const { esc, nf0, nf1, pct, dn, ds, ddy } = K;
const $ = id => document.getElementById(id);
const ls = k => { try { return localStorage.getItem(k) } catch (e) { return null } };
let period = decodeURIComponent(location.hash.slice(1)).split('|')[0]; if (!K.isPeriod(period)) period = K.isPeriod(ls('kjPeriod')) ? ls('kjPeriod') : 'd30';
let D = [], PR = [], byPid = {}, firstBuy = {}, srcInfo = '';
const SALE = new Set(['Gotovo', 'Obrada', 'U obradi', 'Dostavlja se', 'Zadržano']);   // orders that count as sales
const bar2 = (v, m) => `<span class="bar2"><span style="width:${(v / (m || 1) * 100).toFixed(1)}%"></span></span>`;
const rsd = v => nf0.format(v) + ' RSD';
const day = o => dn(o.d);
const STC = { 'Gotovo': 'u', 'Obrada': 'u', 'U obradi': 'u', 'Dostavlja se': 'u', 'Otkazano': 'n', 'Neuspešno': 'n', 'Vraćena': 'n' };
const stTag = s => `<span class="d ${STC[s] || ''}">${esc(s)}</span>`;
const hours = (a, b) => (new Date(b) - new Date(a)) / 36e5;
const empty = (id, cols, msg) => { $(id).innerHTML = `<tr><td colspan="${cols}" class="small">${msg}</td></tr>` };
let stMode = 'all';

async function load() {
  const get = u => fetch(u, { cache: 'no-store' }).then(r => r.ok ? r.json() : { rows: [] }).catch(() => ({ rows: [] }));
  const [d, p] = await Promise.all([get('/data/woo_detail.json'), get('/data/woo_products.json')]);
  D = (d.rows || []).filter(o => o.id !== 62926); PR = p.rows || []; srcInfo = d.source || '';
  PR.forEach(x => { byPid[x.id] = x });
  // first order date of every customer, across all synced orders (for new vs returning)
  firstBuy = {};
  D.filter(o => o.cust && SALE.has(o.status)).forEach(o => { if (!firstBuy[o.cust] || o.d < firstBuy[o.cust]) firstBuy[o.cust] = o.d });
}

const catOf = it => { const p = byPid[it.pid]; return (p && p.cat && p.cat[0]) || K.category(it.n) };

function render() {
  const T = dn(K.today()), A = K.resolvePeriod(period, T), { label, len, start, end } = A;
  document.querySelectorAll('#seg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === (A.custom ? 'custom' : A.key)));
  const first = K.firstDate(); ['cf', 'ct'].forEach(i => { $(i).min = first; $(i).max = K.today() }); $('clim').textContent = 'dostupno ' + ddy(dn(first)) + ' – ' + ddy(T);
  $('crow').hidden = !A.custom; if (A.custom) { $('cf').value = ds(A.start); $('ct').value = ds(A.end) }
  $('h1').textContent = 'Detalji · ' + label.split(' (')[0];
  $('range').textContent = (len === 1 ? ddy(end) : ddy(start) + ' – ' + ddy(end)) + ' · iz WooCommerce';
  const inP = D.filter(o => { const d = day(o); return d >= start && d <= end });
  const S = inP.filter(o => SALE.has(o.status));
  if (!D.length) { $('last').textContent = 'Nema sinhronizovanih detalja'; ['itT', 'catT', 'cpT', 'rfT', 'cuT', 'cuF', 'stT', 'shT', 'tmT', 'opT'].forEach(id => empty(id, 8, 'Podaci još nisu sinhronizovani (noćni Woo sync).')); return }
  const last = D.reduce((m, o) => o.d > m ? o.d : m, ''); $('last').textContent = 'Woo podaci do ' + ddy(dn(last)); $('dot').className = 'dot on';
  items(S, inP); coupons(S, inP); customers(S); stock(S); shipping(S); timing(S, inP, T);
  $('foot').textContent = `Prodaja = statusi Gotovo, Obrada, U obradi, Dostavlja se, Zadržano (${S.length} od ${inP.length} porudž. u periodu) · ${srcInfo} · kupci se prepoznaju po nalogu ili e-mailu, bez čuvanja ličnih podataka`;
}

function items(S) {
  const by = {}, cat = {}; let q = 0, v = 0;
  S.forEach(o => o.items.forEach(it => {
    const k = it.pid || it.n, x = by[k] = by[k] || { n: it.n, pid: it.pid, q: 0, v: 0, o: new Set() }; x.q += it.q; x.v += it.t; x.o.add(o.id); q += it.q; v += it.t;
    const c = catOf(it), y = cat[c] = cat[c] || { q: 0, v: 0, o: new Set() }; y.q += it.q; y.v += it.t; y.o.add(o.id);
  }));
  $('k1').textContent = nf0.format(q); $('k1P').innerHTML = `<b>${nf0.format(Object.keys(by).length)}</b> različitih artikala · ${rsd(v)}`;
  const l = Object.values(by).sort((a, b) => b.v - a.v);
  $('itCov').textContent = `artikli poznati za ${S.filter(o => o.items.length).length} od ${S.length} prodajnih porudžbina`;
  $('itT').innerHTML = l.length ? l.slice(0, 30).map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.n)}</td><td class="small">${esc(catOf(x))}</td><td class="r">${x.q}</td><td class="r">${nf0.format(x.v)}</td><td class="r"><b>${pct(x.v, v)}</b></td><td class="r">${x.o.size}</td><td>${stockBadge(byPid[x.pid])}</td></tr>`).join('') : '';
  if (!l.length) empty('itT', 8, 'Nema prodatih artikala u periodu.');
  const cl = Object.entries(cat).sort((a, b) => b[1].v - a[1].v), mx = cl.length ? cl[0][1].v : 1;
  $('catT').innerHTML = cl.length ? cl.map(([c, x]) => `<tr><td>${esc(c)}</td><td class="r">${x.o.size}</td><td class="r">${x.q}</td><td class="r">${nf0.format(x.v)}</td><td class="r"><b>${pct(x.v, v)}</b></td><td>${bar2(x.v, mx)}</td></tr>`).join('') : '';
  if (!cl.length) empty('catT', 6, 'Nema podataka.');
}

function stockBadge(p) {
  if (!p) return '<span class="badge">?</span>';
  if (p.st === 'outofstock') return '<span class="badge out">nema</span>';
  if (p.st === 'onbackorder') return '<span class="badge low">po narudžbi</span>';
  if (p.q != null && p.q <= 3) return `<span class="badge low">${p.q} kom</span>`;
  return `<span class="badge ok">${p.q != null ? p.q + ' kom' : 'ima'}</span>`;
}

function coupons(S, inP) {
  const by = {}; let disc = 0, n = 0;
  S.forEach(o => { if (!o.cpn.length) return; n++; disc += o.disc; o.cpn.forEach(c => { const x = by[c] = by[c] || { n: 0, d: 0, v: 0 }; x.n++; x.d += o.disc / o.cpn.length; x.v += o.total }) });
  $('k3').textContent = rsd(disc); $('k3P').innerHTML = `<b>${n}</b> porudž. sa kuponom (<b>${pct(n, S.length)}</b>)`;
  const l = Object.entries(by).sort((a, b) => b[1].v - a[1].v), mx = l.length ? l[0][1].v : 1;
  $('cpCov').textContent = `${l.length} kodova · popust ukupno ${rsd(disc)}`;
  $('cpT').innerHTML = l.length ? l.map(([c, x]) => `<tr><td><b>${esc(c)}</b></td><td class="r">${x.n}</td><td class="r">${nf0.format(x.d)}</td><td class="r">${nf0.format(x.v)}</td><td class="r">${nf0.format(x.v / x.n)}</td><td>${bar2(x.v, mx)}</td></tr>`).join('') : '';
  if (!l.length) empty('cpT', 6, 'Nema kupona u periodu.');
  const R = inP.filter(o => o.ref > 0 || o.status === 'Vraćena').sort((a, b) => b.ref - a.ref), rv = R.reduce((s, o) => s + (o.ref || (o.status === 'Vraćena' ? o.total : 0)), 0);
  $('k2').textContent = rsd(rv); $('k2P').innerHTML = `<b>${R.length}</b> porudž. · <b>${pct(rv, S.reduce((s, o) => s + o.total, 0) || 1)}</b> prodaje`;
  $('rfCov').textContent = `${R.length} porudž. sa povraćajem`;
  $('rfT').innerHTML = R.length ? R.slice(0, 40).map(o => `<tr><td>#${o.id}</td><td>${ddy(day(o))}</td><td>${stTag(o.status)}</td><td class="r">${nf0.format(o.total)}</td><td class="r"><b>${nf0.format(o.ref || o.total)}</b></td></tr>`).join('') : '';
  if (!R.length) empty('rfT', 5, 'Nema povraćaja u periodu.');
}

function customers(S) {
  const K2 = S.filter(o => o.cust);
  // an order is "new" when it is the customer's first ever synced sale; later ones are returning
  const seen = {}; const tag = []; [...K2].sort((a, b) => a.d.localeCompare(b.d) || a.id - b.id).forEach(o => { const isNew = firstBuy[o.cust] === o.d && !seen[o.cust]; seen[o.cust] = true; tag.push([o, isNew]) });
  const N = tag.filter(t => t[1]).map(t => t[0]), R = tag.filter(t => !t[1]).map(t => t[0]);
  const sv = a => a.reduce((s, o) => s + o.total, 0), tv = sv(K2);
  $('k4').textContent = pct(R.length, K2.length || 1); $('k4P').innerHTML = `<b>${R.length}</b> ponovljenih · <b>${N.length}</b> novih kupaca · ${rsd(sv(R))} od ponovljenih`;
  $('cuCov').textContent = `${K2.length} od ${S.length} porudž. sa prepoznatim kupcem · istorija od ${ddy(dn(Object.values(firstBuy).sort()[0] || K.today()))}`;
  const row = (n, a) => `<tr><td>${n}</td><td class="r">${a.length}</td><td class="r"><b>${pct(a.length, K2.length || 1)}</b></td><td class="r">${nf0.format(sv(a))}</td><td class="r"><b>${pct(sv(a), tv || 1)}</b></td><td class="r">${a.length ? nf0.format(sv(a) / a.length) : '–'}</td></tr>`;
  $('cuT').innerHTML = row('Novi kupci (prva porudžbina)', N) + row('Ponovljeni kupci', R);
  // how many times the customers active in the period have bought in total
  const cnt = {}; D.filter(o => o.cust && SALE.has(o.status)).forEach(o => { cnt[o.cust] = (cnt[o.cust] || 0) + 1 });
  const act = [...new Set(K2.map(o => o.cust))], buck = [['1 porudžbina', c => c === 1], ['2 porudžbine', c => c === 2], ['3–4', c => c >= 3 && c <= 4], ['5 i više', c => c >= 5]];
  const rows = buck.map(([n, f]) => { const cs = act.filter(c => f(cnt[c])); const set = new Set(cs); return [n, cs.length, sv(K2.filter(o => set.has(o.cust)))] }), mx = Math.max(1, ...rows.map(r => r[1]));
  $('cuF').innerHTML = rows.map(([n, c, v]) => `<tr><td>${n}</td><td class="r">${c}</td><td class="r"><b>${pct(c, act.length || 1)}</b></td><td class="r">${nf0.format(v)}</td><td>${bar2(c, mx)}</td></tr>`).join('');
}

function stock(S) {
  const sold = {}; S.forEach(o => o.items.forEach(it => { if (it.pid) sold[it.pid] = (sold[it.pid] || 0) + it.q }));
  let l = Object.entries(sold).map(([pid, q]) => ({ p: byPid[pid], q, pid: +pid })).sort((a, b) => b.q - a.q);
  const low = x => !x.p || x.p.st !== 'instock' || (x.p.q != null && x.p.q <= 3);
  const nLow = l.filter(low).length;
  if (stMode === 'low') l = l.filter(low);
  $('stCov').textContent = `${Object.keys(sold).length} prodatih artikala · ${nLow} sa malo ili bez zaliha · stanje iz Woo (${PR.length} proizvoda)`;
  $('stT').innerHTML = l.length ? l.slice(0, 60).map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.p ? x.p.n : 'artikal #' + x.pid)}</td><td class="small">${esc(x.p ? x.p.sku : '')}</td><td class="small">${esc(x.p && x.p.cat[0] || '')}</td><td class="r"><b>${x.q}</b></td><td class="r">${x.p ? nf0.format(x.p.ts) : '–'}</td><td class="r">${x.p && x.p.q != null ? x.p.q : '–'}</td><td>${stockBadge(x.p)}</td></tr>`).join('') : '';
  if (!l.length) empty('stT', 8, stMode === 'low' ? 'Svi prodati artikli su na stanju.' : 'Nema prodatih artikala u periodu.');
}

function shipping(S) {
  const by = {}; S.forEach(o => { const k = /besplat/i.test(o.shipm) ? 'Besplatna dostava' : (o.shipm || 'Nepoznato'); const x = by[k] = by[k] || { n: 0, v: 0, s: 0 }; x.n++; x.v += o.total; x.s += o.ship });
  const l = Object.entries(by).sort((a, b) => b[1].n - a[1].n), mx = l.length ? l[0][1].n : 1;
  $('shCov').textContent = `${S.length} prodajnih porudž.`;
  $('shT').innerHTML = l.length ? l.map(([k, x]) => `<tr><td>${esc(k)}</td><td class="r">${x.n}</td><td class="r"><b>${pct(x.n, S.length)}</b></td><td class="r">${nf0.format(x.v)}</td><td class="r">${nf0.format(x.s / x.n)}</td><td>${bar2(x.n, mx)}</td></tr>`).join('') : '';
  if (!l.length) empty('shT', 6, 'Nema podataka.');
}

function timing(S, inP, T) {
  const done = S.filter(o => o.done && o.created).map(o => hours(o.created, o.done)).filter(h => h >= 0).sort((a, b) => a - b);
  const med = done.length ? done[done.length >> 1] : 0, avg = done.length ? done.reduce((s, h) => s + h, 0) / done.length : 0;
  const fmt = h => h < 48 ? nf1.format(h) + ' h' : nf1.format(h / 24) + ' dana';
  $('k5').textContent = done.length ? fmt(med) : '–'; $('k5P').innerHTML = done.length ? `medijana · prosek <b>${fmt(avg)}</b> · ${done.length} završenih` : 'nema završenih porudžbina';
  const B = [['do 24 h', h => h < 24], ['1–2 dana', h => h >= 24 && h < 48], ['2–4 dana', h => h >= 48 && h < 96], ['4–7 dana', h => h >= 96 && h < 168], ['preko 7 dana', h => h >= 168]];
  const rows = B.map(([n, f]) => [n, done.filter(f).length]), mx = Math.max(1, ...rows.map(r => r[1]));
  $('tmCov').textContent = `od kreiranja do statusa Gotovo · ${done.length} porudž.`;
  $('tmT').innerHTML = rows.map(([n, c]) => `<tr><td>${n}</td><td class="r">${c}</td><td class="r"><b>${pct(c, done.length || 1)}</b></td><td>${bar2(c, mx)}</td></tr>`).join('');
  const OPEN = new Set(['Obrada', 'U obradi', 'Zadržano', 'Dostavlja se']);
  const op = D.filter(o => OPEN.has(o.status) && T - day(o) >= 3).sort((a, b) => a.d.localeCompare(b.d));
  $('opCov').textContent = `${op.length} porudž. (bez obzira na period)`;
  $('opT').innerHTML = op.length ? op.slice(0, 40).map(o => `<tr><td>#${o.id}</td><td>${ddy(day(o))}</td><td>${stTag(o.status)}</td><td class="r"><b>${T - day(o)}</b></td><td class="r">${nf0.format(o.total)}</td></tr>`).join('') : '';
  if (!op.length) empty('opT', 5, 'Nema porudžbina koje stoje otvorene duže od 3 dana.');
}

const go = () => { try { localStorage.setItem('kjPeriod', period) } catch (er) { } history.replaceState(null, '', '#' + period); render() };
$('seg').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.p === 'custom') { $('crow').hidden = false; document.querySelectorAll('#seg button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('cf').focus(); return }
  period = b.dataset.p; go();
});
$('cgo').addEventListener('click', () => { const a = $('cf').value, b = $('ct').value; if (!a || !b) return; period = K.customKey(a <= b ? a : b, a <= b ? b : a); go() });
$('stMode').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; stMode = b.dataset.m; document.querySelectorAll('#stMode button').forEach(x => x.setAttribute('aria-pressed', x === b)); render() });
addEventListener('hashchange', () => { const a = decodeURIComponent(location.hash.slice(1)).split('|')[0]; if (K.isPeriod(a)) { period = a; render() } });
setInterval(() => { const p = K.nowB(); $('clock').textContent = p.hour + ':' + p.minute + ':' + p.second }, 1000);
Promise.all([K.loadStatic(), load()]).then(render);
setInterval(() => load().then(render), 30 * 60 * 1000);
}
