import { fit, TAU, WHITE } from "../../core/index.js";
import { ground, meta as base, stamp } from "./_lib.js";
export const meta = base("Crystal", "A long crystal turning in the air over its shadow, a light running on its edges.", 2, 12,
  ["#123a78", "#1f6fc0", "#39a8ea", "#86dcff", "#d8f6ff"], ["crystal"]);
const SIDES = 6;
export function draw(p, t, o) {
  const C = fit(o.palette, 5), ph = t / meta.duration, y = Math.round(-2 + 1.5 * Math.sin(ph * TAU));
  ground(p, 0, 11, 5.5 + y * 0.3);
  stamp(p, (q) => {
    const R = 6.2, TOP = y - 10, A = y - 3, B = y + 1, END = y + 9;
    const turn = (ph * 2 * TAU) / SIDES;
    for (let s = 0; s < SIDES; s++) {
      const a0 = turn + (s / SIDES) * TAU, a1 = turn + ((s + 1) / SIDES) * TAU, m = (a0 + a1) / 2;
      if (Math.cos(m) < 0.02) continue; // turned away
      const x0 = Math.sin(a0) * R, x1 = Math.sin(a1) * R, lit = -Math.sin(m) * 0.7 + Math.cos(m) * 0.45;
      const k = lit > 0.72 ? 4 : lit > 0.3 ? 3 : lit > -0.1 ? 2 : 1;
      q.poly([[0, TOP], [x1, A], [x0, A]], C[Math.min(4, k + (k < 3 ? 1 : 0))]);
      q.poly([[x0, A], [x1, A], [x1, B], [x0, B]], C[k]);
      q.poly([[x0, B], [x1, B], [0, END]], C[Math.max(0, k - 1)]);
    }
    q.px(-3, A - 1, WHITE), q.px(-3, A, WHITE), q.px(-2, A - 2, WHITE);
  });
  for (let i = 0; i < 3; i++) {
    const k = (ph + i / 3) % 1, a = i * 2.4 + 0.6, x = Math.round(Math.cos(a) * 10), yy = Math.round(4 - k * 16);
    if (k > 0.5) continue;
    p.px(x, yy, WHITE);
    if (k > 0.1 && k < 0.36) p.px(x + 1, yy, C[3]), p.px(x - 1, yy, C[3]), p.px(x, yy + 1, C[3]), p.px(x, yy - 1, C[3]);
  }
}
