import { fit, hex, TAU } from "../../core/index.js";
import { ground, meta as base, stamp, step } from "./_lib.js";
export const meta = base("Camp", "A canvas tent and a campfire that licks and smokes beside it.", 1.2, 10,
  ["#7a5230", "#b08048", "#dcb06c", "#f6dca0"], ["camp", "fire"]);
const F = [["..1...", "..11..", ".121..", ".1321.", "12331."], ["...1..", ".1.1..", ".121..", "12321.", "12331."],
  ["..1...", ".11.1.", ".1221.", ".1231.", "12331."], ["...1..", "..11..", "..121.", ".12321", ".1331."]];
const FIRE = { 1: "#e8501a", 2: "#ffae35", 3: "#fff2b0" };
export function draw(p, t, o) {
  const C = fit(o.palette, 4), f = step(t, meta.duration, 12);
  ground(p, -2, 10, 12);
  stamp(p, (q) => {
    // the tent: a lit side, a dark side, the mouth
    q.poly([[-4, -9], [-13, 9], [-2, 11]], C[2]), q.poly([[-4, -9], [-2, 11], [6, 9]], C[1]);
    for (let j = 0; j < 17; j++) q.px(Math.round(-4 - (j / 18) * 9), -8 + j, C[3]);
    q.poly([[-4, -4], [-8, 10], [-3, 11]], hex("#2c1a22")), q.line(-5, -3, -8, 9, C[3]);
    for (const j of [6, 11, 16]) q.line(-3 + j * 0.1, -9 + j, -4 + j * 0.5, -9 + j, C[0]);
    q.px(-5, -10, C[1]), q.px(-3, -10, C[1]), q.px(-6, -11, C[2]), q.px(-2, -11, C[2]);
  });
  p.glow(8, 7, 9, hex("#ff8c2a"), 0.28 + 0.07 * Math.sin((f / 12) * 3 * TAU));
  stamp(p, (q) => {
    q.rect(5, 10, 8, 2, hex("#6a3c20")), q.px(5, 10, hex("#c48c50")), q.px(12, 11, hex("#3c2018"));
    q.sprite(F[f % 4], FIRE, 6, 5);
  });
  for (let i = 0; i < 2; i++) {
    const k = (f / 12 + i / 2) % 1;
    p.disc(9 + Math.round(Math.sin(k * 5 + i) * 1.5), 2 - k * 12, k < 0.3 ? 0.8 : 1.4, hex("#e8e0ec"), 0.7 * (1 - k));
  }
}
