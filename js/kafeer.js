// Café funnel: the shortlist, the map and the founders' shared checks (tables cafes and cafe_checks).
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (n) => n.toLocaleString('sv-SE');
const stars = (r) => '★'.repeat(Math.round(r));
const rating = (c) => Number(c.rating).toFixed(1).replace('.', ',');
const mapsUrl = (c) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.name)}&query_place_id=${encodeURIComponent(c.id)}`;
const igUrl = (c) => `https://www.instagram.com/explore/search/keyword/?q=${encodeURIComponent(c.name)}`;

const STEPS = [[1297, 'Cafés and bakeries in the lead data'], [742, 'In the inner city, postcodes 111–118'], [619, 'Not part of a chain'], [407, 'Real café, bakery or konditori'], [88, '15–250 reviews, rated 3.8–4.6'], [38, 'Opened in the last ~3 years'], [10, 'Your first visits, after your checks']];
const Q = [['reply', 'Owner replies?', [['rare', 'Rarely or never', ''], ['often', 'To most', 'n']]], ['ig', 'Instagram', [['active', 'Active', ''], ['dead', 'Quiet or none', 'n']]], ['fit', 'After a look', [['good', 'Good fit', ''], ['no', 'Not a fit', 'n']]]];
const REFILL = 5;

let sb, me = '', CAFES = [], hidden = [], A = {};
let topIds = new Set(), rankOf = new Map(), map = null, pins = {}, openId = null;
const st = { q: '', not: false, area: false };

// ---------- scoring ----------
export const final = (c, a = A[c.id] || {}) => (a.fit === 'no' ? null : c.score + (a.reply === 'rare' ? 25 : a.reply === 'often' ? -25 : 0) + (a.ig === 'active' ? 10 : 0) + (a.fit === 'good' ? 15 : 0));
const checked = (c) => { const a = A[c.id] || {}; return !!(a.reply && a.ig) || a.fit === 'no'; };

// ---------- data ----------
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
async function load() {
  const [cafes, checks] = await Promise.all([
    sb.from('cafes').select('id, name, type, area, addr, rating, reviews, age, phone, web, score, emailed, lat, lon, batch, shown').order('score', { ascending: false }),
    sb.from('cafe_checks').select('cafe_id, reply, ig, fit, note, updated_by, updated_at'),
  ]);
  const all = ok(cafes);
  CAFES = all.filter((c) => c.shown);
  hidden = all.filter((c) => !c.shown);
  A = Object.fromEntries(ok(checks).map((r) => [r.cafe_id, r]));
}
async function saveCheck(id, patch) {
  const row = { cafe_id: id, ...(A[id] || {}), ...patch, updated_by: me, updated_at: new Date().toISOString() };
  A[id] = row; render();
  try { ok(await sb.from('cafe_checks').upsert(row)); setSync(); }
  catch (e) { setSync('Could not save. Check your connection and try again.'); }
}
function setSync(err) {
  const last = Object.values(A).sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))[0];
  $('sync').textContent = err || (last?.updated_by ? `Last change by ${last.updated_by}` : 'Shared between you two');
}

// ---------- pieces ----------
const qHtml = (c) => { const a = A[c.id] || {}; return `<div class="q">${Q.map(([k, l, o]) => `<div class="row"><span class="lab">${l}</span><div class="seg">${o.map(([v, t, cl]) => `<button class="${cl}" data-id="${esc(c.id)}" data-k="${k}" data-v="${v}" aria-pressed="${a[k] === v}">${t}</button>`).join('')}</div></div>`).join('')}`; };
const by = (c) => { const a = A[c.id]; return a?.updated_by ? `<p class="who">Checked by ${esc(a.updated_by)}</p>` : ''; };
function popHtml(c) {
  const f = final(c), rk = rankOf.get(c.id);
  return `<div class="pop"><b>${esc(c.name)}</b><div class="r"><strong>${rating(c)}</strong> <span class="st">${stars(c.rating)}</span> (${c.reviews}) · ${esc(c.type)}</div>
  <div class="r">${esc(c.addr)}</div>
  <div class="rk">${f == null ? '<span class="tag s">Not a fit</span>' : topIds.has(c.id) ? `<span class="tag">Top 10 · #${rk}</span>` : `<span class="tag s">#${rk} of the shortlist</span>`}</div>
  <div class="links"><a href="${mapsUrl(c)}" target="_blank" rel="noopener">Google Maps ↗</a><a href="${igUrl(c)}" target="_blank" rel="noopener">Instagram ↗</a></div>${qHtml(c)}</div>${by(c)}</div>`;
}

// ---------- map ----------
function pinIcon(c) {
  const f = final(c), t = topIds.has(c.id), cl = f == null ? 'out' : t ? 'top' : checked(c) ? 'ok' : '';
  const sz = t ? 28 : 14;
  return L.divIcon({ className: '', iconSize: [sz, sz], iconAnchor: [sz / 2, sz / 2], popupAnchor: [0, -sz / 2], html: `<div class="pin ${cl}${openId === c.id ? ' sel' : ''}">${t ? rankOf.get(c.id) : ''}</div>` });
}
function addPin(c) {
  const m = L.marker([c.lat, c.lon], { icon: pinIcon(c), title: c.name, riseOnHover: true }).addTo(map);
  m.bindPopup(() => popHtml(c), { maxWidth: 340, autoPanPadding: [20, 20] });
  m.on('popupopen', () => { openId = c.id; m.setIcon(pinIcon(c)); });
  m.on('popupclose', () => { if (openId === c.id) openId = null; m.setIcon(pinIcon(c)); });
  pins[c.id] = m;
}
function drawPins() {
  if (!map) return;
  for (const c of CAFES) {
    if (!pins[c.id]) addPin(c);
    const p = pins[c.id];
    p.setIcon(pinIcon(c)); p.setZIndexOffset(topIds.has(c.id) ? 1000 : 0);
    if (openId === c.id && p.isPopupOpen()) p.setPopupContent(popHtml(c));
  }
}
function openOnMap(id) {
  $('mapsec').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  const c = CAFES.find((z) => z.id === id);
  if (!map || !c) return;
  map.setView([c.lat, c.lon], Math.max(map.getZoom(), 15));
  pins[id].openPopup();
}
function initMap(base) {
  map = L.map('map', { zoomControl: true, minZoom: 12, maxZoom: 18, scrollWheelZoom: false, maxBounds: [[59.285, 17.94], [59.38, 18.19]] });
  map.attributionControl.setPrefix(false);
  map.attributionControl.addAttribution('© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>');
  const R = L.canvas({ padding: 0.5 });
  const add = (g, o) => L.geoJSON(g, { renderer: R, interactive: false, style: () => o }).addTo(map);
  add(base.green, { stroke: false, fillColor: '#18201a', fillOpacity: 1 });
  add(base.water, { stroke: false, fillColor: '#1b2a38', fillOpacity: 1 });
  add(base.minor, { color: '#23211f', weight: 1.4, opacity: 1 });
  add(base.major, { color: '#3a3632', weight: 2.6, opacity: 1 });
  const labels = L.layerGroup().addTo(map);
  const drawLabels = () => {
    labels.clearLayers();
    const z = map.getZoom(), b = map.getBounds();
    for (const [n, lo, la, k] of base.labels) {
      const big = k === 'suburb' || k === 'town';
      if (z < 13 || (z < 15 && !big) || !b.contains([la, lo])) continue;
      L.marker([la, lo], { interactive: false, keyboard: false, icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<div class="ml${big ? ' big' : ''}">${esc(n)}</div>` }) }).addTo(labels);
    }
  };
  map.setView([59.333, 18.062], innerWidth < 700 ? 13 : 14);
  map.on('moveend', drawLabels); drawLabels(); drawPins();
  map.on('focus', () => map.scrollWheelZoom.enable());
  map.on('blur', () => map.scrollWheelZoom.disable());
  $('maploading').remove();
}

// ---------- screens ----------
function doneHtml(top) {
  return `<h2>All ${CAFES.length} checked. <em>Your ten first visits.</em></h2>
  <p class="sub" style="margin-top:14px">In order of points. Visit them top down, and add notes as you go.</p>
  <ol>${top.map(({ c }) => { const a = A[c.id] || {}; return `<li><b>${esc(c.name)}</b><span>${esc(c.addr)}</span><span>${c.phone ? esc(c.phone) + ' · ' : ''}${rating(c)} ★ (${c.reviews})</span>${a.note ? `<span>${esc(a.note)}</span>` : ''}<a href="${mapsUrl(c)}" target="_blank" rel="noopener">Google Maps ↗</a></li>`; }).join('')}</ol>
  <div class="acts"><button class="btn" data-act="copy">Copy the list</button><span class="sub" id="copied" style="font-size:15px" role="status"></span></div>`;
}
function moreHtml(inCount, allDone) {
  if (!hidden.length) return inCount < 10 ? `<p>Only <b>${inCount}</b> cafés are left in the running and the backup list is empty. Time to widen the search: ask Claude for the next area or more business types.</p>` : '';
  const n = Math.min(REFILL, hidden.length);
  const lead = inCount < 10
    ? `<p>Only <b>${inCount} cafés</b> are left in the running${allDone ? ' after all your checks' : ''}. Add the next best ones to get to ten.</p>`
    : `<p>Want more to choose from? <b>${hidden.length}</b> established cafés with the right reviews and rating are on the backup list.</p>`;
  return `${lead}<button class="btn${inCount < 10 ? '' : ' ghost'}" data-act="refill">Add the next ${n}</button>`;
}
function render() {
  const ranked = CAFES.map((c) => ({ c, f: final(c) })).filter((x) => x.f != null).sort((a, b) => b.f - a.f);
  const top = ranked.slice(0, 10);
  topIds = new Set(top.map((x) => x.c.id));
  rankOf = new Map(ranked.map((x, i) => [x.c.id, i + 1]));
  const n = CAFES.filter(checked).length, allDone = n === CAFES.length;

  $('topnote').textContent = n ? `Ranked with your checks on ${n} of ${CAFES.length} cafés.` : 'Ranked on the data alone until you start checking.';
  $('prog').textContent = `${n} / ${CAFES.length} checked`;
  $('top').innerHTML = top.map(({ c }) => `<li data-map="${esc(c.id)}" tabindex="0" role="button"><b>${esc(c.name)}</b><span class="r"><strong>${rating(c)}</strong><span class="st">${stars(c.rating)}</span><span class="num">(${c.reviews})</span></span><span class="ar">${esc(c.area.split('/')[0])}</span></li>`).join('');

  const ds = $('donesec');
  ds.hidden = !(allDone && top.length >= 10);
  ds.className = 'done';
  if (!ds.hidden) ds.innerHTML = doneHtml(top);
  const more = moreHtml(ranked.length, allDone);
  $('more').innerHTML = more; $('more').hidden = !more;
  if (allDone && ranked.length < 10) { $('more').hidden = true; $('donesec').hidden = false; $('donesec').className = 'refill'; $('donesec').innerHTML = more; }

  $('steps').innerHTML = STEPS.map(([v, t], i) => `<li><b>${fmt(i === 5 ? CAFES.length : v)}</b><span>${i === 5 && CAFES.length > 38 ? `${t}, plus ${CAFES.length - 38} from the backup list` : t}</span></li>`).join('');
  drawPins();

  const focused = document.activeElement?.dataset?.note;
  let rows = CAFES.filter((c) => (!st.q || `${c.name} ${c.area} ${c.addr}`.toLowerCase().includes(st.q)) && (!st.not || !checked(c))).map((c) => ({ c, f: final(c) }));
  rows.sort(st.area ? (a, b) => a.c.area.localeCompare(b.c.area) || (b.f ?? -1) - (a.f ?? -1) : (a, b) => (b.f ?? -1) - (a.f ?? -1));
  $('list').innerHTML = rows.map(({ c, f }) => {
    const a = A[c.id] || {}, t = topIds.has(c.id);
    const tags = `${t ? '<span class="tag">Top 10</span>' : ''}${c.batch === 2 ? '<span class="tag s">Backup</span>' : ''}${c.emailed ? '<span class="tag s">Emailed</span>' : ''}`;
    return `<article class="cafe${t ? ' top' : ''}${f == null ? ' out' : ''}">
    <div class="hd"><b>${esc(c.name)}</b><div class="rank">${f == null ? '<big>–</big><small>out</small>' : `<big>${rankOf.get(c.id)}</big><small>${f} pts</small>`}</div>
    <span class="r"><strong>${rating(c)}</strong><span class="st">${stars(c.rating)}</span><span class="num">(${c.reviews})</span> · ${esc(c.type)} · ${esc(c.area)}</span></div>
    ${tags ? `<div class="links">${tags}</div>` : ''}
    <p class="addr">${esc(c.addr)}${c.phone ? ' · ' + esc(c.phone) : ''} · ${esc(c.age)}</p>
    <div class="links"><button class="mapbtn" data-map="${esc(c.id)}">Show on map</button><a href="${mapsUrl(c)}" target="_blank" rel="noopener">Google Maps ↗</a><a href="${igUrl(c)}" target="_blank" rel="noopener">Instagram ↗</a>${c.web ? `<a href="${esc(c.web)}" target="_blank" rel="noopener">Website ↗</a>` : ''}</div>
    ${qHtml(c)}
    <div class="row"><label for="n-${esc(c.id)}">Notes</label><textarea id="n-${esc(c.id)}" data-note="${esc(c.id)}" rows="1" maxlength="500" placeholder="Owner's name, best time to visit">${esc(a.note || '')}</textarea></div></div>
    ${by(c)}</article>`;
  }).join('') || '<p class="sub">No cafés match.</p>';
  if (focused) { const el = document.querySelector(`[data-note="${CSS.escape(focused)}"]`); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }
}

// ---------- events ----------
async function refill() {
  const next = hidden.slice(0, REFILL).map((c) => c.id);
  try {
    ok(await sb.from('cafes').update({ shown: true }).in('id', next));
    await load(); render(); setSync();
  } catch (e) { setSync('Could not add more cafés. Try again.'); }
}
function listText() {
  return [...topIds].map((id, i) => {
    const c = CAFES.find((x) => x.id === id), a = A[id] || {};
    return `${i + 1}. ${c.name}, ${c.addr}${c.phone ? ', ' + c.phone : ''}${a.note ? ' (' + a.note + ')' : ''}`;
  }).join('\n');
}
document.addEventListener('click', async (e) => {
  const m = e.target.closest('[data-map]');
  if (m) return openOnMap(m.dataset.map);
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'refill') return refill();
  if (act === 'copy') {
    try { await navigator.clipboard.writeText(listText()); $('copied').textContent = 'Copied.'; }
    catch { $('copied').textContent = 'Copy is blocked here. Select the list and copy it by hand.'; }
    return;
  }
  const b = e.target.closest('[data-k]');
  if (!b) return;
  const cur = (A[b.dataset.id] || {})[b.dataset.k];
  saveCheck(b.dataset.id, { [b.dataset.k]: cur === b.dataset.v ? null : b.dataset.v });
});
document.addEventListener('change', (e) => {
  const t = e.target.closest('[data-note]');
  if (t) saveCheck(t.dataset.note, { note: t.value.trim() || null });
});
let qt;
$('q').addEventListener('input', (e) => { clearTimeout(qt); qt = setTimeout(() => { st.q = e.target.value.trim().toLowerCase(); render(); }, 150); });
const toggle = (id, k) => { const b = $(id); b.addEventListener('click', () => { st[k] = !st[k]; b.setAttribute('aria-pressed', st[k]); render(); }); };
toggle('fNot', 'not'); toggle('fArea', 'area');
$('top').addEventListener('keydown', (e) => { const m = e.target.closest('[data-map]'); if (m && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openOnMap(m.dataset.map); } });

// pick up the partner's checks when coming back to the page, and every 30 s while it is open
async function sync() {
  if (document.hidden || document.activeElement?.dataset?.note) return;
  try { await load(); render(); setSync(); } catch { /* keep what is on screen */ }
}

// ---------- start ----------
function gate(title, text, link) {
  $('gate').innerHTML = `<div class="gatebox"><h1>${title}</h1><p>${text}</p>${link ? '<div class="acts"><a class="btn" href="./">Open Guestwise HQ</a></div>' : ''}</div>`;
}
async function boot() {
  try {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/+esm');
    sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const { data } = await sb.auth.getSession();
    const u = data.session?.user;
    if (!u) return gate('Log in first', 'The café list is only for the two of you. Log in on Guestwise HQ with Google, then come back here.', true);
    if (ok(await sb.rpc('is_member')) !== true) return gate('No access', `The account ${esc(u.email)} is not one of the founders.`, false);
    me = String(u.user_metadata?.full_name || u.email).split(/[\s@]/)[0];
    await load();
    $('page').hidden = false;
    render(); setSync();
    if (window.L) fetch('map/basemap.json').then((r) => r.json()).then(initMap).catch(() => { $('maploading').textContent = 'The map could not load. Reload the page to try again.'; });
    else $('maploading').textContent = 'The map could not load. Reload the page to try again.';
    document.addEventListener('visibilitychange', sync);
    setInterval(sync, 30000);
  } catch (e) {
    gate('Could not load', esc(e.message), false);
  }
}
boot();
