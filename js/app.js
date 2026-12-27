// Sokoni Ward dashboard. All content lives in /data; this file only draws it.
const load = (f) => fetch(`data/${f}`).then((r) => { if (!r.ok) throw new Error(`Could not load data/${f}`); return r.json(); });
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NONE = 'No data yet', NOT_ARRIVED = 'Some information did not arrive. Check your internet connection, then try again.';
/* Swahili. data/sw.json holds each English text with its Swahili, so the figures and sources stay in one place.
   Until a fluent speaker has checked it, the language button only shows when the address has ?sw. Then set SWAHILI_READY to true */
const SWAHILI_READY = false, offerSwahili = SWAHILI_READY || new URLSearchParams(location.search).has('sw');
const saved = () => { try { return localStorage.getItem('language'); } catch { return null; } };
const swahili = offerSwahili && saved() === 'sw';
const words = swahili ? await load('sw.json').catch(() => ({})) : {};
const say = (s, v = {}) => (words[s] ?? s).replace(/\{(\w+)\}/g, (whole, k) => v[k] ?? whole);
/* Only words people read are changed. Names used by the code, web addresses and search words stay as they are */
const CODE = new Set(['id', 'url', 'icon', 'color', 'image', 'source', 'noteSource', 'status', 'condition', 'type', 'theme', 'map', 'zone', 'maps', 'layers', 'keywords', 'glance', 'entries', 'shape', 'category', 'topic', 'attribution']);
const inWords = (o) => typeof o === 'string' ? words[o] ?? o : Array.isArray(o) ? o.map(inWords) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, CODE.has(k) && typeof v !== 'object' ? v : k === 'maps' || k === 'layers' || k === 'glance' || k === 'entries' ? v : inWords(v)])) : o;
if (swahili) {
  document.documentElement.lang = 'sw'; document.title = say(document.title);
  const text = document.createTreeWalker($('app'), NodeFilter.SHOW_TEXT);
  while (text.nextNode()) { const s = text.currentNode.data.trim(); if (words[s]) text.currentNode.data = words[s]; }
  document.querySelectorAll('[aria-label], [placeholder]').forEach((el) => ['aria-label', 'placeholder'].forEach((a) => { if (words[el.getAttribute(a)]) el.setAttribute(a, words[el.getAttribute(a)]); }));
}
document.querySelectorAll('[data-language]').forEach((b) => {
  b.hidden = !offerSwahili; b.textContent = swahili ? 'English' : 'Kiswahili'; b.lang = swahili ? 'en' : 'sw';
  b.onclick = () => { try { localStorage.setItem('language', swahili ? 'en' : 'sw'); } catch { /* private window: the choice cannot be kept */ } location.reload(); };
});
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const [themes, sources, allMessages, geo, mapInfo, spots, profiles, pictures, works] = await Promise.all(['themes.json', 'sources.json', 'messages.json', 'zones.geojson', 'map.json', 'places.json', 'profiles.json', 'layers.json', 'projects.json'].map((f) => load(f).then(inWords))).catch((error) => {
  /* Without its data the page cannot be drawn, so say so and offer another try */
  $('app').classList.add('failed'); $('lead').setAttribute('role', 'alert');
  $('question').textContent = say('The dashboard could not load');
  $('headline').textContent = say(NOT_ARRIVED);
  $('lead').insertAdjacentHTML('beforeend', `<button type="button" id="retry" class="full">${say('Try again')}</button>`);
  $('retry').onclick = () => location.reload();
  throw error;
});
/* The story has nine steps. Two more messages belong to one topic each and are not part of it */
const messages = allMessages.filter((m) => !m.topicOnly);
let message = messages[0];
const ward = geo.features.find((f) => f.properties.id === 'ward');
const zones = geo.features.filter((f) => f !== ward).map((f) => ({ ...f.properties, ring: f.geometry.coordinates[0] }));
const category = Object.fromEntries(spots.categories.map((c) => [c.id, c]));
/* Every circle on the projects map: one project can have more than one */
spots.places.forEach((p, i) => { p.id = `p${i}`; });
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
const wide = matchMedia('(min-width: 1240px)');
const side = matchMedia('(max-height: 480px) and (min-width: 560px) and (max-width: 960px)'); /* a phone held sideways: the panel sits beside the map */
/* The middle of the ward. Tablets use the point set in map.json */
const middle = (ring) => { const p = ring.map(frac); return [0, 1].map((i) => (Math.min(...p.map((a) => a[i])) + Math.max(...p.map((a) => a[i]))) / 2); };
const wardMiddle = middle(ward.geometry.coordinates[0]), home = () => (wide.matches || phone.matches ? wardMiddle : frac(mapInfo.home));
const state = { theme: themes[0].id, zone: null, map: themes[0].maps[0], view: { x: home()[0], y: home()[1], k: 1 }, message: 0, paused: calm.matches, tour: false, kind: 'all', hidden: new Set(), spot: null, group: null };
const picked = $('picked'); /* the chosen project, or a list of projects at one spot */
let size = 'small'; /* phone panel: small, half or full */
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
const fallback = () => phone.matches && size === 'small' ? [$('grow')] : [$('question'), $('tabs').querySelector('[aria-pressed=true]')];
function keepFocus(redraw, leaving) {
  const was = document.activeElement, box = was?.closest('#pictures, #details, #layers, #points, #compare'), keys = Object.entries(was?.dataset ?? {});
  redraw();
  if (!box || was.isConnected) return;
  const same = keys.length ? [...box.querySelectorAll('button')].find((b) => keys.every(([k, v]) => b.dataset[k] === v)) : null;
  focusFirst([same, box.querySelector('.back'), leaving && box.querySelector(`[data-go-zone="${leaving}"]`), ...fallback()]);
}
$('question').tabIndex = -1;

const icon = (path, size) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const withUnit = (v, unit) => v === null ? say('Not surveyed') : `${v.toLocaleString('en-KE')}${unit === '%' ? '%' : unit ? ` ${unit}` : ''}`;
const amount = (m, zone) => withUnit(m.values[zone], m.unit);
const picture = () => pictureById[state.map];
/* Is a place on the map inside a zone's outline? */
const inside = ([x, y], ring) => ring.reduce((hit, [xi, yi], i) => { const [xj, yj] = ring[(i || ring.length) - 1]; return (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi ? !hit : hit; }, false);
/* The picture put into words for one zone, and where that zone ranks */
const sentence = (p, z) => p.values[z.id] === null ? p.noData.replace('{zone}', z.name) : p.zoneText.replace('{zone}', z.name).replace('{v}', p.values[z.id].toLocaleString('en-KE'));
function rank(p, z) {
  const v = p.values[z.id], all = Object.values(p.values).filter((x) => x !== null), above = all.filter((x) => x > v).length, joint = all.filter((x) => x === v).length > 1 ? 'joint ' : '';
  const place = above && all.every((x) => x >= v) ? 'lowest' : `${['', 'second ', 'third ', 'fourth '][above]}highest`, words = say(`${place} of the ${all.length === 5 ? 'five' : 'three surveyed'} zones`);
  return joint ? say('joint {rank}', { rank: words }) : words;
}

let started = false;
function go(change) {
  Object.assign(state, { spot: null, group: null, kind: 'all' }, change);
  if (!change.map && (change.theme || !theme().maps.includes(state.map))) state.map = theme().maps[0];
  setMenu(false); setTab('summary'); setSize('small'); setReading(false); state.fit = true; setRail(false); showSources(false); closeKinds(); $('app').classList.remove('finding');
  if (change.theme && !state.tour) { const m = allMessages.find((x) => x.theme === change.theme); if (m) { if (!m.topicOnly) state.message = messages.indexOf(m); drawMessage(m); } } /* the bottom line follows the topic */
  /* Each topic or area is a step, so the Back button returns to the last one. The story does not add steps */
  const address = `#${state.theme}${state.zone ? `/${state.zone}` : ''}`;
  if (location.hash !== address) history[started && !state.tour ? 'pushState' : 'replaceState'](null, '', address);
  if ('zone' in change) {
    if (state.zone) { look(...fitZone(zoneById[state.zone])); } else look(...home(), 1);
  }
  draw();
}

/* Room for the ward: beside the card on wide screens, the whole map elsewhere */
const freeMap = () => { const m = $('map'); return wide.matches ? { w: m.clientWidth - 90, h: m.clientHeight - 130 } : phone.matches ? { w: m.clientWidth - 64, h: m.clientHeight - 116 } : { w: m.clientWidth - 110, h: m.clientHeight - 120 }; };
/* Centre a zone and zoom until it fills the map */
function fitZone(z) {
  const p = z.ring.map(frac), xs = p.map((a) => a[0]), ys = p.map((a) => a[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  if (wide.matches || phone.matches) { const room = freeMap(), el = $('layer'); return [(x0 + x1) / 2, (y0 + y1) / 2, Math.min(3, Math.max(1.05, Math.min(room.w / ((x1 - x0) * el.offsetWidth), room.h / ((y1 - y0) * el.offsetHeight))))]; }
  return [(x0 + x1) / 2, (y0 + y1) / 2, Math.min(2.7, Math.max(1.5, 0.78 / Math.max((x1 - x0) * 0.95, y1 - y0)))];
}
/* On the overview, a chosen zone shows its full profile */
const profile = () => (state.theme === 'home' && state.zone ? profiles.zones[state.zone] : null);

/* Map */
let drag = null, pinch = null, drawnAt = 0, moved = false;
function buildMap() {
  $('layer').innerHTML = `<img src="${mapInfo.image}" alt="${say('Street map of Sokoni Ward and Kilifi Creek')}" draggable="false">
    <img id="overlay" alt="" draggable="false">
    <svg class="lines" viewBox="0 0 ${mapInfo.width} ${mapInfo.height}" aria-hidden="true">
      ${zones.map((z) => `<path class="zone" data-zone="${z.id}" vector-effect="non-scaling-stroke" d="${pathOf(z.ring)}"/>`).join('')}
      <path id="mask" class="mask" fill-rule="evenodd"/>
      <path class="ward" vector-effect="non-scaling-stroke" d="${pathOf(ward.geometry.coordinates[0])}"/>
    </svg>
    ${mapInfo.labels.map((l) => `<span class="pin place${l.hideOnPhone ? ' wide' : ''}" data-at="${l.at}" style="${at(l.at)};--r:${l.rotate}deg">${esc(l.name)}</span>`).join('')}
    <div id="points"></div>
    ${zones.map((z) => `<button type="button" class="pin label" data-zone="${z.id}" style="${at(z.label)}"><span class="tag">${esc(z.name)}<small></small></span></button>`).join('')}`;
}
/* A picture that does not arrive must never look like "nothing here", so the colour key says so */
function pictureMissing() {
  $('map').classList.add('missing');
  $('key').innerHTML = `<p role="alert">${esc(say(NOT_ARRIVED))}</p><button type="button" data-retry>${say('Try again')}</button>`;
}
function look(x, y, k) {
  const half = 0.47 / k, keep = (v) => Math.min(1 - half, Math.max(half, v));
  /* The first view stays centred, but a finger can move it a little, to reach what the buttons cover */
  const near = (v, i, by) => Math.min(home()[i] + by, Math.max(home()[i] - by, v));
  state.view = k > 1 ? { x: keep(x), y: keep(y), k } : moved && phone.matches ? { x: near(x, 0, .16), y: near(y, 1, .22), k } : { x: home()[0], y: home()[1], k };
  const v = state.view;
  $('layer').style.transform = `translate(${-v.x * v.k * 100}%, ${-v.y * v.k * 100}%) scale(${v.k})`;
  $('layer').style.setProperty('--un', 1 / v.k);
  $('map').classList.toggle('zoomed', v.k > 1);
  if (!pinch && v.k !== drawnAt) drawSpots(); /* zooming changes which markers sit close together */
  else if (!drag) placeLabel();
}
/* Phones may zoom further, because their map starts smaller */
const maxZoom = () => Math.max(3.2, 2200 / $('layer').offsetWidth);
/* Move to one place. On phones it sits midway between the top buttons and the map credit */
const focusOn = (p, k) => { const [x, y] = frac(p.at), el = $('layer'); state.fit = false; look(x, y - (phone.matches ? 11 / el.offsetHeight / k : 0), k); };
/* Drag to move, pinch or use the buttons to zoom */
const fingers = new Map(), spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; };
$('map').addEventListener('pointerdown', (e) => {
  moved = false; fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size === 2) { pinch = { size: spread(), k: state.view.k }; drag = null; return; }
  drag = { x: e.clientX, y: e.clientY, view: { ...state.view } };
});
$('map').addEventListener('pointermove', (e) => {
  if (pinch && fingers.has(e.pointerId)) {
    fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size !== 2) return;
    moved = true; state.fit = false; $('map').classList.add('dragging');
    look(state.view.x, state.view.y, Math.min(maxZoom(), Math.max(1, pinch.k * spread() / pinch.size))); return;
  }
  if (!drag || !e.buttons) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!moved && Math.abs(dx) + Math.abs(dy) < 6) return;
  moved = true; if (drag.view.k === 1 && !phone.matches) return; /* nothing to move, and not a tap either */
  state.fit = false; $('map').classList.add('dragging');
  const el = $('layer'), k = drag.view.k;
  look(drag.view.x - dx / el.offsetWidth / k, drag.view.y - dy / el.offsetHeight / k, k);
});
for (const type of ['pointerup', 'pointerleave', 'pointercancel']) $('map').addEventListener(type, (e) => { fingers.delete(e.pointerId); if (fingers.size < 2) pinch = null; drag = null; $('map').classList.remove('dragging'); if (!pinch && state.view.k !== drawnAt) drawSpots(); else if (moved) placeLabel(); });
$('map').addEventListener('click', (e) => {
  if (!e.detail) moved = false; /* pressed with the keyboard */
  const spot = e.target.closest('[data-spot]')?.dataset.spot, group = e.target.closest('[data-group]')?.dataset.group;
  if (spot && !moved) { if (state.spot === spot) closePicked(); else choose(spot); return; }
  if (group && !moved) { openGroup(group.split(' ')); return; }
  const zone = e.target.closest('[data-zone]')?.dataset.zone;
  if (zone && !moved && !state.zone) go({ zone });
  moved = false;
});
const zoom = (f) => { state.fit = false; look(state.view.x, state.view.y, Math.min(maxZoom(), Math.max(1, state.view.k * f))); };
$('zoom-in').onclick = () => zoom(1.45);
$('zoom-out').onclick = () => zoom(1 / 1.45);
$('zoom-reset').onclick = () => go({ zone: null });

/* Drawing */
/* What the top of the page says: the ward, one zone's profile, or one zone on one topic */
function lead(t, p) {
  if (!state.zone) return t;
  const z = zoneById[state.zone], first = itemsIn(t, z.id)[0];
  if (profile()) return profile();
  if (p.parts) return { headline: `${sentence(p, z)}: ${p.parts[z.id].map((n, i) => `${n} ${p.partNames[i]}`).join(', ')}.`, figures: p.parts[z.id].slice(0, 3).map((n, i) => ({ value: String(n), label: say('in {x} condition', { x: p.partNames[i] }), source: p.source })) };
  if (p.compare) return { headline: `${sentence(p, z)}.`, figures: p.values[z.id] === null ? [] : [{ value: amount(p, z.id), label: say('in {zone}, {rank}', { zone: z.name, rank: rank(p, z) }), source: p.source }, { value: withUnit(p.ward, p.unit), label: p.wardLabel ?? say('for the whole ward'), source: p.source }] };
  return { headline: first ? `${z.name}: ${swahili || NAMES.test(first.title) ? first.title : first.title.charAt(0).toLowerCase() + first.title.slice(1)}` : say('Nothing has been published on this topic for {zone} yet', { zone: z.name }), figures: [] };
}
let drawnZone = null;
function draw() { keepFocus(drawAll, drawnZone); drawnZone = state.zone; }
/* The five areas side by side, highest first, next to the answer they support. The chosen area stays marked */
function compareAreas(t, p) {
  const ranked = p.compare, max = Math.max(...Object.values(p.values)), order = ranked ? [...zones].sort((a, b) => (p.values[b.id] ?? -1) - (p.values[a.id] ?? -1)) : zones;
  return `<h2>${esc(ranked ? p.title : say('What we know by area'))}</h2>${ranked ? '' : signs}${order.map((z) => {
    const v = p.values[z.id], list = itemsIn(t, z.id), first = list[0], on = state.zone === z.id;
    const said = ranked ? `<span class="area-bar">${v === null ? '' : `<i style="width:${(v / max) * 100}%"></i>`}</span><em class="${v === null ? 'none' : ''}">${amount(p, z.id)}</em>` : `<span class="area-says">${first ? dot(first.status) : ''}${esc(first?.title ?? say(NONE))}${list.length > 1 ? ` +${list.length - 1}` : ''}</span>`;
    return `<button type="button" class="area${ranked && v !== null && v === max ? ' top-area' : ''}" data-compare="${z.id}" aria-pressed="${on}"><b>${esc(z.name)}</b>${said}</button>`;
  }).join('')}${state.zone ? `<button type="button" class="all-areas" data-compare="">${say('← Whole ward')}</button>` : ''}`;
}
function drawAll() {
  const t = theme(), pro = profile(), p = picture(), top = lead(t, p), z = zoneById[state.zone];
  for (const id of ['areas', 'phone-areas']) $(id).querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.area === (state.zone ?? '')));
  
  $('area-now').textContent = z ? z.name : say('Whole ward'); $('picture-now').textContent = p.name;
  $('where').querySelector('b').textContent = z ? z.name : say('Whole ward');
  $('where').querySelector('small').textContent = pro ? say('Everything about this area') : t.name;
  $('question').textContent = t.question.replace('{area}', z ? z.name : say('Sokoni Ward'));
  $('themes').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.theme === t.id));
  if ($('headline').textContent !== top.headline) { $('headline').textContent = top.headline; replay($('lead')); replay($('figures')); }
  $('figures').innerHTML = top.figures.map((f) => `<div class="figure"><b>${esc(f.value)}</b>${tens(f.tens, f.shape)}<span>${esc(f.label)}</span></div>`).join('') + (pro ? `<div class="phone phone-card">${glance(z)}</div>` : z ? `${itemsIn(t, z.id).length ? `<div class="phone phone-card">${signs}${itemsIn(t, z.id).map(fact).join('')}</div>` : ''}` : '');
  $('compare').innerHTML = compareAreas(t, p);
  $('means').innerHTML = $('phone-means').innerHTML = `<b>${esc(p.name)}.</b> ${esc(p.means)} ${esc(!z ? p.wardNote : p.compare ? '' : `${sentence(p, z)}.`)}${p.dots ? ` ${say('Tap a number to see the projects there.')}` : ''}${p.figureMeans && !z ? `<span class="figure-note"> ${say('Figure on each area:')} ${esc(p.figureMeans)}.</span>` : ''}`;
  const main = top.figures[0]; $('lead-figure').hidden = !main; $('lead-figure').innerHTML = main ? `<b>${esc(main.value)}</b> <span>${esc(main.label)}</span>` : '';
  $('map').classList.toggle('dotted', !!p.dots || t.layers.length > 0); $('app').classList.toggle('many', t.maps.length > 1); $('shows').hidden = t.maps.length < 2;
  $('pictures').innerHTML = t.maps.map((id) => `<button type="button" data-map="${id}" aria-pressed="${state.map === id}">${esc(pictureById[id].name)}</button>`).join('');
  const used = [...new Set([p.source, ...top.figures.map((f) => f.source), ...(pro ? profiles.glance.map((id) => pictureById[id].source) : []), ...(!z ? [t.chart, t.chart2].filter(Boolean).flatMap((c) => [c.source, c.noteSource]).filter(Boolean) : []), ...(t.layers.length || pro ? [spots.source, ...spots.places.filter((s) => s.source && (!z || s.zone === z.id) && (pro || t.layers.includes(s.category))).map((s) => s.source)] : [])])];
  $('sources').innerHTML = `<button type="button" id="sources-button" aria-expanded="false" aria-controls="source-list">${say('Sources')} (${used.length})${icon('M6 15l6-6 6 6', 16)}</button><div id="source-list" class="source-list" hidden>${used.map(link).join('')}</div>`;
  $('phone-sources').innerHTML = `<p>${say('Where this information comes from')}</p>${used.map(link).join('')}<p>${say('Map:')} <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">${esc(mapInfo.attribution)}</a>. ${say('Zone lines are provisional')}.</p>`;
  for (const one of zones) document.querySelector(`.label[data-zone="${one.id}"] small`).textContent = p.compare ? amount(p, one.id) : '';
  /* A chosen zone is shown alone: everything outside its line is covered */
  $('map').classList.toggle('alone', !!z);
  $('mask').setAttribute('d', z ? `M-2700-1840H5400V3680H-2700Z${pathOf(z.ring)}` : '');
  document.querySelectorAll('.zone').forEach((el) => el.classList.toggle('on', el.dataset.zone === state.zone));
  document.querySelectorAll('.place').forEach((el) => { el.hidden = !!z && !inside(el.dataset.at.split(',').map(Number), z.ring); });
  if ($('overlay').getAttribute('src') !== p.image) { $('map').classList.add('waiting'); $('overlay').src = p.image; replay($('overlay')); }
  $('key').innerHTML = p.legend.map((g) => `<span><i style="background:${esc(g.color)}"></i>${esc(g.label)}</span>`).join('') + `<span class="several"><i>2</i>${say(p.dots ? 'Several projects' : 'Several places')}</span>${p.figureMeans && !z ? `<p class="figure-means"><b>${say('Figure on each area:')}</b> ${esc(p.figureMeans)}</p>` : ''}<p class="wide key-means">${esc(p.means)} ${esc(z ? '' : p.wardNote)}</p>`;
  if ($('map').classList.contains('missing')) pictureMissing();
  drawSpots();
  $('details').innerHTML = pro ? profileView(pro, zoneById[state.zone]) : state.zone ? zoneView(t, zoneById[state.zone]) : wardView(t, p);
  drawPicked(); /* redrawing the details removes the list, so put it back */
  replay($('details'));
}
/* Markers. The label beside a marker shows on wide screens; on phones the bottom panel shows the same words */
const pointById = (id) => works.points.find((x) => x.id === id) ?? spots.places.find((x) => x.id === id || x.name === id);
const showSeveral = () => $('key').classList.toggle('grouped', !!$('points').querySelector('[data-group]')); /* the colour key explains numbered circles when there are any */
const label = (p) => `<span>${esc(p.name)}${p.note ? `<small>${esc(p.note)}</small>` : ''}</span>`;
const pin = (p, id, kind, color, sign) => `<button type="button" class="pin spot ${kind}" data-spot="${esc(id)}" aria-label="${esc(p.note ? `${p.name}. ${p.note}` : p.name)}" aria-pressed="${state.spot === id}" style="${at(p.at)}${kind ? '' : `;--c:${color}`}">${kind ? `<i class="disc" style="background:${color}">${sign}</i>` : sign}${label(p)}</button>`;
const sign = (condition, size) => { const c = works.conditions[condition]; return `<i class="disc" style="background:${c.color}">${icon(c.icon, size)}</i>`; };
const signOf = (p, size) => p.condition ? sign(p.condition, size) : `<i class="disc" style="background:${category[p.category].color}">${icon(category[p.category].icon, size)}</i>`;
/* Join markers that would touch, nearest first, until every circle has room of its own */
function cluster(points, k) {
  const el = $('layer'), w = el.offsetWidth * k, h = el.offsetHeight * k, room = (phone.matches ? 45 : 36) ** 2;
  const all = points.map((p) => { const [x, y] = frac(p.at); return { x: x * w, y: y * h, points: [p] }; });
  for (;;) {
    let best = room, a = -1, b = -1;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const d = (all[i].x - all[j].x) ** 2 + (all[i].y - all[j].y) ** 2; if (d < best) { best = d; a = i; b = j; } }
    if (a < 0) return all.map((g) => ({ ...g, x: g.x / w, y: g.y / h }));
    const [g, o] = [all[a], all[b]], n = g.points.length, m = o.points.length;
    all[a] = { x: (g.x * n + o.x * m) / (n + m), y: (g.y * n + o.y * m) / (n + m), points: [...g.points, ...o.points] }; all.splice(b, 1);
  }
}
const groupPin = (g) => { const n = g.points.length, kinds = new Set(g.points.map((p) => p.category)), what = g.points[0].category ? 'places' : 'projects', one = kinds.size === 1 && category[[...kinds][0]]; /* a circle of one kind keeps that kind's colour */ return `<button type="button" class="pin spot group${state.group && g.points.every((p) => state.group.includes(p.id)) ? ' on' : ''}" data-group="${g.points.map((p) => p.id).join(' ')}" aria-label="${esc(say(one ? '{n} places, {kind}, close together. Open to see them.' : `{n} ${what} close together. Open to see them.`, { n, kind: one?.name }))}" style="left:${(g.x * 100).toFixed(3)}%;top:${(g.y * 100).toFixed(3)}%"><i class="disc"${one ? ` style="background:${one.color}"` : ''}>${n}</i><span>${say(`{n} ${what} close together`, { n })}</span></button>`; };
const markerOf = (id) => $('points').querySelector(`[data-spot="${CSS.escape(id)}"], [data-group~="${CSS.escape(id)}"]`);
/* The part of the map that is on screen, and what already sits on it */
function clearMap() {
  const box = (el) => el.getBoundingClientRect(), m = box($('map')), narrow = innerWidth < 1240;
  const card = wide.matches ? box($('lead')) : null;
  return { map: m, left: (card?.width ? card.right : m.left) + 6, right: m.right - 6, top: Math.max(m.top, narrow ? Math.max(box($('drawer')).bottom, box(document.querySelector('.top')).bottom) : 0) + 6, bottom: Math.min(m.bottom, innerHeight, box(document.querySelector('.messages')).top) - 6,
    taken: [document.querySelector('.zoom'), $('key'), $('credit'), $('sources'), ...(wide.matches ? document.querySelector('.tools').children : []), ...$('layers').children].map(box).filter((r) => r.width) };
}
const onScreen = (marker, c) => { const el = $('layer'), v = state.view; return [c.map.left + el.offsetLeft + (parseFloat(marker.style.left) / 100 - v.x) * v.k * el.offsetWidth, c.map.top + el.offsetTop + (parseFloat(marker.style.top) / 100 - v.y) * v.k * el.offsetHeight]; };
/* Put a label where all of it can be read: beside its marker, inside the map, clear of the buttons */
function placeLabel(marker = $('points').querySelector('[aria-pressed=true]')) {
  const text = marker?.querySelector(':scope > span');
  if (!text || phone.matches) return;
  const c = clearMap(), [x, y] = onScreen(marker, c), w = text.offsetWidth, h = text.offsetHeight, gap = marker.offsetWidth / 2 + 3, spotsFor = [];
  if (!w) return;
  const fit = (v, min, max) => Math.max(min, Math.min(max, v)), steps = (min, max) => Array.from({ length: Math.max(1, Math.ceil((max - min) / 8) + 1) }, (_, i) => Math.min(max, min + i * 8));
  for (const top of [y - gap - h, y + gap]) for (const left of [fit(x - w / 2, c.left, c.right - w), ...steps(c.left, c.right - w)]) spotsFor.push([left, top]);
  for (const left of [x + gap, x - gap - w]) for (const top of [fit(y - h / 2, c.top, c.bottom - h), ...steps(c.top, c.bottom - h)]) spotsFor.push([left, top]);
  const open = spotsFor.filter(([l, t]) => l >= c.left - 1 && t >= c.top - 1 && l + w <= c.right + 1 && t + h <= c.bottom + 1 && !c.taken.some((r) => l < r.right + 4 && l + w > r.left - 4 && t < r.bottom + 4 && t + h > r.top - 4));
  const far = ([l, t]) => Math.hypot(l + w / 2 - x, t + h / 2 - y);
  const [left, top] = open.sort((a, b) => far(a) - far(b))[0] ?? [fit(x - w / 2, c.left, c.right - w), fit(y - gap - h, c.top, c.bottom - h)];
  const edge = parseFloat(getComputedStyle(marker).borderLeftWidth);
  Object.assign(text.style, { left: `${left - x + marker.offsetWidth / 2 - edge}px`, top: `${top - y + marker.offsetHeight / 2 - edge}px` });
}
for (const type of ['pointerover', 'focusin']) $('layer').addEventListener(type, (e) => { const m = e.target.closest('.spot'); if (m) placeLabel(m); });
/* Choose a marker: a label beside it on wide screens, the bottom panel on phones */
function choose(id, zoomTo) {
  const p = pointById(id); id = p.id;
  state.spot = id; if (!state.group?.includes(id)) state.group = null;
  drawSpots();
  if (phone.matches) focusOn(p, Math.max(zoomTo ?? 1.7, state.view.k));
  else {
    const away = () => { const c = clearMap(), [x, y] = onScreen(markerOf(id), c); return x < c.left + 14 || x > c.right - 14 || y < c.top + 14 || y > c.bottom - 14; };
    if (zoomTo) focusOn(p, Math.max(zoomTo, state.view.k)); else if (away() && state.view.k > 1) focusOn(p, state.view.k);
    if (away()) $('map').scrollIntoView({ block: innerWidth < 1240 ? 'center' : 'nearest' });
    placeLabel();
  }
  if (phone.matches) focusFirst([picked.querySelector('h2')]);
}
/* A numbered circle zooms in until its projects come apart. If they never do, it lists them */
function openGroup(ids) {
  const points = ids.map(pointById), max = maxZoom(), el = $('layer'), from = $('points').contains(document.activeElement);
  if (state.view.k >= max - 0.01 || cluster(points, max).length === 1) {
    state.spot = null; state.group = ids; if (wide.matches) setPanel(true); drawSpots();
    if (phone.matches) focusOn({ at: points[0].at }, state.view.k); else if (innerWidth < 1240) picked.scrollIntoView({ block: 'center' }); else picked.scrollIntoView({ block: 'nearest' });
    focusFirst([picked.querySelector('h2')]); return;
  }
  state.spot = null; state.group = null; state.fit = false;
  const at = points.map((p) => frac(p.at)), xs = at.map((a) => a[0]), ys = at.map((a) => a[1]), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const room = freeMap(), fit = Math.min(room.w / ((x1 - x0) * el.offsetWidth || 1), room.h / ((y1 - y0) * el.offsetHeight || 1));
  let k = Math.min(max, Math.max(fit, state.view.k * 1.3));
  while (k < max && cluster(points, k).length === 1) k = Math.min(max, k * 1.2);
  look((x0 + x1) / 2, (y0 + y1) / 2, k); drawSpots();
  if (from) focusFirst([markerOf(ids[0])]);
}
function closePicked(toList) {
  const id = state.spot ?? state.group?.[0], list = toList === true;
  state.spot = null; if (!list) state.group = null;
  drawSpots(); focusFirst(list ? [picked.querySelector(`[data-pick="${id}"]`)] : [id && markerOf(id), ...fallback()]);
}
const CLOSE = `<button type="button" class="close" data-close aria-label="${say('Close')}">${icon('M6 6l12 12M18 6L6 18', 20)}</button>`;
const areaName = (p) => p.zone ? zoneById[p.zone].name : say('Outside the five areas');
let listAt = 0;
function drawPicked() {
  const p = state.spot && phone.matches ? pointById(state.spot) : null, list = p ? null : state.group, show = !!(p || list);
  if (phone.matches) { if (picked.parentElement !== $('sheet')) $('tabs').after(picked); } else if (picked.parentElement !== $('details')) $('details').prepend(picked);
  /* Closing a project puts the list back where it was */
  const was = $('app').classList.contains('picking'), now = phone.matches && show; if (now && !was) listAt = $('sheet').scrollTop;
  $('app').classList.toggle('picking', now); picked.hidden = !show; picked.classList.toggle('card', !phone.matches);
  const html = p ? `<div class="chosen" data-chosen="${esc(state.spot)}"><div class="picked-top"><h2 tabindex="-1">${esc(p.name)}</h2>${CLOSE}</div>
      <p class="state">${p.condition ? `${sign(p.condition, 13)}<b>${esc(p.condition === 'mixed' ? works.conditions.mixed.name : say('{x} condition', { x: works.conditions[p.condition].name }))}</b>` : `${signOf(p, 13)}<b>${esc(category[p.category].name)}</b>`}<span>${esc(areaName(p))}</span></p>${p.note ? `<p>${esc(p.note)}</p>` : ''}
      ${state.group ? `<button type="button" class="back-list" data-back>${say('← Back to the list ({n})', { n: state.group.length })}</button>` : ''}</div>`
    : list ? `<div class="picked-top"><h2 tabindex="-1">${say(pointById(list[0]).category ? 'Places at this spot ({n})' : 'Projects at this spot ({n})', { n: list.length })}</h2>${CLOSE}</div>${list.map(pointById).map((q) => `<button type="button" class="project" data-pick="${q.id}" aria-pressed="${state.spot === q.id}">${signOf(q, 12)}<span><b>${esc(q.name)}</b><small>${esc(q.note ?? category[q.category].name)}</small></span></button>`).join('')}` : '';
  if (picked.dataset.shown !== html) { picked.innerHTML = html; picked.dataset.shown = html; if (phone.matches) $('sheet').scrollTop = was && !now ? listAt : 0; }
}
picked.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  e.stopPropagation();
  if (b.dataset.pick) choose(b.dataset.pick); else closePicked('back' in b.dataset);
});
function drawSpots() { keepFocus(drawPins); }
/* The kinds of place are folded behind one button, so they do not cover the map until asked for */
let kindsOpen = false;
function closeKinds() { kindsOpen = false; const d = $('layers').querySelector('.kinds'); if (d) d.open = false; }
const wrapKinds = (list, on) => !list.length ? '' : `<details class="kinds"${kindsOpen ? ' open' : ''}><summary>${say(phone.matches ? 'Places ({n} kinds)' : 'Places on the map ({n} kinds)', { n: on < list.length ? say('{on} of {n}', { on, n: list.length }) : list.length }).replace('(1 kinds)', '(1 kind)')}</summary>${list.join('')}</details>`;
function drawPins() {
  drawnAt = state.view.k;
  $('map').classList.toggle('spotted', !!state.spot);
  const t = theme(), here = (p) => !state.zone || p.zone === state.zone, count = (c) => spots.places.filter((p) => p.category === c && here(p)).length;
  const dots = picture().dots, seen = works.points.filter((p) => here(p));
  $('layers').innerHTML = dots
    ? `<select class="kind" aria-label="${say('Choose a kind of project')}">${[{ id: 'all', name: say('All projects') }, { id: IDLE, name: say('Not in use') }, ...works.types].map((k) => [k, new Set(seen.filter((p) => ofKind(p, k.id)).map((p) => p.project)).size]).filter(([, n]) => n).map(([k, n]) => `<option value="${k.id}"${state.kind === k.id ? ' selected' : ''}>${esc(k.name)} (${n})</option>`).join('')}</select>`
    : wrapKinds((profile() ? [] : t.layers.filter(count)).map((c) => `<button type="button" class="cat" data-layer="${c}" aria-pressed="${!state.hidden.has(c)}"><i class="badge" style="background:${category[c].color}">${icon(category[c].icon, 14)}</i>${esc(category[c].name)} ${count(c)}</button>`), t.layers.filter((c) => count(c) && !state.hidden.has(c)).length);
  if (dots) {
    const shown = seen.filter((p) => ofKind(p, state.kind)), chosen = shown.find((p) => p.id === state.spot);
    $('points').innerHTML = cluster(shown.filter((p) => p !== chosen), state.view.k).map((g) => g.points.length > 1 ? groupPin(g) : g.points[0]).concat(chosen ?? []).map((p) => {
      if (typeof p === 'string') return p;
      const c = works.conditions[p.condition];
      return pin(p, p.id, 'work', c.color, icon(c.icon, 12));
    }).join('');
    showSeveral(); drawPicked(); placeLabel();
    return;
  }
  const places = spots.places.filter((p) => here(p) && (profile() || (t.layers.includes(p.category) && !state.hidden.has(p.category)))), chosen = places.find((p) => p.id === state.spot);
  $('points').innerHTML = cluster(places.filter((p) => p !== chosen), state.view.k).map((g) => g.points.length > 1 ? groupPin(g) : g.points[0]).concat(chosen ?? [])
    .map((p) => typeof p === 'string' ? p : pin(p, p.id, '', category[p.category].color, icon(category[p.category].icon, 14))).join('');
  showSeveral(); drawPicked(); placeLabel();
}
$('layers').addEventListener('pointerdown', (e) => e.stopPropagation());
$('layers').addEventListener('click', (e) => {
  e.stopPropagation();
  if (e.target.closest('summary')) kindsOpen = !e.target.closest('details').open;
  const b = e.target.closest('button'), c = b?.dataset.layer; if (!b) return;
  if (!state.hidden.delete(c)) state.hidden.add(c);
  state.spot = state.group = null; drawSpots();
});
$('layers').addEventListener('change', (e) => { state.kind = e.target.value; state.spot = state.group = null; drawSpots(); $('layers').querySelector('select').focus(); });
$('pictures').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { state.map = b.dataset.map; state.spot = state.group = null; draw(); } });
function showSpot(p) {
  go({ theme: themes.find((t) => t.layers.includes(p.category)).id, zone: null });
  state.hidden.clear(); choose(p.name, 2.4);
}
/* Not in use: every entry the county list has for the project says so. This is the 21 in the headline */
const IDLE = 'idle', idle = (project) => project.entries.every((e) => e.status.endsWith('not in use'));
const ofKind = (p, kind) => kind === 'all' || (kind === IDLE ? idle(p.project) : p.type === kind);
/* The full project list, by kind. A name opens its circle on the map */
function projectList(z) {
  const row = (q, spot) => { const inner = `<i class="dot" style="background:${works.conditions[q.condition].color}"></i><span><b>${esc(q.name)}</b><small>${esc(q.note)}</small></span>`; return spot ? `<button type="button" class="project" data-project="${spot.id}">${inner}</button>` : `<div class="project">${inner}</div>`; };
  const folds = works.types.map((k) => [k, works.projects.filter((q) => q.type === k.id).map((q) => [q, works.points.find((s) => s.project === q && (!z || s.zone === z.id))]).filter(([, s]) => s)]).filter(([, l]) => l.length)
    .map(([k, l]) => `<details class="fold"><summary>${esc(k.name)} (${l.length})</summary>${l.map(([q, s]) => row(q, s)).join('')}</details>`).join('');
  const off = works.projects.filter((q) => !q.spots.length);
  const unused = works.projects.filter(idle).map((q) => [q, works.points.find((s) => s.project === q && (!z || s.zone === z.id))]).filter(([, s]) => s || !z);
  const unusedFold = unused.length ? `<details class="fold"><summary>${say('Not in use')} (${unused.length})</summary>${unused.map(([q, s]) => row(q, s)).join('')}</details>` : '';
  return `<div class="card"><h2>${z ? esc(say('Projects in {zone}', { zone: z.name })) : say('Find a project')}</h2><p class="unit">${say('Tap a name to see it on the map')}</p>${unusedFold}${folds}${z ? '' : `<details class="fold"><summary>${say('Outside this map ({n})', { n: off.length })}</summary>${off.map((q) => row(q)).join('')}</details>`}</div>`;
}
const isolate = (p, k) => { state.kind = 'all'; choose(p.id, k); };
function metric(m) {
  const max = Math.max(...Object.values(m.values)), wide = (v) => `width:${(v / max) * 100}%`;
  return `<div class="card"><h2>${esc(m.title)}</h2>${zones.map((z) => { const v = m.values[z.id]; return `<button type="button" class="row${v === max ? ' most' : ''}" data-go-zone="${z.id}"><b>${esc(z.name)}</b><span class="track">${m.parts ? m.parts[z.id].map((n, i) => `<i style="${wide(n)};background:${m.partColors[i]}"></i>`).join('') : `<i style="${wide(v ?? 0)}"></i>`}</span><em>${amount(m, z.id)}</em></button>`; }).join('')}</div>`;
}
function glance(z) {
  return `<h2>${esc(say('{zone} at a glance', { zone: z.name }))}</h2>${profiles.glance.map((id) => pictureById[id]).map((p) => {
    const max = Math.max(...Object.values(p.values), p.ward), pc = (v) => `${(v / max) * 100}%`;
    return `<div class="compare"><span>${esc(p.title)}</span><b>${amount(p, z.id)}</b><div class="track">${p.values[z.id] === null ? '' : `<i style="width:${pc(p.values[z.id])}"></i><u style="left:${pc(p.ward)}"></u>`}</div><small>${say(p.wardLabel ? 'Surveyed' : 'Ward')} ${withUnit(p.ward, p.unit)}</small></div>`;
  }).join('')}`;
}
/* "!" for a problem, "i" for information, with the same words for screen readers */
const STATUS = { challenge: say('Problem reported'), info: say('Information') };
const dot = (status) => `<i class="dot ${status ?? 'none'}">${STATUS[status] ? `<span class="sr">${STATUS[status]}: </span>` : ''}</i>`;
const signs = `<p class="signs"><span><i class="dot challenge"></i>${STATUS.challenge}</span><span><i class="dot info"></i>${STATUS.info}</span></p>`;
function wardView(t, p) {
  return `${p.parts ? metric(p) : ''}${p.dots ? projectList() : ''}${[t.chart, t.chart2].filter(Boolean).map(chart).join('')}${t.gaps.length ? gaps(t.gaps) : ''}`;
}
function chart(c) {
  const max = Math.max(...c.rows.map((r) => r.value));
  return `<div class="card"><h2>${esc(c.title)}</h2><p class="unit">${esc(c.unit)}${c.note ? `. ${esc(c.note)}` : ''}</p>${c.rows.map((r, i) => `<div class="bar${i === c.highlight ? ' on' : ''}"><span>${esc(r.label)}</span><div class="track"><i style="width:${(r.value / max) * 100}%"></i></div><em>${r.value.toLocaleString('en-KE')}</em></div>`).join('')}</div>`;
}
const gaps = (list) => `<div class="card gaps"><h2>${say('What we still do not know')}</h2><ul>${list.map((g) => `<li>${esc(g)}</li>`).join('')}</ul></div>`;
const fact = (i) => `<div class="fact">${dot(i.status)}<div><h3>${esc(i.title)}</h3><p>${esc(i.detail)}${i.source === 'un' ? ` ${say('(Surveyed settlement only.)')}` : ''} ${link(i.source)}</p></div></div>`;
function profileView(pro, z) {
  const here = spots.places.filter((p) => p.zone === z.id), seen = new Set();
  const places = spots.categories.map((c) => [c, here.filter((p) => p.category === c.id)]).filter(([, l]) => l.length)
    .map(([c, l]) => `<div class="amenity"><b>${esc(c.name)}</b><div>${l.map((p) => `<button type="button" data-show="${esc(p.name)}">${esc(p.name)}</button>`).join('')}</div></div>`).join('');
  const all = themes.flatMap((t) => itemsIn(t, z.id)).filter((i) => i.topic && !seen.has(i.title) && seen.add(i.title));
  const parts = profiles.sections.map((s) => [s, all.filter((i) => i.topic === s.id)]).filter(([, l]) => l.length)
    .map(([s, l]) => `<details class="fold"><summary>${esc(s.name)}</summary>${l.map(fact).join('')}</details>`).join('');
  return `<div class="card"><button type="button" class="back" data-go-zone="">${say('← Whole ward')}</button><h2 class="zone-name">${esc(z.name)}</h2><p class="zone-about">${esc(z.about)}</p><div class="desk-only">${glance(z)}</div>
    <details class="fold"><summary>${say('Places on the map')}</summary>${places || `<p class="note">${say('No places are mapped in this zone yet.')}</p>`}</details>${parts}
    <details class="fold"><summary>${say('Across the town')}</summary>${profiles.townWide.map((n) => `<p class="note">${esc(n.text)} ${link(n.source)}</p>`).join('')}</details>
    ${gaps(pro.gaps)}</div>`;
}
function zoneView(t, z) {
  const facts = itemsIn(t, z.id).map(fact).join('') || `<p class="fact">${say('No published information was found for this zone on this theme.')}</p>`;
  return `<div class="card"><button type="button" class="back" data-go-zone="">${say('← Whole ward')}</button><h2 class="zone-name">${esc(z.name)}</h2><p class="zone-about">${esc(z.about)}</p>${signs}${facts}
    <button type="button" class="full" data-go-theme="home">${esc(say('Everything about {zone}', { zone: z.name }))}</button></div>${picture().dots ? projectList(z) : ''}`;
}
$('details').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.show || b.dataset.project) {
    const show = () => { if (b.dataset.project) isolate(works.points.find((x) => x.id === b.dataset.project), 2.6);
    else choose(b.dataset.show, 2.3); };
    show();
    if (!phone.matches && innerWidth < 1240) $('map').scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
    return;
  }
  if ('goZone' in b.dataset) go({ zone: b.dataset.goZone || null }); else if (b.dataset.goTheme) go({ theme: b.dataset.goTheme, zone: state.zone });
});

$('compare').addEventListener('click', (e) => { const b = e.target.closest('[data-compare]'); if (!b) return; const id = b.dataset.compare; go({ zone: id && id !== state.zone ? id : null, map: state.map }); });

/* Area picker: beside the map on wide screens, in the menu on phones */
const areas = [{ id: '', name: say('Whole ward') }, ...zones];
$('areas').innerHTML = areas.map((z) => `<button type="button" data-area="${z.id}">${esc(z.name)}</button>`).join('');
$('phone-areas').innerHTML = $('areas').innerHTML;
const pickArea = (id) => go({ zone: id || null, map: state.map });
for (const id of ['areas', 'phone-areas']) $(id).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pickArea(b.dataset.area); });

/* Themes */
$('themes').innerHTML = themes.map((t) => `<button type="button" class="topic" data-theme="${t.id}">${icon(t.icon, 20)}<span class="long">${esc(t.name)}</span><span class="short">${esc(t.short)}</span></button>`).join('');
$('themes').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { go({ theme: b.dataset.theme }); } });

/* Wide screens: topic names, menus on the map, the details panel, sources, and the map on its own */
function setRail(on) { $('app').classList.toggle('rail-open', on); $('rail').setAttribute('aria-expanded', on); }
$('rail').onclick = () => setRail(!$('app').classList.contains('rail-open'));
const menus = [...document.querySelectorAll('[data-menu]')];
const setMap = (name) => menus.forEach((b) => { const on = b.dataset.menu === name; b.setAttribute('aria-expanded', on); b.parentElement.classList.toggle('open', on); });
menus.forEach((b) => {
  b.onclick = () => { const on = b.getAttribute('aria-expanded') !== 'true'; if (on) setSize('small'); setMap(on ? b.dataset.menu : null); if (on) focusFirst([$(b.dataset.menu).querySelector('[aria-pressed=true]')]); };
  $(b.dataset.menu).addEventListener('click', (e) => { if ((wide.matches || phone.matches) && e.target.closest('button')) { setMap(null); b.focus({ preventScroll: true }); } });
});
function setPanel(on) { $('app').classList.toggle('panel-open', on); $('panel-open').setAttribute('aria-expanded', on); $('panel-open').textContent = say(on ? 'Hide details' : 'See details'); if (state.zone && !state.spot) look(...fitZone(zoneById[state.zone])); }
$('panel-open').onclick = () => { const on = !$('app').classList.contains('panel-open'); setPanel(on); if (on) $('sheet').scrollTop = 0; };
$('panel-close').onclick = () => { setPanel(false); $('panel-open').focus({ preventScroll: true }); };
function showSources(on) { const b = $('sources-button'); if (!b) return; b.setAttribute('aria-expanded', on); $('source-list').hidden = !on; }
$('sources').addEventListener('click', (e) => { if (e.target.closest('#sources-button')) showSources($('source-list').hidden); });
function setMapOnly(on) { $('app').classList.toggle('map-alone', on); $('map-only').setAttribute('aria-pressed', on); $('map-only').textContent = say(on ? 'Show everything' : 'Map only'); }
$('map-only').onclick = () => setMapOnly(!$('app').classList.contains('map-alone'));
document.addEventListener('click', (e) => {
  if (!e.target.isConnected) return;
  if (!e.target.closest('.pick')) setMap(null);
  if (!e.target.closest('#sources')) showSources(false);
  if (!e.target.closest('#drawer')) setRail(false);
  closeKinds(); /* clicks inside the list do not reach here */
});
/* Escape closes the last small thing that was opened. Returns true when it closed something */
function closeSmall() {
  const menu = menus.find((b) => b.getAttribute('aria-expanded') === 'true');
  if (menu) { setMap(null); menu.focus({ preventScroll: true }); return true; }
  if ($('sources-button')?.getAttribute('aria-expanded') === 'true') { showSources(false); $('sources-button').focus({ preventScroll: true }); return true; }
  if (kindsOpen) { closeKinds(); $('layers').querySelector('summary').focus({ preventScroll: true }); return true; }
  if ($('app').classList.contains('rail-open')) { setRail(false); $('rail').focus({ preventScroll: true }); return true; }
  return false;
}
wide.addEventListener('change', () => { setMap(null); setMapOnly(false); go({ zone: state.zone, map: state.map }); });

/* Phone: side menu, tabs and panel size */
/* While the menu is open, nothing behind it can be reached. Focus moves in, and back to the menu button on closing */
function setMenu(on) {
  if (on === $('app').classList.contains('menu-open')) return;
  const inMenu = $('drawer').contains(document.activeElement);
  $('app').classList.toggle('menu-open', on); $('menu').setAttribute('aria-expanded', on);
  document.querySelectorAll('.top, .main, .messages').forEach((el) => { el.inert = on; });
  if (on) $('menu-close').focus({ preventScroll: true }); else if (inMenu || document.activeElement === document.body) $('menu').focus({ preventScroll: true });
}
phone.addEventListener('change', () => { setMenu(false); go({ zone: state.zone, map: state.map }); });
side.addEventListener('change', () => setSize('small'));
function setTab(name) { for (const n of ['summary', 'details', 'sources']) $('app').classList.toggle(`tab-${n}`, n === name); $('tabs').querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === name)); $('sheet').scrollTop = 0; }
/* The phone panel: small shows the answer, half and full show the rest. Held sideways it is always open */
const SIZES = ['small', 'half', 'full'];
/* It glides from the height it has now. from = 0 means no glide */
function setSize(name, from = $('sheet').offsetHeight) {
  const had = document.activeElement; size = side.matches ? 'half' : name;
  for (const n of SIZES) $('app').classList.toggle(`size-${n}`, n === size);
  $('grow').setAttribute('aria-expanded', size !== 'small'); $('grow').setAttribute('aria-label', say(size === 'small' ? 'More about this' : 'Show more text'));
  const to = $('sheet').offsetHeight;
  if (from && phone.matches && !side.matches && !calm.matches && Math.abs(to - from) > 2) $('sheet').animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 300, easing: 'cubic-bezier(.2, .7, .2, 1)' });
  if (phone.matches && (had === $('grow') || had === $('shrink'))) focusFirst([had, $('grow'), $('shrink')]);
}
const step = (n) => setSize(SIZES[Math.max(0, Math.min(2, SIZES.indexOf(size) + n))]);
/* Pull the panel up or down with a finger */
let pull = null, pulled = false;
$('sheet').addEventListener('pointerdown', (e) => {
  pulled = false;
  if (phone.matches && !side.matches && !$('app').classList.contains('picking') && (size === 'small' || e.target.closest('#tabs'))) pull = { y: e.clientY, h: $('sheet').offsetHeight, from: SIZES.indexOf(size), by: 0 };
});
window.addEventListener('pointermove', (e) => {
  if (!pull) return;
  pull.by = pull.y - e.clientY; if (!pulled && Math.abs(pull.by) < 8) return;
  if (!pulled) { pulled = true; if (size === 'small' && pull.by > 0) setSize('half', 0); }
  $('sheet').style.height = `${Math.max(60, Math.min($('sheet').parentElement.offsetHeight * 0.82, pull.h + pull.by))}px`;
});
for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => {
  if (pull && pulled) { const far = Math.abs(pull.by), steps = far > $('sheet').parentElement.offsetHeight * 0.5 ? 2 : far > 36 ? 1 : 0; const h = $('sheet').offsetHeight; $('sheet').style.height = ''; setSize(SIZES[Math.max(0, Math.min(2, pull.from + Math.sign(pull.by) * steps))], h); }
  pull = null;
});
$('sheet').addEventListener('click', (e) => { if (pulled) { pulled = false; e.stopPropagation(); e.preventDefault(); } }, true); /* a pull is not a tap */
$('lead').addEventListener('click', () => { if (phone.matches && size === 'small') setSize('half'); });
$('menu').onclick = $('where').onclick = () => setMenu(true);
$('menu-close').onclick = $('scrim').onclick = () => setMenu(false);
$('grow').onclick = () => step(1);
$('shrink').onclick = () => step(-1);
$('tabs').addEventListener('click', (e) => { const tab = e.target.closest('[data-tab]')?.dataset.tab; if (tab) setTab(tab); });
$('find').onclick = () => { if ($('app').classList.toggle('finding')) $('search').focus(); else closeSearch(); };
document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if ($('app').classList.contains('menu-open')) setMenu(false); else if (closeSmall()) return; else if ((state.spot || state.group) && e.target !== $('search')) closePicked(); else if ($('app').classList.contains('map-alone')) setMapOnly(false); else if (phone.matches && size !== 'small' && e.target !== $('search')) setSize('small'); });

/* Search */
let found = [];
function search() {
  const q = $('search').value.trim().toLowerCase(), split = (s) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean), words = split(q);
  /* Every word typed must start a word in the text, so "choo" does not find "school" */
  const hit = (...s) => { const text = split(s.join(' ')); return words.length > 0 && words.every((w) => text.some((t) => t.startsWith(w))); };
  const says = (t) => t.items.filter((i) => hit(i.title, i.detail)).length; /* the topic with most to say on it comes first */
  /* Broad answers first: areas and topics, then places, facts and single projects */
  found = !q ? [] : [
    ...zones.filter((z) => hit(z.name, z.keywords)).slice(0, 2).map((z) => ({ name: z.name, sub: say('Area'), to: { theme: 'home', zone: z.id } })),
    ...themes.filter((t) => hit(t.name, t.keywords, t.question)).sort((a, b) => says(b) - says(a)).slice(0, 2).map((t) => ({ name: t.name, sub: say('Topic'), to: { theme: t.id, zone: null } })),
    ...spots.places.filter((p) => !p.note && hit(p.name) || (!p.note && q.length > 3 && hit(category[p.category].name))).slice(0, 3).map((p) => ({ name: p.name, sub: say('{kind} in {zone}', { kind: category[p.category].name, zone: zoneById[p.zone].name }), spot: p })),
    ...themes.filter((t) => t.id !== 'home').flatMap((t) => t.items.filter((i) => hit(i.title, i.detail)).map((i) => ({ name: `${i.title}, ${zoneById[i.zone].name}`, sub: t.name, to: { theme: t.id, zone: i.zone } }))).slice(0, 2),
    ...works.projects.filter((p) => q.length > 2 && hit(p.name)).slice(0, 4).map((p) => { const s = works.points.find((x) => x.project === p); return { name: p.name, sub: s ? (s.zone ? say('County project in {zone}', { zone: zoneById[s.zone].name }) : say('County project, outside the five areas')) : say('County project, outside this map'), project: s, off: !s }; }),
  ].slice(0, 8);
  $('found').textContent = q ? say('{n} found', { n: found.length }) : '';
  $('results').hidden = !q;
  $('results').innerHTML = found.map((r, n) => `<button type="button" data-n="${n}"><b>${esc(r.name)}</b><small>${esc(r.sub)}</small></button>`).join('') || `<p>${say('Nothing found. Try “water” or “Kibaoni”.')}</p>`;
}
const open = (r) => { closeSearch(); if (r.spot) showSpot(r.spot); else if (r.to) go(r.to); else { go({ theme: 'proj', zone: null, map: 'works' }); if (r.off) { setTab('details'); setSize('half'); } else isolate(r.project, 2.6); } if (!document.activeElement?.offsetParent) focusFirst(fallback()); };
const closeSearch = () => { $('search').value = ''; search(); };
$('search').addEventListener('input', search);
$('search').addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSearch(); if (e.key === 'Enter' && found[0]) open(found[0]); });
$('results').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) open(found[b.dataset.n]); });
document.addEventListener('click', (e) => { if (!e.target.closest('.search')) $('results').hidden = true; });

/* Message carousel */
function showMessage(step = 0) {
  state.message = (state.message + step + messages.length) % messages.length;
  const m = messages[state.message]; drawMessage(m);
  if (state.tour) go({ theme: m.theme, map: m.map, zone: m.zone });
}
function drawMessage(m) {
  message = m;
  $('message').innerHTML = `<b>${esc(m.tag)}</b>${esc(m.text)}`; replay($('message'));
  $('count').textContent = m.topicOnly ? '' : `${messages.indexOf(m) + 1} / ${messages.length}`;
}
const setPaused = (p) => { state.paused = p; $('pause').textContent = say(p ? 'Play' : 'Pause'); };
/* On phones the message is one line. The first tap shows all of it, the next opens its topic */
function setReading(on) { $('app').classList.toggle('reading', on); if (phone.matches) $('message').setAttribute('aria-expanded', on || state.tour); else $('message').removeAttribute('aria-expanded'); }
$('message').onclick = () => { if (phone.matches && !state.tour && $('message').scrollWidth > $('message').clientWidth + 1) return setReading(true); const m = message; go({ theme: m.theme, map: m.map, zone: m.zone }); };
$('prev').onclick = () => showMessage(-1);
$('next').onclick = () => showMessage(1);
$('pause').onclick = () => setPaused(!state.paused);
$('tour').onclick = $('drawer-tour').onclick = () => {
  state.tour = !state.tour;
  $('tour').querySelector('span').textContent = $('drawer-tour').textContent = say(state.tour ? 'Stop story' : 'Play the story');
  $('app').classList.toggle('touring', state.tour);
  $('message').setAttribute('aria-live', state.tour ? 'polite' : 'off'); $('headline').setAttribute('aria-live', state.tour ? 'off' : 'polite');
  if (state.tour) { state.message = 0; setPaused(false); showMessage(); startTimer(); } else go({ theme: 'home', zone: null });
};
let timer;
const startTimer = () => { clearInterval(timer); timer = setInterval(() => { if (!state.paused && state.tour) showMessage(1); }, 8000); };
calm.addEventListener('change', (e) => { if (e.matches) setPaused(true); });
startTimer();

const fromAddress = () => { const [t, z] = location.hash.slice(1).split('/'); return { theme: themes.some((x) => x.id === t) ? t : themes[0].id, zone: zoneById[z] ? z : null }; };
buildMap();
$('overlay').addEventListener('load', () => { $('map').classList.remove('waiting'); if ($('map').classList.contains('missing')) { $('map').classList.remove('missing'); draw(); } });
$('overlay').addEventListener('error', () => { $('map').classList.remove('waiting'); pictureMissing(); });
$('key').addEventListener('click', (e) => { if (!e.target.closest('[data-retry]')) return; $('map').classList.add('waiting'); $('overlay').removeAttribute('src'); $('overlay').src = picture().image; });
/* The map licence and the zone note must always be on screen */
$('credit').innerHTML = `<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">${esc(mapInfo.attribution)}</a> <span>${say('Zone lines are provisional')}</span>`;
go(fromAddress()); started = true;
window.addEventListener('popstate', () => { if (!state.tour) go(fromAddress()); }); /* Back, Forward, or a link such as #proj/kibaoni typed while the page is open */
setPaused(state.paused);
/* The map changes size with the window and the phone panel, so markers are grouped again */
let mapSize = '';
new ResizeObserver(() => requestAnimationFrame(() => {
  const now = `${$('layer').offsetWidth} ${$('map').clientHeight}`;
  if (now === mapSize) return; mapSize = now;
  if (state.fit && state.zone && phone.matches) look(...fitZone(zoneById[state.zone]));
  drawSpots();
  if (phone.matches && state.spot) focusOn(pointById(state.spot), state.view.k); else placeLabel();
})).observe($('map'));
