import { fit, hex, TAU, WHITE } from "../../core/index.js";
import { ground, meta as base, stamp } from "./_lib.js";
export const meta = base("Airship", "An enchanted airship: a gold-ribbed envelope, a wooden gondola, a turning propeller and a crystal that leaves a trail of light.", 2, 12,
  ["#3a1a70", "#5c2fa8", "#8a52dc", "#b98cf6", "#e6d2ff"], ["airship", "sky", "magic"]);
const HULL = ["#3c2018", "#6a3c20", "#9c6034", "#d09050"].map(hex), GOLD = ["#a8651a", "#f0b62e", "#ffeaa0"].map(hex), GEM = ["#1f8fc8", "#58e0ff", "#d8fbff"].map(hex);
const RX = 11, RY = 6;
export function draw(p, t, o) {
  const C = fit(o.palette, 5), u = t / meta.duration, ph = u * TAU, y = Math.round(-4 + 1.5 * Math.sin(ph)), f = Math.floor(u * 24 + 1e-6);
  ground(p, 1, 13, 6.5 + (y + 4) * 0.6, 0.34);
  // motes let go by the crystal, drifting astern
  for (let i = 0; i < 6; i++) {
    const k = (u * 2 + i / 6) % 1, x = Math.round(-8 - k * 7), yy = Math.round(y + 9 + Math.sin(i * 2 + k * 5) * 2);
    p.px(x, yy, GEM[k < 0.35 ? 2 : k < 0.7 ? 1 : 0]);
  }
  // the fins at the stern
  stamp(p, (q) => {
    q.poly([[-7, y - 3], [-13, y - 7], [-14, y - 1], [-9, y]], GOLD[1]), q.poly([[-7, y + 3], [-13, y + 6], [-14, y + 1], [-9, y]], GOLD[0]);
    q.line(-12, y - 6, -8, y - 3, GOLD[2]);
  });
  stamp(p, (q) => {
    for (let j = -6; j < 6; j++) for (let x = -11; x < 11; x++) {
      // the ribs and the light follow the swell of the envelope
      const nx = (x + 0.5) / RX, ny = (j + 0.5) / RY;
      if (nx * nx + ny * ny > 1) continue;
      const rib = nx / Math.sqrt(1 - ny * ny), l = -ny * 0.95 - nx * 0.2;
      const gold = Math.abs(rib + 0.5) < 0.05 || Math.abs(rib) < 0.05 || Math.abs(rib - 0.5) < 0.05;
      q.px(x, y + j, gold ? GOLD[l > 0.45 ? 2 : l > -0.35 ? 1 : 0] : C[l > 0.72 ? 4 : l > 0.3 ? 3 : l > -0.3 ? 2 : l > -0.7 ? 1 : 0]);
    }
    q.rect(10, y - 1, 2, 1, GOLD[2]), q.rect(10, y, 2, 1, GOLD[1]);
    q.px(-4, y - 5, WHITE), q.px(-3, y - 5, WHITE);
  });
  for (const x of [-4, 5]) for (let j = 0; j < 2; j++) p.px(x, y + 6 + j, HULL[0]);
  stamp(p, (q) => {
    const g = y + 8;
    q.poly([[-6, g], [7, g], [9, g - 1], [6, g + 4], [-4, g + 4]], HULL[2]), q.poly([[-5, g + 2], [7, g + 2], [5, g + 4], [-4, g + 4]], HULL[1]);
    q.rect(-6, g, 13, 1, HULL[3]);
    for (const x of [-2, 1, 4]) q.px(x, g + 1, GOLD[2]);
    // the crystal under the stern
    q.px(-5, g + 1, GEM[1]), q.px(-6, g + 1, GEM[2]), q.px(-5, g + 2, GEM[0]);
  });
  p.glow(-5, y + 9, 5, GEM[1], 0.3 + 0.1 * Math.sin(ph * 3));
  // the propeller: three pictures of a blade going round
  const blade = [2, 1, 0, 1][f % 4];
  for (let j = -blade; j <= blade; j++) p.px(-8, y + 9 + j, j ? GOLD[2] : GOLD[0]);
  if (!blade) p.px(-8, y + 9, GOLD[1]);
}
