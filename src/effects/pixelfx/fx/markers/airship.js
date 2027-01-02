import { fit, hex, TAU, WHITE } from "../../core/index.js";
import { ground, meta as base, stamp } from "./_lib.js";
export const meta = base("Airship", "An enchanted airship: a gold-ribbed envelope, a wooden gondola, a turning propeller and a crystal that leaves a trail of light.", 2, 12,
  ["#3a1a70", "#5c2fa8", "#8a52dc", "#b98cf6", "#e6d2ff"], ["airship", "sky", "magic"]);
const HULL = ["#3c2018", "#6a3c20", "#9c6034", "#d09050"].map(hex), GOLD = ["#a8651a", "#f0b62e", "#ffeaa0"].map(hex), GEM = ["#1f8fc8", "#58e0ff", "#d8fbff"].map(hex);
const RX = 11, RY = 6;
/** `y` is the middle of the envelope, `tilt` how much its nose is down, `m` how fast it goes, `f` the propeller's frame. */
export function airship(p, o, y, f, pulse, tilt = 0, m = 0) {
  const C = fit(o.palette, 5), Y = (x, d) => y + d + Math.round(x * tilt);
  // the fins at the stern
  stamp(p, (q) => {
    q.poly([[-7, Y(-7, -3)], [-13, Y(-13, -7)], [-14, Y(-14, -1)], [-9, Y(-9, 0)]], GOLD[1]), q.poly([[-7, Y(-7, 3)], [-13, Y(-13, 6)], [-14, Y(-14, 1)], [-9, Y(-9, 0)]], GOLD[0]);
    q.line(-12, Y(-12, -6), -8, Y(-8, -3), GOLD[2]);
  });
  stamp(p, (q) => {
    for (let j = -6; j < 6; j++) for (let x = -11; x < 11; x++) {
      // the ribs and the light follow the swell of the envelope
      const nx = (x + 0.5) / RX, ny = (j + 0.5) / RY;
      if (nx * nx + ny * ny > 1) continue;
      const rib = nx / Math.sqrt(1 - ny * ny), l = -ny * 0.95 - nx * 0.2;
      const gold = Math.abs(rib + 0.5) < 0.05 || Math.abs(rib) < 0.05 || Math.abs(rib - 0.5) < 0.05;
      q.px(x, Y(x, j), gold ? GOLD[l > 0.45 ? 2 : l > -0.35 ? 1 : 0] : C[l > 0.72 ? 4 : l > 0.3 ? 3 : l > -0.3 ? 2 : l > -0.7 ? 1 : 0]);
    }
    q.rect(10, Y(10, -1), 2, 1, GOLD[2]), q.rect(10, Y(10, 0), 2, 1, GOLD[1]);
    q.px(-4, Y(-4, -5), WHITE), q.px(-3, Y(-3, -5), WHITE);
  });
  // the gondola hangs: it swings back as the envelope goes
  const b = -Math.round(m * 1.4);
  for (const x of [-4, 5]) for (let j = 0; j < 2; j++) p.px(x + (j ? b : 0), Y(x, 6 + j), HULL[0]);
  stamp(p, (q) => {
    const G = (x, d) => [x + b, Y(x, 8 + d)];
    q.poly([G(-6, 0), G(7, 0), G(9, -1), G(6, 4), G(-4, 4)], HULL[2]), q.poly([G(-5, 2), G(7, 2), G(5, 4), G(-4, 4)], HULL[1]);
    for (let x = -6; x < 7; x++) q.px(...G(x, 0), HULL[3]);
    for (const x of [-2, 1, 4]) q.px(...G(x, 1), GOLD[2]);
    // the crystal under the stern
    q.px(...G(-5, 1), GEM[1]), q.px(...G(-6, 1), GEM[2]), q.px(...G(-5, 2), GEM[0]);
  });
  p.glow(-5 + b, Y(-5, 9), 5 + 3 * m, GEM[1], 0.3 + 0.25 * m + 0.1 * pulse);
  // the propeller: three pictures of a blade going round, a disc when it is fast
  const x = -8 + b, c = Y(-8, 9), blade = [2, 1, 0, 1][f % 4];
  if (m > 0.35) for (let j = -3; j <= 3; j++) p.blend(x, c + j, GOLD[2], (j + f) % 2 ? 0.95 : 0.45), Math.abs(j) < 3 && p.blend(x - 1, c + j, GOLD[1], 0.35);
  else {
    for (let j = -blade; j <= blade; j++) p.px(x, c + j, j ? GOLD[2] : GOLD[0]);
    if (!blade) p.px(x, c, GOLD[1]);
  }
}
export function draw(p, t, o) {
  const u = t / meta.duration, ph = u * TAU, y = Math.round(-4 + 1.5 * Math.sin(ph));
  ground(p, 1, 13, 6.5 + (y + 4) * 0.6, 0.34);
  // motes let go by the crystal, drifting astern
  for (let i = 0; i < 6; i++) {
    const k = (u * 2 + i / 6) % 1, x = Math.round(-8 - k * 7), yy = Math.round(y + 9 + Math.sin(i * 2 + k * 5) * 2);
    p.px(x, yy, GEM[k < 0.35 ? 2 : k < 0.7 ? 1 : 0]);
  }
  airship(p, o, y, Math.floor(u * 24 + 1e-6), Math.sin(ph * 3));
}
