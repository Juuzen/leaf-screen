// The fog of a map, for the graphics card: one program for each style and finish (STYLE, PIXEL).

export const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }'

/** Each style sets the colour, how thick it is there and the shadow it casts. */
const STYLES = {
  mist: `
    vec2 w = vec2(fbm3(p * 1.1 + vec2(t * .021, 0.)), fbm3(p * 1.1 + vec2(5.2, t * .017))) - .5;
    float n = fbm(p * vec2(1.25, 2.) + w * 1.9 + vec2(t * .045, t * .008));
    float m = fbm3(p * vec2(1.9, 3.) - w * 1.2 - vec2(t * .07, 0.) + 9.);
    float v = steps(clamp((n * .68 + m * .32 - .5) * 2.5 + .5, 0., 1.), 5.);
    col = tones(v, vec3(.23, .27, .35), vec3(.35, .41, .50), vec3(.50, .56, .65), vec3(.68, .73, .80));
    a = thick(field(at, n, w), clamp((n - .5) * 2.2 + .5, 0., 1.), .9);`,
  clouds: `
    vec2 w = vec2(fbm3(p * 1.4 + t * .012), fbm3(p * 1.4 + 4. - t * .01)) - .5;
    vec2 scale = vec2(1.25, 1.5);
    vec2 q = p * scale + w * .5 + vec2(t * .03, t * .006);
    float big = fbm3(p * 1.6 + vec2(t * .02, 0.) + 30.);
    float n = puffs(q);
    float lit = n - puffs(q + vec2(-.07, -.14));
    float v = steps(clamp(.40 + (n - .55) * .55 + lit * 1.15 + (big - .5) * .7, 0., 1.), 5.);
    col = tones(v, vec3(.27, .33, .48), vec3(.43, .50, .65), vec3(.63, .69, .80), vec3(.86, .89, .94));
    // Near the party there are fewer of them, over a haze.
    float heap = clamp(n * .8 + (big - .5) * .9 - .2, 0., 1.);
    float f = field(at, n, w);
    a = f > .995 ? 1. : 1. - (1. - smoothstep(0., .5, heap - (1. - f * 1.35))) * (1. - .8 * f);
    vec2 off = uSize * vec2(.14, .24);
    float s = field(at - off, n, w);
    float under = clamp(puffs(q - off / uWave * scale) * .8 + (big - .5) * .9 - .2, 0., 1.);
    shade = smoothstep(0., .6, under - (1. - s * 1.35)) * .28;`,
  dark: `
    vec2 w = vec2(fbm3(p * 1.3 + vec2(0., t * .03)), fbm3(p * 1.3 + vec2(8., -t * .025))) - .5;
    float n = fbm(p * 1.7 + w * 2.6 + vec2(t * .02, -t * .035));
    a = thick(field(at, n, w), clamp((n - .5) * 2.4 + .5, 0., 1.), .9);
    a = 1. - (1. - a) * (1. - a);
    float curl = 1. - abs(2. * fbm3(p * 2.3 + w * 3.4 + vec2(-t * .03, t * .02)) - 1.);
    float v = steps(clamp((n - .40) * 1.155 + pow(curl, 5.) * .5 * smoothstep(.38, .62, n), 0., 1.), 5.);
    col = tones(v, vec3(.020, .016, .045), vec3(.062, .046, .125), vec3(.145, .100, .255), vec3(.30, .215, .46));`,
  // Paper does not move.
  parchment: `
    float n = fbm(p * 3.1), fine = fbm3(p * vec2(26., 21.)), blot = fbm3(p * 1.3 + 20.);
    float f = field(at, n, vec2(n - .5, fine - .5));
    a = thick(f, clamp((n - .5) * 2. + .5 + (fine - .5) * .35, 0., 1.), .8);
    float body = PIXEL == 1 ? step(.46, a) : smoothstep(.44, .50, a);
    float burn = 1. - smoothstep(.48, .74, a);
    float v = steps(clamp(.56 + (blot - .5) * .9 + (fine - .5) * .42 - burn * .75, 0., 1.), 6.);
    col = tones(v, vec3(.16, .09, .045), vec3(.40, .27, .15), vec3(.61, .46, .28), vec3(.76, .62, .42));
    shade = smoothstep(.28, .47, a) * .35;
    // Before the torn edge the land is already yellowed.
    a = mix(.62 * smoothstep(0., .55, f), mix(.78, 1., smoothstep(.3, 1., f)), body);
    col = mix(vec3(.60, .46, .29), col, body);`,
  aether: `
    vec2 w = vec2(fbm3(p * 1.1 + t * .016), fbm3(p * 1.1 + 6. - t * .013)) - .5;
    float n = fbm(p * 1.5 + w * 2.4 + vec2(-t * .018, t * .012)), m = fbm3(p * 2.1 - w * 2. + 12.);
    float v = steps(clamp((n - .5) * 2.1 + .42, 0., 1.), 6.);
    col = tones(v, vec3(.035, .045, .13), vec3(.09, .10, .27), vec3(.16, .24, .47), vec3(.30, .52, .70));
    col = mix(col, vec3(.44, .25, .58), steps(clamp((m - .56) * 3., 0., 1.), 3.) * .55);
    col = stars(stars(col, p, at, t, 7., 0.), p, at, t, 13., 31.);
    a = thick(field(at, n, w), clamp((n - .5) * 2.2 + .5, 0., 1.), .8);`,
}
export type FogStyle = keyof typeof STYLES

export const fragment = (style: FogStyle, pixel: boolean) => `
precision highp float;
#define PIXEL ${pixel ? 1 : 0}
uniform vec2 uRes;            // the canvas
uniform vec2 uOrigin, uStep;  // the point of the picture in its corner, and how far the next pixel is
uniform vec2 uPicture;
uniform float uTime, uSize, uClear, uFade, uMax, uMix, uWave;
uniform vec3 uPartyA, uPartyB;       // x, y, 1 = there is one
uniform sampler2D uLightA, uLightB;  // white where the map is clear without the party

float hash(vec2 p) {
  p = fract(p * vec2(.1237, .2381) + .317);
  p += dot(p, p.yx + vec2(23.17, 41.93));
  return fract((p.x + .37) * (p.y + .61) * 7.13);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
const mat2 TURN = mat2(.8, .6, -.6, .8);
float fbm3(vec2 p) {
  float s = 0., a = .5;
  for (int i = 0; i < 3; i++) { s += a * noise(p); p = TURN * p * 2.03 + 7.1; a *= .5; }
  return s / .875;
}
float fbm(vec2 p) {
  float s = 0., a = .5;
  for (int i = 0; i < 6; i++) { s += a * noise(p); p = TURN * p * 2.03 + 7.1; a *= .5; }
  return s / .984;
}
// Balls side by side: round on top, creased between one and the next.
float balls(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float top = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), c = i + g;
    vec2 o = g + .15 + .7 * vec2(hash(c), hash(c + 19.7)) - f;
    float r = .62 + .38 * hash(c + 41.3);
    top = max(top, sqrt(max(0., r * r - dot(o, o))));
  }
  return top;
}
float puffs(vec2 p) {
  float s = balls(p) * .62 + balls(TURN * p * 2.1 + 3.7) * .3;
  return PIXEL == 1 ? s + .07 : s + balls(TURN * p * 4.3 + 9.1) * .15;
}

// Ordered dithering on the dots of the map, which do not swim when it moves.
float bayer2(vec2 d) { d = mod(d, 2.); return mod(2. * d.x + 3. * d.y, 4.) / 4.; }
float dither() {
  vec2 d = floor((uOrigin + vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) * uStep) / uStep + .01);
  return bayer2(d) + bayer2(floor(d / 2.)) / 4. - .47;
}
// The pixel finish has few tones.
float steps(float v, float n) { return PIXEL == 1 ? floor(v * n + dither() * .45 + .5) / n : v; }
vec3 tones(float v, vec3 a, vec3 b, vec3 c, vec3 d) {
  v = clamp(v, 0., 1.) * 3.;
  return v < 1. ? mix(a, b, v) : v < 2. ? mix(b, c, v - 1.) : mix(c, d, v - 2.);
}

// How thick the distance from the party makes it. The edge only wanders outwards: clear is clear.
float away(vec3 party, vec2 at, float wisp) {
  if (party.z < .5) return 1.;
  return clamp((distance(at, party.xy) / uSize - uClear - .5 - wisp * .55) / uFade, 0., 1.);
}
float field(vec2 at, float wisp, vec2 wander) {
  vec2 uv = (at + wander * uSize * .34) / uPicture;
  float a = away(uPartyA, at, wisp) * (1. - texture2D(uLightA, uv).r);
  float b = away(uPartyB, at, wisp) * (1. - texture2D(uLightB, uv).r);
  return mix(a, b, uMix);
}
// In wisps, but on the whole as thick as the distance says.
float thick(float f, float n, float bite) { return clamp(f + (n - .5) * bite * 3. * f * (1. - f), 0., 1.); }

// One star in some of the squares, each with its own pace.
vec3 stars(vec3 col, vec2 p, vec2 at, float t, float s, float seed) {
  vec2 id = floor(p * s);
  float h = hash(id + seed);
  if (h < .86) return col;
  vec2 c = (id + .25 + .5 * vec2(hash(id + 3.1), hash(id + 8.7))) * uWave / s;
  float glow = .55 + .45 * sin(t * (1. + h * 2.) + h * 40.);
  vec2 o = abs(at - c) / uStep.x;
  if (PIXEL == 1) {
    o = floor(o + .5);
    float lit = max(o.x, o.y) < .5 ? 1. : o.x + o.y < 1.5 && h > .955 ? .55 : 0.;
    return mix(col, vec3(.93, .96, 1.), lit * step(.3, glow));
  }
  float ray = h > .955 ? exp(-min(o.x, o.y) * 2.2 - max(o.x, o.y) * .42) * .8 : 0.;
  return col + vec3(.85, .92, 1.) * (exp(-dot(o, o) * .9) + ray) * glow;
}

void main() {
  vec2 at = uOrigin + vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) * uStep;
  // A little over the picture, whose last line of pixels would show.
  vec2 over = max(-at, at - uPicture) / uStep;
  if (max(over.x, over.y) > 2.) { gl_FragColor = vec4(0.); return; }
  float t = PIXEL == 1 ? floor(uTime * 8.) / 8. : uTime;
  vec2 p = at / uWave;
  vec3 col;
  float a, shade = 0.;
  {${STYLES[style]}
  }
  if (PIXEL == 1) {
    ${style === 'parchment' ? '' : 'a = a > .985 ? 1. : floor(a * 5. + dither() * .95 + .5) / 5.;'}
    shade = floor(shade * 4. + dither() * .9 + .5) / 4.;
  }
  a *= uMax;
  shade *= uMax * (1. - a);
  gl_FragColor = vec4(col * a + vec3(.02, .02, .06) * shade, a + shade);
}`
