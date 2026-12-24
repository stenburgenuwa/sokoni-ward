// Sokoni Ward dashboard. All content lives in /data; this file only draws it.
const load = (f) => fetch(`data/${f}`).then((r) => { if (!r.ok) throw new Error(`Could not load data/${f}`); return r.json(); });
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NONE = 'No data yet';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const [themes, sources, messages, geo, mapInfo, spots, profiles, pictures, works] = await Promise.all(['themes.json', 'sources.json', 'messages.json', 'zones.geojson', 'map.json', 'places.json', 'profiles.json', 'layers.json', 'projects.json'].map(load)).catch((error) => {
  /* Without its data the page cannot be drawn, so say so and offer another try */
  $('app').classList.add('failed'); $('lead').setAttribute('role', 'alert');
  $('question').textContent = 'The dashboard could not load';
  $('headline').textContent = 'Some information did not arrive. Check your internet connection, then try again.';
  $('lead').insertAdjacentHTML('beforeend', '<button type="button" id="retry" class="full">Try again</button>');
  $('retry').onclick = () => location.reload();
  throw error;
});
const ward = geo.features.find((f) => f.properties.id === 'ward');
const zones = geo.features.filter((f) => f !== ward).map((f) => ({ ...f.properties, ring: f.geometry.coordinates[0] }));
const category = Object.fromEntries(spots.categories.map((c) => [c.id, c]));
/* Every circle on the projects map: one project can have more than one */
works.points = works.projects.flatMap((project) => project.spots.map((s) => ({ ...s, project, name: project.name, type: project.type }))).map((s, i) => ({ ...s, id: `w${i}` }));
const pictureById = Object.fromEntries(pictures.map((p) => [p.id, p]));
const zoneById = Object.fromEntries(zones.map((z) => [z.id, z]));

/* Longitude and latitude to position on the map picture (Web Mercator) */
const merc = ([lon, lat]) => [lon, Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))];
const [nw, se] = [merc(mapInfo.northWest), merc(mapInfo.southEast)];
const frac = (p) => { const [x, y] = merc(p); return [(x - nw[0]) / (se[0] - nw[0]), (y - nw[1]) / (se[1] - nw[1])]; };
const pathOf = (ring) => 'M' + ring.map((p) => { const [x, y] = frac(p); return `${(x * mapInfo.width).toFixed(1)} ${(y * mapInfo.height).toFixed(1)}`; }).join('L') + 'Z';
const at = (p) => { const [x, y] = frac(p); return `left:${(x * 100).toFixed(3)}%;top:${(y * 100).toFixed(3)}%`; };

const phone = matchMedia('(max-width: 760px), (max-height: 480px) and (max-width: 960px)');
const home = frac(mapInfo.home);
const state = { theme: themes[0].id, zone: null, map: themes[0].maps[0], view: { x: home[0], y: home[1], k: 1 }, message: 0, paused: calm.matches, tour: false, kind: 'all', hidden: new Set(), spot: null };
const theme = () => themes.find((t) => t.id === state.theme);
/* Ten small figures, some filled in: 4 in 10 */
const tens = (n, shape) => n ? `<div class="tens ${shape ?? ''}" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i${i < n ? ' class="on"' : ''}></i>`).join('')}</div>` : '';
/* Titles that start with a name keep their capital letter */
const NAMES = /^(Mephi|Equity|Charo)\b/;
const itemsIn = (t, zone) => t.items.filter((i) => i.zone === zone);
const link = (id) => `<a href="${esc(sources[id].url)}" target="_blank" rel="noopener">${esc(sources[id].name)}</a>`;
const replay = (el) => { el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); };

/* Redrawing replaces buttons. Put keyboard focus back on the same button, or on the nearest thing that makes sense */
const focusFirst = (list) => list.some((el) => { el?.focus({ preventScroll: true }); return !!el && document.activeElement === el; });
const fallback = () => [$('question'), $('tabs').querySelector('[aria-pressed=true]')];
function keepFocus(redraw, leaving) {
  const was = document.activeElement, box = was?.closest('#pictures, #details, #layers, #points'), keys = Object.entries(was?.dataset ?? {});
  redraw();
  if (!box || was.isConnected) return;
  const same = keys.length ? [...box.querySelectorAll('button')].find((b) => keys.every(([k, v]) => b.dataset[k] === v)) : null;
  focusFirst([same, box.querySelector('.back'), leaving && box.querySelector(`[data-go-zone="${leaving}"]`), ...fallback()]);
}
$('question').tabIndex = -1;

const icon = (path, size) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const withUnit = (v, unit) => v === null ? 'Not surveyed' : `${v.toLocaleString('en-KE')}${unit === '%' ? '%' : unit ? ` ${unit}` : ''}`;
const amount = (m, zone) => withUnit(m.values[zone], m.unit);
const picture = () => pictureById[state.map];
/* Is a place on the map inside a zone's outline? */
const inside = ([x, y], ring) => ring.reduce((hit, [xi, yi], i) => { const [xj, yj] = ring[(i || ring.length) - 1]; return (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi ? !hit : hit; }, false);
/* The picture put into words for one zone, and where that zone ranks */
const sentence = (p, z) => p.values[z.id] === null ? p.noData.replace('{zone}', z.name) : p.zoneText.replace('{zone}', z.name).replace('{v}', p.values[z.id].toLocaleString('en-KE'));
function rank(p, z) {
  const v = p.values[z.id], all = Object.values(p.values).filter((x) => x !== null), above = all.filter((x) => x > v).length, joint = all.filter((x) => x === v).length > 1 ? 'joint ' : '';
  if (above && all.every((x) => x >= v)) return `${joint}lowest of the ${all.length === 5 ? 'five' : 'three surveyed'} zones`;
  return `${joint}${['', 'second ', 'third ', 'fourth '][above]}highest of the ${all.length === 5 ? 'five' : 'three surveyed'} zones`;
}

function go(change) {
  Object.assign(state, { spot: null, kind: 'all' }, change);
  if (!change.map && (change.theme || !theme().maps.includes(state.map))) state.map = theme().maps[0];
  setMenu(false); setTab('summary'); setBig(false); $('app').classList.remove('finding');
  history.replaceState(null, '', `#${state.theme}${state.zone ? `/${state.zone}` : ''}`);
  if ('zone' in change) {
    if (state.zone) { look(...fitZone(zoneById[state.zone])); } else look(home[0], home[1], 1);
  }
  draw();
}

/* Centre a zone and zoom until it fills the map */
function fitZone(z) {
  const p = z.ring.map(frac), xs = p.map((a) => a[0]), ys = p.map((a) => a[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return [(x0 + x1) / 2, (y0 + y1) / 2, Math.min(2.7, Math.max(1.5, (phone.matches ? 0.68 : 0.78) / Math.max((x1 - x0) * 0.95, y1 - y0)))];
}
/* On the overview, a chosen zone shows its full profile */
const profile = () => (state.theme === 'home' && state.zone ? profiles.zones[state.zone] : null);

/* Map */
function buildMap() {
  $('layer').innerHTML = `<img src="${mapInfo.image}" alt="Street map of Sokoni Ward and Kilifi Creek" draggable="false">
    <img id="overlay" alt="" draggable="false">
    <svg class="lines" viewBox="0 0 ${mapInfo.width} ${mapInfo.height}" aria-hidden="true">
      ${zones.map((z) => `<path class="zone" data-zone="${z.id}" vector-effect="non-scaling-stroke" d="${pathOf(z.ring)}"/>`).join('')}
      <path id="mask" class="mask" fill-rule="evenodd"/>
      <path class="ward" vector-effect="non-scaling-stroke" d="${pathOf(ward.geometry.coordinates[0])}"/>
    </svg>
    ${mapInfo.labels.map((l) => `<span class="pin place${l.hideOnPhone ? ' wide' : ''}" data-at="${l.at}" style="${at(l.at)};--r:${l.rotate}deg">${esc(l.name)}</span>`).join('')}
    <div id="points"></div>
    ${zones.map((z) => `<button type="button" class="pin label" data-zone="${z.id}" style="${at(z.label)}">${esc(z.name)}<small></small></button>`).join('')}`;
}
function look(x, y, k) {
  const half = 0.47 / k, keep = (v) => Math.min(1 - half, Math.max(half, v));
  state.view = k === 1 ? { x: home[0], y: home[1], k } : { x: keep(x), y: keep(y), k };
  const v = state.view;
  $('layer').style.transform = `translate(${-v.x * v.k * 100}%, ${-v.y * v.k * 100}%) scale(${v.k})`;
  $('layer').style.setProperty('--un', 1 / v.k);
  $('map').classList.toggle('zoomed', v.k > 1);
}
/* Move to one place. On phones it sits just under the top buttons, so its label has room below */
const focusOn = (p, k) => { const [x, y] = frac(p.at), el = $('layer'); look(x, y + (phone.matches ? Math.max(0, $('map').clientHeight / 2 - 74) / el.offsetHeight / k : 0), k); };
/* Drag to move, pinch or use the buttons to zoom */
let drag = null, pinch = null, moved = false;
const fingers = new Map(), spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; };
$('map').addEventListener('pointerdown', (e) => {
  moved = false; fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size === 2) { pinch = { size: spread(), k: state.view.k }; drag = null; return; }
  drag = state.view.k > 1 ? { x: e.clientX, y: e.clientY, view: { ...state.view } } : null;
});
$('map').addEventListener('pointermove', (e) => {
  if (pinch && fingers.has(e.pointerId)) {
    fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size !== 2) return;
    moved = true; $('map').classList.add('dragging');
    look(state.view.x, state.view.y, Math.min(3.2, Math.max(1, pinch.k * spread() / pinch.size))); return;
  }
  if (!drag || !e.buttons) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!moved && Math.abs(dx) + Math.abs(dy) < 6) return;
  moved = true; $('map').classList.add('dragging');
  const el = $('layer'), k = drag.view.k;
  look(drag.view.x - dx / el.offsetWidth / k, drag.view.y - dy / el.offsetHeight / k, k);
});
for (const type of ['pointerup', 'pointerleave', 'pointercancel']) $('map').addEventListener(type, (e) => { fingers.delete(e.pointerId); if (fingers.size < 2) pinch = null; drag = null; $('map').classList.remove('dragging'); });
$('map').addEventListener('click', (e) => {
  const spot = e.target.closest('[data-spot]')?.dataset.spot;
  if (spot && !moved) {
    state.spot = state.spot === spot ? null : spot;
    if (state.spot && phone.matches) { const p = spots.places.find((x) => x.name === spot) ?? works.points.find((x) => x.id === spot); focusOn(p, Math.max(1.7, state.view.k)); }
    drawSpots(); return;
  }
  const zone = e.target.closest('[data-zone]')?.dataset.zone;
  if (zone && !moved && !state.zone) go({ zone });
  moved = false;
});
const zoom = (f) => look(state.view.x, state.view.y, Math.min(3.2, Math.max(1, state.view.k * f)));
$('zoom-in').onclick = () => zoom(1.45);
$('zoom-out').onclick = () => zoom(1 / 1.45);
$('zoom-reset').onclick = () => go({ zone: null });

/* Drawing */
/* What the top of the page says: the ward, one zone's profile, or one zone on one topic */
function lead(t, p) {
  if (!state.zone) return t;
  const z = zoneById[state.zone], first = itemsIn(t, z.id)[0];
  if (profile()) return profile();
  if (p.parts) return { headline: `${sentence(p, z)}: ${p.parts[z.id].map((n, i) => `${n} ${p.partNames[i]}`).join(', ')}.`, figures: p.parts[z.id].slice(0, 3).map((n, i) => ({ value: String(n), label: `in ${p.partNames[i]} condition`, source: p.source })) };
  if (p.compare) return { headline: `${sentence(p, z)}.`, figures: p.values[z.id] === null ? [] : [{ value: amount(p, z.id), label: `in ${z.name}, ${rank(p, z)}`, source: p.source }, { value: withUnit(p.ward, p.unit), label: p.wardLabel ?? 'for the whole ward', source: p.source }] };
  return { headline: first ? `${z.name}: ${NAMES.test(first.title) ? first.title : first.title.charAt(0).toLowerCase() + first.title.slice(1)}` : `Nothing has been published on this topic for ${z.name} yet`, figures: [] };
}
let drawnZone = null;
function draw() { keepFocus(drawAll, drawnZone); drawnZone = state.zone; }
function drawAll() {
  const t = theme(), pro = profile(), p = picture(), top = lead(t, p), z = zoneById[state.zone];
  for (const id of ['areas', 'phone-areas']) $(id).querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.area === (state.zone ?? '')));
  
  $('where').querySelector('b').textContent = z ? z.name : 'Whole ward';
  $('where').querySelector('small').textContent = pro ? 'Everything about this area' : t.name;
  $('question').textContent = t.question.replace('{area}', z ? z.name : 'Sokoni Ward');
  $('themes').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.theme === t.id));
  if ($('headline').textContent !== top.headline) { $('headline').textContent = top.headline; replay($('lead')); replay($('figures')); }
  $('figures').innerHTML = top.figures.map((f) => `<div class="figure"><b>${esc(f.value)}</b>${tens(f.tens, f.shape)}<span>${esc(f.label)}</span></div>`).join('') + (pro ? `<div class="phone phone-card">${glance(z)}</div>` : z ? `${itemsIn(t, z.id).length ? `<div class="phone phone-card">${signs}${itemsIn(t, z.id).map(fact).join('')}</div>` : ''}` : '');
  $('means').innerHTML = $('phone-means').innerHTML = `<b>${esc(p.name)}.</b> ${esc(p.means)} ${esc(!z ? p.wardNote : p.compare ? '' : `${sentence(p, z)}.`)}`;
  $('map').classList.toggle('dotted', !!p.dots || t.layers.length > 0); $('app').classList.toggle('many', t.maps.length > 1); $('shows').hidden = t.maps.length < 2;
  $('pictures').innerHTML = t.maps.map((id) => `<button type="button" data-map="${id}" aria-pressed="${state.map === id}">${esc(pictureById[id].name)}</button>`).join('');
  const used = [...new Set([p.source, ...top.figures.map((f) => f.source), ...(pro ? profiles.glance.map((id) => pictureById[id].source) : []), ...(!z ? [t.chart, t.chart2].filter(Boolean).map((c) => c.source) : []), ...(t.layers.length || pro ? [spots.source, ...spots.places.filter((s) => s.source && (!z || s.zone === z.id) && (pro || t.layers.includes(s.category))).map((s) => s.source)] : [])])];
  $('sources').innerHTML = `Sources: ${used.map(link).join(' ')}`;
  $('phone-sources').innerHTML = `<p>Where this information comes from</p>${used.map(link).join('')}<p>Map: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">${esc(mapInfo.attribution)}</a>. Zone lines are provisional.</p>`;
  for (const one of zones) document.querySelector(`.label[data-zone="${one.id}"] small`).textContent = p.compare ? amount(p, one.id) : '';
  /* A chosen zone is shown alone: everything outside its line is covered */
  $('map').classList.toggle('alone', !!z);
  $('mask').setAttribute('d', z ? `M-2700-1840H5400V3680H-2700Z${pathOf(z.ring)}` : '');
  document.querySelectorAll('.zone').forEach((el) => el.classList.toggle('on', el.dataset.zone === state.zone));
  document.querySelectorAll('.place').forEach((el) => { el.hidden = !!z && !inside(el.dataset.at.split(',').map(Number), z.ring); });
  if ($('overlay').getAttribute('src') !== p.image) { $('overlay').src = p.image; replay($('overlay')); }
  $('key').innerHTML = p.legend.map((g) => `<span><i style="background:${esc(g.color)}"></i>${esc(g.label)}</span>`).join('');
  drawSpots();
  $('details').innerHTML = pro ? profileView(pro, zoneById[state.zone]) : state.zone ? zoneView(t, zoneById[state.zone]) : wardView(t, p);
  replay($('details'));
}
/* A circle on the map. Its label opens below when it sits near the top edge, or on phones in the upper part of the screen */
const opensBelow = (p) => { const y = frac(p.at)[1]; return phone.matches && state.spot ? 0.5 * $('map').clientHeight + (y - state.view.y) * state.view.k * $('layer').offsetHeight < 0.55 * $('map').clientHeight : y < 0.3; };
const pin = (p, id, kind, color, sign) => `<button type="button" class="pin spot ${kind}${opensBelow(p) ? ' under' : ''}" data-spot="${esc(id)}" aria-label="${esc(p.note ? `${p.name}. ${p.note}` : p.name)}" aria-pressed="${state.spot === id}" style="${at(p.at)};background:${color}">${sign}<span>${esc(p.name)}${p.note ? `<small>${esc(p.note)}</small>` : ''}</span></button>`;
function drawSpots() { keepFocus(drawPins); }
function drawPins() {
  $('map').classList.toggle('spotted', !!state.spot);
  const t = theme(), here = (p) => !state.zone || p.zone === state.zone, count = (c) => spots.places.filter((p) => p.category === c && here(p)).length;
  const dots = picture().dots, seen = works.points.filter((p) => here(p));
  $('layers').innerHTML = dots
    ? `<select class="kind" aria-label="Choose a kind of project">${[{ id: 'all', name: 'All projects' }, ...works.types].map((k) => [k, new Set(seen.filter((p) => k.id === 'all' || p.type === k.id).map((p) => p.project)).size]).filter(([, n]) => n).map(([k, n]) => `<option value="${k.id}"${state.kind === k.id ? ' selected' : ''}>${esc(k.name)} (${n})</option>`).join('')}</select>`
    : (profile() ? [] : t.layers.filter(count)).map((c) => `<button type="button" class="cat" data-layer="${c}" aria-pressed="${!state.hidden.has(c)}"><i class="badge" style="background:${category[c].color}">${icon(category[c].icon, 14)}</i>${esc(category[c].name)} ${count(c)}</button>`).join('');
  if (dots) {
    $('points').innerHTML = seen.filter((p) => state.kind === 'all' || p.type === state.kind).map((p) => {
      const c = works.conditions[p.condition];
      return pin(p, p.id, 'work', c.color, icon(c.icon, 12));
    }).join('');
    return;
  }
  $('points').innerHTML = spots.places.filter((p) => here(p) && (profile() || (t.layers.includes(p.category) && !state.hidden.has(p.category))))
    .map((p) => pin(p, p.name, '', category[p.category].color, icon(category[p.category].icon, 14))).join('');
}
$('layers').addEventListener('pointerdown', (e) => e.stopPropagation());
$('layers').addEventListener('click', (e) => {
  e.stopPropagation();
  const b = e.target.closest('button'), c = b?.dataset.layer; if (!b) return;
  if (!state.hidden.delete(c)) state.hidden.add(c);
  state.spot = null; drawSpots();
});
$('layers').addEventListener('change', (e) => { state.kind = e.target.value; state.spot = null; drawSpots(); $('layers').querySelector('select').focus(); });
$('pictures').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { state.map = b.dataset.map; state.spot = null; draw(); } });
function showSpot(p) {
  go({ theme: themes.find((t) => t.layers.includes(p.category)).id, zone: null });
  state.hidden.clear(); state.spot = p.name;
  focusOn(p, 2.4); drawSpots();
}
/* The full project list, by kind. A name opens its circle on the map */
function projectList(z) {
  const row = (q, spot) => { const inner = `<i class="dot" style="background:${works.conditions[q.condition].color}"></i><span><b>${esc(q.name)}</b><small>${esc(q.note)}</small></span>`; return spot ? `<button type="button" class="project" data-project="${spot.id}">${inner}</button>` : `<div class="project">${inner}</div>`; };
  const folds = works.types.map((k) => [k, works.projects.filter((q) => q.type === k.id).map((q) => [q, works.points.find((s) => s.project === q && (!z || s.zone === z.id))]).filter(([, s]) => s)]).filter(([, l]) => l.length)
    .map(([k, l]) => `<details class="fold"><summary>${esc(k.name)} (${l.length})</summary>${l.map(([q, s]) => row(q, s)).join('')}</details>`).join('');
  const off = works.projects.filter((q) => !q.spots.length);
  return `<div class="card"><h2>${z ? `Projects in ${esc(z.name)}` : 'Find a project'}</h2><p class="unit">Tap a name to see it on the map</p>${folds}${z ? '' : `<details class="fold"><summary>Outside this map (${off.length})</summary>${off.map((q) => row(q)).join('')}</details>`}</div>`;
}
const isolate = (p, k) => { state.kind = 'all'; state.spot = p.id; focusOn(p, Math.max(k, state.view.k)); drawSpots(); };
function metric(m) {
  const max = Math.max(...Object.values(m.values)), wide = (v) => `width:${(v / max) * 100}%`;
  return `<div class="card"><h2>${esc(m.title)}</h2>${zones.map((z) => { const v = m.values[z.id]; return `<button type="button" class="row${v === max ? ' most' : ''}" data-go-zone="${z.id}"><b>${esc(z.name)}</b><span class="track">${m.parts ? m.parts[z.id].map((n, i) => `<i style="${wide(n)};background:${m.partColors[i]}"></i>`).join('') : `<i style="${wide(v ?? 0)}"></i>`}</span><em>${amount(m, z.id)}</em></button>`; }).join('')}</div>`;
}
function glance(z) {
  return `<h2>${esc(z.name)} at a glance</h2>${profiles.glance.map((id) => pictureById[id]).map((p) => {
    const max = Math.max(...Object.values(p.values), p.ward), pc = (v) => `${(v / max) * 100}%`;
    return `<div class="compare"><span>${esc(p.title)}</span><b>${amount(p, z.id)}</b><div class="track">${p.values[z.id] === null ? '' : `<i style="width:${pc(p.values[z.id])}"></i><u style="left:${pc(p.ward)}"></u>`}</div><small>${p.wardLabel ? 'Surveyed' : 'Ward'} ${withUnit(p.ward, p.unit)}</small></div>`;
  }).join('')}`;
}
/* "!" for a problem, "i" for information, with the same words for screen readers */
const STATUS = { challenge: 'Problem reported', info: 'Information' };
const dot = (status) => `<i class="dot ${status ?? 'none'}">${STATUS[status] ? `<span class="sr">${STATUS[status]}: </span>` : ''}</i>`;
const signs = '<p class="signs"><span><i class="dot challenge"></i>Problem reported</span><span><i class="dot info"></i>Information</span></p>';
function wardView(t, p) {
  const rows = zones.map((z) => {
    const list = itemsIn(t, z.id), first = list[0];
    return `<button type="button" class="row" data-go-zone="${z.id}">${dot(first?.status)}<b>${esc(z.name)}</b><span class="${first ? '' : 'muted'}">${esc(first?.title ?? NONE)}${list.length > 1 ? ` +${list.length - 1}` : ''}</span></button>`;
  }).join('');
  return `${p.compare ? metric(p) : `<div class="card"><h2>What we know by area</h2>${signs}${rows}</div>`}${p.dots ? projectList() : ''}${[t.chart, t.chart2].filter(Boolean).map(chart).join('')}${t.gaps.length ? gaps(t.gaps) : ''}`;
}
function chart(c) {
  const max = Math.max(...c.rows.map((r) => r.value));
  return `<div class="card"><h2>${esc(c.title)}</h2><p class="unit">${esc(c.unit)}${c.note ? `. ${esc(c.note)}` : ''}</p>${c.rows.map((r, i) => `<div class="bar${i === c.highlight ? ' on' : ''}"><span>${esc(r.label)}</span><div class="track"><i style="width:${(r.value / max) * 100}%"></i></div><em>${r.value.toLocaleString('en-KE')}</em></div>`).join('')}</div>`;
}
const gaps = (list) => `<div class="card gaps"><h2>What we still do not know</h2><ul>${list.map((g) => `<li>${esc(g)}</li>`).join('')}</ul></div>`;
const fact = (i) => `<div class="fact">${dot(i.status)}<div><h3>${esc(i.title)}</h3><p>${esc(i.detail)}${i.source === 'un' ? ' (Surveyed settlement only.)' : ''} ${link(i.source)}</p></div></div>`;
function profileView(pro, z) {
  const here = spots.places.filter((p) => p.zone === z.id), seen = new Set();
  const places = spots.categories.map((c) => [c, here.filter((p) => p.category === c.id)]).filter(([, l]) => l.length)
    .map(([c, l]) => `<div class="amenity"><b>${esc(c.name)}</b><div>${l.map((p) => `<button type="button" data-show="${esc(p.name)}">${esc(p.name)}</button>`).join('')}</div></div>`).join('');
  const all = themes.flatMap((t) => itemsIn(t, z.id)).filter((i) => i.topic && !seen.has(i.title) && seen.add(i.title));
  const parts = profiles.sections.map((s) => [s, all.filter((i) => i.topic === s.id)]).filter(([, l]) => l.length)
    .map(([s, l]) => `<details class="fold"><summary>${esc(s.name)}</summary>${l.map(fact).join('')}</details>`).join('');
  return `<div class="card"><button type="button" class="back" data-go-zone="">← Whole ward</button><h2 class="zone-name">${esc(z.name)}</h2><p class="zone-about">${esc(z.about)}</p><div class="desk-only">${glance(z)}</div>
    <details class="fold"><summary>Places on the map</summary>${places || '<p class="note">No places are mapped in this zone yet.</p>'}</details>${parts}
    <details class="fold"><summary>Across the town</summary>${profiles.townWide.map((n) => `<p class="note">${esc(n.text)} ${link(n.source)}</p>`).join('')}</details>
    ${gaps(pro.gaps)}</div>`;
}
function zoneView(t, z) {
  const facts = itemsIn(t, z.id).map(fact).join('') || '<p class="fact">No published information was found for this zone on this theme.</p>';
  return `<div class="card"><button type="button" class="back" data-go-zone="">← Whole ward</button><h2 class="zone-name">${esc(z.name)}</h2><p class="zone-about">${esc(z.about)}</p>${signs}${facts}
    <button type="button" class="full" data-go-theme="home">Everything about ${esc(z.name)}</button></div>${picture().dots ? projectList(z) : ''}`;
}
$('details').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.show || b.dataset.project) {
    const show = () => { if (b.dataset.project) isolate(works.points.find((x) => x.id === b.dataset.project), 2.6);
    else { const p = spots.places.find((x) => x.name === b.dataset.show); state.spot = p.name; focusOn(p, Math.max(2.3, state.view.k)); drawSpots(); } };
    if (phone.matches) { setBig(false); Promise.allSettled($('sheet').getAnimations().map((a) => a.finished)).then(show); return; } /* wait until the map has its full height again */
    show();
    if (innerWidth < 1240) $('map').scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
    return;
  }
  if ('goZone' in b.dataset) go({ zone: b.dataset.goZone || null }); else if (b.dataset.goTheme) go({ theme: b.dataset.goTheme, zone: state.zone });
});

/* Area picker: beside the map on wide screens, in the menu on phones */
const areas = [{ id: '', name: 'Whole ward' }, ...zones];
$('areas').innerHTML = areas.map((z) => `<button type="button" data-area="${z.id}">${esc(z.name)}</button>`).join('');
$('phone-areas').innerHTML = $('areas').innerHTML;
const pickArea = (id) => go({ zone: id || null, map: state.map });
for (const id of ['areas', 'phone-areas']) $(id).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pickArea(b.dataset.area); });

/* Themes */
$('themes').innerHTML = themes.map((t) => `<button type="button" class="topic" data-theme="${t.id}">${icon(t.icon, 20)}<span class="long">${esc(t.name)}</span><span class="short">${esc(t.short)}</span></button>`).join('');
$('themes').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) go({ theme: b.dataset.theme }); });

/* Phone: side menu, tabs and panel size */
/* While the menu is open, nothing behind it can be reached. Focus moves in, and back to the menu button on closing */
function setMenu(on) {
  if (on === $('app').classList.contains('menu-open')) return;
  const inMenu = $('drawer').contains(document.activeElement);
  $('app').classList.toggle('menu-open', on); $('menu').setAttribute('aria-expanded', on);
  document.querySelectorAll('.top, .main, .messages').forEach((el) => { el.inert = on; });
  if (on) $('menu-close').focus({ preventScroll: true }); else if (inMenu || document.activeElement === document.body) $('menu').focus({ preventScroll: true });
}
phone.addEventListener('change', () => setMenu(false));
function setTab(name) { for (const n of ['summary', 'details', 'sources']) $('app').classList.toggle(`tab-${n}`, n === name); $('tabs').querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === name)); $('sheet').scrollTop = 0; }
function setBig(on) { $('app').classList.toggle('big', on); $('grow').setAttribute('aria-expanded', on); $('grow').setAttribute('aria-label', on ? 'Show more map' : 'Show more text'); }
$('menu').onclick = $('where').onclick = () => setMenu(true);
$('menu-close').onclick = $('scrim').onclick = () => setMenu(false);
$('grow').onclick = () => setBig(!$('app').classList.contains('big'));
$('tabs').addEventListener('click', (e) => { const tab = e.target.closest('[data-tab]')?.dataset.tab; if (tab) setTab(tab); });
$('find').onclick = () => { if ($('app').classList.toggle('finding')) $('search').focus(); else closeSearch(); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

/* Search */
let found = [];
function search() {
  const q = $('search').value.trim().toLowerCase(), hit = (...s) => s.join(' ').toLowerCase().includes(q);
  found = !q ? [] : [
    ...works.projects.filter((p) => q.length > 2 && hit(p.name)).slice(0, 4).map((p) => { const s = works.points.find((x) => x.project === p); return { name: p.name, sub: `County project${s ? (s.zone ? ` in ${zoneById[s.zone].name}` : ', outside the five areas') : ', outside this map'}`, project: s, off: !s }; }),
    ...spots.places.filter((p) => !p.note && hit(p.name) || (!p.note && q.length > 3 && hit(category[p.category].name))).slice(0, 5).map((p) => ({ name: p.name, sub: `${category[p.category].name} in ${zoneById[p.zone].name}`, spot: p })),
    ...zones.filter((z) => hit(z.name, z.keywords)).map((z) => ({ name: z.name, sub: 'Area', to: { theme: 'home', zone: z.id } })),
    ...themes.filter((t) => hit(t.name, t.keywords, t.question)).map((t) => ({ name: t.name, sub: 'Topic', to: { theme: t.id, zone: null } })),
    ...themes.filter((t) => t.id !== 'home').flatMap((t) => t.items.filter((i) => hit(i.title, i.detail)).map((i) => ({ name: `${i.title}, ${zoneById[i.zone].name}`, sub: t.name, to: { theme: t.id, zone: i.zone } })))
  ].slice(0, 8);
  $('results').hidden = !q;
  $('results').innerHTML = found.map((r, n) => `<button type="button" data-n="${n}"><b>${esc(r.name)}</b><small>${esc(r.sub)}</small></button>`).join('') || '<p>Nothing found. Try “water” or “Kibaoni”.</p>';
}
const open = (r) => { closeSearch(); if (r.spot) showSpot(r.spot); else if (r.to) go(r.to); else { go({ theme: 'proj', zone: null, map: 'works' }); if (r.off) setTab('details'); else isolate(r.project, 2.6); } if (!document.activeElement?.offsetParent) focusFirst(fallback()); };
const closeSearch = () => { $('search').value = ''; search(); };
$('search').addEventListener('input', search);
$('search').addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSearch(); if (e.key === 'Enter' && found[0]) open(found[0]); });
$('results').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) open(found[b.dataset.n]); });
document.addEventListener('click', (e) => { if (!e.target.closest('.search')) $('results').hidden = true; });

/* Message carousel */
function showMessage(step = 0) {
  state.message = (state.message + step + messages.length) % messages.length;
  const m = messages[state.message];
  $('message').innerHTML = `<b>${esc(m.tag)}</b>${esc(m.text)}`; replay($('message'));
  if (state.tour) go({ theme: m.theme, map: m.map, zone: m.zone });
  $('count').textContent = `${state.message + 1} / ${messages.length}`;
}
const setPaused = (p) => { state.paused = p; $('pause').textContent = p ? 'Play' : 'Pause'; };
$('message').onclick = () => { const m = messages[state.message]; go({ theme: m.theme, map: m.map, zone: m.zone }); };
$('prev').onclick = () => showMessage(-1);
$('next').onclick = () => showMessage(1);
$('pause').onclick = () => setPaused(!state.paused);
$('tour').onclick = $('drawer-tour').onclick = () => {
  state.tour = !state.tour;
  $('tour').textContent = $('drawer-tour').textContent = state.tour ? 'Stop story' : 'Play the story';
  $('app').classList.toggle('touring', state.tour);
  if (state.tour) { state.message = 0; setPaused(false); showMessage(); startTimer(); } else go({ theme: 'home', zone: null });
};
let timer;
const startTimer = () => { clearInterval(timer); timer = setInterval(() => { if (!state.paused && (state.tour || !phone.matches)) showMessage(1); }, 8000); };
calm.addEventListener('change', (e) => { if (e.matches) setPaused(true); });
startTimer();

const [startTheme, startZone] = location.hash.slice(1).split('/');
buildMap();
/* The map licence and the zone note must always be on screen */
$('credit').innerHTML = `<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">${esc(mapInfo.attribution)}</a> <span>Zone lines are provisional</span>`;
go({ theme: themes.some((t) => t.id === startTheme) ? startTheme : themes[0].id, zone: zoneById[startZone] ? startZone : null });
showMessage(); setPaused(state.paused);
