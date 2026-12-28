// The map. One camera (scale and position) moves the picture, the zone lines, the markers and every label together.
// Positions are kept in "picture pixels": pixels of the full-size base map, 2700 by 1840.
import { PALMS } from './palms-at.js';
import { landmarks } from './landmarks.js';
import { $, esc, say, mapInfo, zones, wardRing, spots, wide, tablet, rem } from './data.js';

const map = $('map'), layer = $('layer'), pins = $('pins');
const W = mapInfo.width, H = mapInfo.height;
/* Small screens get the half-size base map, a third of the download */
export const small = Math.min(innerWidth, screen.width) < 760, DRAWN_WIDTH = small ? W / 2 : W;

/* ---------- From longitude and latitude to picture pixels (Web Mercator, as the pictures were made) ---------- */
const mercator = ([lon, lat]) => [lon, Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))];
const northWest = mercator(mapInfo.northWest), southEast = mercator(mapInfo.southEast);
export const at = (place) => {
  const [x, y] = mercator(place);
  return [((x - northWest[0]) / (southEast[0] - northWest[0])) * W, ((y - northWest[1]) / (southEast[1] - northWest[1])) * H];
};
const METRES_PER_PIXEL = ((mapInfo.southEast[0] - mapInfo.northWest[0]) * 111320 * Math.cos((mapInfo.home[1] * Math.PI) / 180)) / W;

/* ---------- The shapes that can be lit: '' is the ward, an area id, or 'town' ----------
   'town' is a circle round every mapped bank and market. The Shops topic opens on it. */
const shapes = new Map([['', wardRing.map(at)], ...zones.map((z) => [z.id, z.ring.map(at)])]);
{
  const shops = spots.places.filter((p) => ['bank', 'market'].includes(p.category)).map((p) => at(p.at));
  const middle = [0, 1].map((i) => (Math.min(...shops.map((p) => p[i])) + Math.max(...shops.map((p) => p[i]))) / 2);
  const reach = Math.max(...shops.map(([x, y]) => Math.hypot(x - middle[0], y - middle[1]))) + 46;
  shapes.set('town', Array.from({ length: 72 }, (_, i) => [middle[0] + reach * Math.cos((i / 36) * Math.PI), middle[1] + reach * Math.sin((i / 36) * Math.PI)]));
}
const path = (id) => 'M' + shapes.get(id).map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z';
const bounds = (id) => { const s = shapes.get(id), xs = s.map((p) => p[0]), ys = s.map((p) => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
export const inside = ([x, y], id) => {
  const ring = shapes.get(id); let hit = false;
  ring.forEach(([xi, yi], i) => { const [xj, yj] = ring[(i || ring.length) - 1]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit; });
  return hit;
};

/* ---------- What the map is made of ----------
   Bottom to top: land beyond the picture, base map, hatching for "Not surveyed", the picture with the data, lines, labels. */
layer.style.width = `${DRAWN_WIDTH}px`;
layer.style.height = `${(DRAWN_WIDTH * H) / W}px`;
const lines = (inner, name) => `<svg class="${name}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${inner}</svg>`;
const street = small ? 'assets/basemap-small.webp' : mapInfo.image;
/* The street map twice: tinted with the light of the topic, and once more, in its own colours, cut out along the ward */
const cut = shapes.get('').map(([x, y]) => `${((x / W) * 100).toFixed(3)}% ${((y / H) * 100).toFixed(3)}%`).join(',');
layer.innerHTML = lines('<defs><filter id="tint" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feColorMatrix id="tint-matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0"/></filter><linearGradient id="west" gradientUnits="userSpaceOnUse" x1="0" x2="324" y1="0" y2="0"><stop offset="0" stop-color="var(--sea)"/><stop offset=".5" stop-color="color-mix(in srgb, var(--sea), var(--land))"/><stop offset="1" stop-color="var(--land)"/></linearGradient></defs><path fill="url(#west)" d="M0-9000H2632V3H0Z"/>', 'beyond')
  + `<img class="around" src="${street}" alt="${esc(say('Street map of Sokoni Ward and Kilifi Creek'))}" draggable="false"><svg id="shallows" viewBox="0 0 ${W} ${H}" aria-hidden="true"></svg><img src="${street}" alt="" draggable="false" style="clip-path:polygon(${cut})">`
  + lines(`<defs><pattern id="hatch" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V26" stroke="#7D949C" stroke-width="7"/></pattern></defs>${zones.map((z) => `<path data-hatch="${z.id}" d="${path(z.id)}"/>`).join('')}`, 'hatching')
  + `<img id="grove" src="assets/trees.webp" alt="" draggable="false">` // real tree cover, under the buildings
  + '<img id="overlay" alt="" draggable="false" decoding="sync">'
  + lines(`<path id="cover" fill-rule="evenodd"/><defs><clipPath id="beside"><path clip-rule="evenodd"/></clipPath></defs><g class="bridge" clip-path="url(#beside)"><path d="M893 1440L937 1572"/><path d="M888 1416L932 1556"/><path d="M888 1416L932 1556"/></g><g id="cliff" clip-path="url(#beside)"></g>${zones.map((z) => `<path class="zone" data-zone="${z.id}" d="${path(z.id)}"/>`).join('')}<path class="outline" d="${path('')}"/><path id="chosen"/>`, 'lines');

/* The surf has a small layer of its own, so that its movement costs a slow phone almost nothing */
layer.insertAdjacentHTML('beforeend', '<svg id="surf" aria-hidden="true"></svg>');
/* Palms: drawing, but only where the satellite shows tree cover without a building */
const palm = '<g id="palm"><path fill="#0A2F3C" opacity=".2" d="M0 0q14-3 27 3-14 5-27-3Z"/><path fill="none" stroke="#8A6B45" stroke-width="3.4" stroke-linecap="round" d="M0 0Q-1-14 4-27"/><path fill="#2F7D5B" d="M4-27Q-7-38-17-27-7-31 4-27Q-8-27-12-14-6-22 4-27Q17-39 26-26 16-30 4-27Q17-26 19-13 13-22 4-27Z"/><path fill="#4FA37A" d="M4-27Q-2-42-11-40-2-37 4-27Q9-43 19-39 10-36 4-27Z"/></g>';
layer.insertAdjacentHTML('beforeend', lines(`<defs>${palm}</defs>${(small ? PALMS.filter((_, i) => i % 3 === 0) : PALMS).map(([x, y], i) => `<use href="#palm" transform="translate(${x} ${y}) scale(${((small ? 1.5 : 1.05) + (i * 7 % 5) * .07).toFixed(2)})"/>`).join('')}`, 'palms'));
/* The water message fills the map: one drop among 600 homes */
pins.insertAdjacentHTML('afterend', '<div id="scene" class="scene" hidden></div>');

const isWater = (label) => mapInfo.labels.slice(1, 3).includes(label); // Kilifi Creek and Indian Ocean
/* Dhows on the creek and off the beach. They are drawing, not data */
const DHOWS = [[39.8478, -3.6392, 1], [39.8595, -3.6392, .8], [39.8772, -3.6262, 1.15]];
const dhow = '<svg viewBox="0 0 40 40" width="40" height="40"><path class="sail" d="M9 26C12 15 20 6 32 3 28 11 27 19 28 26Z"/><path class="mast" d="M19 29 21 8"/><path class="hull" d="M4 28.5C13 31 25 31 37 27.5 35 32 32 34.5 28 35H13C9 34.5 6 32 4 28.5Z"/><path class="wake" d="M2 38.5q4-2 8 0t8 0 8 0 8 0"/></svg>';
pins.innerHTML = '<svg class="leaders" aria-hidden="true"></svg>'
  + DHOWS.map(([lon, lat, size], i) => `<span class="pin dhow" aria-hidden="true" data-at="${at([lon, lat])}"><i style="scale:${size};--turn:${i}">${dhow}</i></span>`).join('')
  + mapInfo.labels.map((l) => `<span class="pin name${isWater(l) ? ' water' : inside(at(l.at), '') ? '' : ' out'}${l.hideOnPhone ? ' roomy' : ''}" data-at="${at(l.at)}"><i style="transform:rotate(${l.rotate}deg)" data-turn="${l.rotate}">${esc(l.name)}</i></span>`).join('')
  + landmarks(spots.places, at)
  + '<div id="points"></div>'
  + zones.map((z) => `<button type="button" class="pin area" data-zone="${z.id}" data-at="${at(z.label)}"><span><b>${esc(z.name)}</b><em></em><small></small></span></button>`).join('');
const outlines = Object.fromEntries([...layer.querySelectorAll('.zone')].map((p) => [p.dataset.zone, p]));
export const areaLabel = (id) => pins.querySelector(`.area[data-zone="${id}"]`);

/* ---------- The camera ---------- */
export const cam = { s: 1, x: 0, y: 0 };
let home = 1;        // the scale at which the whole ward fits
let moved = false;   // true once the reader has zoomed or dragged
let lit = '';        // the shape the camera was last fitted to
export const isMoved = () => moved;
export const closeness = () => cam.s / home;
export const toScreen = ([x, y]) => [cam.x + x * cam.s, cam.y + y * cam.s];
const placeOf = (el) => (el.place ??= el.dataset.at.split(',').map(Number));

export function paint() {
  layer.style.transform = `translate(${cam.x}px, ${cam.y}px) scale(${(cam.s * W) / DRAWN_WIDTH})`;
  for (const el of pins.querySelectorAll('[data-at]')) { const [x, y] = toScreen(placeOf(el)); el.style.transform = `translate(${x}px, ${y}px)`; }
  drawScaleBar();
}
/* The scale bar takes the longest round distance that stays under 110 pixels (64 on the narrowest phones) */
function drawScaleBar() {
  const longest = map.clientWidth < 372 ? 64 : 110, metres = [2000, 1000, 500, 200, 100, 50, 20].find((m) => (m / METRES_PER_PIXEL) * cam.s <= longest) ?? 20;
  $('scale-bar').style.width = `${(metres / METRES_PER_PIXEL) * cam.s}px`;
  $('scale-text').textContent = metres >= 1000 ? `${metres / 1000} km` : `${metres} m`;
}
/* The part of the map no words stand on: [left, top, right, bottom] */
function room(id) {
  const w = map.clientWidth, h = map.clientHeight, only = document.body.classList.contains('map-only');
  /* Some county projects lie just north of the ward and need room too */
  const top = document.body.dataset.topic === 'proj' ? 26 : 0;
  /* Sideways, the map fades into the column of words on its left; the ward stays clear of that */
  const left = map.offsetLeft > 100 ? 36 : 0;
  if (!wide.matches && only && id === 'town') return [30, 64, w - 30, h - 64];
  if (!wide.matches && only) return [12, 10 + top, w - 12, h - (tablet.matches ? 66 : 30)];
  if (!wide.matches) return id ? [left + 16, id === 'town' ? 50 : 14, w - 16, h - (id === 'town' ? 42 : 34)] : [left + 10, 8 + top, w - 10, h - (tablet.matches ? 66 : 42)];
  if (document.body.classList.contains('story')) return [w * (id ? .44 : .4), id ? 60 : 24, w - 50, h - (id ? 110 : 70)];
  const px = rem(1), large = w >= 1700 * px, side = (id && document.body.classList.contains('profile') ? (large ? 520 : 420) : large ? 420 : 300) * px;
  if (only) return [230 * px, 20, w - 60, h - 64 * px];
  return id ? [Math.max(450 * px, w * .33), 40, w - side - (id === 'town' ? 60 : 30), h - 84 * px] : [Math.max(262 * px, w * .185), 14 + top, w - (large ? 384 : 296) * px, h - 70 * px];
}
export function fit(id = lit) {
  lit = id; moved = false;
  const [x0, y0, x1, y1] = bounds(id), ward = bounds(''), r = room(id), whole = room('');
  home = Math.min((whole[2] - whole[0]) / (ward[2] - ward[0]), (whole[3] - whole[1]) / (ward[3] - ward[1]));
  cam.s = Math.min((r[2] - r[0]) / (x1 - x0), (r[3] - r[1]) / (y1 - y0), home * 4);
  cam.x = (r[0] + r[2]) / 2 - ((x0 + x1) / 2) * cam.s;
  cam.y = (r[1] + r[3]) / 2 - ((y0 + y1) / 2) * cam.s;
  setMoved(false); paint(); cliff(id);
}
/* One area, small, in a corner of the map */
export function tuck(id, [x0, y0, x1, y1]) {
  const [a, b, c, d] = bounds(id); cam.s = Math.min((x1 - x0) / (c - a), (y1 - y0) / (d - b));
  cam.x = (x0 + x1) / 2 - ((a + c) / 2) * cam.s; cam.y = (y0 + y1) / 2 - ((b + d) / 2) * cam.s; paint(); cliff(id);
}
/* A shot in the story: closer to one place, which stands in the free part of the map */
export function shoot([lon, lat], times) {
  const [x, y] = at([lon, lat]), r = room('');
  cam.s = home * times; cam.x = (r[0] + r[2]) / 2 - x * cam.s; cam.y = (r[1] + r[3]) / 2 - y * cam.s;
  paint(); cliff(lit);
}
function setMoved(on) { moved = on; map.classList.toggle('moved', on); document.body.classList.toggle('roamed', on); }
/* Never let the ward be dragged right off the screen */
function keepInView() {
  const [x0, y0, x1, y1] = bounds(lit), w = map.clientWidth, h = map.clientHeight;
  cam.x = Math.min(w * .7 - x0 * cam.s, Math.max(w * .3 - x1 * cam.s, cam.x));
  cam.y = Math.min(h * .7 - y0 * cam.s, Math.max(h * .3 - y1 * cam.s, cam.y));
}
export function zoom(factor, x = map.clientWidth / 2, y = map.clientHeight / 2) {
  const s = Math.min(home * 9, Math.max(home * .9, cam.s * factor)), k = s / cam.s;
  cam.x = x - (x - cam.x) * k; cam.y = y - (y - cam.y) * k; cam.s = s;
  setMoved(true); keepInView(); paint();
}
export function centre(place, times) {
  const [x, y] = at(place), r = room('town');
  cam.s = Math.max(cam.s, home * times);
  cam.x = (r[0] + r[2]) / 2 - x * cam.s; cam.y = (r[1] + r[3]) / 2 - y * cam.s;
  setMoved(true); paint();
}
/* The outline of the lit shape on screen, so that the headline can follow its edge */
export const edgeOnScreen = (id) => shapes.get(id).map(toScreen);

/* ---------- The ward stands on a cliff ----------
   A drawn edge, the same height everywhere, in the grey-yellow of the coral stone along this coast. It says "this is a piece of land",
   not how high the land is. Sides turned to the west catch the light. */
function cliff(id) {
  const ring = shapes.get(id), deep = (id === 'town' ? 0 : wide.matches ? 17 : tablet.matches ? 13 : 9) / cam.s, area = ring.reduce((sum, [x, y], i) => { const [a, b] = ring[(i || ring.length) - 1]; return sum + a * y - x * b; }, 0), n = (v) => v.toFixed(1);
  layer.querySelector('#beside path').setAttribute('d', `M-3000-3000H6000V6000H-3000Z${path(id)}`);
  let shade = '', walls = '', seams = '';
  ring.forEach(([x, y], i) => {
    const [a, b] = ring[(i || ring.length) - 1], long = Math.hypot(x - a, y - b); if (!deep || long < .5) return;
    const nx = ((y - b) / long) * Math.sign(area), ny = (-(x - a) / long) * Math.sign(area); if (ny <= 0.02) return;
    const light = Math.round(58 + 17 * (-nx * .8 + ny * .25));
    shade += `M${n(a)} ${n(b)}L${n(x)} ${n(y)}l${n(deep * .9)} ${n(deep * 2.1)}L${n(a + deep * .9)} ${n(b + deep * 2.1)}Z`;
    walls += `<path fill="hsl(36 24% ${light}%)" stroke="hsl(36 24% ${light}%)" stroke-width="1" d="M${n(a)} ${n(b)}L${n(x)} ${n(y)}V${n(y + deep)}L${n(a)} ${n(b + deep)}Z"/>`;
    seams += [.36, .68].map((k) => `M${n(a)} ${n(b + deep * k)}L${n(x)} ${n(y + deep * k)}`).join('');
  });
  /* Surf on the ocean side, just off the edge. Only while the whole ward stands in the sea */
  const beach = id ? [] : ring.filter(([x, y]) => x > 1500 && y > 640 && y > 1.0 * (2330 - x) * .2);
  if (beach.length) {
    const xs = beach.map((p) => p[0]), ys = beach.map((p) => p[1]), pad = deep * 5, box = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + 2 * pad, Math.max(...ys) - Math.min(...ys) + 2 * pad], css = $('surf').style;
    $('surf').setAttribute('viewBox', box.map(n).join(' '));
    css.left = `${(box[0] / W) * 100}%`; css.top = `${(box[1] / H) * 100}%`; css.width = `${(box[2] / W) * 100}%`; css.height = `${(box[3] / H) * 100}%`;
  }
  $('surf').innerHTML = !beach.length ? '' : [1.35, 2.1, 3].map((k) => `<path d="M${beach.map(([x, y]) => `${n(x + deep * k * .75)} ${n(y + deep * k)}`).join('L')}"/>`).join('');
  /* Pale shallow water along the creek and the beach: three soft steps, under the land */
  const wet = id ? [] : ring.filter((q) => q[1] > 1270 || beach.includes(q)), shore = wet.map(([x, y]) => `${n(x + deep * .5)} ${n(y + deep)}`).join('L');
  $('shallows').innerHTML = shore && `<path d="M${shore}"/><path d="M${shore}"/><path d="M${shore}"/>`;
  $('cliff').innerHTML = `<path class="cast" d="${shade}"/>${walls}<path class="seams" d="${seams}"/>`;
}

/* ---------- What is lit, and hatched ---------- */
export function light(picture, id) {
  $('cover').setAttribute('d', id ? path('') + path(id) : '');
  $('chosen').setAttribute('d', id ? path(id) : '');
  map.classList.toggle('alone', !!id);
  layer.querySelectorAll('[data-hatch]').forEach((el) => el.classList.toggle('on', picture.compare && picture.values[el.dataset.hatch] === null));
  pins.querySelectorAll('.name').forEach((el) => { el.hidden = !!id && !inside(placeOf(el), id); });
}
export function point(id, on) { outlines[id]?.classList.toggle('lit', on); areaLabel(id)?.classList.toggle('lit', on); }

/* ---------- Drag to move, pinch to zoom ----------
   One finger still scrolls the page until the map has been zoomed (see touch-action in css/plate.css). */
export function gestures(settled) {
  const fingers = new Map(); let drag = null, pinch = null, dragged = false;
  const spread = () => { const [a, b] = [...fingers.values()]; return { apart: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
  map.addEventListener('pointerdown', (e) => {
    dragged = false; fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) { pinch = spread(); drag = null; } else drag = { x: e.clientX, y: e.clientY };
  });
  addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && fingers.size === 2) {
      const now = spread(), frame = map.getBoundingClientRect(); dragged = true; map.classList.add('dragging');
      zoom(now.apart / pinch.apart, now.x - frame.left, now.y - frame.top); pinch = now; return;
    }
    if (!drag || !e.buttons) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!dragged && Math.hypot(dx, dy) < 6) return;
    dragged = true; setMoved(true); map.classList.add('dragging');
    cam.x += dx; cam.y += dy; drag = { x: e.clientX, y: e.clientY }; keepInView(); paint();
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => {
    if (!fingers.delete(e.pointerId)) return;
    if (fingers.size < 2) pinch = null;
    drag = null; map.classList.remove('dragging'); if (dragged) settled();
  });
  /* A wheel zooms only with Ctrl (or a trackpad pinch), so that scrolling still moves the page */
  map.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); const f = map.getBoundingClientRect(); zoom(Math.exp(-e.deltaY / 200), e.clientX - f.left, e.clientY - f.top); settled(); }, { passive: false });
  return () => dragged;
}
