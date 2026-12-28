// Three known places of the town, drawn as small models at their real positions (data/places.json) on the overview.
// The drawings show the kind of place, not what the building looks like.
import { esc, say } from './data.js';
const p = (x, y, z = 0) => `${((x - y) * .866 + 32).toFixed(1)} ${((x + y) * .5 - z + 26).toFixed(1)}`;
const face = (fill, ...points) => `<path fill="${fill}" d="M${points.map((q) => p(...q)).join('L')}Z"/>`;
const WALL = ['#FFF8EA', '#E9D7B4', '#C9AF82'];
/* A block: its top, the side that faces left and the side that faces right */
const block = (x, y, w, d, h, [top, left, right] = WALL, z = 0) => face(left, [x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h])
  + face(right, [x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]) + face(top, [x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]);
const roof = (x, y, w, d, z, rise, light, dark) => face(dark, [x, y, z], [x + w, y, z], [x + w, y + d / 2, z + rise], [x, y + d / 2, z + rise]) + face(light, [x, y + d, z], [x + w, y + d, z], [x + w, y + d / 2, z + rise], [x, y + d / 2, z + rise])
  + face(WALL[2], [x + w, y, z], [x + w, y + d, z], [x + w, y + d / 2, z + rise]);
const stall = (x, y, a, b) => block(x + 1, y + 1, 9, 7, 5) + [0, 1, 2, 3].map((i) => face(i % 2 ? '#FFF8EA' : a, [x + i * 3, y + 10, 6], [x + i * 3 + 3, y + 10, 6], [x + i * 3 + 3, y, 11], [x + i * 3, y, 11])).join('') + face(b, [x + 12, y + 10, 6], [x + 12, y, 11], [x + 12, y, 6]);
const ground = (w, d) => face('rgb(10 47 60 / .22)', [-2, -2], [w + 4, -2], [w + 4, d + 4], [-2, d + 4]);
const MODELS = {
  market: () => ground(28, 26) + stall(0, 0, '#D9532C', '#A93D1D') + stall(15, 0, '#2E8B6B', '#1E6450') + stall(0, 14, '#F2B53A', '#B9831B') + stall(15, 14, '#2C78B0', '#1D5580'),
  hospital: () => ground(28, 22) + block(0, 0, 28, 10, 15) + block(0, 10, 12, 12, 9) + [3, 8.5, 14, 19.5].map((x) => face('#5E8CA0', [x + 1, 10, 10], [x + 4, 10, 10], [x + 4, 10, 13], [x + 1, 10, 13])).join('') + face('#D23B2E', [12, 3, 15], [15, 3, 15], [15, 7.5, 15], [12, 7.5, 15]) + face('#D23B2E', [9.5, 4.2, 15], [17.5, 4.2, 15], [17.5, 6.4, 15], [9.5, 6.4, 15]),
  prison: () => ground(30, 26) + block(0, 0, 30, 1.5, 7) + block(0, 0, 1.5, 26, 7) + block(6, 6, 16, 7, 6) + roof(5, 5, 18, 9, 6, 4, '#8FA3AC', '#6D838D') + block(28.5, 0, 1.5, 26, 7) + block(0, 24.5, 30, 1.5, 7) + block(25, 21, 6, 6, 15) + block(24, 20, 8, 8, 2, ['#D9673B', '#D9673B', '#B04C26'], 15),
};
const SHOWN = [['Kilifi Market', 'market'], ['Kilifi County Hospital', 'hospital'], ['Kilifi Prison', 'prison']];
/** The pins, for the map. A place that leaves the data also leaves the map */
export const landmarks = (places, at) => SHOWN.map(([english, model]) => { const name = say(english), place = places.find((q) => q.name === name); return place ? `<span class="pin landmark" aria-hidden="true" data-at="${at(place.at)}"><svg viewBox="0 0 64 60">${MODELS[model]()}</svg><b><span>${esc(name)}</span></b></span>` : ''; }).join('');
