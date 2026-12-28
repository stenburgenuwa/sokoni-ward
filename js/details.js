// The reading part under the map: figures and charts, projects, facts by area, gaps and sources.
import { esc, say, themes, profiles, zones, spots, works, itemsIn, link, amount, count, icon, mapInfo, wide, tablet, isIdle, onColour, UNCHECKED, topicMessage, pictureById, sentence } from './data.js';
import { mark, markKey } from './compare.js';
import { at } from './map.js';

/* ---------- Pieces ---------- */
const told = (item) => `<p>${esc(item.detail)}${item.source === 'un' ? ` ${say('(Surveyed settlement only.)')}` : ''}</p><p class="source">${link(item.source)}</p>`;
/* Facts start open where there is room for them, and folded on phones */
const fold = (item) => `<details class="fold"${wide.matches || tablet.matches ? ' open' : ''}><summary>${mark(item.status)}<span>${esc(item.title)}</span></summary>${told(item)}</details>`;
const tens = (f) => f.tens ? `<span class="tens" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i${i < f.tens ? ' class="on"' : ''}></i>`).join('')}</span>` : '';
/* A figure already set large beside the map comes last here, with its source; the next one opens the details */
const figures = (list, shown) => `<div class="figures">${(shown === undefined ? list : [...list.filter((_, i) => i !== shown), list[shown]]).map((f, i) => `<div class="${i ? '' : 'lead'}${f.value.length > 8 ? ' long' : ''}"><b>${esc(f.value)}</b>${tens(f)}<p>${esc(f.label)}</p><p class="source">${link(f.source)}</p></div>`).join('')}</div>`;

/* The true outline of an area, all five at one scale */
function outline(zone) {
  const ring = zone.ring.map(at), xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y;
  return `<svg class="outline-of" aria-hidden="true" viewBox="${x} ${y} ${w} ${h}" style="width:${(w / 9).toFixed(0)}px;height:${(h / 9).toFixed(0)}px"><path d="M${ring.map(([a, b]) => `${a.toFixed(0)} ${b.toFixed(0)}`).join('L')}Z"/></svg>`;
}

/* Bars from zero on one scale, the value at the tip. Years stand side by side as columns */
function chart(c) {
  const max = Math.max(...c.rows.map((r) => r.value)), years = c.rows.every((r) => /^\d{4}/.test(r.label));
  const rows = c.rows.map((r, i) => `<div class="${i === c.highlight ? 'on' : ''}"><span>${esc(r.label)}</span><div><i style="--part:${r.value / max}"></i><b>${count(r.value)}</b></div></div>`).join('');
  return `<section class="chart"><h2>${esc(c.title)}</h2><p class="unit">${esc(c.unit)}${c.note ? `. ${esc(c.note)}` : ''}</p><div class="${years ? 'years' : 'lengths'}">${rows}</div><p class="source">${link(c.source)}${c.noteSource ? ` ${link(c.noteSource)}` : ''}</p></section>`;
}
/* Projects in each area, split by condition */
function conditions(p) {
  const max = Math.max(...Object.values(p.values));
  return `<section class="chart split"><h2>${esc(p.title)}</h2><p class="unit">${p.partNames.map((name, i) => `<span><i style="background:${p.partColors[i]}"></i>${esc(name)}</span>`).join('')}</p><div class="lengths">${[...zones].sort((a, b) => p.values[b.id] - p.values[a.id]).map((z) => `<div><span>${esc(z.name)}</span><div>${p.parts[z.id].map((n, i) => n ? `<i style="--part:${n / max};background:${p.partColors[i]};color:${onColour(p.partColors[i])}">${n > 1 ? `<span>${n}</span>` : ''}</i>` : '').join('')}<b>${amount(p, z.id)}</b></div></div>`).join('')}</div><p class="source">${link(p.source)}</p></section>`;
}

/* ---------- Projects ----------
   One filter for the map and the list. The list opens on "Not in use", the projects the headline is about. */
export const projectKinds = (zone, outside = false) => {
  const spotOf = (q) => works.points.find((s) => s.project === q && (!zone || s.zone === zone)), here = works.projects.filter(spotOf);
  const kinds = [['all', say('All projects'), here], ['idle', say('Not in use'), (outside && !zone ? works.projects : here).filter(isIdle)], ...works.types.map((k) => [k.id, k.name, here.filter((q) => q.type === k.id)])];
  if (outside && !zone) { const away = works.projects.filter((q) => !q.spots.length); kinds.push(['away', say('Outside this map ({n})', { n: '' }).replace(/\s*\(\)/, ''), away]); }
  return { kinds: kinds.filter(([, , list]) => list.length), spotOf };
};
function projects(zone, kind) {
  const { kinds, spotOf } = projectKinds(zone?.id, true), shown = kinds.find(([k]) => k === kind) ?? kinds.find(([k]) => k === 'idle') ?? kinds[0];
  const row = (q) => {
    const spot = spotOf(q), look = works.conditions[q.condition], inner = `<i class="disc" style="background:${look.color}">${icon(look.icon, 13)}</i><span><b>${esc(q.name)}</b><small>${esc(q.note)}</small></span>`;
    return `<li>${spot ? `<button type="button" class="project" data-show="${spot.id}">${inner}</button>` : `<div class="project">${inner}</div>`}</li>`;
  };
  return `<section class="projects" id="projects"><h2>${zone ? esc(say('Projects in {zone}', { zone: zone.name })) : say('Find a project')}</h2><p class="unit">${say('Tap a name to see it on the map')}</p>
    <div class="types" role="group" aria-label="${esc(say('Choose a kind of project'))}">${kinds.map(([k, name, list]) => `<button type="button" data-kind-of-project="${k}" aria-pressed="${k === shown[0]}">${esc(name)} <b>${list.length}</b></button>`).join('')}</div>
    <ul class="project-list">${shown[2].map(row).join('')}</ul></section>`;
}

/* ---------- Sources and gaps ---------- */
const gaps = (list) => list.length ? `<section class="gaps"><h2>${say('What we still do not know')}</h2><ul>${list.map((g) => `<li>${esc(g)}</li>`).join('')}</ul></section>` : '';
const sources = (ids) => `<section class="sources" id="sources"><h2>${say('Sources')}</h2><p class="unit">${say('Where this information comes from')}</p>${UNCHECKED ? `<p class="unit">${UNCHECKED}</p>` : ''}<ul>${[...new Set(ids.filter(Boolean))].map((s) => `<li>${link(s)}</li>`).join('')}<li>${say('Map:')} <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">${esc(mapInfo.attribution)}</a>. ${say('Zone lines are provisional')}.</li></ul></section>`;

const sea = (name, inner) => `<div class="band sea ${name}"><div class="inner">${inner}</div></div>`;
const land = (inner) => `<div class="band land"><div class="inner">${inner}</div></div>`;

/* Where the markers of a topic come from: the open map, the health survey and the county list */
const markerSources = (zone, layers) => [spots.source, ...spots.places.filter((s) => s.source && (!zone || s.zone === zone.id) && (!layers || layers.includes(s.category))).map((s) => s.source)];

/* ---------- The three kinds of page ---------- */
function wholeWard(t, p, lead, kind) {
  const charts = [t.chart, t.chart2].filter(Boolean);
  const byArea = `<section class="by-area"><h2>${say('What we know by area')}</h2>${markKey}${zones.map((z) => `<div class="area-row"><div class="who">${outline(z)}<h3><button type="button" data-zone="${z.id}">${esc(z.name)}</button></h3><p>${esc(z.about)}</p></div><div class="said">${itemsIn(t, z.id).map(fold).join('') || `<p class="nothing">${say('No data yet')}</p>`}</div></div>`).join('')}</section>`;
  return sea('evidence', (topicMessage(t.id) ? `<p class="opening">${esc(topicMessage(t.id))}</p>` : '') + figures(t.figures, lead) + charts.map(chart).join(''))
    + land((p.dots ? conditions(p) + projects(null, kind) : '') + byArea)
    + sea('ending', gaps(t.gaps) + sources([p.source, ...(t.layers.length ? markerSources(null, t.layers) : []), ...t.figures.map((f) => f.source), ...charts.flatMap((c) => [c.source, c.noteSource]), ...t.items.map((i) => i.source)]));
}
function areaOnTopic(t, p, zone, kind) {
  const items = itemsIn(t, zone.id);
  return land(`<header class="about">${outline(zone)}<div><h2>${esc(zone.name)}</h2><p>${esc(zone.about)}</p><button type="button" class="act" data-go="home">${esc(say('Everything about {zone}', { zone: zone.name }))}</button></div></header>
      <section class="here">${items.length ? `${markKey}<div class="facts-here">${items.map((i) => `<article><h3>${mark(i.status)}<span>${esc(i.title)}</span></h3>${told(i)}</article>`).join('')}</div>` : `<p class="nothing">${say('No published information was found for this zone on this theme.')}</p>`}</section>
      ${p.dots ? projects(zone, kind) : ''}`)
    + sea('ending', sources([p.source, ...(t.layers.length ? markerSources(zone, t.layers) : []), ...items.map((i) => i.source)]));
}
function areaProfile(p, zone) {
  const about = profiles.zones[zone.id], seen = new Set();
  /* The same fact can belong to several topics; here it is told once */
  const facts = themes.flatMap((t) => itemsIn(t, zone.id)).filter((i) => i.topic && !seen.has(i.title) && seen.add(i.title));
  const places = spots.categories.map((c) => [c, spots.places.filter((s) => s.zone === zone.id && s.category === c.id)]).filter(([, list]) => list.length);
  /* Beside the map there is no room for these words on computers, so they stand here */
  return sea('evidence', `<p class="map-words">${esc(p.means)}${p.compare ? '' : ` ${esc(sentence(p, zone))}.`}</p>${figures(about.figures)}`)
    + land(`<header class="about">${outline(zone)}<div><h2>${esc(say('Everything about {zone}', { zone: zone.name }))}</h2><p>${esc(zone.about)}</p></div></header>
      <section class="by-area">${markKey}${profiles.sections.map((s) => [s, facts.filter((i) => i.topic === s.id)]).filter(([, list]) => list.length).map(([s, list]) => `<div class="area-row"><div class="who"><h3>${esc(s.name)}</h3></div><div class="said">${list.map(fold).join('')}</div></div>`).join('')}</section>
      <section class="places"><h2>${say('Places on the map')}</h2>${places.map(([c, list]) => `<details class="kind"${wide.matches || tablet.matches ? ' open' : ''}><summary><i class="disc" style="background:${c.color}">${icon(c.icon, 13)}</i><span>${esc(c.name)}</span> <b>${list.length}</b></summary><p>${list.map((s) => `<button type="button" data-show="${s.id}">${esc(s.name)}</button>`).join('')}</p></details>`).join('') || `<p class="nothing">${say('No places are mapped in this zone yet.')}</p>`}</section>`)
    + sea('ending', `<section class="town"><h2>${say('Across the town')}</h2>${profiles.townWide.map((n) => `<p>${esc(n.text)}</p><p class="source">${link(n.source)}</p>`).join('')}</section>${gaps(about.gaps)}${sources([p.source, ...markerSources(zone), ...profiles.glance.map((id) => pictureById[id].source), ...about.figures.map((f) => f.source), ...profiles.townWide.map((n) => n.source), ...facts.map((i) => i.source)])}`);
}
/** theme, picture shown, chosen area or null, which figure leads, chosen kind of project */
export const details = (t, p, zone, lead, kind) => !zone ? wholeWard(t, p, lead, kind) : t.id === 'home' ? areaProfile(p, zone) : areaOnTopic(t, p, zone, kind);
