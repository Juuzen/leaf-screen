// Shared by the map markers: a small sprite, drawn in a layer and given one dark outline, so it reads on
// any picture, light or dark. (0, 0) is the middle of the sprite. Not an effect.
import { createFrame, hex, Painter } from "../../core/index.js";

/**
 * A scratch layer: draw a sprite into it with its own painter (same local coordinates as the effect), give
 * it a dark outline, recolor it, then stamp it onto the frame. Lets a procedural shape get a hand-made
 * 1 px outline and lets shines sweep across exactly the sprite's pixels.
 */
class Layer {
  constructor(w = 64, h = 64) {
    this.f = createFrame(w, h);
    this.q = new Painter(this.f);
    this.tmp = new Uint32Array(w * h);
  }
  /** Clear it and put its top-left at local (x0, y0). Returns the layer's painter. */
  begin(x0, y0) {
    const f = this.f;
    f.ox = Math.floor(x0);
    f.oy = Math.floor(y0);
    f.color.fill(0);
    f.light.fill(0);
    return this.q.reset().place(0, 0);
  }
  idx(x, y) {
    const f = this.f, i = Math.floor(x) - f.ox, j = Math.floor(y) - f.oy;
    return i < 0 || j < 0 || i >= f.w || j >= f.h ? -1 : j * f.w + i;
  }
  get(x, y) {
    const i = this.idx(x, y);
    return i < 0 ? 0 : this.f.color[i];
  }
  set(x, y, c) {
    const i = this.idx(x, y);
    if (i >= 0) this.f.color[i] = c;
  }
  /** Fill each pixel from fn(x, y) at the pixel's center (x + 0.5, y + 0.5): return a color or 0. */
  fill(x0, y0, x1, y1, fn) {
    for (let y = Math.floor(y0); y <= y1; y++)
      for (let x = Math.floor(x0); x <= x1; x++) {
        const c = fn(x + 0.5, y + 0.5);
        if (c) this.set(x, y, c);
      }
  }
  /** A 1 px outline around everything drawn: c is a color or fn(x, y, neighbour color). corners adds diagonals. */
  outline(c, corners = false) {
    const f = this.f, C = f.color, T = this.tmp, w = f.w, h = f.h;
    T.fill(0);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const k = j * w + i;
        if (C[k]) continue;
        let n = (i > 0 && C[k - 1]) || (i < w - 1 && C[k + 1]) || (j > 0 && C[k - w]) || (j < h - 1 && C[k + w]);
        if (!n && corners) n = (i > 0 && j > 0 && C[k - w - 1]) || (i < w - 1 && j > 0 && C[k - w + 1]) || (i > 0 && j < h - 1 && C[k + w - 1]) || (i < w - 1 && j < h - 1 && C[k + w + 1]);
        if (n) T[k] = typeof c === "function" ? c(i + f.ox, j + f.oy, n) : c;
      }
    for (let k = 0; k < w * h; k++) if (T[k]) C[k] = T[k];
    return this;
  }
  /** Recolor every drawn pixel: fn(x, y, c) returns the new color. */
  map(fn) {
    const f = this.f, C = f.color;
    for (let k = 0; k < C.length; k++) if (C[k]) C[k] = fn((k % f.w) + f.ox, Math.floor(k / f.w) + f.oy, C[k]) || C[k];
    return this;
  }
  /** Stamp the layer onto p, offset by (dx, dy), at alpha a (dithered); clip [x0, x1] keeps x0 <= x < x1. */
  draw(p, dx = 0, dy = 0, a = 1, clip = null) {
    const f = this.f, C = f.color;
    for (let k = 0; k < C.length; k++) {
      if (!C[k]) continue;
      const x = (k % f.w) + f.ox + dx;
      if (clip && (x < clip[0] || x >= clip[1])) continue;
      p.dot(x, Math.floor(k / f.w) + f.oy + dy, C[k], a);
    }
    return this;
  }
}

export const SIZE = 40;
export const INK = hex("#160f20");
const layer = new Layer(SIZE + 4, SIZE + 4);

/** Draws with `paint(q, layer)` and stamps the result, outlined, on p. */
export function stamp(p, paint, { dx = 0, dy = 0, ink = INK } = {}) {
  paint(layer.begin(-SIZE / 2 - 2, -SIZE / 2 - 2), layer);
  layer.outline(ink).draw(p, dx, dy);
}
/** A flat dark oval on the ground. */
export function ground(p, x, y, rx, a = 0.42) {
  for (let j = -2; j <= 2; j++) {
    const w = rx * Math.sqrt(1 - (j / 2.6) ** 2);
    for (let i = Math.ceil(x - w); i < x + w; i++) p.blend(i, y + j, INK, a);
  }
}
/** The loop's frame: markers move in steps, like sprites. */
export const step = (t, duration, n) => Math.floor((t / duration) * n + 1e-6) % n;
export const meta = (name, desc, duration, fps, palette, tags) => ({
  name, desc, tags: ["marker", "map", ...tags], size: [SIZE, SIZE], origin: [SIZE / 2, SIZE / 2], duration,
  loop: true, fps, bg: "ground", options: { palette, seed: 1 },
});

/** A marker on its way: a wider canvas, for what it leaves behind, and the same middle. */
export const WAY = { size: [76, 56], origin: [46, 34], duration: 1.8, loop: false };
/** How it goes from a cell to the next, `u` from 0 to 1: its speed, and the pixels gone by. */
export const run = (u) => ({
  speed: Math.sin(Math.PI * u) ** 0.7,
  gone: SIZE * (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2),
});
/** Chance that is the same at every look, from -1 to 1. */
export const chance = (i, k) => (Math.sin(i * 127.1 + k * 311.7) * 43758.5453) % 1;
