import { fit, hex } from "../../core/index.js";
import { ground, meta as base, stamp, step } from "./_lib.js";
export const meta = base("Travellers", "Three small travellers marching on the spot: a swordsman, a mage with a hat, a hooded healer.", 0.8, 10,
  ["#1c2f78", "#2f55bf", "#5a8cf0"], ["party", "characters"]);
const PAL_ = { s: "#f2c39a", d: "#c88a62", e: "#2a1a2a", h: "#7a4424", H: "#a8683a", w: "#f4ecdc", W: "#c8b8a8", b: "#4a2c22", g: "#f0b62e",
  p: "#4a2480", P: "#7a45c0", Q: "#a878e8", r: "#b02840", R: "#e0505c", i: "#d8e4f0", I: "#8ca0b8" };
const HERO = ["...HhHh...", "..HhhhhH..", ".HhhhhhhH.", ".hhssssshh", ".hsesseshh", "..sessess.", "..dssssd..", ".ABBggBBA.", ".sABBBBAs.", "..ABBBBA..", "..AggggA..", "..ABBBBA.."];
const MAGE = ["....PQ....", "...PPQQ...", "...pPPQ...", "..pPPPPQ..", "pgggggggPQ", "..sessess.", "..sessess.", "..wssssw..", ".pPwwwwPp.", ".sPPwwPPs.", "..pPPPPp..", ".pPPPPPPp."];
const HEAL = ["...wwww...", "..wWWWWw..", ".wWRRRRWw.", ".wRRRRRRw.", ".wRssssRw.", ".wsessesw.", "..sessess.", "..wssssw..", ".wwrRRrww.", ".swwwwwws.", "..wwwwww..", ".wwwwwwww."];
export function draw(p, t, o) {
  const C = fit(o.palette, 3), f = step(t, meta.duration, 4);
  const pal = Object.fromEntries(Object.entries({ ...PAL_ }).map(([k, v]) => [k, hex(v)]));
  pal.A = C[0], pal.B = C[1];
  const one = (rows, x, foot, k, prop) => {
    const s = (f + k) % 4, up = s % 2;
    ground(p, x + 5, foot, 5, 0.38);
    stamp(p, (q) => {
      // the two feet take turns
      q.rect(x + 2, foot - 2 - (s === 1 ? 1 : 0), 3, 2, pal.b), q.rect(x + 5, foot - 2 - (s === 3 ? 1 : 0), 3, 2, pal.b);
      prop?.(q, x, foot - up);
      q.sprite(rows, pal, x, foot - 14 - up);
    });
  };
  one(MAGE, -17, 7, 2, (q, x, y) => { q.rect(x, y - 12, 1, 12, pal.h); q.rect(x - 1, y - 15, 3, 3, hex("#58e0ff")); q.px(x - 1, y - 15, hex("#ffffff")); });
  one(HEAL, 6, 7, 1);
  one(HERO, -5, 16, 0, (q, x, y) => { q.rect(x + 9, y - 13, 2, 8, pal.i), q.rect(x + 10, y - 13, 1, 8, pal.I), q.rect(x + 8, y - 6, 4, 1, pal.g), q.rect(x + 9, y - 5, 2, 2, pal.h); });
}
