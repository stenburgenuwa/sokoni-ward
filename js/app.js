// Sokoni Ward. The map is the page: this file joins the map, the words around it and the details under it.
import { $, esc, say, swahili, themes, messages, mapInfo, zones, zoneById, pictureById, spots, profiles, works, category, pointById, amount, itemsIn, link, icon, sentence, rank, capital, isIdle, keyColour, NOT_ARRIVED, calm, wide, tablet, phone, narrow, tall, rem, onColour } from './data.js';
import * as sheet from './map.js';
import { placeNames, nameMarkers } from './labels.js';
import * as compare from './compare.js';
import { details, projectKinds } from './details.js';
import { OPENING } from './opening.js';
import { find } from './search.js';
import { mood, sweep } from './mood.js';

const state = {
  theme: themes[0].id, zone: null, map: null,
  town: false,          // the Shops topic opens on the town streets; "Whole ward" lights the rest
  shown: new Set(),     // kinds of place switched on
  kind: 'all',          // kind of project shown on the map
  listKind: 'idle',     // kind of project in the list under the map
  spot: null, group: null, // the chosen marker, or the markers at one spot
  story: false, step: 0, paused: false,
};
const theme = () => themes.find((t) => t.id === state.theme);
const opening = () => OPENING[state.theme];
const zone = () => zoneById[state.zone] ?? null;
const lit = () => state.zone ?? (state.town ? 'town' : '');
const onOpening = () => state.map === opening().map;
let started = false;

/* The map on show. With a kind of project chosen, its figures count that kind only, so that map and figures always agree */
function picture() {
  const p = pictureById[state.map];
  if (!p.dots || state.kind === 'all') return p;
  const shown = works.points.filter(ofKind), values = Object.fromEntries(zones.map((z) => [z.id, new Set(shown.filter((s) => s.zone === z.id).map((s) => s.project)).size]));
  return { ...p, values, parts: null, title: `${p.title}: ${kindName(state.kind)}` };
}
const ofKind = (s) => state.kind === 'all' || (state.kind === 'idle' ? isIdle(s.project) : s.type === state.kind);
const kindName = (kind) => kind === 'idle' ? say('Not in use') : works.types.find((k) => k.id === kind)?.name;

/* Every change goes through here. Each topic or area is a step the Back button can return to; the story adds none */
function go(change, keepStory = false) {
  if (state.story && !keepStory) endStory();
  const newTopic = change.theme && change.theme !== state.theme || !state.map;
  Object.assign(state, { spot: null, group: null }, change);
  if (newTopic) {
    Object.assign(state, { kind: 'all', listKind: 'idle', town: state.theme === 'econ' });
    state.shown = new Set(opening().kinds ?? theme().layers);
  }
  if (!change.map && newTopic || !theme().maps.includes(state.map)) state.map = opening().map;
  if (state.zone) state.town = false;
  const address = `#${state.theme}${state.zone ? `/${state.zone}` : ''}`;
  if (location.hash !== address) history[started && !state.story ? 'pushState' : 'replaceState'](null, '', location.pathname + location.search + address);
  draw(); refit();
}

/* ---------- What the plate says ---------- */
/* The finding printed on each area while the whole ward is in view */
function findings() {
  const wanted = opening().findings;
  if (!wanted || lit() || !onOpening()) return {};
  return Object.fromEntries(zones.map((z) => [z.id, wanted === true ? itemsIn(theme(), z.id)[0] : itemsIn(theme(), z.id)[wanted[z.id]]]));
}
function words() {
  const t = theme(), p = picture(), z = zone();
  if (state.story) return { question: messages[state.step].tag, headline: messages[state.step].text };
  const question = t.question.replace('{area}', z ? z.name : say('Sokoni Ward'));
  if (!z) return { question, headline: t.headline };
  if (t.id === 'home') return { question, headline: profiles.zones[z.id].headline, sub: z.about };
  if (p.compare) return { question, headline: `${sentence(pictureById[state.map], z)}${p.parts ? ':' : '.'}`, sub: p.parts ? `${p.parts[z.id].map((n, i) => `${n} ${p.partNames[i]}`).join(', ')}.` : p.values[z.id] === null || p.dots ? '' : say('in {zone}, {rank}', { zone: z.name, rank: rank(p, z) }) };
  const first = itemsIn(t, z.id)[0];
  if (!first) return { question, headline: say('Nothing has been published on this topic for {zone} yet', { zone: z.name }) };
  /* The fact follows the area's name, so it starts small unless it starts with a name */
  const small = swahili || /^(Mephi|Equity|Charo)\b/.test(first.title) ? first.title : first.title.charAt(0).toLowerCase() + first.title.slice(1);
  return { question, headline: `${z.name}: ${small}`, sub: first.detail };
}

/* Two messages state something the map cannot point at, because no position has been published. The fact itself is drawn instead.
   Water: exactly 600 houses in ten rings round one drop, on a piece of land like the ward's */
const RINGS = Array.from({ length: 10 }, (_, i) => 104 + i * 28), AROUND = RINGS.reduce((s, r) => s + r, 0);
function homes() {
  let left = 600;
  return RINGS.map((r, k) => { const n = k === 9 ? left : Math.round((r / AROUND) * 600); left -= n; return `<path style="--k:${k}" d="${Array.from({ length: n }, (_, i) => { const turn = ((i + k * .37) / n) * 2 * Math.PI; return `M${(420 + r * Math.cos(turn) - 9.5).toFixed(1)} ${(396 + r * Math.sin(turn) - 1).toFixed(1)}l9.5-10 9.5 10h-2.5v9.5h-14v-9.5z`; }).join('')}"/>`; }).join('');
}
function drawScene() {
  const on = state.story && messages[state.step].tag === messages[5].tag, scene = $('scene'); document.body.classList.toggle('scene-on', on); scene.hidden = !on;
  if (on && !scene.firstChild) scene.innerHTML = `<svg viewBox="-20 -20 880 860" role="img" aria-label="${esc(say('1 water point, about 600 households'))}"><g class="isle"><circle cx="420" cy="410" r="428"/><circle cx="420" cy="408" r="408"/><path d="M28 396v22a392 392 0 0 0 784 0v-22z"/><circle cx="420" cy="396" r="392"/></g><g class="homes">${homes()}</g><g class="drop"><path class="ring" d="M420 330a66 66 0 1 0 .1 0Z"/><path d="M420 322c24 34 45 57 45 85a45 45 0 0 1-90 0c0-28 21-51 45-85Z"/></g></svg>`;
}
/* Kibaoni itself stands small beside the circle, which grows out of it: a closer look at one settlement, not a spot on the map */
function growScene() {
  const w = wrap.clientWidth, h = wrap.clientHeight, svg = $('scene').querySelector('svg'), size = wide.matches ? Math.min(h * .86, w * .5) : Math.min(h * .86, w * .74);
  const box = wide.matches ? [w * .355, h * .62, w * .575, h * .9] : [12, 16, w * .44, h * .46], left = w - size - (wide.matches ? w * .03 : 6), top = wide.matches ? h * .06 : h - size - 6;
  sheet.tuck(state.zone, box); Object.assign(svg.style, { left: `${left}px`, top: `${top}px`, width: `${size}px`, height: `${size}px`, transformOrigin: `${(box[0] + box[2]) / 2 - left}px ${(box[1] + box[3]) / 2 - top}px` });
}
function evidence() {
  const tag = state.story && messages[state.step].tag;
  const said = tag === messages[6].tag && themes.find((t) => t.id === 'people').items.find((i) => i.zone === 'kiwandani' && i.source === 'gov');
  return said ? `<div class="evidence said-by"><b>${esc(said.title)}</b><p>${esc(said.detail)}</p><p class="source">${link(said.source)}</p></div>` : '';
}
/* The figures beside the map */
function drawSide(p, found) {
  const t = theme(), z = zone(), open = opening(), first = onOpening() && !z;
  const chart = first && open.chart, isProfile = z && t.id === 'home';
  const lead = first && !state.story ? open.lead : undefined;
  const figures = first && open.lead !== undefined ? (p.compare ? [t.figures[open.lead]] : t.figures) : [];
  const upright = false; // the bars say the same as the upright scale did, and read faster
  const fill = (id, html) => { $(id).innerHTML = html; $(id).hidden = !html; };
  document.body.classList.toggle('profile', !!isProfile);
  fill('facts', figures.length ? compare.facts(figures, p.compare ? 0 : lead ?? open.lead) : '');
  fill('proof', chart ? compare.proof(t.chart, open.chart === 'whole', open.chart === 'whole' ? 1 : undefined) : '');
  fill('gauge', isProfile ? compare.profile(z) : !p.compare ? '' : upright ? compare.staff(p, state.zone, first ? open.subject : undefined) : compare.bars(p, state.zone, first ? open.subject : undefined));
  $('gauge').classList.toggle('upright', upright && p.compare);
  fill('known-here', isProfile ? '' : z && !p.compare ? compare.known(t, z) : Object.values(found).some(Boolean) ? compare.findings(found) : '');
  $('known-here').classList.toggle('on-map', !z);
  $('means').innerHTML = `${esc(p.means)} ${!z ? esc(p.wardNote) : p.compare ? '' : `${esc(sentence(p, z))}.`}${p.dots && z ? ` ${say('Tap a number to see the projects there.')}` : ''} <span class="source">${link(p.source)}${['buildings', 'crowd'].includes(p.id) ? ` ${link(pictureById.trees.source)}` : ''}</span>`;
  compare.placeStaff($('gauge'), p);
}

function draw() {
  const t = theme(), p = picture(), z = zone(), w = words(), found = findings();
  /* Rebuilt buttons lose the focus, so remember which one had it */
  const held = document.activeElement, holds = held?.closest('#maps, #notes, #gauge, #known-here') ? Object.entries(held.dataset) : [];
  document.body.classList.toggle('one-area', !!z);
  document.body.classList.toggle('town', lit() === 'town');
  if (document.body.dataset.topic !== t.id) mood(t.id);
  document.body.dataset.topic = t.id; document.body.dataset.shows = p.id;

  $('question').textContent = w.question;
  const headline = w.headline.replace(/(\d) (in|kati ya) (\d)/g, '$1\u00a0$2\u00a0$3').replace('is not in use', 'is\u00a0not\u00a0in\u00a0use'); // "1 in 5" and "is not in use" stay on one line
  if ($('headline').textContent !== headline) {
    $('headline').textContent = headline;
    $('say').classList.remove('fresh'); void $('say').offsetWidth; $('say').classList.add('fresh');
  }
  $('sub').innerHTML = `${w.sub ? `<p>${esc(p.parts && z ? w.sub : capital(w.sub))}</p>` : ''}${z && !state.story ? `<button type="button" class="back" data-whole>${say('← Whole ward')}</button>` : ''}${evidence()}${state.story && state.step === messages.length - 1 ? `<div class="pick-area">${zones.map((a) => `<button type="button" data-area="${a.id}">${esc(a.name)}</button>`).join('')}</div>` : ''}`;
  $('steps').hidden = !state.story;
  $('count').textContent = `${state.step + 1} / ${messages.length}`;
  $('track').hidden = !state.story;
  if (state.story) $('track').innerHTML = messages.map((_, i) => `<i class="${i < state.step ? 'told' : i === state.step ? 'now' : ''}"></i>`).join('');

  document.querySelectorAll('[data-topic]').forEach((b) => { const on = b.dataset.topic === t.id; b.toggleAttribute('data-on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('index-areas').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.area === (state.zone ?? '')));
  $('bar-topic').textContent = t.short;
  $('bar-area').textContent = z ? z.name : say('Whole ward');

  drawScene(); drawMaps(p); drawSide(p, found);
  for (const a of zones) {
    const label = sheet.areaLabel(a.id), value = found[a.id] || !p.compare || opening().findings && onOpening() && !z ? null : amount(p, a.id);
    label.querySelector('em').textContent = value ?? '';
    label.querySelector('em').className = p.compare && p.values[a.id] === null ? 'none' : '';
    label.querySelector('small').textContent = found[a.id]?.title ?? '';
    label.setAttribute('aria-pressed', a.id === state.zone);
  }
  sheet.light(p, lit());
  showOverlay(p);
  $('notes').innerHTML = details(t, pictureById[state.map], z, onOpening() ? opening().lead : undefined, state.listKind);
  if (holds.length && !held.isConnected) [...document.querySelectorAll('#maps button, #notes button, #gauge button, #known-here button')].find((b) => holds.every(([k, v]) => b.dataset[k] === v))?.focus({ preventScroll: true });
  drawPicked();
}

/* The list of maps and the colour key are one thing: on computers the open map carries its own key */
function drawMaps(p) {
  /* The map a topic opens on stands first in its list */
  const maps = [opening().map, ...theme().maps.filter((id) => id !== opening().map)].map((id) => pictureById[id]);
  const list = maps.map((m) => `<div class="map-name${m.id === p.id ? ' on' : ''}"><button type="button" data-map="${m.id}" aria-pressed="${m.id === p.id}"><i class="thumb" style="--cell:${Object.keys(pictureById).indexOf(m.id)};--cells:${Object.keys(pictureById).length}"></i><span>${esc(m.name)}</span></button></div>`).join('');
  $('maps').innerHTML = `<div class="list${maps.length === 1 ? ' only' : ''}">${list}</div>${key(p)}${kindsOf()}`;
  if (wide.matches || tablet.matches) $('maps').querySelector('.on').append($('maps').querySelector('.key'), $('kinds'));
}
const RAMPS = ['heat', 'risk', 'height', 'density']; // colours in order, drawn as one strip
const key = (p) => $('map').classList.contains('missing')
  ? `<div class="key"><p role="alert">${say(NOT_ARRIVED)}</p><button type="button" class="act" data-retry>${say('Try again')}</button></div>`
  : `<div class="key${RAMPS.includes(p.id) ? ' ramp' : ''}${p.dots ? ' round' : ''}">${p.dots ? `<span class="idle-key"><i></i>${esc(say('Not in use'))}</span>` : ''}${[...p.legend, ...(['buildings', 'crowd'].includes(p.id) ? pictureById.trees.legend : [])].map((g, i) => `<span><i style="background:${i < p.legend.length ? keyColour(p, i) : '#A9CDB4'}"></i>${esc(g.label)}</span>`).join('')}</div>`;

/* The kinds of place or project on the map. It always says how many kinds are on, so a hidden one never looks missing */
function kindsOf() {
  const t = theme(), z = state.zone;
  if (picture().dots) {
    const { kinds } = projectKinds(z);
    return `<div id="kinds" class="kinds"><select aria-label="${esc(say('Choose a kind of project'))}">${kinds.map(([k, name, list]) => `<option value="${k}"${k === state.kind ? ' selected' : ''}>${esc(name)} (${list.length})</option>`).join('')}</select><p class="several" hidden><i>2</i>${say('Several projects')}</p></div>`;
  }
  const list = t.layers.map((id) => [category[id], spots.places.filter((s) => s.category === id && (!z || s.zone === z)).length]).filter(([, n]) => n);
  const several = `<p class="several" hidden><i>2</i>${say('Several places')}</p>`;
  if (!list.length) return `<div id="kinds" class="kinds">${several}</div>`;
  const on = list.filter(([c]) => state.shown.has(c.id)).length, open = $('kinds')?.querySelector('details')?.open ? ' open' : '';
  const button = ([c, n]) => `<button type="button" data-kind="${c.id}" aria-pressed="${state.shown.has(c.id)}"><i style="--kind:${c.color}">${icon(c.icon, 13)}</i>${esc(c.name)} ${n}</button>`;
  const shown = list.length === 1 ? list : list.filter(([c]) => state.shown.has(c.id)); // a single kind needs no list to open
  return `<div id="kinds" class="kinds">${shown.map(button).join('')}${list.length > shown.length || shown.length > 3 ? `<details${open}><summary>${esc(say('Places on the map ({n} kinds)', { n: say('{on} of {n}', { on, n: list.length }) }))}</summary><div>${list.map(button).join('')}</div></details>` : ''}${several}</div>`;
}

/* ---------- The picture with the data ---------- */
const overlay = $('overlay'), wrap = $('map');
/* Small screens get half-size versions of the three heaviest pictures (made by cook/model.js) */
const pictureFile = (p) => sheet.small && /(buildings|growth)\.webp$/.test(p.image) ? p.image.replace('.webp', '-small.webp') : p.image;
function showOverlay(p) {
  /* County projects are dots drawn by this page; the roads behind them have their own map and key */
  if (p.dots) { overlay.removeAttribute('src'); wrap.classList.remove('waiting', 'missing'); return; }
  const src = pictureFile(p); if (overlay.getAttribute('src') !== src) { wrap.classList.add('waiting'); overlay.src = src; }
}
function arrived(ok) {
  const was = wrap.classList.contains('missing');
  /* A newly chosen map opens out from the middle of the town. A new topic has its own sweep, and phones only fade */
  if (ok && started && wide.matches && !calm.matches && !document.documentElement.classList.contains('sweeping') && !state.story) overlay.animate([{ clipPath: 'circle(0% at 45% 52%)' }, { clipPath: 'circle(62% at 45% 52%)' }], { duration: 900, easing: 'cubic-bezier(.3, .1, .2, 1)' });
  wrap.classList.remove('waiting'); wrap.classList.toggle('missing', !ok);
  if (was === ok) { drawMaps(picture()); if (started) settle(); }
}
overlay.addEventListener('load', () => arrived(true));
/* A picture that does not arrive must never look like "nothing here" */
overlay.addEventListener('error', () => { if (overlay.getAttribute('src')) arrived(false); });

/* ---------- The headline on computers ----------
   It follows the slope of the ward, takes the largest size that fits, and avoids lines of a single word. */
const slope = document.createElement('i'); slope.className = 'slope'; $('say').prepend(slope);
function setHeadline(markers) {
  const box = $('say'), text = $('headline'), steps = $('steps'), px = rem(1);
  slope.style.cssText = ''; text.style.fontSize = ''; box.style.width = '';
  if (!wide.matches) { steps.style.top = ''; return; }
  const edge = sheet.edgeOnScreen(lit()), left = Math.min(...edge.map((e) => e[0])), w = $('plate').clientWidth;
  const limit = (state.story ? $('plate').clientHeight - 230 * px : $('maps').offsetTop) - box.offsetTop - (20 + (state.story ? 54 : 0)) * px;
  if (state.story) box.style.width = `${w * .335}px`;
  else if (sheet.isMoved()) box.style.width = `${236 * px}px`;
  else if (lit()) box.style.width = `${Math.max(300 * px, Math.min(w * .4, left - 80 * px))}px`;
  else followSlope(edge, Math.min(Math.max(...edge.map((e) => e[0])) - 48 * px, w * .5), limit, markers);
  const largest = state.story ? (w >= 1700 * px ? 84 : 62) : w >= 1700 * px ? 68 : 54, inset = slope.style.width ? 0 : null;
  let fallback = null, chosen = null;
  for (let size = largest; size >= 20 && !chosen; size -= size > 34 ? 3 : 2) {
    text.style.fontSize = `${size * px}px`;
    for (const pad of [0, 28, 56, 90]) {
      text.style.paddingRight = `${pad * px}px`;
      const end = $('sub').childElementCount ? $('sub') : text;
      if (end.offsetTop + end.offsetHeight > limit || text.scrollWidth > text.clientWidth + 1 || splitsWord(text)) { if (!pad) break; continue; }
      fallback ??= [size, pad];
      if (!hasLonelyWord(text)) { chosen = [size, pad]; break; }
    }
    if (fallback && fallback[0] - size > 14) break;
  }
  const [size, pad] = chosen ?? fallback ?? [20, 0];
  text.style.fontSize = `${size * px}px`; text.style.paddingRight = `${pad * px}px`;
  const end = $('sub').childElementCount ? $('sub') : text;
  steps.style.top = `${box.offsetTop + end.offsetTop + end.offsetHeight + 8 * px}px`;
}
/* An invisible float on the right, cut along the ward's edge, makes the lines follow it */
function followSlope(edge, width, limit, markers) {
  const box = $('say'), top = box.offsetTop - wrap.offsetTop, height = limit + 60;
  const landAt = (y) => { let x = Infinity; edge.forEach(([x1, y1], i) => { const [x0, y0] = edge[(i || edge.length) - 1]; if ((y0 > y) !== (y1 > y)) x = Math.min(x, x0 + ((y - y0) / (y1 - y0)) * (x1 - x0)); }); markers.forEach((m) => { if (Math.abs(m.y - y) < 18) x = Math.min(x, m.x); }); return x; };
  const points = [];
  for (let y = 0; y <= height; y += 12) { const x = Math.min(landAt(y + top), landAt(y + top + 12), landAt(y + top + 40)); points.push(`${Math.max(rem(190), Math.min(width, x === Infinity ? width : x - rem(78)))}px ${y}px`); }
  box.style.width = `${width}px`;
  slope.style.cssText = `width:${width}px;height:${height}px;shape-outside:polygon(${points.join(',')},${width}px ${height}px,${width}px 0px)`;
}
/* A word too long for its line would be cut in two */
function splitsWord(el) {
  const node = el.firstChild, range = document.createRange();
  return !!node && [...node.data.matchAll(/[^ ]+/g)].some((word) => { range.setStart(node, word.index); range.setEnd(node, word.index + word[0].length); return new Set([...range.getClientRects()].map((q) => Math.round(q.top))).size > 1; });
}
function hasLonelyWord(el) {
  const node = el.firstChild, range = document.createRange(), lines = new Map();
  if (!node) return false;
  for (const word of node.data.matchAll(/\S+/g)) { range.setStart(node, word.index); range.setEnd(node, word.index + word[0].length); const y = Math.round(range.getBoundingClientRect().top); lines.set(y, (lines.get(y) ?? 0) + 1); }
  return lines.size > 1 && [...lines.values()].includes(1);
}

/* ---------- Markers ---------- */
const look = (s) => s.condition ? works.conditions[s.condition] : category[s.category];
const placesShown = () => {
  if (picture().dots) return works.points.filter((s) => ofKind(s) && (!state.zone || s.zone === state.zone));
  const all = theme().id === 'home' && state.zone; // an area's profile shows every place in it
  return spots.places.filter((s) => (all || (theme().layers.includes(s.category) && state.shown.has(s.category))) && (!state.zone || s.zone === state.zone));
};
/* With the whole ward in view each project is one small dot, as 150 numbered circles would hide the map.
   The dots turn into circles with a sign once the reader zooms in or chooses an area. */
const asDots = () => picture().dots && !state.zone && sheet.closeness() < 1.5;

/* Markers that would touch are joined in one numbered circle. It stands on the true place of one of them */
function cluster(points, near) {
  const groups = points.map((s) => { const [x, y] = sheet.toScreen(sheet.at(s.at)); return { x, y, points: [{ s, x, y }] }; });
  for (;;) {
    let best = near ** 2, a = -1, b = -1;
    for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) { const d = (groups[i].x - groups[j].x) ** 2 + (groups[i].y - groups[j].y) ** 2; if (d < best) { best = d; a = i; b = j; } }
    if (a < 0) return groups;
    const joined = [...groups[a].points, ...groups[b].points], mean = ['x', 'y'].map((k) => joined.reduce((sum, p) => sum + p[k], 0) / joined.length);
    const middle = joined.reduce((m, p) => Math.hypot(p.x - mean[0], p.y - mean[1]) < Math.hypot(m.x - mean[0], m.y - mean[1]) ? p : m);
    groups[a] = { x: middle.x, y: middle.y, points: joined }; groups.splice(b, 1);
  }
}
/* A project with two spots close together is still one project */
const oncePerProject = (points) => points.filter((s, i) => !s.project || points.findIndex((o) => o.project === s.project) === i);

/* Phones: one cross for each area, standing on the spot of an unused project near the middle of them, clear of the other crosses. Spots beyond the ward keep their own */
const perArea = (points) => { const placed = []; return [null, ...zones.map((z) => z.id)].flatMap((id) => {
  const here = points.filter((s) => id ? s.zone === id : !zones.some((z) => z.id === s.zone)); if (!id) { const beyond = cluster(here, 26); placed.push(...beyond); return beyond; } if (!here.length) return [];
  const at = here.map((s) => { const [x, y] = sheet.toScreen(sheet.at(s.at)); return { s, x, y }; }), mean = ['x', 'y'].map((k) => at.reduce((sum, p) => sum + p[k], 0) / at.length);
  const cost = (p) => Math.hypot(p.x - mean[0], p.y - mean[1]) + placed.reduce((sum, q) => sum + 6 * Math.max(0, 50 - Math.hypot(p.x - q.x, (p.y - q.y) * 1.4)), 0);
  const { x, y } = at.reduce((m, p) => cost(p) < cost(m) ? p : m), group = { x, y, points: at }; placed.push(group); return [group];
}); };
/* The key explains a numbered circle only while there is one */
const several = (on) => { const el = $('kinds')?.querySelector('.several'); if (el) el.hidden = !on; };
function drawMarkers() {
  const list = placesShown(), focus = document.activeElement?.dataset?.spots, town = lit() === 'town' && !sheet.isMoved();
  wrap.classList.toggle('dotted', list.length > 0 && !Object.values(findings()).some(Boolean));
  if (asDots()) {
    /* "Poor" is drawn last, so it is never hidden under the others */
    const order = ['good', 'mixed', 'fair', 'poor'], sorted = [...list].sort((a, b) => isIdle(a.project) - isIdle(b.project) || order.indexOf(a.condition) - order.indexOf(b.condition));
    /* Projects not in use are buttons with a cross. Where crosses would touch they become one, with the number of projects */
    const big = wide.matches || tablet.matches, quiet = sorted.filter((s) => !isIdle(s.project)), unused = sorted.filter((s) => isIdle(s.project)), crosses = big ? cluster(unused, 19) : perArea(unused);
    $('points').innerHTML = quiet.map((s) => `<i class="pin dot" data-at="${sheet.at(s.at)}"><i style="--c:${look(s).color}"></i></i>`).join('') + crosses.map((g) => {
      const points = oncePerProject(g.points.map((p) => p.s)), n = points.length, one = n === 1, colours = new Set(points.map((s) => look(s).color)), label = one ? points[0].name : say('{n} projects close together. Open to see them.', { n });
      return `<button type="button" class="pin spot cross${one ? '' : ' many'}" data-spots="${points.map((s) => s.id).join(' ')}" data-at="${(g.x - sheet.cam.x) / sheet.cam.s},${(g.y - sheet.cam.y) / sheet.cam.s}" aria-label="${esc(label)}"${one ? ` title="${esc(label)}"` : ''}><i style="--c:${colours.size === 1 ? look(points[0]).color : '#0A2F3C'}"><s></s>${one ? '' : `<b>${n}</b>`}</i></button>`;
    }).join('');
    several(false); sheet.paint(); if (focus) $('points').querySelector(`[data-spots="${focus}"]`)?.focus({ preventScroll: true });
    return [...quiet.map((s) => { const [x, y] = sheet.toScreen(sheet.at(s.at)); return { x, y, size: big ? 14 : 10 }; }), ...crosses.map((g) => ({ x: g.x, y: g.y, size: g.points.length > 1 ? 36 : 24 }))];
  }
  const size = !town ? 28 : wide.matches || tablet.matches ? 20 : 14, groups = cluster(list, town ? 7 : wide.matches ? 30 : 38);
  $('points').innerHTML = groups.map((g) => {
    const points = oncePerProject(g.points.map((p) => p.s)), ids = points.map((s) => s.id), first = points[0], one = ids.length === 1;
    const colours = new Set(points.map((s) => look(s).color)), chosen = ids.includes(state.spot) || (state.group && ids.join() === state.group.join());
    const label = one ? `${first.name}${first.note ? `. ${first.note}` : ''}` : first.category && points.every((s) => s.category === first.category) ? say('{n} places, {kind}, close together. Open to see them.', { n: ids.length, kind: category[first.category].name })
      : say(`{n} ${first.category ? 'places' : 'projects'} close together. Open to see them.`, { n: ids.length });
    const named = one && first.category && (town || sheet.closeness() > 1.45 || list.length < 8) && !state.spot && !state.group;
    return `<button type="button" class="pin spot${town && one ? ' small' : ''}${chosen ? ' on' : ''}" data-spots="${ids.join(' ')}" data-at="${(g.x - sheet.cam.x) / sheet.cam.s},${(g.y - sheet.cam.y) / sheet.cam.s}" aria-label="${esc(label)}"${one ? ` title="${esc(first.name)}"` : ''}><i style="background:${colours.size === 1 ? look(first).color : '#0A2F3C'}${!one && colours.size === 1 ? `;color:${onColour(look(first).color)}` : ''}">${!one ? ids.length : size > 14 ? icon(look(first).icon, town ? 11 : 14) : ''}</i>${named ? `<span class="spot-name">${esc(first.name)}</span>` : ''}</button>`;
  }).join('');
  several(groups.some((g) => oncePerProject(g.points.map((p) => p.s)).length > 1));
  sheet.paint();
  if (focus) $('points').querySelector(`[data-spots="${focus}"]`)?.focus({ preventScroll: true });
  return groups.map((g, i) => ({ x: g.x, y: g.y, size, market: g.points[0].s.category === 'market', name: $('points').children[i].querySelector('.spot-name') }));
}

/* Once the camera has found its place: markers first, then the headline, then names in the room that is left */
/* On the overview of a computer the water figure stands under the headline that speaks of it */
function placeFigure() {
  const facts = $('facts'), side = facts.offsetParent; if (!side || !wide.matches || state.theme !== 'home' || state.zone || state.story) return;
  const words = $('headline').getBoundingClientRect(), box = side.getBoundingClientRect();
  facts.style.setProperty('--fx', `${words.left - box.left}px`); facts.style.setProperty('--fy', `${words.bottom - box.top + rem(30)}px`);
}
function settle() {
  const markers = drawMarkers(); setHeadline(markers); placeFigure();
  const boxes = placeNames(picture(), lit(), markers);
  sheet.paint();
  nameMarkers(markers, lit() === 'town' && !sheet.isMoved(), boxes);
}
function refit() {
  fitPhone(); sheet.fit(lit());
  const shot = state.story && (phone.matches && state.theme === 'proj' ? [[39.8583, -3.6245], .85] : SHOTS[state.step]); if (shot) sheet.shoot(...shot);
  if (!$('scene').hidden) growScene();
  settle();
}
/* On phones the map gives up some height where that brings the credits, and the first bar, above the menu */
function fitPhone() {
  const style = $('plate').style; style.removeProperty('--fit');
  if (!phone.matches || state.story || document.body.classList.contains('map-only')) return;
  const top = $('plate').getBoundingClientRect().top, usual = wrap.offsetHeight, seen = document.documentElement.clientHeight - document.querySelector('.bar').offsetHeight;
  const height = (el) => seen - (el.getBoundingClientRect().bottom - top - usual) - rem(4);
  const bar = !state.zone && !state.story && [...document.querySelectorAll('#proof .row, #gauge .row')].find((el) => el.offsetParent), forBar = bar ? height(bar) : 0;
  const least = seen > rem(640) ? usual * .88 : rem(196); // a tall phone keeps a large map; the bar is a short scroll away
  const forMaps = !state.zone ? height($('maps').querySelector('.list')) : 0, best = forBar >= least ? forBar : forMaps >= usual * .84 ? forMaps : Math.max(height(document.querySelector('.foot')), rem(136));
  /* A tall phone gives the map everything between the headline and the key; cards, pictures and bars are one swipe below */
  if (seen > rem(640)) { const last = state.zone ? $('maps').querySelector('.key') : state.theme === 'home' ? $('known-here') : $('maps').querySelector('.key'); style.setProperty('--fit', `${Math.floor(Math.max(usual * .9, Math.min(height(last) - rem(10), seen * .7)))}px`); return; }
  if (best < usual) style.setProperty('--fit', `${Math.floor(best)}px`);
}

/* ---------- One marker, or the list of markers at one spot ---------- */
function drawPicked() {
  const box = $('picked'), s = state.spot && pointById(state.spot), group = state.group;
  box.hidden = !(s || group); document.body.classList.toggle('picking', !box.hidden);
  if (box.hidden) { box.innerHTML = ''; return; }
  const disc = (p) => `<i class="disc" style="background:${look(p).color}">${icon(look(p).icon, 13)}</i>`;
  const close = `<button type="button" class="close" data-close aria-label="${esc(say('Close'))}">${icon('M6 6l12 12M18 6L6 18', 20)}</button>`;
  if (s) {
    const kind = !s.condition ? look(s).name : s.condition === 'mixed' ? look(s).name : say('{x} condition', { x: look(s).name });
    box.innerHTML = `${close}<h2 tabindex="-1">${esc(s.name)}</h2><p class="what">${disc(s)}<span>${esc(kind)}. ${esc(s.zone ? zoneById[s.zone].name : say('Outside the five areas'))}</span></p>${s.note ? `<p>${esc(s.note)}</p>` : ''}${group ? `<button type="button" class="back" data-list>${say('← Back to the list ({n})', { n: group.length })}</button>` : ''}`;
  } else box.innerHTML = `${close}<h2 tabindex="-1">${say(pointById(group[0]).category ? 'Places at this spot ({n})' : 'Projects at this spot ({n})', { n: group.length })}</h2><div class="picks">${group.map(pointById).map((p) => `<button type="button" data-pick="${p.id}">${disc(p)}<span>${esc(p.name)}</span></button>`).join('')}</div>`;
}
function pick(ids, times) {
  if (ids.length > 1) { state.group = ids; state.spot = null; } else { state.spot = ids[0]; if (!state.group?.includes(ids[0])) state.group = null; }
  if (times) sheet.centre(pointById(ids[0]).at, times);
  drawPicked(); settle(); $('picked').querySelector('h2')?.focus({ preventScroll: true });
  if (times || !wide.matches) reveal();
}
/* Brings the map and the panel of the chosen marker into view together */
function reveal() {
  if (wide.matches) return wrap.scrollIntoView({ block: 'nearest', behavior: smooth() });
  const map = wrap.getBoundingClientRect(), box = $('picked').getBoundingClientRect(), seen = innerHeight - (tablet.matches ? 0 : document.querySelector('.bar').offsetHeight);
  /* Side by side, the map stays in view by itself (sticky), so only the panel counts */
  const beside = box.right <= map.left + 1, under = Math.min(box.top, Math.max(map.top, box.bottom - seen + rem(8)));
  if (document.body.classList.contains('map-only')) return;
  scrollTo({ top: scrollY + (beside ? box.top - rem(16) : under), behavior: smooth() });
}
function unpick() {
  const id = (state.group ?? [state.spot])[0];
  state.spot = state.group = null; drawPicked(); settle();
  $('points').querySelector(`[data-spots~="${id}"]`)?.focus({ preventScroll: true });
}
/* Shows a place or project by name, from the search or the lists. Its kind is switched on if it was off */
function showSpot(s) {
  const has = (t) => !s.category || t.layers.includes(s.category), here = !state.zone || s.zone === state.zone; // a place in another area needs the whole ward
  if (!here || !(has(theme()) || (theme().id === 'home' && state.zone))) go({ theme: has(theme()) ? state.theme : themes.find(has).id, zone: here && has(theme()) ? state.zone : null, map: state.map });
  if (state.town) { state.town = false; draw(); }
  if (s.category) state.shown.add(s.category); else if (!picture().dots) go({ map: 'works' });
  if (!ofKind(s)) state.kind = 'all';
  state.group = null; drawMaps(picture()); pick([s.id], 2.6);
}
/* A tap near small dots opens every project within a fingertip */
function dotsNear(e) {
  if (!asDots()) return [];
  const frame = wrap.getBoundingClientRect(), x = e.clientX - frame.left, y = e.clientY - frame.top;
  const near = placesShown().filter((s) => { const [a, b] = sheet.toScreen(sheet.at(s.at)); return Math.hypot(a - x, b - y) < (e.pointerType === 'mouse' ? 12 : 20); });
  return oncePerProject(near).map((s) => s.id);
}

/* ---------- The story: nine messages, told in the headline's own place while the map moves ---------- */
const STEP_TIME = 9000; let timer;
/* Where the camera goes for a message, by its number (1 People, 2 Heat, 3 Shade, 4 Flooding): a place that the message names, and how close. The others show the whole ward or one area */
const SHOTS = { 1: [[39.8565, -3.6245], 1.12], 2: [[39.8565, -3.6235], 1.06], 3: [[39.8600, -3.6250], 1.1], 4: [[39.8552, -3.6225], 1.5] };
const smooth = () => calm.matches ? 'auto' : 'smooth';
function wait() { clearTimeout(timer); if (state.story && !state.paused) timer = setTimeout(() => tell(state.step + 1), STEP_TIME); }
function tell(n) {
  sweep(() => { state.step = (n + messages.length) % messages.length; const m = messages[state.step]; go({ theme: m.theme, map: m.map, zone: m.zone, town: false }, true); }, false);
  /* The next picture is fetched while this message is read, so the story never shows an empty map */
  const next = pictureById[messages[(state.step + 1) % messages.length].map]; if (!next.dots) new Image().src = pictureFile(next);
  wait();
}
function pause(on) { state.paused = on; $('pause').textContent = say(on ? 'Play' : 'Pause'); document.body.classList.toggle('paused', on); wait(); }
function storyLook(on) { document.body.classList.toggle('story', on); document.querySelectorAll('[data-story]').forEach((b) => { b.textContent = say(on ? 'Stop story' : 'Play the story'); }); }
function startStory() { state.story = true; if (document.body.classList.contains('map-only')) mapOnly(false); storyLook(true); scrollTo({ top: 0 }); pause(calm.matches); tell(0); }
function endStory() { clearTimeout(timer); state.story = false; storyLook(false); }
function stopStory() { endStory(); go({ theme: 'home', zone: null, map: 'buildings' }); }
$('prev').onclick = () => tell(state.step - 1);
$('next').onclick = () => tell(state.step + 1);
$('pause').onclick = () => pause(!state.paused);
calm.addEventListener('change', (e) => { if (e.matches) pause(true); });

/* ---------- The index: every topic, every area and the search in one place ---------- */
const index = $('index'); let found = [];
$('topics').innerHTML = themes.map((t) => `<button type="button" data-topic="${t.id}">${esc(t.short)}</button>`).join('');
$('index-topics').innerHTML = themes.map((t) => `<button type="button" data-topic="${t.id}">${esc(t.name)}</button>`).join('');
$('index-areas').innerHTML = [{ id: '', name: say('Whole ward') }, ...zones].map((z) => `<button type="button" data-area="${z.id}"><b>${esc(z.name)}</b>${z.about ? `<small>${esc(z.about)}</small>` : ''}</button>`).join('');
function openIndex(what) {
  index.showModal();
  if (what === 'search') return $('search').focus();
  const current = index.querySelector(what === 'areas' ? '#index-areas [aria-pressed=true]' : '#index-topics [data-on]');
  current?.focus({ preventScroll: true });
  if (narrow.matches) current?.closest('section').scrollIntoView();
}
function closeIndex() { $('search').value = ''; search(); index.close(); }
function search() {
  const query = $('search').value.trim(); found = find(query);
  $('found').textContent = query ? say('{n} found', { n: found.length }) : '';
  $('results').hidden = !query; $('contents').hidden = !!query;
  $('results').innerHTML = found.map((r, n) => `<button type="button" data-result="${n}"><b>${esc(r.name)}</b><small>${esc(r.sub)}</small></button>`).join('') || `<p>${say('Nothing found. Try “water” or “Kibaoni”.')}</p>`;
}
function openResult(r) {
  closeIndex();
  if (r.go) { go(r.go); return scrollTo({ top: 0 }); }
  if (!r.project) return showSpot(r.spot);
  go({ theme: 'proj', zone: null, map: 'works' });
  if (r.spot) return showSpot(r.spot);
  state.listKind = 'away'; draw(); settle(); $('projects').scrollIntoView();
}
index.addEventListener('click', (e) => { if (e.target === index) closeIndex(); });
$('index-close').onclick = closeIndex;
$('search').addEventListener('input', search);
$('search').addEventListener('keydown', (e) => { if (e.key !== 'Enter' || !found[0]) return; e.preventDefault(); openResult(found[0]); }); // without preventDefault, Enter would press the search button again

/* ---------- One listener for every button that chooses something ---------- */
const wasDragged = sheet.gestures(settle);
const toTop = (behavior = 'auto') => scrollTo({ top: 0, behavior });
const chooseZone = (id) => { const next = id === state.zone ? null : id; go({ zone: next, map: state.map }); };
/* Each entry: the button's data attribute, and what pressing it does */
const ACTIONS = {
  story: () => state.story ? stopStory() : startStory(),
  index: (what) => openIndex(what),
  result: (n) => openResult(found[n]),
  topic: (id) => { if (index.open) closeIndex(); sweep(() => { go({ theme: id }); toTop(); }, id === state.theme); },
  area: (id) => { if (index.open) closeIndex(); go({ zone: id || null, map: state.map }); toTop(); },
  zone: (id, button, e) => {
    const near = button.matches('.area') && e.detail ? markerUnder(e, button) : [];
    if (near.length) return pick(near);
    chooseZone(id); if (button.closest('#notes') || narrow.matches) toTop(smooth());
  },
  whole: (_, button, e) => { const left = state.zone; go({ zone: null, map: state.map }); (e.detail ? $('question') : sheet.areaLabel(left)).focus({ preventScroll: true }); },
  map: (id) => { go({ map: id }); if (narrow.matches && wrap.getBoundingClientRect().top < -60) $('say').scrollIntoView({ behavior: smooth() }); },
  go: (id) => { go({ theme: id }); toTop(); },
  spots: (ids) => pick(ids.split(' ')),
  pick: (id) => pick([id]),
  show: (id) => showSpot(pointById(id)),
  list: () => { state.spot = null; pick(state.group); },
  close: () => unpick(),
  kind: (id) => { if (!state.shown.delete(id)) state.shown.add(id); state.spot = state.group = null; drawMaps(picture()); drawPicked(); settle(); [...document.querySelectorAll(`[data-kind="${id}"]`)].pop()?.focus({ preventScroll: true }); },
  kindOfProject: (kind) => { state.listKind = kind; state.kind = kind === 'away' ? 'all' : kind; draw(); settle(); },
  retry: () => { overlay.removeAttribute('src'); overlay.src = pictureFile(picture()); },
};
/* The part of an area's name that can be pressed is larger than its words. A marker in that margin goes first */
function markerUnder(e, button) {
  const words = [...button.querySelectorAll('b, em, small')].map((el) => el.getBoundingClientRect());
  if (words.some((q) => q.width && e.clientX > q.left - 2 && e.clientX < q.right + 2 && e.clientY > q.top - 2 && e.clientY < q.bottom + 2)) return [];
  const cross = e.target.closest?.('.cross'); if (cross) return cross.dataset.spots.split(' ');
  return dotsNear(e).length ? dotsNear(e) : document.elementsFromPoint(e.clientX, e.clientY).find((el) => el.matches('.spot, .spot *'))?.closest('.spot').dataset.spots.split(' ') ?? [];
}
/* Pressed from the keyboard, a button that then disappears hands the focus to the nearest thing that does the opposite */
function keepFocus(button) {
  const now = document.activeElement;
  if (now !== document.body && now.checkVisibility({ visibilityProperty: true })) return;
  const next = button.isConnected && button.checkVisibility({ visibilityProperty: true }) ? button : document.querySelector('[data-whole]') ?? $('question');
  next.focus({ preventScroll: next.closest('.pins') !== null });
}
document.addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button || (button.closest('#map') && e.detail && wasDragged())) return;
  for (const [name, value] of Object.entries(button.dataset)) if (ACTIONS[name]) { ACTIONS[name](value, button, e); if (!e.detail) keepFocus(button); return; }
});
$('layer').addEventListener('click', (e) => {
  if (wasDragged()) return;
  const near = dotsNear(e), id = e.target.closest('.zone')?.dataset.zone;
  if (near.length) pick(near); else if (id) chooseZone(id);
});
$('maps').addEventListener('change', (e) => { state.kind = state.listKind = e.target.value; state.spot = state.group = null; draw(); settle(); $('kinds').querySelector('select').focus({ preventScroll: true }); });
/* Pointing at an area in one place lights it in the others */
for (const [type, on] of [['pointerover', true], ['pointerout', false], ['focusin', true], ['focusout', false]]) document.addEventListener(type, (e) => {
  const id = e.target.closest?.('[data-zone]')?.dataset.zone; if (!id) return;
  sheet.point(id, on); $('gauge').querySelector(`button[data-zone="${id}"]`)?.classList.toggle('lit', on);
});

/* ---------- The tools under the map ---------- */
$('zoom-in').onclick = () => { sheet.zoom(1.5); settle(); };
$('zoom-out').onclick = () => { sheet.zoom(1 / 1.5); settle(); };
$('whole').onclick = () => { if (state.zone || state.town) go({ zone: null, town: false, map: state.map }); else refit(); };
$('more').onclick = () => $('notes').scrollIntoView({ behavior: smooth() });
function mapOnly(on) {
  document.body.classList.toggle('map-only', on);
  const button = $('map-only'), text = say(on ? 'Show everything' : 'Map only');
  button.setAttribute('aria-pressed', on); button.setAttribute('aria-label', text); button.querySelector('span').textContent = text;
  toTop(); refit();
}
$('map-only').onclick = () => mapOnly(!document.body.classList.contains('map-only'));
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || index.open) return;
  const kinds = $('kinds')?.querySelector('details[open]');
  if (state.spot || state.group) unpick(); else if (kinds) { kinds.open = false; kinds.querySelector('summary').focus(); } else if (document.body.classList.contains('map-only')) mapOnly(false); else if (state.story) stopStory();
});
$('credit').innerHTML = `<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">${esc(mapInfo.attribution)}</a> <span>${say('Zone lines are provisional')}</span>`;

/* ---------- Start ---------- */
const fromAddress = () => { const [t, z] = location.hash.slice(1).split('/'); return { theme: themes.some((x) => x.id === t) ? t : themes[0].id, zone: zoneById[z] ? z : null }; };
document.body.classList.add('still'); // no movement while the first view is put together
/* Arriving: the words are there at once; the land rises from the sea, then the town and its names appear. Under two seconds, once */
if (!calm.matches) { document.body.classList.add('arriving'); setTimeout(() => document.body.classList.remove('arriving'), 2100); }
go(fromAddress()); started = true;
document.fonts.ready.then(() => { compare.placeStaff($('gauge'), picture()); refit(); requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('still'))); });
addEventListener('popstate', () => go(fromAddress()));
new ResizeObserver(() => requestAnimationFrame(() => { compare.placeStaff($('gauge'), picture()); if (sheet.isMoved()) settle(); else refit(); })).observe(wrap);
for (const query of [wide, tablet, phone, tall]) query.addEventListener('change', () => { if (document.body.classList.contains('map-only')) mapOnly(false); draw(); refit(); });
