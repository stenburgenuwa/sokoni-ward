// Loads everything in /data, applies the Swahili dictionary, and holds the small helpers every other file uses.

export const $ = (id) => document.getElementById(id);
export const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const load = (file) => fetch(`data/${file}`).then((r) => { if (!r.ok) throw new Error(`Could not load data/${file}`); return r.json(); });

/* ---------- Language ----------
   The choice is kept on the reader's own device. An address with ?sw opens in Kiswahili, so it can be shared that way.
   data/sw.json is made by cook/sw/build.js. The page says that no fluent speaker has checked it yet (UNCHECKED below). */
const asked = new URLSearchParams(location.search).has('sw');
const savedLanguage = () => { try { return localStorage.getItem('language'); } catch { return null; } };
const dictionary = asked || savedLanguage() === 'sw' ? await load('sw.json').catch(() => ({})) : {};
/* If the Kiswahili words do not arrive, the page is in English and says so to screen readers */
export const swahili = Object.keys(dictionary).length > 0;

/** Interface words: say('Projects in {zone}', { zone: 'Sokoni' }) */
export const say = (text, values = {}) => (dictionary[text] ?? text).replace(/\{(\w+)\}/g, (whole, key) => values[key] ?? whole);

/* Fields that hold codes, not words, so they are never translated */
const CODES = new Set(['id', 'url', 'icon', 'color', 'image', 'source', 'noteSource', 'status', 'condition', 'type', 'theme', 'map', 'zone', 'keywords', 'shape', 'category', 'topic', 'attribution']);
const CODE_LISTS = new Set(['maps', 'layers', 'glance', 'entries']);
function translate(value) {
  if (typeof value === 'string') return dictionary[value] ?? value;
  if (Array.isArray(value)) return value.map(translate);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, CODE_LISTS.has(key) || (CODES.has(key) && typeof v !== 'object') ? v : translate(v)]));
}
if (swahili) {
  document.documentElement.lang = 'sw';
  document.title = say(document.title);
  const texts = document.createTreeWalker($('app'), NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) { const word = texts.currentNode.data.trim(); if (dictionary[word]) texts.currentNode.data = dictionary[word]; }
  document.querySelectorAll('[aria-label], [placeholder]').forEach((el) => ['aria-label', 'placeholder'].forEach((name) => {
    const word = dictionary[el.getAttribute(name)]; if (word) el.setAttribute(name, word);
  }));
}
document.querySelectorAll('[data-language]').forEach((button) => {
  button.hidden = false;
  button.textContent = swahili ? 'English' : 'Kiswahili';
  button.lang = swahili ? 'en' : 'sw';
  button.onclick = () => {
    try { localStorage.setItem('language', swahili ? 'en' : 'sw'); } catch { /* private window: the choice cannot be kept */ }
    if (asked) location.replace(location.pathname + location.hash); else location.reload();
  };
});

export const UNCHECKED = swahili ? say('This translation has not been checked by a fluent speaker yet. Where the two differ, the English text counts.') : '';

if (UNCHECKED) document.querySelector('.index .language').insertAdjacentHTML('afterend', `<p class="unchecked">${UNCHECKED}</p>`);

/* ---------- The data ---------- */
export const NOT_ARRIVED = 'Some information did not arrive. Check your internet connection, then try again.';
const FILES = ['themes.json', 'sources.json', 'messages.json', 'zones.geojson', 'map.json', 'places.json', 'profiles.json', 'layers.json', 'projects.json'];
export const [themes, sources, allMessages, geo, mapInfo, spots, profiles, pictures, works] = await Promise.all(FILES.map((f) => load(f).then(translate))).catch((error) => {
  $('app').classList.add('failed');
  $('question').textContent = say('The dashboard could not load');
  $('headline').textContent = say(NOT_ARRIVED);
  $('sub').innerHTML = `<button type="button" id="retry" class="act">${say('Try again')}</button>`;
  $('retry').onclick = () => location.reload();
  throw error;
});

export const messages = allMessages.filter((m) => !m.topicOnly);
/* Two messages belong to one topic each and are not part of the story. They open the details of that topic */
export const topicMessage = (id) => allMessages.find((m) => m.topicOnly && m.theme === id)?.text;
export const wardRing = geo.features.find((f) => f.properties.id === 'ward').geometry.coordinates[0];
export const zones = geo.features.filter((f) => f.properties.id !== 'ward').map((f) => ({ ...f.properties, ring: f.geometry.coordinates[0] }));
/* No built-in names inside, so that an address such as #home/toString finds nothing */
const byId = (list) => Object.assign(Object.create(null), Object.fromEntries(list.map((x) => [x.id, x])));
export const pictureById = byId(pictures), zoneById = byId(zones), category = byId(spots.categories);
/* Red is kept for "Poor", so health places are drawn in another colour */
category.health.color = '#A8307A';

/* Every spot on the map gets an id: p0, p1 … for places, w0, w1 … for county projects */
spots.places.forEach((p, i) => { p.id = `p${i}`; });
works.points = works.projects.flatMap((project) => project.spots.map((s) => ({ ...s, project, name: project.name, type: project.type }))).map((s, i) => ({ ...s, id: `w${i}` }));
const spotById = byId([...spots.places, ...works.points]);
export const pointById = (id) => spotById[id];
/* Not in use: every entry the county list has for the project says so. These are the 21 in the headline */
export const isIdle = (project) => project.entries.every((e) => e.status.endsWith('not in use'));

/* ---------- Words made from figures ---------- */
export const count = (n) => n.toLocaleString('en-KE');
export const withUnit = (value, unit) => value === null ? say('Not surveyed') : `${count(value)}${unit === '%' ? '%' : unit ? ` ${unit}` : ''}`;
export const amount = (picture, zone) => withUnit(picture.values[zone], picture.unit);
export const itemsIn = (theme, zone) => theme.items.filter((i) => i.zone === zone);
export const link = (id) => `<a href="${esc(sources[id].url)}" target="_blank" rel="noopener"${swahili ? ' lang="en"' : ''}>${esc(sources[id].name)}</a>`;
export const icon = (path, size) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
export const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
export const sentence = (picture, zone) => picture.values[zone.id] === null
  ? picture.noData.replace('{zone}', zone.name)
  : picture.zoneText.replace('{zone}', zone.name).replace('{v}', count(picture.values[zone.id]));
/** "second highest of the five zones", or '' where the area was not surveyed */
export function rank(picture, zone) {
  const value = picture.values[zone.id]; if (value === null) return '';
  const all = Object.values(picture.values).filter((v) => v !== null), above = all.filter((v) => v > value).length;
  const place = above && all.every((v) => v >= value) ? 'lowest' : `${['', 'second ', 'third ', 'fourth '][above]}highest`;
  const text = say(`${place} of the ${all.length === 5 ? 'five' : 'three surveyed'} zones`);
  return all.filter((v) => v === value).length > 1 ? say('joint {rank}', { rank: text }) : text;
}
/** A ward line makes sense for shares and averages. A total for the whole ward has no place on a scale of single areas */
export const hasWardLine = (picture) => picture.unit === '%' || ['density', 'height'].includes(picture.id);
/** The same figure in full words, for the areas' own pages */
export const wardTotal = (picture) => [withUnit(picture.ward, picture.unit), picture.wardLabel ?? say('for the whole ward')];
export const wardWord = (picture) => `${say(picture.wardLabel ? 'Surveyed' : 'Ward')} ${withUnit(picture.ward, picture.unit)}`;

/* ---------- Colours of the key ----------
   Some pictures are partly see-through, so the reader sees legend colour mixed with the lit ground.
   The key mixes them the same way. Strengths and ground were measured from the pictures by .work/key-colours.py,
   one method for every map. 1 means the colour is drawn solid (or, for flood blue, that the legend already gives the mixed colour). */
const GROUND = [243, 245, 247];
const STRENGTH = { heat: [.725], trees: [.784], density: [.804], people: [.847], height: [.686], risk: [.784, .647, .431] };
export function keyColour(picture, i) {
  const strengths = STRENGTH[picture.id] ?? [1], k = strengths[i] ?? strengths[0], hex = picture.legend[i].color;
  return `rgb(${[1, 3, 5].map((n, j) => Math.round(parseInt(hex.slice(n, n + 2), 16) * k + GROUND[j] * (1 - k))).join(' ')})`;
}

/* A number set on one of the colours: white, or near-black where white would be too weak (amber) */
const light = (hex) => { const [r, g, b] = [1, 3, 5].map((n) => parseInt(hex.slice(n, n + 2), 16) / 255).map((c) => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
export const onColour = (hex) => 1.05 / (light(hex) + .05) >= 4.5 ? '#fff' : '#04161D';

/* ---------- Which layout is on ----------
   The same questions are asked in css/layouts.css; change both together. */
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const wide = matchMedia('(min-width: 77.5em) and (min-height: 38.75em)');
export const tablet = matchMedia('(min-width: 47.5em) and (max-width: 77.49em) and (min-height: 38.75em)');
export const phone = matchMedia('(max-width: 37.49em), (max-width: 47.49em) and (min-height: 38.75em)');
export const narrow = matchMedia('(max-width: 47.49em)');
/* Room for the upright staff beside the map; lower screens get bars */
export const tall = matchMedia('(min-height: 50.01em)');
/** Sizes grow with the reader's own text size: rem(16) is 16 pixels at the usual setting, 32 at double */
export const rem = (pixels) => (pixels * parseFloat(getComputedStyle(document.documentElement).fontSize)) / 16;
