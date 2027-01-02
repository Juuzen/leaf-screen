import { fit, hex, TAU } from "../../core/index.js";
import { ground, meta as base, stamp } from "./_lib.js";
export const meta = base("Lantern", "A brass lantern swinging from a crook, its light breathing.", 2, 12,
  ["#5a3414", "#9a6220", "#d89c38", "#ffe08c"], ["lantern", "light"]);
const WOOD = ["#3e2418", "#7c4e2c", "#b07a48"].map(hex), FIRE = ["#ff8c2a", "#ffc84a", "#fff6c8"].map(hex);
export function draw(p, t, o) {
  const C = fit(o.palette, 4), ph = (t / meta.duration) * TAU, a = Math.sin(ph) * 0.3;
  const hx = 3, hy = -9, L = (x, y) => [hx + x * Math.cos(a) - y * Math.sin(a), hy + x * Math.sin(a) + y * Math.cos(a)];
  ground(p, -5, 11, 4.5);
  const [cx, cy] = L(0, 9);
  p.glow(cx, cy, 12, FIRE[0], 0.42 + 0.06 * Math.sin(ph * 3)), p.glow(cx, cy, 6, FIRE[1], 0.35);
  stamp(p, (q) => {
    q.rect(-6, -9, 1, 21, WOOD[2]), q.rect(-5, -9, 1, 21, WOOD[1]), q.rect(-5, -11, 2, 2, WOOD[1]), q.px(-6, -10, WOOD[2]);
    q.rect(-4, -12, 7, 1, WOOD[2]), q.rect(-3, -11, 7, 1, WOOD[1]), q.rect(3, -10, 1, 1, WOOD[0]);
  });
  stamp(p, (q) => {
    const pt = L;
    q.line(...pt(0, 0), ...pt(0, 3), C[1]);
    q.poly([pt(-2, 3), pt(2, 3), pt(4, 6), pt(-4, 6)], C[2]), q.line(...pt(-3, 5), ...pt(0, 3.5), C[3]);
    q.poly([pt(-3.5, 6), pt(3.5, 6), pt(3.5, 12), pt(-3.5, 12)], FIRE[0]);
    q.poly([pt(-2.2, 6.5), pt(2.2, 6.5), pt(2.2, 12), pt(-2.2, 12)], FIRE[1]);
    const low = Math.sin(ph * 4) > 0 ? 0 : 1;
    q.poly([pt(0, 7 + low), pt(1.4, 9.5), pt(1, 11.5), pt(-1, 11.5), pt(-1.4, 9.5)], FIRE[2]);
    q.line(...pt(-3.5, 6), ...pt(-3.5, 12), C[1]), q.line(...pt(3.5, 6), ...pt(3.5, 12), C[0]);
    q.poly([pt(-4, 12), pt(4, 12), pt(3.5, 14), pt(-3.5, 14)], C[1]), q.line(...pt(-3.5, 12), ...pt(2, 12), C[3]);
  });
}
