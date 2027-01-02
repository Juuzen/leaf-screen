import { fit, hex, TAU } from "../../core/index.js";
import { ground, meta as base, stamp } from "./_lib.js";
export const meta = base("Banner", "A swallow-tailed banner on a pole, waving, a gold lozenge on its cloth.", 1.2, 12,
  ["#4d0d22", "#7d1430", "#b3203a", "#dc3b46", "#f36d5c"], ["flag"]);
const WOOD = ["#4a2c1a", "#8a5a30", "#c48c50"].map(hex), GOLD = ["#a8651a", "#f0b62e", "#ffeaa0"].map(hex);
const SUN = ["..#..", ".###.", "#####", ".###.", "..#.."];
const W = 16, H = 10, X = -7, TOP = -10, FOOT = 11;
export function draw(p, t, o) {
  const C = fit(o.palette, 5), ph = (t / meta.duration) * TAU;
  ground(p, X + 1, FOOT, 5);
  stamp(p, (q) => {
    for (let i = 0; i < W; i++) {
      const u = i / W, dy = Math.round(Math.sin(ph - u * 5.6) * 1.9 * u + u), slope = Math.cos(ph - u * 5.6);
      const c = slope > 0.45 ? 3 : slope > -0.5 ? 2 : 1;
      for (let j = 0; j < H; j++) {
        // the tail is cut in a V
        if (i > W - 6 && Math.abs(j - (H - 1) / 2) < (i - (W - 6)) * 0.8) continue;
        const edge = j === 0 || j === H - 1;
        q.px(X + 2 + i, TOP + 1 + j + dy, edge ? GOLD[slope > 0.1 ? 1 : 0] : C[j === 1 ? Math.min(4, c + 1) : j > H - 3 ? Math.max(0, c - 1) : c]);
      }
      const s = i - 2;
      if (s >= 0 && s < 5) for (let j = 0; j < 5; j++) if (SUN[j][s] === "#") q.px(X + 2 + i, TOP + 3 + j + dy, GOLD[j < 2 ? 2 : 1]);
    }
    for (let y = TOP; y <= FOOT; y++) q.px(X, y, WOOD[2]), q.px(X + 1, y, WOOD[y % 6 ? 1 : 0]);
    q.rect(X, TOP - 2, 2, 2, GOLD[1]), q.px(X, TOP - 2, GOLD[2]);
  });
}
