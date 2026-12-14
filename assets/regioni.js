{
const K = window.KJ, R = window.KJREG;
const { esc, nf0, nf1, pct, dn, ds, ddy } = K;
const $ = id => document.getElementById(id);
const ls = k => { try { return localStorage.getItem(k) } catch (e) { return null } };
let period = decodeURIComponent(location.hash.slice(1)).split('|')[0]; if (!K.isPeriod(period)) period = K.isPeriod(ls('kjPeriod')) ? ls('kjPeriod') : 'd30';
let ALL = [];
const sum = a => a.reduce((s, o) => s + o.total, 0);
const day = o => dn(o.time.slice(0, 10));
const green = t => `rgb(${Math.round(196 - 170 * t)},${Math.round(240 - 150 * t)},${Math.round(200 - 150 * t)})`;
const tipEl = $('tip');
document.addEventListener('mousemove', e => { const t = e.target.closest('[data-tip]'); if (t) { tipEl.innerHTML = t.dataset.tip; tipEl.style.display = 'block'; tipEl.style.left = Math.min(e.clientX + 12, innerWidth - tipEl.offsetWidth - 8) + 'px'; tipEl.style.top = (e.clientY - 44) + 'px' } else tipEl.style.display = 'none' });
const dlt = (a, b) => { if (!b) return '<span class="small">nema podataka za poređenje</span>'; const d = a - b, p = d / b * 100; return `<span class="d ${d >= 0 ? 'u' : 'n'}">${d >= 0 ? '▲' : '▼'} ${nf1.format(Math.abs(p))}% (${d >= 0 ? '+' : '−'}${nf0.format(Math.abs(d))})</span>` };
const cityN = c => { c = String(c || '').replace(/\(.*?\)|\d{5}|gradska opština|opština|opstina|grad\s/gi, ' ').replace(/[\/-].*$/, '').replace(/\s+/g, ' ').trim().toLowerCase(); c = c.replace(/(^|\s)\S/g, m => m.toUpperCase()); return /^(beograd|belgrade|београд|beo|palilula|vo[zž]dovac|[čc]ukarica|vra[čc]ar|zvezdara|rakovica|savski venac|stari grad|novi beograd|zemun|zemun polje|senjak|banovo brdo|karaburma|bor[čc]a|altina|batajnica|kalu[đd]erica|ugrinovci|ovča|ov[čc]a|krnja[čc]a|ledine|bežanijska kosa|be[zž]anijska kosa|dedinje|mirijevo|konjarnik|ko[šs]utnjak|vi[šs]njica)$/i.test(c) ? 'Beograd' : c || '?' };
const fold = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'dj').toLowerCase().trim();
let TOWN = null;
function smap(D, byD, mx, tn, tv, green) {
  const M = window.KJMAP; if (!M) return;
  if (!TOWN) { TOWN = {}; Object.entries(M.towns).forEach(([n, v]) => TOWN[fold(n)] = [n, ...v]) }
  const cities = {};
  D.forEach(o => {
    const id = R.district(o.zip, o.city); if (!id) return;
    let t = TOWN[fold(cityN(o.city))];
    if (!t || t[3] !== id) { const seat = R.byId[id].seat; t = TOWN[fold(seat)] || Object.values(TOWN).find(x => x[3] === id); if (!t) return; t = [cityN(o.city) && TOWN[fold(cityN(o.city))] ? t[0] : t[0], t[1], t[2], id, true] }
    const k = t[0]; const c = cities[k] = cities[k] || { n: 0, v: 0, x: t[1], y: t[2], id, other: {} };
    c.n++; c.v += o.total; if (t[4]) { const nm = cityN(o.city); c.other[nm] = (c.other[nm] || 0) + 1 }
  });
  const cl = Object.entries(cities).sort((a, b) => b[1].n - a[1].n), cmx = cl.length ? cl[0][1].n : 1;
  let h = '';
  Object.entries(M.dist).forEach(([id, d]) => {
    const x = byD[id], t = x ? Math.sqrt(x.n / mx) : 0, nm = R.byId[id].name;
    h += `<path class="dst" d="${d}" fill="${x ? green(t) : '#16264a'}" data-tip="<b>${esc(nm)}</b><br>${x ? x.n + ' porudž. (' + pct(x.n, tn) + ') · ' + nf0.format(x.v) + ' RSD (' + pct(x.v, tv) + ')' : 'bez porudžbina'}"/>`;
  });
  h += `<path class="out" d="${M.outline}"/>`;
  cl.slice().reverse().forEach(([k, c]) => {
    const r = 3 + 15 * Math.sqrt(c.n / cmx), ot = Object.entries(c.other);
    h += `<circle class="city" cx="${c.x}" cy="${c.y}" r="${r.toFixed(1)}" data-tip="<b>${esc(k)}</b>${ot.length ? ' i okolina' : ''} · ${esc(R.byId[c.id].name)}<br>${c.n} porudž. (${pct(c.n, tn)}) · ${nf0.format(c.v)} RSD (${pct(c.v, tv)})${ot.length ? '<br>' + ot.sort((a, b) => b[1] - a[1]).slice(0, 5).map(([a, n]) => esc(a) + ' ' + n).join(', ') : ''}"/>`;
  });
  cl.slice(0, 8).forEach(([k, c]) => { const r = 3 + 15 * Math.sqrt(c.n / cmx); h += `<text x="${(c.x + r + 3).toFixed(1)}" y="${(c.y + 4).toFixed(1)}">${esc(k)} ${c.n}</text>` });
  const el = $('smap'); el.setAttribute('viewBox', `0 0 ${M.W} ${M.H}`); el.innerHTML = h;
}

function agg(O) {
  const D = O.filter(o => o.zip || o.city), byD = {}, byC = {}; let un = 0;
  D.forEach(o => { const id = R.district(o.zip, o.city); if (!id) { un++; return } const x = byD[id] = byD[id] || { n: 0, v: 0 }; x.n++; x.v += o.total; const cn = cityN(o.city) + '|' + id; const c = byC[cn] = byC[cn] || { n: 0, v: 0, id }; c.n++; c.v += o.total });
  return { D, byD, byC, un };
}
function render() {
  const T = dn(K.today()), PA = K.resolvePeriod(period, T), { label, len, start, end } = PA;
  const inR = (o, a, b) => { const d = day(o); return d >= a && d <= b };
  const O = ALL.filter(o => inR(o, start, end)), P = ALL.filter(o => inR(o, start - len, start - 1));
  document.querySelectorAll('#seg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === (PA.custom ? 'custom' : PA.key)));
  const first = K.firstDate(); ['cf', 'ct'].forEach(i => { $(i).min = first; $(i).max = K.today() }); $('clim').textContent = 'dostupno ' + ddy(dn(first)) + ' – ' + ddy(T);
  $('crow').hidden = !PA.custom; if (PA.custom) { $('cf').value = ds(PA.start); $('ct').value = ds(PA.end) }
  $('h1').textContent = 'Regionalni pregled · ' + label.split(' (')[0];
  $('range').textContent = (len === 1 ? ddy(end) : ddy(start) + ' – ' + ddy(end)) + ' · vs prethodnih ' + (len === 1 ? 'dan' : len + ' dana');
  const A = agg(O), B = agg(P), tn = A.D.length - A.un, tv = sum(A.D), mx = Math.max(1, ...Object.values(A.byD).map(x => x.n));
  const dl = Object.entries(A.byD).sort((a, b) => b[1].n - a[1].n || b[1].v - a[1].v), cl = Object.entries(A.byC).sort((a, b) => b[1].n - a[1].n || b[1].v - a[1].v);
  const pD = B.D.length - B.un, active = dl.length, pActive = Object.keys(B.byD).length;
  const top = dl[0], topC = cl[0], bgN = (A.byD.bg || {}).n || 0;
  $('k1').textContent = nf0.format(tn); $('k1P').innerHTML = `${pct(tn, O.length)} porudž. sa mestom · ${dlt(tn, pD)}`;
  $('k2').textContent = active + ' / 25'; $('k2P').innerHTML = `okruga sa kupovinom (${pct(active, 25)}) · ${dlt(active, pActive)}`;
  $('k3').textContent = top ? R.byId[top[0]].name : '–'; $('k3P').innerHTML = top ? `${top[1].n} porudž. (<b>${pct(top[1].n, tn)}</b>) · ${nf0.format(top[1].v)} RSD (<b>${pct(top[1].v, tv)}</b>)` : 'nema porudžbina';
  $('k4').textContent = topC ? topC[0].split('|')[0] : '–'; $('k4P').innerHTML = topC ? `${topC[1].n} porudž. (<b>${pct(topC[1].n, tn)}</b>) · ${nf0.format(topC[1].v)} RSD` : 'nema porudžbina';
  $('k5').textContent = nf0.format(tn - bgN); $('k5P').innerHTML = `porudž. van Beograda (<b>${pct(tn - bgN, tn)}</b>) · ${nf0.format(tv - ((A.byD.bg || {}).v || 0))} RSD (<b>${pct(tv - ((A.byD.bg || {}).v || 0), tv)}</b>)`;
  smap(A.D, A.byD, mx, tn, tv, green);
  $('mapL').innerHTML = `manje <span class="grad" style="background:linear-gradient(90deg,${green(.15)},${green(1)})"></span> više · krug = grad`;
  if ($('tiles')) {
    $('tiles').innerHTML = R.D.map(([id, name, seat, c, r]) => {
      const x = A.byD[id], t = x ? Math.sqrt(x.n / mx) : 0, bg = x ? green(t) : '#14254a', ink = x && t < .45 ? '#0b2a17' : x ? '#eafff1' : '';
      return `<div class="tile${x ? '' : ' z'}" style="left:${(c * 14.5 + 13).toFixed(1)}%;top:${(r * 11.2 + 1).toFixed(1)}%;background:${bg};${ink ? 'color:' + ink : ''}" data-tip="<b>${esc(name)}</b> (${esc(seat)})<br>${x ? x.n + ' porudž. (' + pct(x.n, tn) + ') · ' + nf0.format(x.v) + ' RSD (' + pct(x.v, tv) + ')' : 'bez porudžbina'}"><b>${x ? x.n : ''}</b>${esc(seat)}</div>`;
    }).join('');
    $('tilesL').innerHTML = `manje <span class="grad" style="background:linear-gradient(90deg,${green(.15)},${green(1)})"></span> više`;
  }
  $('regCov').textContent = `${tn} porudž.${A.un ? ' · ' + A.un + ' bez prepoznatog okruga' : ''}`;
  $('reg').innerHTML = dl.length ? dl.map(([id, x], i) => { const p = B.byD[id]; return `<tr><td>${i + 1}. ${esc(R.byId[id].name)}</td><td class="r">${x.n}</td><td class="r"><b>${pct(x.n, tn)}</b></td><td class="r">${nf0.format(x.v)}</td><td class="r"><b>${pct(x.v, tv)}</b></td><td class="r">${dlt(x.n, p ? p.n : 0).replace(/nema podataka za poređenje/, 'novo')}</td></tr>` }).join('') : '<tr><td colspan="6" class="small">Nema porudžbina u ovom periodu.</td></tr>';
  $('cityT').innerHTML = cl.length ? cl.slice(0, 25).map(([k, x], i) => `<tr><td>${i + 1}. ${esc(k.split('|')[0])} <span class="small">· ${esc(R.byId[x.id].name)}</span></td><td class="r">${x.n}</td><td class="r"><b>${pct(x.n, tn)}</b></td><td class="r">${nf0.format(x.v)}</td><td class="r"><b>${pct(x.v, tv)}</b></td></tr>`).join('') : '<tr><td colspan="5" class="small">Nema porudžbina u ovom periodu.</td></tr>';
  $('cityN').textContent = cl.length + ' mesta' + (cl.length > 25 ? ' · prikazano 25' : '');
  const m = K.meta(); $('src').innerHTML = (m.live_error ? '<span class="stale">⚠ Mejl trenutno nije dostupan – prikazana je arhiva.</span> ' : '') + `Mesto isporuke iz Woo liste i mejlova · osvežava se na 5 min · granice okruga su približne`;
}
const go = () => { try { localStorage.setItem('kjPeriod', period) } catch (er) { } history.replaceState(null, '', '#' + period); render() };
$('seg').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.p === 'custom') { $('crow').hidden = false; document.querySelectorAll('#seg button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('cf').focus(); return }
  period = b.dataset.p; go();
});
$('cgo').addEventListener('click', () => { const a = $('cf').value, b = $('ct').value; if (!a || !b) return; period = K.customKey(a <= b ? a : b, a <= b ? b : a); go() });
setInterval(() => { const p = K.nowB(); $('clock').textContent = p.hour + ':' + p.minute + ':' + p.second }, 1000);
async function refresh() { try { await K.loadLive() } catch (e) { console.error(e) } ALL = K.orders(); render() }
K.loadStatic().then(refresh); setInterval(refresh, 5 * 60 * 1000);
}
