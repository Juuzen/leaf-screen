import { fit, hex, TAU, WHITE } from "../../core/index.js";
import { meta as base, stamp } from "./_lib.js";
export const meta = base("Ship", "A small sailing ship that rocks on the waves, its sails full.", 2, 12,
  ["#b8a890", "#e8dcc4", "#ffffff"], ["ship", "sea"]);
const HULL = ["#3c2018", "#6a3c20", "#9c6034", "#d09050"].map(hex), SEA = ["#14508c", "#36a2e0", "#c4ecff"].map(hex), RED = ["#9c1a2c", "#e04450"].map(hex), GOLD = hex("#f0b62e");
/** `ph` is where it is on the swell, `m` how fast it goes (0 = at rest), `gone` the pixels of sea behind it. */
export function ship(p, ph, o, m = 0, gone = 0) {
  const C = fit(o.palette, 3), y = Math.round(Math.sin(ph) * (1 + 0.6 * m)), a = Math.sin(ph + 0.9) * (0.06 + 0.03 * m) - 0.13 * m;
  const L = (x, yy) => [x * Math.cos(a) - yy * Math.sin(a), 6 + y + x * Math.sin(a) + yy * Math.cos(a)];
  const b = 1.5 + 1.7 * m, w = Math.round(Math.sin(ph * 2));
  // one sail at a time, so that each has an outline of its own
  const sail = (x0, x1, top, bot) => stamp(p, (q) => {
    const mid = (top + bot) / 2;
    q.poly([L(x0, top), L(x1, top), L(x1 + b, mid), L(x1, bot), L(x0, bot), L(x0 + b, mid)], C[1]);
    q.line(...L(x0, top), ...L(x1 - 1, top), C[2]), q.line(...L(x0 + 1, bot - 1), ...L(x1 - 1, bot - 1), C[0]);
  });
  stamp(p, (q) => {
    q.rect(Math.round(L(-5, 0)[0]), L(-5, -13)[1], 1, 13, HULL[2]), q.rect(Math.round(L(4, 0)[0]), L(4, -17)[1], 1, 17, HULL[2]);
    q.poly([L(4, -18.5), L(-2 - 2 * m, -17 + w * (0.5 + m)), L(4, -15.5)], RED[1]);
  });
  sail(-9, -2, -12, -2), sail(0, 8, -15, -9), sail(-1, 9, -8, -1);
  stamp(p, (q) => {
    q.poly([L(8, -2), L(13, -5), L(12, -3.6), L(9, 0)], HULL[2]);
    q.poly([L(-12, -3), L(-8, -3), L(-7, -0.5), L(8, -0.5), L(11, -2), L(8, 5), L(-9, 5)], HULL[2]);
    q.poly([L(-11, 1.5), L(9, 1.5), L(8, 5), L(-9, 5)], HULL[1]), q.line(...L(-11, -3), ...L(-8, -3), GOLD), q.line(...L(-7, 0), ...L(9, 0), HULL[3]), q.line(...L(-10, 2), ...L(9, 2), RED[0]);
  });
  // the water, in front of the hull: it runs astern as the ship goes
  for (let i = -13; i <= 13; i++) {
    const s = i + gone, h = Math.round(Math.sin(s * 0.65 - ph * 2) + Math.sin(s * 0.3 + ph) * 0.6), edge = 1 - Math.abs(i) / 14;
    for (let j = 0; j < 2 + edge * 3; j++) p.px(i, 9 + h + j, j === 0 ? WHITE : j === 1 ? SEA[2] : j < 4 ? SEA[1] : SEA[0]);
  }
}
export const draw = (p, t, o) => ship(p, (t / meta.duration) * TAU, o);
