import { hex, TAU, WHITE } from "../../core/index.js";
import { chance, run, WAY } from "./_lib.js";
import { meta as ship, ship as drawShip } from "./ship.js";
// One day at sea: it takes the wind, cuts the waves and leaves a wake that stays where it was made.
export const meta = { ...ship, ...WAY, name: "Ship, sailing", desc: "The ship crosses a cell of the map: full sails, the bow up, spray and a wake." };
const SEA = ["#36a2e0", "#8fd4f8", "#ffffff"].map(hex);
export function draw(p, t, o) {
  const u = Math.min(1, t / meta.duration), { speed: m, gone } = run(u);
  // the wake: two lines that open, and foam between them
  for (let i = 0; i < 46; i++) {
    const at = i / 46, born = run(at);
    if (at > u || born.speed < 0.15) continue;
    const age = u - at, x = Math.round(-10 - (gone - born.gone)), life = 1 - age / 0.55;
    if (life <= 0 || x < -41) continue;
    const open = Math.min(5, 1 + age * 15), c = SEA[life > 0.6 ? 2 : life > 0.3 ? 1 : 0];
    for (const side of [-1, 1]) p.dot(x, Math.round(10.5 + side * open * 0.75), c, Math.min(1, life * 1.5)), p.dot(x + 1, Math.round(10.5 + side * open * 0.75), c, Math.min(1, life * 1.5));
    if (i % 2) p.dot(x, Math.round(10.5 + chance(i, 1) * open * 0.7), WHITE, life);
  }
  drawShip(p, u * TAU * 1.5, o, m, gone);
  // the bow wave, and the drops it throws
  const n = Math.round(m * 4);
  for (let i = 0; i < n; i++) {
    const k = Math.round(Math.sin(u * 40 + i) * 0.6);
    for (let j = 0; j <= n - i; j++) p.px(11 + i, 9 - j + k + i, j === n - i ? WHITE : j ? SEA[1] : SEA[2]);
  }
  for (let i = 0; i < 12; i++) {
    const t0 = i / 12, s = run(t0).speed, age = (u - t0) * meta.duration;
    if (age < 0 || age > 0.42 || s < 0.45) continue;
    p.px(Math.round(13 + age * (10 + 14 * Math.abs(chance(i, 2))) - (gone - run(t0).gone) * 0.5), Math.round(7 - age * (34 + 18 * Math.abs(chance(i, 3))) + age * age * 110), age < 0.25 ? WHITE : SEA[1]);
  }
}
