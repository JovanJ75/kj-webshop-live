{
const K = window.KJ, R = window.KJREG;
const { esc, nf0, nf2, nf1, pct, short, dn, ds, dd, ddy, MON, WD } = K;
const $ = id => document.getElementById(id);
const PER = K.PER, HAS_CMP = !!$('cmpT');   // compare mode exists only on the Dashboard
const ls = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v) } catch (e) { return null } };
/* URL hash: #A or #A|B — A/B are preset ids or custom ranges, so a view can be bookmarked or sent to someone. */
const [hA, hB] = decodeURIComponent(location.hash.slice(1)).split('|');
let period = K.isPeriod(hA) ? hA : (K.isPeriod(ls('kjPeriod')) ? ls('kjPeriod') : 'today');
let cmpKey = HAS_CMP && K.isPeriod(hB) ? hB : (HAS_CMP && K.isPeriod(ls('kjCmp')) ? ls('kjCmp') : '');
let cmpOn = HAS_CMP && !!cmpKey && (K.isPeriod(hB) || ls('kjCmpOn') === '1');
const rangeS = X => X.len === 1 ? ddy(X.end) : ddy(X.start) + ' – ' + ddy(X.end);
const setHash = () => history.replaceState(null, '', '#' + period + (cmpOn && cmpKey ? '|' + cmpKey : ''));
const persist = () => { ls('kjPeriod', period); if (HAS_CMP) { ls('kjCmp', cmpKey); ls('kjCmpOn', cmpOn ? '1' : '0') } setHash() };
let pieMode = 'v', catFilter = '', ALL = [], first = true;
const seen = new Set(), open = new Set(), openFam = new Set();
const sum = a => a.reduce((s, o) => s + o.total, 0);
const tipEl = $('tip');
document.addEventListener('mousemove', e => { const t = e.target.closest('[data-tip]'); if (t) { tipEl.innerHTML = t.dataset.tip; tipEl.style.display = 'block'; tipEl.style.left = Math.min(e.clientX + 12, innerWidth - tipEl.offsetWidth - 8) + 'px'; tipEl.style.top = (e.clientY - 44) + 'px' } else tipEl.style.display = 'none' });
const dlt = (a, b, money) => { if (!b) return '<span>nema podataka za poređenje</span>'; const d = a - b, p = d / b * 100; return `<span class="d ${d >= 0 ? 'u' : 'n'}">${d >= 0 ? '▲' : '▼'} ${nf1.format(Math.abs(p))}% (${d >= 0 ? '+' : '−'}${money ? nf0.format(Math.abs(d)) + ' RSD' : nf0.format(Math.abs(d))})</span>` };
const day = o => dn(o.time.slice(0, 10));
const dateL = o => { const n = day(o); return WD[new Date(n * 864e5).getUTCDay()].slice(0, 3) + ' ' + ddy(n) };
const payL = p => K.isCard(p) ? 'Kartica' : /račun|uplat/i.test(p || '') ? 'Račun' : (p || '?');

function render() {
  const p = K.nowB(), nowH = +p.hour + +p.minute / 60, T = dn(K.today());
  const A = K.resolvePeriod(period, T), { label, len, start, end } = A;
  const inR = (o, a, b) => { const d = day(o); return d >= a && d <= b };
  const O = ALL.filter(o => inR(o, start, end));
  let B, prevAll, P, cmp;
  if (cmpOn && cmpKey) {   // compare mode: B is whatever period the user picked (any preset or custom, earlier or later)
    B = K.resolvePeriod(cmpKey, T); prevAll = P = ALL.filter(o => inR(o, B.start, B.end)); cmp = 'vs period B';
  } else {                  // default: the previous period of the same length
    B = { start: start - len, end: start - 1, len, label: 'prethodni period', custom: false };
    prevAll = P = ALL.filter(o => inR(o, B.start, B.end)); cmp = 'vs prethodni period';
    if (period === 'today') { P = prevAll.filter(o => +o.time.slice(11, 13) + +o.time.slice(14, 16) / 60 <= nowH); cmp = 'vs juče do ' + p.hour + ':' + p.minute }
    if (period === 'yest') cmp = 'vs prekjuče';
  }
  const CMP = !!(cmpOn && cmpKey);
  document.querySelectorAll('#seg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === (A.custom ? 'custom' : A.key)));
  controls(A, B, T);
  $('h1').textContent = (window.KJPAGE || 'Webshop uživo') + ' · ' + (CMP ? 'poređenje' : label.split(' (')[0]);
  $('range').textContent = (CMP ? 'A: ' : '') + rangeS(A) + (CMP ? '   ⇄   B: ' + rangeS(B) : '') + ' · Europe/Belgrade';
  const N = O.length, V = sum(O), pN = P.length, pV = sum(P);
  const shipKnown = O.filter(o => o.shipping != null), S = shipKnown.reduce((s, o) => s + o.shipping, 0), VS = sum(shipKnown);
  if ($('kV')) {
  // compare mode: B's total and, where it makes sense, the per-day average of both (periods may differ in length)
  const vsA = (a, b, money, daily) => !CMP ? '' : `<div class="vs">B: <b>${nf0.format(b)}${money ? ' RSD' : ''}</b>${daily ? ` · dnevno A <b>${nf0.format(a / len)}</b> vs B <i>${nf0.format(b / B.len)}</i>${money ? ' RSD' : ''}` : ''}${len !== B.len ? ` · ${len} vs ${B.len} dana` : ''}</div>`;
  $('kV').innerHTML = nf2.format(V) + '<small>RSD</small>'; $('dV').innerHTML = dlt(V, pV, true) + ' ' + cmp + vsA(V, pV, true, true);
  $('kN').textContent = nf0.format(N); $('dN').innerHTML = dlt(N, pN) + ' ' + cmp + vsA(N, pN, false, true);
  $('kA').innerHTML = nf0.format(N ? V / N : 0) + '<small>RSD</small>'; $('dA').innerHTML = dlt(N ? V / N : 0, pN ? pV / pN : 0, true) + ' ' + cmp + vsA(N ? V / N : 0, pN ? pV / pN : 0, true, false);
  // net & shipping: shipping is known for email orders; snapshot orders count with VAT only
  const net = (V - S) / (1 + K.VAT);
  const pShip = P.filter(o => o.shipping != null), pSh = pShip.reduce((s, o) => s + o.shipping, 0), pNet = (pV - pSh) / (1 + K.VAT);
  const vsB = b => CMP ? `<div class="vs">B: <b>${nf0.format(b)} RSD</b></div>` : '';
  $('kNet').textContent = nf0.format(net); $('kNetP').innerHTML = `<b>${pct(net, V)}</b> vrednosti · PDV ${nf0.format(V - S - net)} RSD` + vsB(pNet);
  $('kShip').textContent = shipKnown.length ? nf0.format(S) : '–'; $('kShipP').innerHTML = (shipKnown.length ? `<b>${pct(S, VS)}</b> vrednosti · ${shipKnown.length < N ? 'za ' + shipKnown.length + ' od ' + N + ' porudž. (iz mejlova)' : 'sve porudžbine'}` : 'poznata samo za porudžbine iz mejlova') + vsB(pSh);
  const C = O.filter(o => K.isCard(o.pay)), BNK = O.filter(o => !K.isCard(o.pay)), H = O.filter(o => o.status === 'on-hold');
  const cV = sum(C), bV = sum(BNK), hV = sum(H);
  const pcV = sum(P.filter(o => K.isCard(o.pay))), pbV = sum(P.filter(o => !K.isCard(o.pay))), phV = sum(P.filter(o => o.status === 'on-hold'));
  $('kCard').textContent = nf0.format(cV); $('kCardP').innerHTML = `<b>${pct(cV, V)}</b> vrednosti · ${C.length} porudž. (<b>${pct(C.length, N)}</b>)` + vsB(pcV);
  $('kBank').textContent = nf0.format(bV); $('kBankP').innerHTML = `<b>${pct(bV, V)}</b> vrednosti · ${BNK.length} porudž. (<b>${pct(BNK.length, N)}</b>)` + vsB(pbV);
  $('kHold').textContent = nf0.format(hV); $('kHoldP').innerHTML = `<b>${pct(hV, V)}</b> vrednosti · ${H.length} porudž. (<b>${pct(H.length, N)}</b>)` + vsB(phV);
  $('ratio').innerHTML = V ? `<div class="c" style="width:${cV / V * 100}%">Kartica ${pct(cV, V)}</div><div class="b" style="width:${bV / V * 100}%">Račun ${pct(bV, V)}</div>` : '<div class="small">Nema porudžbina u periodu</div>';
  }
  chart(O, prevAll, len, start, end, nowH, period === 'today', B.start, B.len, CMP ? B : null);
  analytics(O, V, len, start, end);
  products(O, V);
  woo(start, end, V, N);
  regions(O);
  sources(O);
  statuses(start, end);
  feed(O, len);
  footer();
}

/* Keeps the period controls in step with the state: custom rows, date bounds (first recorded order → today, grows with the data), compare row. */
function controls(A, B, T) {
  const first = K.firstDate(), today = K.today();
  ['cf', 'ct', 'bf', 'bt'].forEach(i => { if ($(i)) { $(i).min = first; $(i).max = today } });
  if ($('clim')) $('clim').textContent = 'dostupno ' + ddy(dn(first)) + ' – ' + ddy(T);
  if ($('crow')) { $('crow').hidden = !A.custom; if (A.custom) { $('cf').value = ds(A.start); $('ct').value = ds(A.end) } }
  if (!HAS_CMP) return;
  const on = cmpOn && !!cmpKey; $('cmpT').setAttribute('aria-pressed', on); $('brow').hidden = !on;
  if (!on) return;
  const isPrev = B.custom && B.start === A.start - A.len && B.end === A.start - 1;
  const sel = isPrev ? 'prev' : B.custom ? 'custom' : B.key;
  document.querySelectorAll('#segB button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === sel));
  $('browc').hidden = !(B.custom && !isPrev); if (B.custom) { $('bf').value = ds(B.start); $('bt').value = ds(B.end) }
}

function analytics(O, V, len, start, end) {
  if (!$('aAvg')) return;
  const N = O.length, set = (id, v, s) => { $(id).textContent = v; $(id + 'P').innerHTML = s };
  if (!N) { ['aAvg', 'aDay', 'aMax', 'aMin', 'aBest', 'aWorst'].forEach(i => set(i, '–', 'nema porudžbina')); return }
  const days = {}; O.forEach(o => { const k = o.time.slice(0, 10); days[k] = (days[k] || 0) + o.total });
  const dE = Object.entries(days).sort((a, b) => b[1] - a[1]);
  const mx = O.reduce((a, o) => o.total > a.total ? o : a), mn = O.reduce((a, o) => o.total < a.total ? o : a);
  const active = dE.length;
  set('aAvg', nf0.format(V / N) + ' RSD', `${N} porudž. · medijana ${nf0.format(median(O.map(o => o.total)))} RSD`);
  set('aDay', nf0.format(V / len) + ' RSD', `${len} dana · prodaja u ${active} dana (<b>${pct(active, len)}</b>)`);
  set('aMax', nf0.format(mx.total) + ' RSD', `${dateL(mx)} ${mx.time.slice(11, 16)} · <b>${pct(mx.total, V)}</b> perioda · ${payL(mx.pay)}`);
  set('aMin', nf0.format(mn.total) + ' RSD', `${dateL(mn)} ${mn.time.slice(11, 16)} · <b>${pct(mn.total, V)}</b> perioda · ${payL(mn.pay)}`);
  const b = dE[0], w = dE[dE.length - 1];
  set('aBest', nf0.format(b[1]) + ' RSD', `${dateL({ time: b[0] })} · <b>${pct(b[1], V)}</b> perioda`);
  set('aWorst', nf0.format(w[1]) + ' RSD', `${dateL({ time: w[0] })} · <b>${pct(w[1], V)}</b> perioda`);
}
function median(a) { a = [...a].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2 }

/* Period B (compare mode or the previous period) is drawn as the ghost, aligned to A by relative day: day 1 of B under day 1 of A. */
function chart(O, prev, len, start, end, nowH, isToday, pStart, pLen, Bp) {
  if (!$('ch')) return;
  const Bk = [], G = []; let showLbl, nowX = null;
  const gl = Bp ? 'B: ' + (Bp.len === 1 ? ddy(Bp.end) : dd(Bp.start) + ' – ' + ddy(Bp.end)) : null;
  if (len === 1) {
    $('chT').textContent = 'Tok dana · vrednost po satu'; $('ghL').textContent = gl ? (pLen === 1 ? gl : gl + ' · prosek po satu') : (isToday ? 'juče' : 'prekjuče');
    const H0 = 7, H1 = 24; for (let h = H0; h < H1; h++) { Bk.push({ l: String(h).padStart(2, '0') + 'h', v: 0, n: 0 }); G.push(0) }
    O.forEach(o => { const i = Math.max(0, +o.time.slice(11, 13) - H0); Bk[i].v += o.total; Bk[i].n++ });
    prev.forEach(o => { const i = Math.max(0, +o.time.slice(11, 13) - H0); G[i] += o.total / (pLen > 1 ? pLen : 1) });
    showLbl = i => i % 2 === 0; if (isToday && nowH >= H0) nowX = ((Math.min(nowH, H1) - H0) / (H1 - H0) * 100).toFixed(2);
  } else {
    const step = len <= 62 ? 1 : len <= 200 ? 7 : 0;
    $('chT').textContent = 'Vrednost ' + (step === 1 ? 'po danima' : step === 7 ? 'po nedeljama' : 'po mesecima') + (Bp && pLen !== len ? ' · B poravnat od 1. dana' : ''); $('ghL').textContent = gl || 'prethodni period';
    let nb, idx;
    if (!step) {
      const mk = d => { const x = ds(d); return (+x.slice(0, 4)) * 12 + (+x.slice(5, 7)) - 1 }, m0 = mk(start); nb = mk(end) - m0 + 1;
      for (let i = 0; i < nb; i++) { const y = Math.floor((m0 + i) / 12), m = (m0 + i) % 12; Bk.push({ l: MON[m] + ' ' + String(y).slice(2), v: 0, n: 0 }); G.push(0) }
      idx = d => Math.max(0, Math.min(nb - 1, mk(d) - m0));
    } else {
      nb = Math.ceil(len / step);
      for (let i = 0; i < nb; i++) { const a = start + i * step, b = Math.min(end, a + step - 1); Bk.push({ l: dd(a), r: step > 1 ? dd(a) + ' – ' + dd(b) : ddy(a), v: 0, n: 0 }); G.push(0) }
      idx = d => Math.min(nb - 1, Math.floor((d - start) / step));
    }
    O.forEach(o => { const i = idx(day(o)); Bk[i].v += o.total; Bk[i].n++ });
    prev.forEach(o => { const r = day(o) - pStart; if (r < 0 || r >= len) return; const i = idx(start + r); if (i >= 0) G[i] += o.total });
    const every = Math.ceil(nb / 14); showLbl = i => i % every === 0;
  }
  const el = $('ch'), n = Bk.length, tot = Bk.reduce((s, b) => s + b.v, 0), mx = Math.max(1, ...Bk.map(b => b.v), ...G), w = Math.max(4, Math.min(36, (el.clientWidth || 1200) / n * .55));
  let h = '<div class="axis"></div>';
  Bk.forEach((b, i) => {
    const c = ((i + .5) / n * 100).toFixed(2) + '%';
    if (G[i]) h += `<div class="ghost" style="left:calc(${c} - ${w * .25}px);width:${w}px;height:${G[i] / mx * 160}px" data-tip="Prethodni period: ${nf0.format(G[i])} RSD"></div>`;
    if (b.v) h += `<div class="bar" style="left:calc(${c} - ${w / 2}px);width:${w}px;height:${Math.max(2, b.v / mx * 160)}px" data-tip="<b>${esc(b.r || b.l)}</b><br>${nf2.format(b.v)} RSD (${pct(b.v, tot)}) · ${b.n} porudž.${G[i] ? '<br>prethodni: ' + nf0.format(G[i]) + ' RSD (' + (b.v >= G[i] ? '+' : '') + nf1.format((b.v - G[i]) / G[i] * 100) + '%)' : ''}">${n <= 31 ? '<b>' + short(b.v) + '</b>' : ''}</div>`;
    if (showLbl(i)) h += `<div class="lb" style="left:${c}">${esc(b.l)}</div>`;
  });
  if (nowX !== null) h += `<div class="now" style="left:${nowX}%"><span>sada</span></div>`;
  el.innerHTML = h;
}

const PAL = ['#e8b77d', '#6fb1ff', '#4fd18b', '#c792ea', '#ff9e6b', '#5fd4d0', '#f2d06b', '#ff7d9c', '#9fb3ff', '#8bd17c'];
function products(O, V) {
  if (!$('cat')) return;
  const D = O.filter(o => o.src === 'email'), cov = `artikli poznati za ${D.length} od ${O.length} porudž. (${pct(D.length, O.length)}) · iz mejlova`;
  $('catCov').textContent = cov;
  const items = D.flatMap(o => (o.items || []).map(i => ({ ...i, o })));
  const iv = items.reduce((s, i) => s + i.sum, 0), iq = items.reduce((s, i) => s + i.qty, 0);
  // categories
  const cats = {};
  items.forEach(i => { const c = K.category(i.name); const x = cats[c] = cats[c] || { c, v: 0, q: 0, o: new Set() }; x.v += i.sum; x.q += i.qty; x.o.add(i.o.id) });
  const cl = Object.values(cats).sort((a, b) => b.v - a.v);
  $('cat').innerHTML = cl.length ? cl.map(x => `<tr><td>${esc(x.c)}</td><td class="r">${x.o.size} <span class="small">(${pct(x.o.size, D.length)})</span></td><td class="r">${nf0.format(x.q)} <span class="small">(${pct(x.q, iq)})</span></td><td class="r">${nf0.format(x.v)}</td><td class="r"><b>${pct(x.v, iv)}</b></td><td><span class="bar2"><span style="width:${(x.v / cl[0].v * 100).toFixed(1)}%"></span></span></td></tr>`).join('') + `<tr><td class="small">Ukupno artikli (bez dostave)</td><td class="r small">${D.length}</td><td class="r small">${nf0.format(iq)}</td><td class="r small">${nf0.format(iv)}</td><td class="r small">100%</td><td></td></tr>` : '<tr><td colspan="6" class="small">Nema porudžbina sa artiklima u ovom periodu (artikli postoje od 09.12.2026, iz mejlova).</td></tr>';
  const sel = $('catF'), cur = catFilter;
  sel.innerHTML = '<option value="">Sve kategorije</option>' + K.CATS.map(c => c[0]).concat('Ostalo').filter(c => cats[c]).map(c => `<option${c === cur ? ' selected' : ''}>${esc(c)}</option>`).join('');
  // families
  const fam = {};
  items.forEach(i => {
    const f = K.family(i.name), c = K.category(i.name), k = c + '|' + f;
    const x = fam[k] = fam[k] || { f, c, v: 0, q: 0, o: new Set(), days: new Set(), pay: {}, vars: {} };
    x.v += i.sum; x.q += i.qty; x.o.add(i.o.id); x.days.add(i.o.time.slice(0, 10));
    const pl = payL(i.o.pay); x.pay[pl] = (x.pay[pl] || 0) + 1;
    const vv = x.vars[i.name] = x.vars[i.name] || { n: i.name, sku: i.sku, q: 0, v: 0, last: '' }; vv.q += i.qty; vv.v += i.sum; vv.last = i.o.time > vv.last ? i.o.time : vv.last;
  });
  const fl = Object.values(fam);
  // pie
  const key = pieMode === 'v' ? 'v' : 'q', tot = pieMode === 'v' ? iv : iq;
  const top = [...fl].sort((a, b) => b[key] - a[key]).slice(0, 10), rest = tot - top.reduce((s, x) => s + x[key], 0);
  const segs = top.map((x, i) => ({ l: x.f, c: PAL[i], val: x[key], cat: x.c })); if (rest > 0.5) segs.push({ l: 'Ostali artikli', c: '#2a3d68', val: rest, cat: '' });
  let a0 = -Math.PI / 2, svg = '';
  segs.forEach((s, i) => {
    const a1 = a0 + s.val / (tot || 1) * Math.PI * 2, large = a1 - a0 > Math.PI ? 1 : 0, r = 100, ri = 58, cx = 110, cy = 110;
    const P = (a, rr) => (cx + rr * Math.cos(a)).toFixed(2) + ' ' + (cy + rr * Math.sin(a)).toFixed(2);
    const full = segs.length === 1;
    svg += full ? `<circle cx="110" cy="110" r="79" fill="none" stroke="${s.c}" stroke-width="42" data-i="${i}"/>` :
      `<path data-i="${i}" fill="${s.c}" d="M${P(a0, r)} A${r} ${r} 0 ${large} 1 ${P(a1, r)} L${P(a1, ri)} A${ri} ${ri} 0 ${large} 0 ${P(a0, ri)} Z" data-tip="<b>${esc(s.l)}</b><br>${pieMode === 'v' ? nf0.format(s.val) + ' RSD' : nf0.format(s.val) + ' kom'} · ${pct(s.val, tot)}"/>`;
    a0 = a1;
  });
  svg += `<text x="110" y="106" text-anchor="middle" fill="#eef2fb" font-size="17" font-weight="700">${pieMode === 'v' ? short(tot) : nf0.format(tot)}</text><text x="110" y="124" text-anchor="middle" fill="#93a6cc" font-size="11">${pieMode === 'v' ? 'RSD artikli' : 'komada'}</text>`;
  $('pie').innerHTML = segs.length ? svg : '<text x="110" y="115" text-anchor="middle" fill="#93a6cc" font-size="12">Nema artikala</text>';
  $('pieL').innerHTML = segs.map((s, i) => `<div data-i="${i}"><i style="background:${s.c}"></i><span title="${esc(s.l)}">${esc(s.l)}${s.cat ? ' <span class="small">· ' + esc(s.cat) + '</span>' : ''}</span><span class="r">${pieMode === 'v' ? nf0.format(s.val) : nf0.format(s.val) + ' kom'}</span><b class="r">${pct(s.val, tot)}</b></div>`).join('');
  // top 30
  const list = fl.filter(x => !catFilter || x.c === catFilter).sort((a, b) => b.v - a.v).slice(0, 30);
  $('top').innerHTML = list.length ? list.map((x, i) => {
    const dl = [...x.days].sort(), dt = dl.length === 1 ? dateL({ time: dl[0] }) : dd(dn(dl[0])) + ' – ' + ddy(dn(dl[dl.length - 1]));
    const vars = Object.values(x.vars).sort((a, b) => b.v - a.v), k = x.c + '|' + x.f, op = openFam.has(k);
    return `<tr class="fam" data-k="${esc(k)}" tabindex="0"><td>${i + 1}</td><td><b>${esc(x.f)}</b>${vars.length > 1 ? `<span class="vc">${op ? '▾' : '▸'} ${vars.length} varijante</span>` : `<div class="small">${esc(vars[0].n)}</div>`}</td><td>${esc(x.c)}</td><td class="r">${nf0.format(x.q)}</td><td class="r">${nf2.format(x.v)}</td><td class="r"><b>${pct(x.v, iv)}</b></td><td class="r">${x.o.size}</td><td>${dt}</td><td>${Object.entries(x.pay).map(([k2, n]) => esc(k2) + ' ×' + n).join(' · ')}</td></tr>` +
      (op && vars.length > 1 ? vars.map(v => `<tr class="var"><td></td><td>${esc(v.n)} <span class="small">#${esc(v.sku)}</span></td><td></td><td class="r">${nf0.format(v.q)}</td><td class="r">${nf2.format(v.v)}</td><td class="r">${pct(v.v, iv)}</td><td></td><td>${dateL({ time: v.last })}</td><td></td></tr>`).join('') : '');
  }).join('') : '<tr><td colspan="9" class="small">Nema artikala u ovom periodu.</td></tr>';
}

function woo(start, end, V, N) {
  if (!$('woo')) return;
  const rows = K.woo().filter(r => { const d = dn(r.d); return d >= start && d <= end });
  if (!rows.length) { $('wooCov').textContent = 'Woo izveštaj pokriva 01.01.–10.12.2026.'; $('woo').innerHTML = '<div style="grid-column:1/-1" class="small">Izabrani period je van Woo izveštaja.</div>'; return }
  const s = k => rows.reduce((a, r) => a + r[k], 0), wN = s('n'), wT = s('total'), g = s('gross'), ref = s('refunds'), cp = s('coupons');
  const last = rows[rows.length - 1].d, cut = dn(last);
  const c0 = dn(rows[0].d), mine = ALL.filter(o => { const d = day(o); return d >= Math.max(start, c0) && d <= Math.min(end, cut) }), mV = sum(mine), mN = mine.length;
  $('wooCov').textContent = `Zvanični dnevni izveštaj · ${ddy(dn(rows[0].d))} – ${ddy(cut)}`;
  $('woo').innerHTML = `<div><span class="small">Woo ukupno prodaja</span><b>${nf0.format(wT)} RSD</b><span class="small">${wN} porudž. · dashboard ${nf0.format(mV)} (${mN})</span></div>
    <div><span class="small">Razlika dashboard − Woo</span><b class="${Math.abs(mV - wT) / (wT || 1) > .03 ? 'stale' : ''}">${mV - wT >= 0 ? '+' : '−'}${nf0.format(Math.abs(mV - wT))} RSD</b><span class="small">${wT ? nf1.format((mV - wT) / wT * 100) + '%' : '–'} · porudž. ${mN - wN >= 0 ? '+' : ''}${mN - wN}</span></div>
    <div><span class="small">Bruto prodaja (bez dostave)</span><b>${nf0.format(g)} RSD</b><span class="small">${pct(g, wT)} ukupne prodaje</span></div>
    <div><span class="small">Povraćaji</span><b>${ref ? '−' : ''}${nf0.format(ref)} RSD</b><span class="small">${pct(ref, g)} bruto prodaje</span></div>
    <div><span class="small">Kuponi</span><b>${cp ? '−' : ''}${nf0.format(cp)} RSD</b><span class="small">${pct(cp, g)} bruto prodaje</span></div>`;
}

const cityN = c => { c = String(c || '').replace(/\(.*?\)|\d{5}|gradska opština|opština|opstina|grad\s/gi, ' ').replace(/[\/-].*$/, '').replace(/\s+/g, ' ').trim().toLowerCase(); c = c.replace(/(^|\s)\S/g, m => m.toUpperCase()); return /^(beograd|belgrade|београд|beo|palilula|vo[zž]dovac|[čc]ukarica|vra[čc]ar|zvezdara|rakovica|savski venac|stari grad|novi beograd|zemun|zemun polje|senjak|banovo brdo|karaburma|bor[čc]a|altina|batajnica|kalu[đd]erica|ugrinovci|ovča|ov[čc]a|krnja[čc]a|ledine|bežanijska kosa|be[zž]anijska kosa|dedinje|mirijevo|konjarnik|ko[šs]utnjak|vi[šs]njica)$/i.test(c) ? 'Beograd' : c || '?' };
function regions(O) {
  if (!$('map')) return;
  const D = O.filter(o => o.zip || o.city), byD = {}; let un = 0;
  D.forEach(o => { const id = R.district(o.zip, o.city); if (!id) { un++; return } const x = byD[id] = byD[id] || { n: 0, v: 0, cities: {} }; x.n++; x.v += o.total; const cn = cityN(o.city); x.cities[cn] = (x.cities[cn] || 0) + 1 });
  const tn = D.length, tv = sum(D), mx = Math.max(1, ...Object.values(byD).map(x => x.n));
  const green = t => `rgb(${Math.round(196 - 170 * t)},${Math.round(240 - 150 * t)},${Math.round(200 - 150 * t)})`; // light → dark green
  $('map').innerHTML = R.D.map(([id, name, seat, c, r]) => {
    const x = byD[id], t = x ? Math.sqrt(x.n / mx) : 0;
    const bg = x ? green(t) : '#14254a', ink = x && t < .45 ? '#0b2a17' : x ? '#eafff1' : '';
    return `<div class="tile${x ? '' : ' z'}" style="left:${(c * 14.5 + 13).toFixed(1)}%;top:${(r * 11.2 + 1).toFixed(1)}%;background:${bg};${ink ? 'color:' + ink : ''}" data-tip="<b>${esc(name)}</b> (${esc(seat)})<br>${x ? x.n + ' porudž. (' + pct(x.n, tn) + ') · ' + nf0.format(x.v) + ' RSD (' + pct(x.v, tv) + ')<br>' + Object.entries(x.cities).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => esc(k) + ' ' + n).join(', ') : 'bez porudžbina'}"><b>${x ? x.n : ''}</b>${esc(seat)}</div>`;
  }).join('');
  $('mapL').innerHTML = `manje <span class="grad" style="background:linear-gradient(90deg,${green(.15)},${green(1)})"></span> više`;
  const rl = Object.entries(byD).sort((a, b) => b[1].n - a[1].n || b[1].v - a[1].v);
  $('regCov').textContent = `${tn} od ${O.length} porudž. sa mestom (${pct(tn, O.length)})${un ? ' · ' + un + ' bez prepoznatog okruga' : ''}`;
  $('reg').innerHTML = rl.length ? rl.map(([id, x]) => `<tr><td>${esc(R.byId[id].name)} <span class="small">· ${Object.entries(x.cities).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => esc(k) + ' ' + n).join(', ')}${Object.keys(x.cities).length > 4 ? ' …' : ''}</span></td><td class="r">${x.n}</td><td class="r"><b>${pct(x.n, tn)}</b></td><td class="r">${nf0.format(x.v)}</td><td class="r"><b>${pct(x.v, tv)}</b></td></tr>`).join('') : '<tr><td colspan="5" class="small">Nema porudžbina sa adresom u periodu .</td></tr>';
}

const bar2 = (v, m) => `<span class="bar2"><span style="width:${(v / (m || 1) * 100).toFixed(1)}%"></span></span>`;
function sources(O) {
  if (!$('srcT')) return;
  const by = {}; let kn = 0;
  O.forEach(o => { if (!o.ref && o.src === 'email') return; kn++; const k = K.source(o.ref).startsWith('Ostalo') ? 'Ostali sajtovi / preporuke' : K.source(o.ref); const x = by[k] = by[k] || { n: 0, v: 0 }; x.n++; x.v += o.total });
  const tv = Object.values(by).reduce((s, x) => s + x.v, 0), l = Object.entries(by).sort((a, b) => b[1].v - a[1].v), mx = l.length ? l[0][1].v : 1;
  $('srcCov').textContent = `izvor poznat za ${kn} od ${O.length} porudž. (${pct(kn, O.length)}) · iz Woo liste`;
  $('srcT').innerHTML = l.length ? l.map(([k, x]) => `<tr><td>${esc(k)}</td><td class="r">${x.n}</td><td class="r"><b>${pct(x.n, kn)}</b></td><td class="r">${nf0.format(x.v)}</td><td class="r"><b>${pct(x.v, tv)}</b></td><td>${bar2(x.v, mx)}</td></tr>`).join('') : '<tr><td colspan="6" class="small">Nema podataka o izvoru za ovaj period (novije porudžbine dobijaju izvor kad se osveži Woo lista).</td></tr>';
}
const STC = { 'Gotovo': 'up', 'Obrada': 'up', 'U obradi': 'up', 'Dostavlja se': 'up', 'Zadržano': '', 'Otkazano': 'n', 'Neuspešno': 'n', 'Vraćena': 'n' };
function statuses(start, end) {
  if (!$('stT')) return;
  const W = K.wooOrders().filter(o => { const d = dn(o.d); return d >= start && d <= end && o.id !== 62926 });
  if (!W.length) { $('stCov').textContent = 'Woo lista pokriva 01.09.2025.–09.12.2026.'; $('stT').innerHTML = '<tr><td colspan="6" class="small">Nema Woo porudžbina u ovom periodu (lista se ažurira ručnim izvozom).</td></tr>'; return }
  const by = {}; W.forEach(o => { const x = by[o.status] = by[o.status] || { n: 0, v: 0 }; x.n++; x.v += o.total || 0 });
  const tn = W.length, tv = W.reduce((s, o) => s + (o.total || 0), 0), l = Object.entries(by).sort((a, b) => b[1].n - a[1].n), mx = l[0][1].n;
  const lost = W.filter(o => STC[o.status] === 'n'), last = W.reduce((m, o) => o.d > m ? o.d : m, '');
  $('stCov').innerHTML = `sve porudžbine, i neuspele · stopa otkazivanja <b>${pct(lost.length, tn)}</b> (${lost.length}) · Woo lista do ${ddy(dn(last))}`;
  $('stT').innerHTML = l.map(([k, x]) => `<tr><td><span class="d ${STC[k] === 'up' ? 'u' : STC[k] === 'n' ? 'n' : ''}">●</span> ${esc(k)}</td><td class="r">${x.n}</td><td class="r"><b>${pct(x.n, tn)}</b></td><td class="r">${nf0.format(x.v)}</td><td class="r"><b>${pct(x.v, tv)}</b></td><td>${bar2(x.n, mx)}</td></tr>`).join('') + `<tr><td class="small">Ukupno</td><td class="r small">${tn}</td><td class="r small">100%</td><td class="r small">${nf0.format(tv)}</td><td class="r small">100%</td><td></td></tr>`;
}

function feed(O, len) {
  if (!$('feed')) return;
  const s = [...O].sort((a, b) => b.time.localeCompare(a.time));
  $('feedN').textContent = O.length + ' porudž.' + (O.length > 60 ? ' · prikazano 60 najnovijih' : '');
  $('feed').innerHTML = s.length ? s.slice(0, 60).map(o => `<div class="ord${!first && !seen.has(o.id) ? ' new' : ''}${open.has(o.id) ? ' open' : ''}" data-id="${esc(o.id)}" tabindex="0"><div class="top"><span><b>${o.id > 0 ? '#' + esc(o.id) : 'Porudžbina'}</b> <span class="small">${len > 1 ? dd(day(o)) + ' ' : ''}${o.notime ? '' : o.time.slice(11, 16)}${o.city ? ' · ' + esc(o.city) : ''}</span><span class="tag">${esc(payL(o.pay))}</span>${o.status === 'on-hold' ? '<span class="tag">čeka uplatu</span>' : ''}${o.src !== 'email' ? '<span class="tag">bez artikala</span>' : ''}</span><span class="amt">${nf2.format(o.total)}</span></div>
    ${(o.items || []).length ? `<ul>${o.items.map(i => `<li><span>${i.qty}× ${esc(i.name)}</span><span>${nf0.format(i.sum)}</span></li>`).join('')}${o.shipping != null ? `<li><span>Dostava</span><span>${nf0.format(o.shipping)}</span></li>` : ''}</ul>` : ''}
    ${o.note ? `<div class="note">„${esc(o.note)}“</div>` : ''}${o.text ? `<pre>${esc(o.text)}</pre>` : ''}</div>`).join('') : '<div class="small">Nema porudžbina u ovom periodu.</div>';
  ALL.forEach(o => seen.add(o.id)); first = false;
}

function footer() {
  const m = K.meta(), age = m.updated_ms ? (Date.now() - m.updated_ms) / 6e4 : 999;
  const last = ALL[ALL.length - 1];
  $('last').textContent = last ? 'Poslednja porudžbina ' + dd(day(last)) + ' ' + last.time.slice(11, 16) : '';
  $('dot').className = 'dot' + (m.live_error || age > 20 ? ' off' : '');
  $('src').innerHTML = (m.live_error ? `<span class="stale">⚠ Mejl trenutno nije dostupan (${esc(m.live_error)}) – prikazana je arhiva.</span> ` : '') +
    `Mejlovi proveravani u ${m.updated ? m.updated.slice(11, 16) : '–'} (osvežava se na 5 min) · porudžbine pre ${K.emailStart() ? ddy(dn(K.emailStart())) : '–'} su iz Woo liste i snimka (mesto i izvor da, artikli ne)`;
}

const prevKey = () => { const T = dn(K.today()), A = K.resolvePeriod(period, T); return K.customKey(ds(A.start - A.len), ds(A.start - 1)) };
const pickCustom = (fI, tI) => { const a = $(fI).value, b = $(tI).value; if (!a || !b) return null; return K.customKey(a <= b ? a : b, a <= b ? b : a) };
$('seg') && $('seg').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.p === 'custom') { $('crow').hidden = false; document.querySelectorAll('#seg button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('cf').focus(); return }
  period = b.dataset.p; persist(); render();
});
$('cgo') && $('cgo').addEventListener('click', () => { const k = pickCustom('cf', 'ct'); if (!k) return; period = k; persist(); render() });
$('cmpT') && $('cmpT').addEventListener('click', () => { cmpOn = !cmpOn; if (cmpOn && !cmpKey) cmpKey = prevKey(); persist(); render() });
$('segB') && $('segB').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.p === 'custom') { $('browc').hidden = false; document.querySelectorAll('#segB button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('bf').focus(); return }
  cmpKey = b.dataset.p === 'prev' ? prevKey() : b.dataset.p; cmpOn = true; persist(); render();
});
$('bgo') && $('bgo').addEventListener('click', () => { const k = pickCustom('bf', 'bt'); if (!k) return; cmpKey = k; cmpOn = true; persist(); render() });
$('pieMode') && $('pieMode').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; pieMode = b.dataset.m; document.querySelectorAll('#pieMode button').forEach(x => x.setAttribute('aria-pressed', x === b)); render() });
$('catF') && $('catF').addEventListener('change', e => { catFilter = e.target.value; render() });
$('top') && $('top').addEventListener('click', e => { const r = e.target.closest('tr.fam'); if (!r) return; const k = r.dataset.k; openFam.has(k) ? openFam.delete(k) : openFam.add(k); render() });
$('feed') && $('feed').addEventListener('click', e => { const o = e.target.closest('.ord'); if (!o) return; const id = o.dataset.id; o.classList.toggle('open'); o.classList.contains('open') ? open.add(id) : open.delete(id) });
const pieWrap = document.querySelector('.pie');
const hl = i => { if (!pieWrap) return; pieWrap.classList.toggle('hl', i != null); document.querySelectorAll('#pie [data-i],#pieL [data-i]').forEach(x => x.classList.toggle('on', x.dataset.i === i)) };
pieWrap && pieWrap.addEventListener('mouseover', e => { const t = e.target.closest('[data-i]'); hl(t ? t.dataset.i : null) });
pieWrap && pieWrap.addEventListener('mouseleave', () => hl(null));
addEventListener('resize', () => ALL.length && render());
addEventListener('hashchange', () => { const [a, b] = decodeURIComponent(location.hash.slice(1)).split('|'); if (!K.isPeriod(a)) return; period = a; if (HAS_CMP) { cmpOn = K.isPeriod(b); if (cmpOn) cmpKey = b } persist(); render() });
setInterval(() => { const p = K.nowB(); $('clock').textContent = p.hour + ':' + p.minute + ':' + p.second }, 1000);

async function refresh() {
  try { await K.loadLive() } catch (e) { console.error(e) }
  ALL = K.orders(); render();
}
K.loadStatic().then(refresh); setInterval(refresh, 5 * 60 * 1000);
}
