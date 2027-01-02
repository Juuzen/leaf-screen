import { hex, smooth, TAU, WHITE } from "../../core/index.js";
import { chance, ground, run, WAY } from "./_lib.js";
import { airship, meta as standing } from "./airship.js";
// One day in the sky: it climbs, leaving its shadow on the ground, runs on a trail of light and comes down.
export const meta = { ...standing, ...WAY, name: "Airship, flying", desc: "The airship crosses a cell of the map: it takes off, runs on a trail of light and lands." };
const GEM = ["#1f8fc8", "#58e0ff", "#d8fbff"].map(hex);
export function draw(p, t, o) {
  const u = Math.min(1, t / meta.duration), { speed: m, gone } = run(u);
  const up = (v) => 10 * smooth(0, 0.35, v) * (1 - smooth(0.68, 1, v)), lift = up(u);
  const y = Math.round(-4 - lift + Math.sin(u * TAU * 2) * 0.8 * m), tilt = 0.16 * (smooth(0.05, 0.25, u) * (1 - smooth(0.3, 0.55, u))) - 0.14 * (smooth(0.6, 0.78, u) * (1 - smooth(0.85, 1, u)));
  ground(p, 1, 13, 6.5 - lift * 0.22, 0.34 - lift * 0.012);
  // the trail stays in the air where the crystal left it, and falls a little
  for (let i = 0; i < 64; i++) {
    const at = i / 64, born = run(at), age = u - at;
    if (age < 0 || age > 0.5 || born.speed < 0.2) continue;
    const k = age / 0.5, x = Math.round(-8 - (gone - born.gone)), yy = Math.round(-4 - up(at) + 9 + chance(i, 1) * (1.5 + k * 4) + k * 5);
    const c = GEM[k < 0.25 ? 2 : k < 0.6 ? 1 : 0];
    p.dot(x, yy, c, 1 - k * k);
    if (i % 9 === 0 && k < 0.6) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.px(x + a, yy + b, k < 0.3 ? WHITE : GEM[2]);
  }
  airship(p, o, y, Math.floor(t * 24), Math.sin(u * 30), tilt, m);
  // the air it goes through
  for (let i = 0; i < 5; i++) {
    const k = (u * 2.6 + i * 0.37) % 1, x = Math.round(20 - k * 44), yy = y + [-9, 4, -3, 13, -11][i];
    if (m > 0.6) for (let j = 0; j < 5; j++) p.blend(x + j, yy, WHITE, 0.4 * m * (1 - j / 6));
  }
}
