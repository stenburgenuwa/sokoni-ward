// Finds areas, topics, places, facts and projects from the first letters of each word typed.
import { say, zones, themes, spots, works, category, zoneById } from './data.js';

const split = (text) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

export function find(query) {
  const typed = split(query), long = query.trim().length;
  const hit = (...texts) => { const words = split(texts.join(' ')); return typed.length > 0 && typed.every((t) => words.some((w) => w.startsWith(t))); };
  const facts = (t) => t.items.filter((i) => hit(i.title, i.detail));
  if (!typed.length) return [];

  const areas = zones.filter((z) => hit(z.name, z.keywords)).slice(0, 2).map((z) => ({ name: z.name, sub: say('Area'), go: { theme: 'home', zone: z.id } }));
  const topics = themes.filter((t) => hit(t.name, t.keywords, t.question)).sort((a, b) => facts(b).length - facts(a).length).slice(0, 2)
    .map((t) => ({ name: t.name, sub: say('Topic'), go: { theme: t.id, zone: null } }));
  const places = spots.places.filter((p) => !p.note && (hit(p.name) || (long > 3 && hit(category[p.category].name)))).slice(0, 3)
    .map((p) => ({ name: p.name, sub: say('{kind} in {zone}', { kind: category[p.category].name, zone: zoneById[p.zone].name }), spot: p }));
  const findings = themes.filter((t) => t.id !== 'home').flatMap((t) => facts(t).map((i) => ({ name: `${i.title}, ${zoneById[i.zone].name}`, sub: t.name, go: { theme: t.id, zone: i.zone } }))).slice(0, 2);
  const projects = works.projects.filter((p) => long > 2 && hit(p.name)).slice(0, 4).map((project) => {
    const spot = works.points.find((x) => x.project === project);
    const sub = !spot ? say('County project, outside this map') : spot.zone ? say('County project in {zone}', { zone: zoneById[spot.zone].name }) : say('County project, outside the five areas');
    return { name: project.name, sub, project: true, spot };
  });
  return [...areas, ...topics, ...places, ...findings, ...projects].slice(0, 8);
}
