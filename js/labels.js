// Where names stand. Markers never move from their true place, so the names do: each one looks for the nearest
// free spot inside its own area, away from markers, other names and anything drawn on the flood maps.
import { $, say, zones, tablet, wide, rem } from './data.js';
import { at, inside, toScreen, edgeOnScreen, cam, closeness, areaLabel } from './map.js';
import { SQUARE, DRAWN } from './keep-clear.js';

const map = $('map'), pins = $('pins'), leaders = pins.querySelector('.leaders');
const overlap = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const around = (x, y, w, h, pad = 0) => [x - w / 2 - pad, y - h / 2 - pad, x + w / 2 + pad, y + h / 2 + pad];
const inFrame = (x, y, w, h) => x - w / 2 > 2 && x + w / 2 < map.clientWidth - 2 && y - h / 2 > 2 && y + h / 2 < map.clientHeight - 2;
const toPicture = (x, y) => [(x - cam.x) / cam.s, (y - cam.y) / cam.s];
/* Mtaani is the smallest and busiest area. While the whole ward is in view its name stands in the creek, with a line to the land */
const CREEK = say('Kilifi Creek');
const IN_WATER = { zone: 'mtaani', touches: [39.84555, -3.63285] };

/* Steps from a wished-for place, nearest first */
const STEPS = Array.from({ length: 13 * 25 }, (_, i) => [((i % 25) - 12) * 7, (Math.floor(i / 25) - 4) * 7]).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

/** Zoomed in on a computer, both sides of the map are shaded behind the words (see .roamed in css/layouts.css). No names there */
const shaded = () => wide.matches && document.body.classList.contains('story') ? [[0, 0, map.clientWidth * .37, map.clientHeight]] : wide.matches && document.body.classList.contains('roamed') && !document.body.classList.contains('map-only')
  ? [[0, 0, rem(400), map.clientHeight], [map.clientWidth - rem(document.body.classList.contains('profile') ? 540 : 470), 0, map.clientWidth, map.clientHeight]] : [];

/* A label is only as wide as its longest line, so its paper fits the words */
function hug(box) {
  if (box.closest('.dotted')) { box.style.width = box.hugged = ''; return; }
  const now = `${box.textContent}|${innerWidth}|${document.fonts.status}`; if (box.hugged === now || !box.offsetWidth) return; box.hugged = now; box.style.width = '';
  const range = document.createRange(), wide = Math.max(...[...box.children].filter((c) => c.offsetWidth).map((c) => { range.selectNodeContents(c); return range.getBoundingClientRect().width; }));
  if (wide > 0 && wide < box.offsetWidth - 1) box.style.width = `${Math.ceil(wide) + 1 + parseFloat(getComputedStyle(box).paddingLeft) * 2}px`;
}

/** Boxes of the words that stand on the map, so that names do not run into them */
function words() {
  const frame = map.getBoundingClientRect(), boxes = [];
  for (const el of document.querySelectorAll('.say h1, .headline, .sub > *, .steps, .list, .key, .kinds, .side > *, .foot > :not(.tools), .tools button')) {
    if (!el.offsetParent || !el.offsetHeight) continue;
    const range = document.createRange(); range.selectNodeContents(el);
    const r = el.matches('.headline, h1, .means') ? range.getBoundingClientRect() : el.getBoundingClientRect();
    if (r.width) boxes.push([r.left - frame.left - 6, r.top - frame.top - 4, r.right - frame.left + 6, r.bottom - frame.top + 4]);
  }
  return boxes;
}

/** picture: the map shown; lit: the lit shape; markers: [{ x, y, size }] on the screen */
export function placeNames(picture, lit, markers) {
  const marks = markers.map((m) => around(m.x, m.y, m.size, m.size, m.size < 12 ? 1 : 3)), shade = shaded(), text = [...words(), ...shade], taken = [];
  const drawn = (DRAWN[picture.id] ?? []).map(([c, r, n]) => { const [x, y] = toScreen([c * SQUARE, r * SQUARE]); return [x, y, x + n * SQUARE * cam.s, y + SQUARE * cam.s]; });
  /* The models of known places take their room first. A model that would stand under a word gives way */
  for (const el of pins.querySelectorAll('.landmark')) {
    if (!el.offsetParent && !el.firstElementChild.getClientRects().length) continue;
    const [mx, my] = toScreen((el.place ??= el.dataset.at.split(',').map(Number))), art = el.firstElementChild.getBoundingClientRect(), name = el.lastElementChild, s = art.width / 2, gone = !inFrame(mx, my, s * 2, s * 2) || text.some((t) => overlap(around(mx, my, s * 1.5, s * 1.5), t) > 0);
    el.classList.toggle('aside', gone); if (gone) continue;
    marks.push(around(mx, my, s * 1.7, s * 1.5)); if (name.offsetWidth) marks.push(around(mx, my + s * .72 + name.offsetHeight / 2, name.offsetWidth, name.offsetHeight));
  }
  leaders.innerHTML = '';
  const told = document.body.classList.contains('story'), bridge = Array.from({ length: 6 }, (_, i) => { const [bx, by] = toScreen([888 + i * 9, 1416 + i * 28]); return around(bx, by, 12, 28, 3); });

  for (const zone of zones) {
    const el = areaLabel(zone.id), box = el.firstElementChild; hug(box);
    const w = box.offsetWidth, h = box.offsetHeight, [x0, y0] = toScreen(at(zone.label));
    let x = x0, y = y0, hidden = lit === zone.id; const inWater = !lit && zone.id === IN_WATER.zone && closeness() < 1.25 && tablet.matches;
    el.classList.toggle('in-water', inWater);
    if (inWater) {
      const [ax, ay] = toScreen(at(IN_WATER.touches));
      const far = wide.matches || tablet.matches, startX = Math.max(w / 2 + (wide.matches ? rem(256) : map.offsetLeft > 100 ? 30 : 12), ax - (far ? 34 : 6)), startY = ay + (far ? 84 : 48);
      /* The name stands clear of the ward's edge, the markers and the words round the map: the nearest such place */
      const onLand = (cx, cy) => Array.from({ length: 9 }, (_, i) => [cx + (i / 8 - .5) * (w + 8), cy - h / 2 - (wide.matches ? 40 : 16)]).some(([px, py]) => inside(toPicture(px, py), '')) || inside(toPicture(cx + w / 2 + 4, cy), '');
      const free = (dx, dy) => { const b = around(startX + dx, startY + dy, w, h); return inFrame(startX + dx, startY + dy, w, h) && !onLand(startX + dx, startY + dy) && ![...marks, ...text, ...bridge].some((m) => overlap(b, m)); };
      const step = STEPS.find(([dx, dy]) => free(dx, dy)) ?? STEPS.find(([dx, dy]) => inFrame(startX + dx, startY + dy, w, h) && !marks.some((m) => overlap(around(startX + dx, startY + dy, w, h), m))) ?? [0, 0];
      x = startX + step[0]; y = startY + step[1];
      const line = `M${x.toFixed(1)} ${(y - h / 2 + 3).toFixed(1)}L${ax.toFixed(1)} ${ay.toFixed(1)}`;
      // Dark edge under the white line, so it shows on pale land as well as on the sea
      leaders.innerHTML = `<path class="edge" d="${line}"/><path d="${line}"/><circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="4"/>`;
    } else if (lit === 'town') {
      /* Round the lit circle, each area is named just outside it, where that area lies */
      const ring = edgeOnScreen('town'), cx = ring.reduce((s, p) => s + p[0], 0) / ring.length, cy = ring.reduce((s, p) => s + p[1], 0) / ring.length, r = ring[0][0] - cx;
      const spot = Array.from({ length: 72 }, (_, i) => (i / 36) * Math.PI).map((a) => [cx + Math.cos(a) * (r + 14 + w / 2), cy + Math.sin(a) * (r + 12 + h / 2)])
        .find(([px, py]) => { const b = around(px, py, w, h, 2); return b[0] > 0 && b[1] > 0 && b[2] < map.clientWidth && b[3] < map.clientHeight - 30 && [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].every(([qx, qy]) => inside(toPicture(qx, qy), zone.id)) && ![...text, ...taken].some((t) => overlap(b, t)); });
      if (spot) [x, y] = spot;
      else {
        /* An area that lies further off is named on its side of the circle, with an arrow towards it */
        const [tx, ty] = toScreen(at(zone.label)), way = Math.atan2(ty - cy, tx - cx); let best = 3.3;
        for (let a = 0; a < 72; a++) for (const more of [4, 16, 32, 52, 76]) {
          const turn = (a / 36) * Math.PI, off = Math.abs(Math.atan2(Math.sin(turn - way), Math.cos(turn - way))), cost = off + more / 400; if (cost >= best) continue;
          const px = cx + Math.cos(turn) * (r + more + w / 2), py = cy + Math.sin(turn) * (r + more + h / 2), b = around(px, py, w, h, 3), line = arrow(px, py, w, h, tx, ty), tip = around(line[2], line[3], 10, 10);
          if (b[0] < 0 || b[1] < 0 || b[2] > map.clientWidth || b[3] > map.clientHeight - 24 || tip[0] < 0 || tip[1] < 0 || tip[2] > map.clientWidth) continue;
          const blocked = [around(px, py, w + 14, h), tip].some((q) => [...text, ...taken].some((t) => overlap(q, t)) || nearest(q, cx, cy) < r + 3);
          if (!blocked) { best = cost; x = px; y = py; }
        }
        hidden = best === 3.3;
        if (!hidden) { const l = arrow(x, y, w, h, tx, ty); leaders.insertAdjacentHTML('beforeend', `<path class="towards" d="${l[4]}"/>`); taken.push(around(l[2], l[3], 14, 14)); }
      }
    } else if (!lit) {
      let best = Infinity; const step = (wide.matches || tablet.matches ? 12 : 6) * (closeness() > 1.25 ? 2 : 1);
      for (let dx = -15 * step; dx <= 15 * step; dx += step) for (let dy = -11 * step; dy <= 11 * step; dy += step) {
        const cx = x0 + dx, cy = y0 + dy, b = around(cx, cy, w, h, 2);
        const fits = [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]], [cx, b[1]], [cx, b[3]]].filter(([px, py]) => inside(toPicture(px, py), zone.id)).length;
        /* A name may hang over the edge of its area only where there is no better place */
        const middle = inside(toPicture(cx, cy), zone.id); if (!middle && fits < 2) continue;
        const cost = (middle ? 0 : 160) + Math.hypot(dx, dy) * .5 + (inFrame(cx, cy, w, h) ? 0 : 500) + (6 - fits) * 60
          + marks.reduce((sum, m) => sum + (overlap(b, m) ? 120 + overlap(b, m) : 0), 0)
          + drawn.reduce((sum, m) => sum + overlap(b, m) * .6, 0)
          + [...text, ...taken].reduce((sum, m) => sum + (overlap(b, m) ? 900 : 0), 0);
        if (cost < best) { best = cost; x = cx; y = cy; }
      }
      hidden = !inFrame(x, y, w, h) || taken.some((t) => overlap(around(x, y, w, h), t) > 40); // two names on one spot would leave neither readable
    }
    el.place = toPicture(x, y); taken.push(around(x, y, w, h));
    /* With one area lit, a neighbour's name shows only where nothing else stands */
    el.classList.toggle('aside', hidden || shade.some((t) => overlap(around(x, y, w, h), t) > 0) || (!!lit && (!inFrame(x, y, w, h) || text.some((t) => overlap(around(x, y, w, h), t) > 0))));
  }
  /* Streets and water give way to everything else */
  for (const el of pins.querySelectorAll('.name')) {
    const word = el.firstElementChild, turn = (Number(word.dataset.turn) * Math.PI) / 180, w = word.offsetWidth, h = word.offsetHeight, [x, y] = toScreen((el.place ??= el.dataset.at.split(',').map(Number)));
    /* A slanting name is checked in short pieces along its line, not as one large box */
    const pieces = Array.from({ length: 7 }, (_, i) => { const along = ((i - 3) / 6) * (w - h); return around(x + along * Math.cos(turn), y + along * Math.sin(turn), h, h, 1); });
    /* The bridge is named once its drawing is long enough to carry the name; the story leaves out names beyond the ward, which would drift behind its words */
    const spare = (!wide.matches && !tablet.matches && word.textContent === CREEK && closeness() < 1.25) || (word.textContent === say('Kilifi Bridge') && w > 130 * cam.s) || (told && wide.matches && el.classList.contains('out'));
    el.classList.toggle('aside', spare || pieces.some((p) => p[0] < 0 || p[2] > map.clientWidth || [...taken, ...text, ...marks].some((t) => overlap(p, t) > 0)));
  }
  /* A project beyond the ward gives way to the words round the map; it is still in the list, and on the map once that is moved */
  for (const el of pins.querySelectorAll('.dot')) {
    const spot = (el.place ??= el.dataset.at.split(',').map(Number)); if (el.beyond ??= !inside(spot, '')) { const [x, y] = toScreen(spot); el.classList.toggle('aside', text.some((t) => overlap(around(x, y, 24, 24), t) > 0)); }
  }
  /* A dhow sails only where there is open water: never under a word, a name or a marker */
  for (const el of pins.querySelectorAll('.dhow')) {
    const [x, y] = toScreen((el.place ??= el.dataset.at.split(',').map(Number))), b = around(x, y, 38, 38);
    el.classList.toggle('aside', !inFrame(x, y, 38, 38) || [...taken, ...text, ...marks, ...bridge].some((t) => overlap(b, t) > 0) || [...pins.querySelectorAll('.name:not(.aside) i')].some((n) => { const r = n.getBoundingClientRect(), f = map.getBoundingClientRect(); return overlap(b, [r.left - f.left, r.top - f.top, r.right - f.left, r.bottom - f.top]) > 0; }));
  }
  return { text, taken };
}

/* The shortest way from a point to a box */
const nearest = (b, x, y) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]));
/* A short arrow from the edge of a name towards a point: start, tip, and the path that draws it */
function arrow(x, y, w, h, tx, ty) {
  const long = Math.hypot(tx - x, ty - y) || 1, ux = (tx - x) / long, uy = (ty - y) / long, edge = Math.min((w / 2 + 1) / Math.abs(ux || 1e-6), (h / 2 - 1) / Math.abs(uy || 1e-6));
  const sx = x + ux * edge, sy = y + uy * edge, ex = sx + ux * 17, ey = sy + uy * 17, n = (v) => v.toFixed(1);
  return [sx, sy, ex, ey, `M${n(sx)} ${n(sy)}L${n(ex)} ${n(ey)}M${n(ex - ux * 6 - uy * 4)} ${n(ey - uy * 6 + ux * 4)}L${n(ex)} ${n(ey)}L${n(ex - ux * 6 + uy * 4)} ${n(ey - uy * 6 - ux * 4)}`];
}

/** Names of single markers, set beside them where there is room.
    far: names may stand further off, joined to their marker by a line (the Shops opening). */
export function nameMarkers(list, far, { text, taken }) {
  /* On the narrowest phones only the four names closest to their markers are kept, so that the streets stay in view */
  const few = far && map.clientWidth < 380;
  const frame = [4, 4, map.clientWidth - 4, map.clientHeight - 4], marks = list.map((m) => around(m.x, m.y, m.size, m.size, 2)), used = [], lines = [];
  for (const m of list.filter((x) => x.name).sort((a, b) => few ? b.market - a.market : 0)) {
    if (few && used.length === 4) { m.name.hidden = true; continue; }
    /* A name on two lines takes only the width of its longest line */
    const range = document.createRange(); range.selectNodeContents(m.name); m.name.style.width = `${Math.ceil(range.getBoundingClientRect().width) + 7}px`;
    const w = m.name.offsetWidth, h = m.name.offsetHeight, near = m.size / 2 + 5;
    const spots = [[near + w / 2, 0], [-near - w / 2, 0], [0, near + h / 2], [0, -near - h / 2]];
    if (far) for (const reach of few ? [26, 44] : [26, 44, 62, 84, 108, 136, 166]) for (let a = 0; a < 24; a++) {
      const dx = Math.cos((a / 12) * Math.PI) * reach, dy = Math.sin((a / 12) * Math.PI) * reach;
      spots.push([dx + (Math.abs(dx) < 8 ? 0 : Math.sign(dx) * (w / 2 + 3)), dy, dx, dy]);
    }
    const free = spots.find(([dx, dy, ex, ey]) => {
      const b = around(m.x + dx, m.y + dy, w, h, 1);
      if (b[0] < frame[0] || b[1] < frame[1] || b[2] > frame[2] || b[3] > frame[3]) return false;
      if ([...marks, ...used, ...text, ...taken].some((t) => overlap(b, t) > 0)) return false;
      if (few && list.some((o) => o !== m && nearest(b, o.x, o.y) - o.size / 2 <= nearest(b, m.x, m.y))) return false; // it would seem to name the other marker
      if (ex === undefined) return true;
      /* The line must not run through another marker, name or line */
      const steps = Array.from({ length: 12 }, (_, i) => [m.x + ex * ((i + 1) / 12), m.y + ey * ((i + 1) / 12)]);
      return !steps.some(([px, py]) => Math.hypot(px - m.x, py - m.y) > m.size && [...marks, ...used].some((t) => px > t[0] && px < t[2] && py > t[1] && py < t[3])) && !lines.some((l) => crosses(l, [m.x, m.y, m.x + ex, m.y + ey]));
    });
    m.name.hidden = !free; if (!free) continue;
    const [dx, dy, ex, ey] = free;
    m.name.style.transform = `translate(calc(${dx}px - 50%), calc(${dy}px - 50%))`;
    used.push(around(m.x + dx, m.y + dy, w, h, 1));
    if (ex !== undefined) { lines.push([m.x, m.y, m.x + ex, m.y + ey]); }
  }
  leaders.insertAdjacentHTML('beforeend', lines.map((l) => `<path class="to-name" d="M${l[0].toFixed(1)} ${l[1].toFixed(1)}L${l[2].toFixed(1)} ${l[3].toFixed(1)}"/>`).join(''));
}
const side = (ax, ay, bx, by, px, py) => Math.sign((bx - ax) * (py - ay) - (by - ay) * (px - ax));
const crosses = (a, b) => side(...a, b[0], b[1]) !== side(...a, b[2], b[3]) && side(...b, a[0], a[1]) !== side(...b, a[2], a[3]);
