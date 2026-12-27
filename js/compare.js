// The figures beside the map: a measuring staff on computers, ranked bars elsewhere, one area against the other four,
// and the chart or finding that proves a headline. Every scale starts at zero.
import { esc, say, zones, profiles, pictureById, itemsIn, amount, withUnit, count, rank, capital, hasWardLine, wardWord, wardTotal, rem } from './data.js';

/** The end of a scale: the first round number above the largest value */
export function scaleEnd(value) {
  const size = 10 ** Math.floor(Math.log10(value));
  return [1, 1.2, 1.5, 2, 2.5, 3, 4, 4.5, 5, 6, 7, 8, 9, 10].map((n) => +(n * size).toPrecision(3)).find((n) => n > value) ?? 10 * size;
}
const surveyed = (p) => zones.filter((z) => p.values[z.id] !== null), missing = (p) => zones.filter((z) => p.values[z.id] === null);
/* The scale is set by the largest area; the ward line counts only where there is one */
const endOf = (p) => scaleEnd(Math.max(...surveyed(p).map((z) => p.values[z.id]), hasWardLine(p) ? p.ward : 0));
const highest = (p) => { const most = Math.max(...surveyed(p).map((z) => p.values[z.id])); return surveyed(p).filter((z) => p.values[z.id] === most).map((z) => z.id); };
/* In yellow: the chosen area, else the areas the headline is about, else the highest */
const inYellow = (p, chosen, subject) => chosen ? [chosen] : subject ?? highest(p);
/* "Not surveyed" is a hatched frame round the words. It stands where the figures stand, never on the scale */
const NONE = `<span class="unknown"><span>${say('Not surveyed')}</span></span>`;
/* What the figures printed on the areas count, and the ward's own figure in full words */
const explain = (p, chosen) => p.figureMeans && !chosen ? `<p class="unit explain">${say('Figure on each area:')} ${esc(p.figureMeans)}.</p>` : '';
const total = (p, chosen) => { if (p.dots || (!chosen && hasWardLine(p) && !p.wardLabel)) return ''; const [figure, words] = wardTotal(p); return `<p class="ward-total"><b>${figure}</b> ${esc(words)}</p>`; };

/** Five ranked bars: name left, figure right */
export function bars(p, chosen, subject) {
  const end = endOf(p), yellow = inYellow(p, chosen, subject), ranked = surveyed(p).sort((a, b) => p.values[b.id] - p.values[a.id]);
  const row = (z) => `<button type="button" class="row${yellow.includes(z.id) ? ' on' : ''}" data-zone="${z.id}" aria-pressed="${z.id === chosen}"><span>${esc(z.name)}</span><span class="track"><i style="width:${(p.values[z.id] / end) * 100}%"></i></span><b>${amount(p, z.id)}</b></button>`;
  const none = (z) => `<button type="button" class="row none${z.id === chosen ? ' on' : ''}" data-zone="${z.id}" aria-pressed="${z.id === chosen}"><span>${esc(z.name)}</span>${NONE}</button>`;
  return `<h2>${esc(p.title)}</h2>${explain(p, chosen)}<div class="rows" style="--rows:${ranked.length}">${hasWardLine(p) ? `<p class="ward-line"><span></span><span class="track"><u style="left:${(p.ward / end) * 100}%"><em${p.ward / end > .6 ? ' class="before"' : ''}>${wardWord(p)}</em></u></span></p>` : ''}${ranked.map(row).join('')}${missing(p).map(none).join('')}</div>${total(p, chosen)}`;
}

/** The staff: one upright scale with every area at its height. place() positions the labels once it is on the page */
export function staff(p, chosen, subject) {
  const yellow = inYellow(p, chosen, subject);
  return `<h2>${esc(p.title)}</h2>${explain(p, chosen)}<div class="staff"><span class="end">${withUnit(endOf(p), p.unit)}</span><span class="zero">0</span><i class="rod"></i>
    ${chosen && p.values[chosen] !== null ? `<i class="fill" style="height:${(p.values[chosen] / endOf(p)) * 100}%"></i>` : ''}<svg aria-hidden="true"></svg>
    ${hasWardLine(p) ? `<p class="ward-mark" data-value="${p.ward}"><span>${wardWord(p)}</span></p>` : ''}
    ${surveyed(p).sort((a, b) => p.values[b.id] - p.values[a.id]).map((z) => `<button type="button" data-zone="${z.id}" data-value="${p.values[z.id]}" aria-pressed="${z.id === chosen}" class="${yellow.includes(z.id) ? 'on' : ''}"><b>${amount(p, z.id)}</b> <span>${esc(z.name)}</span></button>`).join('')}</div>
    ${missing(p).length ? `<div class="unsurveyed"><p>${NONE}</p>${missing(p).map((z) => `<button type="button" data-zone="${z.id}" aria-pressed="${z.id === chosen}">${esc(z.name)}</button>`).join('')}</div>` : ''}${total(p, chosen)}`;
}
/* Labels that would overlap are pushed apart, each as little as possible, and a line leads back to the true height */
export function placeStaff(root, p) {
  const el = root.querySelector('.staff'); if (!el) return;
  const tall = el.clientHeight, end = endOf(p), marks = [...el.querySelectorAll('[data-value]')].map((label) => ({ label, want: (1 - label.dataset.value / end) * tall, size: rem(label.matches('button') ? 44 : 24) })).sort((a, b) => a.want - b.want);
  let edge = -rem(16); for (const m of marks) { m.at = Math.max(m.want, edge + m.size / 2); edge = m.at + m.size / 2; }
  edge = tall + rem(22); for (const m of [...marks].reverse()) { m.at = Math.min(m.at, edge - m.size / 2); edge = m.at - m.size / 2; }
  for (const m of marks) m.label.style.top = `${m.at}px`;
  const step = [.1, .125, .2, .25].map((n) => n * end).find((n) => Number.isInteger(+(n * 10).toFixed(6)) && end / n <= 10) ?? end / 5;
  const ticks = Array.from({ length: Math.round(end / step) + 1 }, (_, i) => `<path class="tick" d="M${rem(12)} ${(tall * (1 - (i * step) / end)).toFixed(1)}h${rem(7)}"/>`);
  el.querySelector('svg').innerHTML = ticks.join('') + marks.map((m) => {
    const on = m.label.matches('.on') ? ' class="on"' : '';
    return m.label.matches('button') ? `<path${on} d="M${rem(8)} ${m.want}H${rem(18)}L${rem(40)} ${m.at}"/><circle${on} cx="${rem(7.5)}" cy="${m.want}" r="${rem(7.5)}"/>` : `<path class="ward" d="M${-rem(3)} ${m.want}H${rem(18)}L${rem(40)} ${m.at}"/>`;
  }).join('');
}

/** One area against the other four, on seven maps. A tick is another area */
export function profile(zone) {
  return `<h2>${esc(say('{zone} at a glance', { zone: zone.name }))}</h2><p class="profile-key"><span><i class="this"></i>${esc(zone.name)}</span> <i class="other"></i>${zones.filter((z) => z.id !== zone.id).map((z) => esc(z.name)).join(', ')}</p>${profiles.glance.map((id) => pictureById[id]).map((p) => {
    const value = p.values[zone.id], end = endOf(p), others = surveyed(p).filter((z) => z.id !== zone.id);
    return `<div class="measure${value === null ? ' none' : ''}"><p>${esc(p.title)}</p> ${value === null ? NONE : `<b>${amount(p, zone.id)}</b>`}<div class="scale" aria-hidden="true">${others.map((z) => `<u style="left:${(p.values[z.id] / end) * 100}%" title="${esc(z.name)}: ${amount(p, z.id)}"></u>`).join('')}${value === null ? '' : `<i style="width:${(value / end) * 100}%"></i>`}</div><div class="line"><small>${esc(capital(rank(p, zone)))}</small><small>${wardWord(p)}</small></div></div>`;
  }).join('')}`;
}

/** A chart from the topic, small, on the plate */
export function proof(chart, whole, highlight = chart.highlight) {
  const values = chart.rows.map((r) => r.value), end = whole ? values.reduce((a, b) => a + b) : scaleEnd(Math.max(...values));
  return `<h2>${esc(chart.title)}</h2><p class="unit">${esc(chart.unit)}</p><div class="rows">${chart.rows.map((r, i) => `<p class="row${i === highlight ? ' on' : ''}"><span>${esc(r.label)}</span><span class="track"><i style="width:${(r.value / end) * 100}%"></i></span><b>${count(r.value)}</b></p>`).join('')}</div>`;
}

/** The figures of a topic, the one that carries the headline first and large */
export function facts(list, lead) {
  const ordered = lead === undefined ? list : [list[lead], ...list.filter((_, i) => i !== lead)];
  return ordered.map((f, i) => `<div class="${lead !== undefined && !i ? 'lead' : ''}${f.value.length > 7 ? ' long' : ''}"><b>${esc(f.value)}</b><span>${esc(f.label)}</span></div>`).join('');
}

const STATUS = { challenge: say('Problem reported'), info: say('Information') };
export const mark = (status) => `<i class="mark ${status}"><span class="sr">${STATUS[status] ?? ''}: </span></i>`;
export const markKey = `<p class="mark-key"><i class="mark challenge"></i>${STATUS.challenge}<i class="mark info"></i>${STATUS.info}</p>`;
/** The short finding printed on each area, as a list for screens too small to print it on the map */
export const findings = (found) => `<h2>${say('What we know by area')}</h2><div class="rows">${zones.filter((z) => found[z.id]).map((z) => `<button type="button" class="row said" data-zone="${z.id}"><span>${esc(z.name)}</span><span>${mark(found[z.id].status)}${esc(found[z.id].title)}</span></button>`).join('')}</div>`;
/** What else is known about one area on one topic, beside the map */
export const known = (theme, zone, skip = 1) => { const list = itemsIn(theme, zone.id).slice(skip); return list.length ? `<h2>${say('What we know by area')}</h2><ul class="known">${list.slice(0, 6).map((i) => `<li>${mark(i.status)}<span>${esc(i.title)}</span></li>`).join('')}</ul>` : ''; };
