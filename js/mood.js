// Each topic has its own light over the sea and the land round the ward. The ward itself, its data and the yellow never change.
// Each line: sea, land, deepest tone, pale words, lines on water. All are about as dark as the first, so words stay as readable.
import { $ } from './data.js';
const TEAL = ['#0E4A5E', '#0A3543', '#072833', '#C8E0E6', '#86B9C7'];
const MOODS = {
  home: TEAL, voice: TEAL,
  econ: ['#54401F', '#392A12', '#271C0B', '#EBDDC0', '#CDB07A'],     // market
  flood: ['#17437C', '#0D2B55', '#081E3E', '#CBDBF3', '#8FB3E4'],    // storm
  safe: ['#5A3B2E', '#3D261D', '#2A1912', '#EFD9CE', '#D3A28D'],     // clay
  green: ['#145246', '#0B392F', '#072821', '#C9E4D8', '#86C0A8'],    // under trees
  infra: ['#0E4A5E', '#0A3543', '#072833', '#C8E0E6', '#86B9C7'],
  climate: ['#642F33', '#431C22', '#2E1117', '#F5D5CC', '#E0A092'],  // dusk after a hot day
  proj: ['#3D4A55', '#28323B', '#1A2229', '#D8E1E8', '#A3B4C2'],     // concrete
  people: ['#34407A', '#212A55', '#151C3D', '#D5DAF3', '#A2ADE0'],   // evening
};
const rgb = (hex) => [1, 3, 5].map((n) => parseInt(hex.slice(n, n + 2), 16));
/* The base map was drawn in teal. Its green channel runs from land (53) to sea (74), so one straight line per colour turns
   that into any other pair of land and sea exactly */
const matrix = (sea, land) => [...rgb(sea).map((s, i) => { const l = rgb(land)[i], k = (s - l) / 21; return `0 ${k.toFixed(4)} 0 0 ${((l - 53 * k) / 255).toFixed(4)}`; }), '0 0 0 1 0'].join(' ');
export function mood(topic) {
  const [sea, land, deep, pale, line] = MOODS[topic] ?? TEAL, style = document.documentElement.style;
  Object.entries({ sea, land, deep, pale, 'water-ink': line }).forEach(([k, v]) => style.setProperty(`--${k}`, v));
  $('tint-matrix').setAttribute('values', matrix(sea, land));
  document.querySelector('meta[name=theme-color]').content = land;
}
/* A change of topic or chapter: the new light sweeps over the old. Browsers without this simply change at once */
export function sweep(change, still) {
  if (!document.startViewTransition || still || matchMedia('(prefers-reduced-motion: reduce)').matches) return change();
  document.documentElement.classList.add('sweeping');
  const t = document.startViewTransition(change);
  t.finished.finally(() => document.documentElement.classList.remove('sweeping'));
}
