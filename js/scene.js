// Snowball hero scene: a packed snowball rolling down a slope past seven marker poles.
// The ball stays near one spot in frame and the hill moves under it, so the loop has no cut.
import * as THREE from 'three';

const PERIOD = 108; // everything on the hill repeats after this distance
const K = (Math.PI * 2) / PERIOD;
const BALL_R = 1.2;
const GROOVE = 0.42;
const POLES = 7;
const POLE_SPAN = PERIOD / 2;
const SPEED = 1.15; // units per second
const STILL_AT = 36; // distance used for the reduced-motion frame
const CREST = 34;
const HILL_R = 272;

/* ---------- small maths helpers ---------- */

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const mod = (a, b) => ((a % b) + b) % b;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (h) => {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return h ^ (h >>> 16);
};
const hash3 = (x, y, z) => (mix(mix(mix(x + 0x9e3779b9) + y) + z) >>> 0) / 4294967296;
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;
function noise3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = fade(x - ix), fy = fade(y - iy);
  let fz = z - iz;
  fz = fz * fz * (3 - 2 * fz);
  const layer = (Z) => lerp(
    lerp(hash3(ix, iy, Z), hash3(ix + 1, iy, Z), fx),
    lerp(hash3(ix, iy + 1, Z), hash3(ix + 1, iy + 1, Z), fx), fy);
  return lerp(layer(iz), layer(iz + 1), fz);
}
const NEAR_FIRST = [0, -1, 1];
function worley(x, y, z) {
  // Distance to the nearest of the scattered points. Cells too far away to win are skipped.
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const gap = (f, o) => (o === 0 ? 0 : o < 0 ? f * f : (1 - f) * (1 - f));
  let best = 9;
  for (const a of NEAR_FIRST) {
    const ga = gap(x - ix, a);
    if (ga > best) continue;
    for (const b of NEAR_FIRST) {
      const gb = ga + gap(y - iy, b);
      if (gb > best) continue;
      for (const c of NEAR_FIRST) {
        if (gb + gap(z - iz, c) > best) continue;
        const X = ix + a, Y = iy + b, Z = iz + c;
        const dx = X + hash3(X, Y, Z) - x;
        const dy = Y + hash3(X + 57, Y, Z) - y;
        const dz = Z + hash3(X, Y + 91, Z) - z;
        best = Math.min(best, dx * dx + dy * dy + dz * dz);
      }
    }
  }
  return Math.sqrt(best);
}

/* ---------- hill shape, the same in JS and GLSL ---------- */

const pathX = (w) => 0.75 * Math.sin(K * 3 * w) + 0.35 * Math.sin(K * 5 * w + 1.3);
const envY = (z) => (CREST * CREST - (z + CREST) * (z + CREST)) / HILL_R;
const macroY = (X, w) =>
  0.30 * Math.sin(K * 2 * w + X * 0.21 + 1) +
  0.20 * Math.sin(K * 5 * w - X * 0.33) +
  0.09 * Math.sin(K * 9 * w + X * 0.62) +
  2.6 * smooth(6, 34, X);

const HILL_GLSL = /* glsl */ `
uniform float uS; uniform vec3 uBend; uniform sampler2D uNoise;
const float K = ${K.toFixed(8)};
float pathX(float w){ return .75*sin(K*3.*w)+.35*sin(K*5.*w+1.3); }
float bendX(float z){ return uBend.x+uBend.y*z+uBend.z*z*z; }
float envY(float z){ return (${(CREST * CREST).toFixed(1)}-(z+${CREST}.)*(z+${CREST}.))/${HILL_R}.; }
float macroY(float X,float w){
  return .30*sin(K*2.*w+X*.21+1.)+.20*sin(K*5.*w-X*.33)+.09*sin(K*9.*w+X*.62)+2.6*smoothstep(6.,34.,X);
}
float grooveY(float X,float w,float z){
  float on=1.-smoothstep(-.25,.55,z);
  if(on<=0.) return 0.;
  float u=abs(X-pathX(w));
  if(u>2.2) return 0.;
  float n=textureLod(uNoise,vec2(X,w)/4.5,0.).b;
  float n2=textureLod(uNoise,vec2(X,w)/1.5+.37,0.).b;
  float e=u+(n-.5)*.34+(n2-.5)*.12;
  float t=clamp(e/.98,0.,1.);
  float cut=-${GROOVE}*pow(1.-t*t,.62);
  float rim=(.06+.30*n)*exp(-pow((e-1.12)/.21,2.));
  return on*(cut+rim+(n2-.5)*.07*(1.-smoothstep(.7,1.3,e)));
}
`;

const SKY_GLSL = /* glsl */ `
uniform vec3 uSun;
vec3 skyColor(vec3 d){
  float h=max(d.y,0.);
  vec3 c=mix(vec3(.915,.945,.970),vec3(.655,.790,.895),1.-exp(-h*2.7));
  float a=max(dot(normalize(vec3(d.x,max(d.y,0.),d.z)),uSun),0.);
  c=mix(c,vec3(1.,.905,.785),.72*pow(a,3.2)*exp(-h*3.)+.3*pow(a,40.));
  return c;
}
`;

/* ---------- textures ---------- */

// The function* makers below do slow work. Each `yield` is a point where the page may take over.

function* makeNoiseTexture(N) {
  // RG: slope of the grain, B: height, A: height at a coarser scale. Tiles in both directions.
  const h = new Float64Array(N * N);
  const c = new Float32Array(N * N);
  let amp = 0.5, tot = 0;
  for (let o = 0; o < 6; o++) {
    const f = 5 << o;
    const grid = new Float64Array(f * f);
    for (let y = 0; y < f; y++) {
      for (let x = 0; x < f; x++) grid[y * f + x] = hash3(x, y, o * 7);
      yield;
    }
    tot += amp;
    for (let y = 0; y < N; y++) {
      const v = (y / N) * f, iy = Math.floor(v), fy = fade(v - iy);
      const r0 = iy * f, r1 = ((iy + 1) % f) * f;
      for (let x = 0; x < N; x++) {
        const u = (x / N) * f, ix = Math.floor(u), fx = fade(u - ix), jx = (ix + 1) % f;
        const i = y * N + x;
        h[i] += amp * lerp(lerp(grid[r0 + ix], grid[r0 + jx], fx), lerp(grid[r1 + ix], grid[r1 + jx], fx), fy);
        if (o === 1) c[i] = h[i] / tot;
      }
      yield;
    }
    amp *= 0.56;
  }
  for (let i = 0; i < h.length; i++) h[i] /= tot;
  yield;
  const data = new Uint8Array(N * N * 4);
  const q = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (x === 0) yield;
    const i = y * N + x;
    const dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)];
    const dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
    data[i * 4] = q(dx * 5 + 0.5);
    data[i * 4 + 1] = q(dy * 5 + 0.5);
    data[i * 4 + 2] = q((h[i] - 0.5) * 1.7 + 0.5);
    data[i * 4 + 3] = q((c[i] - 0.5) * 1.5 + 0.5);
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/* ---------- geometry ---------- */

function* terrainGeometry(cols, rows) {
  // Lateral lines are packed tight around the track so the groove edge stays crisp.
  const w = cols + 1;
  const pos = new Float32Array(w * (rows + 1) * 3), nor = new Float32Array(pos.length);
  const idx = new Uint16Array(cols * rows * 6); // at most 65535 points
  const xs = Array.from({ length: w }, (_, c) => Math.sinh(((c / cols) * 2 - 1) * 4.6) / Math.sinh(4.6) * 95);
  let i = 0, k = 0;
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    const z = 13 - 78 * (0.45 * t + 0.55 * t * t);
    for (let c = 0; c <= cols; c++, i += 3) {
      pos[i] = xs[c];
      pos[i + 2] = z;
      nor[i + 1] = 1;
      if (r === rows || c === cols) continue;
      const a = r * w + c, b = a + 1, d = a + w, e = d + 1;
      idx[k++] = a; idx[k++] = b; idx[k++] = d; idx[k++] = b; idx[k++] = e; idx[k++] = d;
    }
    yield;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

const T = (1 + Math.sqrt(5)) / 2;
const ICO_POINTS = [-1, T, 0, 1, T, 0, -1, -T, 0, 1, -T, 0, 0, -1, T, 0, 1, T, 0, -1, -T, 0, 1, -T, T, 0, -1, T, 0, 1, -T, 0, -1, -T, 0, 1];
const ICO_FACES = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
function* icosahedron(detail) {
  // the points of THREE.IcosahedronGeometry, made one face at a time
  const size = 9 * (detail + 1) ** 2;
  const pos = new Float32Array(size * 20);
  for (let f = 0; f < 20; f++) {
    const face = new THREE.PolyhedronGeometry(ICO_POINTS, ICO_FACES.slice(f * 3, f * 3 + 3), 1, detail);
    pos.set(face.attributes.position.array, f * size);
    yield;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length), 3));
  return g;
}

function* lumpyBall(detail, radius, rough) {
  const g = yield* icosahedron(detail);
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const col = new Float32Array(p.count * 3);
  const disp = (x, y, z) => {
    const wx = x + 0.05 * noise3(x * 4 + 9, y * 4 + 3, z * 4 + 0.5);
    const wy = y + 0.05 * noise3(x * 4 + 31, y * 4 + 5, z * 4 + 0.5);
    const wz = z + 0.05 * noise3(x * 4 + 63, y * 4 + 7, z * 4 + 0.5);
    const clump = 1 - Math.min(1, worley(wx * 2.6 + 8, wy * 2.6 + 8, wz * 2.6 + 8));
    const small = 1 - Math.min(1, worley(wx * 6.5 + 20, wy * 6.5 + 20, wz * 6.5 + 20));
    const big = noise3(x * 1.4 + 4, y * 1.4 + 4, z * 1.4 + 4.5) - 0.5;
    const fine = noise3(x * 15 + 40, y * 15 + 40, z * 15 + 40.5) - 0.5;
    return rough * (0.13 * big + 0.13 * (clump - 0.5) + 0.05 * (small - 0.5) + 0.02 * fine);
  };
  const cache = new Map();
  const d = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), up = new THREE.Vector3();
  const e = 0.02;
  const q = (v) => Math.round(v * 1e4) + 10001;
  for (let i = 0; i < p.count; i++) {
    if (i % 32 === 0) yield;
    d.fromBufferAttribute(p, i).normalize();
    const key = (q(d.x) * 20003 + q(d.y)) * 20003 + q(d.z);
    let v = cache.get(key);
    if (!v) {
      up.set(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0);
      t1.crossVectors(up, d).normalize();
      t2.crossVectors(d, t1);
      const h = disp(d.x, d.y, d.z);
      const a = (disp(d.x + t1.x * e, d.y + t1.y * e, d.z + t1.z * e) - h) / e;
      const b = (disp(d.x + t2.x * e, d.y + t2.y * e, d.z + t2.z * e) - h) / e;
      const nn = d.clone().addScaledVector(t1, -a).addScaledVector(t2, -b).normalize();
      const ao = 0.80 + 0.20 * smooth(-0.09, 0.05, h / rough);
      v = [d.x * (1 + h) * radius, d.y * (1 + h) * radius, d.z * (1 + h) * radius, nn.x, nn.y, nn.z, ao];
      cache.set(key, v);
    }
    p.setXYZ(i, v[0], v[1], v[2]);
    n.setXYZ(i, v[3], v[4], v[5]);
    col.set([0.93 * v[6], 0.955 * (0.25 + 0.75 * v[6]), 0.985 * (0.45 + 0.55 * v[6])], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; }
  vert(p, n, c) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.c.push(c.r, c.g, c.b); }
  ringStrip(a, b, normal, ca, cb) {
    const N = a.length;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      for (const [r, k] of [[a, i], [b, j], [b, i], [a, i], [a, j], [b, j]]) {
        this.vert(r[k], normal(r[k]), r === a ? ca : cb);
      }
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
}
const ring = (N, y, r) => Array.from({ length: N }, (_, i) => {
  const a = (i / N) * Math.PI * 2;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});

function pineGeometry(seed) {
  // One spray of drooping boughs per whorl; each bough is a needle blade with a snow pad on top.
  const R = rng(seed);
  const b = new Builder();
  const needle = new THREE.Color('#2f4c55'), needleTip = new THREE.Color('#4f6f78');
  const snow = new THREE.Color('#f1f6fa'), snowEdge = new THREE.Color('#d3e2ee'), bark = new THREE.Color('#4b4a4c');
  const H = 6;
  const radial = (p) => { const l = Math.hypot(p[0], p[2]) || 1; return [p[0] / l, 0.25, p[2] / l]; };
  b.ringStrip(ring(6, 0, 0.13), ring(6, H * 0.9, 0.02), radial, bark, bark);
  const whorls = 21;
  for (let w = 0; w < whorls; w++) {
    const t = w / (whorls - 1);
    const y = 0.75 + (H - 1.0) * Math.pow(t, 0.92);
    const len = (1.55 * Math.pow(1 - t, 0.85) + 0.12) * (0.92 + R() * 0.16);
    const count = Math.round(15 - 8 * t);
    const off = R() * 6.28;
    for (let i = 0; i < count; i++) {
      const a = off + ((i + (R() - 0.5) * 0.5) / count) * Math.PI * 2;
      const L = len * (0.78 + R() * 0.34);
      const W = Math.max(0.1, L * (0.17 + R() * 0.08));
      const droop = L * (0.42 + R() * 0.16) * (1 - t * 0.5);
      const ca = Math.cos(a), sa = Math.sin(a);
      const P = (r, s, up) => [ca * r - sa * s, y + up, sa * r + ca * s];
      const nUp = (s) => { const v = [ca * 0.55 - sa * s, 0.8, sa * 0.55 + ca * s]; const l = Math.hypot(...v); return v.map((q) => q / l); };
      const blade = (sc, lift, c0, c1) => {
        const root = P(0, 0, 0.16 + lift), tip = P(L * sc, 0, -droop * sc * sc + lift * 0.4);
        const mid = P(L * 0.55 * sc, 0, -droop * 0.18 + 0.05 + lift * 1.35);
        const l = P(L * 0.62 * sc, W * sc, -droop * 0.42 + lift * 0.2), r = P(L * 0.62 * sc, -W * sc, -droop * 0.42 + lift * 0.2);
        const tri = (p, q, s, side, x, y2, z2) => {
          b.vert(p, nUp(side * 0.5), x); b.vert(q, nUp(side), y2); b.vert(s, nUp(side * 0.4), z2);
        };
        tri(root, l, mid, 0.8, c0, c1, c0); tri(l, tip, mid, 0.8, c1, c1, c0);
        tri(root, mid, r, -0.8, c0, c0, c1); tri(mid, tip, r, -0.8, c0, c1, c1);
      };
      blade(1, 0, needle, needleTip);
      blade(0.84 + R() * 0.1, 0.075 + R() * 0.05, snow, snowEdge);
    }
  }
  b.ringStrip(ring(5, H - 0.4, 0.11), ring(5, H + 0.12, 0.005), radial, snow, snow);
  return b.geometry();
}

function poleGeometry() {
  const b = new Builder();
  const shaft = new THREE.Color('#5b7c97'), tip = new THREE.Color('#d1373f'), snow = new THREE.Color('#f4f8fb');
  const N = 12, r = 0.038;
  const radial = (p) => { const l = Math.hypot(p[0], p[2]) || 1; return [p[0] / l, 0.05, p[2] / l]; };
  const up = (p) => { const l = Math.hypot(p[0], 0.12, p[2]); return [p[0] / l, 0.12 / l, p[2] / l]; };
  b.ringStrip(ring(N, -0.5, r), ring(N, 2.02, r), radial, shaft, shaft);
  b.ringStrip(ring(N, 2.02, r * 1.12), ring(N, 2.58, r * 1.12), radial, tip, tip);
  b.ringStrip(ring(N, 2.58, r * 1.35), ring(N, 2.64, r * 1.1), up, snow, snow);
  b.ringStrip(ring(N, 2.64, r * 1.1), ring(N, 2.67, 0.001), up, snow, snow);
  b.ringStrip(ring(N, -0.1, 0.42), ring(N, 0.05, 0.03), up, snow, snow);
  return b.geometry();
}

function* mountainGeometry({ width, depth, z, height, seed, cols, rows, calm, freq }) {
  const g = new THREE.PlaneGeometry(width, depth, cols, rows);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (i % 64 === 0) yield;
    const x = p.getX(i), zz = p.getZ(i);
    let v = 0, amp = 1, f = freq, tot = 0, prev = 1;
    for (let o = 0; o < 6; o++) {
      const n = 1 - Math.abs(noise3(x * f + seed, zz * f + seed * 1.7, o + 0.5) * 2 - 1);
      v += n * n * amp * prev; tot += amp; prev = 0.35 + n * 0.65;
      amp *= 0.5; f *= 2.07;
    }
    const across = 1 - Math.pow(Math.abs(zz) / (depth / 2), 1.6);
    const side = calm + (1 - calm) * smooth(-0.12 * width, 0.16 * width, x);
    p.setY(i, height * (v / tot) * 1.55 * across * side);
  }
  yield;
  g.translate(0, 0, z);
  g.computeVertexNormals();
  g.deleteAttribute('uv');
  return g;
}

/* ---------- main ---------- */

/**
 * Start the hero scene on a canvas. Throws if WebGL cannot start.
 * Returns at once. The scene is then built in short steps, and the canvas stays invisible until the first frame is drawn.
 * options.onError(error): called once if the scene fails later (context lost, shader error, failed build).
 * options.startAt: distance along the 108-unit loop to start from.
 * options.reducedMotion: force the still frame; by default the system setting is followed.
 */
export function initScene(canvas, options = {}) {
  const parent = canvas.parentElement;
  if (!parent) throw new Error('initScene: the canvas needs a parent element');

  const small = () => parent.clientWidth < 760;
  const lite = small();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });

  canvas.style.visibility = 'hidden';

  let failed = false, disposed = false, built = false;
  const fail = (err) => {
    if (failed || disposed) return;
    failed = true;
    renderer.setAnimationLoop(null);
    options.onError?.(err);
  };
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    const log = gl.getShaderInfoLog(vs) || gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(program);
    console.error('Snowball scene shader error:', log);
    fail(new Error('Shader failed to compile'));
  };

  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.3, 900);

  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 17), Math.PI + THREE.MathUtils.degToRad(64));
  const shared = {
    uS: { value: 0 },
    uTime: { value: 0 },
    uBend: { value: new THREE.Vector3() },
    uNoise: { value: null },
    uSun: { value: sunDir },
    uScale: { value: 1 },
  };

  const sun = new THREE.DirectionalLight(new THREE.Color(1, 0.8, 0.56), 5.0);
  const focus = new THREE.Vector3(9, 2, -14);
  sun.position.copy(focus).addScaledVector(sunDir, 60);
  sun.target.position.copy(focus);
  sun.castShadow = true;
  sun.shadow.mapSize.set(lite ? 1024 : 2048, lite ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 13, bottom: -13, near: 5, far: 120 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 2.5;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(new THREE.Color(0.40, 0.555, 0.735), new THREE.Color(0.50, 0.60, 0.71), Math.PI * 0.98));

  // Adds the shared haze to a built-in material, plus optional extra shader code.
  function snowMaterial({ haze = 0.0125, params = {}, vert = '', head = '', normal = '', color = '', light = '', end = '' } = {}) {
    const m = new THREE.MeshLambertMaterial(params);
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, shared, { uHaze: { value: haze } });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vOP;\n${vert ? HILL_GLSL + 'varying vec2 vXZ;' : ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvOP=position;\n${vert}`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 wp0=vec4(transformed,1.);
          #ifdef USE_INSTANCING
            wp0=instanceMatrix*wp0;
          #endif
          vWP=(modelMatrix*wp0).xyz;`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vOP; uniform float uHaze;\n${SKY_GLSL}\n${vert ? HILL_GLSL + 'varying vec2 vXZ;' : 'uniform sampler2D uNoise;'}\n${head}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`)
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n${normal}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${light}`)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          { ${end}
            vec3 dv=vWP-cameraPosition; float dist=length(dv);
            float hz=1.-exp(-pow(dist*uHaze,1.6));
            gl_FragColor.rgb=mix(gl_FragColor.rgb,skyColor(vec3(dv.x,max(dv.y,0.)*.4,dv.z)/dist),hz);
          }`);
    };
    m.customProgramCacheKey = () => vert + head + normal + color + light + end;
    return m;
  }

  /* ---------- objects, built in steps ---------- */

  let ball;
  const movers = [], parts = [];
  const mountains = new THREE.Group();
  const add = (object, to = scene) => {
    to.add(object);
    parts.push(object);
    renderer.compile(object, camera, scene); // the browser compiles in the background while the build goes on
  };

  function* build() {
    /* sky */
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(700, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, uniforms: { uSun: shared.uSun },
        vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec3 vD; ${SKY_GLSL}
          float h2(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
          void main(){ gl_FragColor=vec4(skyColor(normalize(vD))+(h2(gl_FragCoord.xy)-.5)/200.,1.); }`,
      }),
    );
    sky.renderOrder = -1;
    add(sky);

    shared.uNoise.value = yield* makeNoiseTexture(lite ? 256 : 512);

    /* slope */
    const terrain = new THREE.Mesh(
      yield* terrainGeometry(lite ? 150 : 220, lite ? 190 : 280),
      snowMaterial({
        params: { color: 0xffffff },
        vert: `
          float w=position.z+uS; float X=pathX(w)+position.x; vXZ=vec2(X,position.z);
          transformed=vec3(bendX(position.z)+X, envY(position.z)+macroY(X,w)+grooveY(X,w,position.z), position.z);`,
        head: `
          float hillH(float X,float z){ return envY(z)+macroY(X,z+uS)+grooveY(X,z+uS,z); }
          float hash21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }`,
        normal: `
          float X=vXZ.x, zz=vXZ.y, ww=zz+uS;
          float camD=distance(vWP,cameraPosition);
          float ee=.02+camD*.0016;
          float h0=hillH(X,zz);
          float hx=(hillH(X+ee,zz)-h0)/ee, hz0=(hillH(X,zz+ee)-h0)/ee;
          hz0-=hx*(uBend.y+2.*uBend.z*zz);
          vec2 q=vec2(X,ww);
          vec4 n1=texture2D(uNoise,q/13.5), n2=texture2D(uNoise,q.yx/4.5+.31), n3=texture2D(uNoise,q/1.5+.7);
          float cut=smoothstep(-.02,-.25,grooveY(X,ww,zz));
          vec2 g=(n1.rg-.5)*.34+(n2.gr-.5)*.26+(n3.rg-.5)*(.24+.5*cut)*smoothstep(26.,6.,camD);
          vec3 nW=normalize(vec3(-hx-g.x,1.,-hz0-g.y));
          normal=normalize((viewMatrix*vec4(nW,0.)).xyz);
          diffuseColor.rgb=mix(vec3(.925,.945,.965),vec3(.965,.972,.98),n1.a)*(1.-.10*cut);`,
        light: `
          { // the groove walls shade its own floor, because the sun is low
            float sh=1.;
            if(zz<.6 && abs(X-pathX(ww))<2.4){
              vec3 l=uSun/length(uSun.xz);
              for(int i=1;i<=8;i++){
                float t=float(i)*.17;
                float hh=hillH(X+l.x*t,zz+l.z*t);
                sh=min(sh,1.-smoothstep(-.01,.07,hh-(h0+l.y*t)));
              }
            }
            reflectedLight.directDiffuse*=mix(.12,1.,sh);
            reflectedLight.indirectDiffuse*=1.-.13*cut;
            float bd=length(vec2(vWP.x-bendX(0.)-pathX(uS),vWP.z*1.0));
            reflectedLight.indirectDiffuse*=mix(.62,1.,smoothstep(.35,1.75,bd));
          }`,
        end: `
          vec2 cell=floor(q*34.); cell.y=mod(cell.y,3672.); float r=hash21(cell);
          vec3 vdir=normalize(cameraPosition-vWP);
          float tw=fract(r*91.7+dot(vdir,vec3(3.1,5.3,4.7))*2.2);
          float dotp=smoothstep(.5,.12,length(fract(q*34.)-.5));
          float lum=dot(gl_FragColor.rgb,vec3(.3333));
          gl_FragColor.rgb+=dotp*step(.972,r)*smoothstep(.80,1.,tw)*smoothstep(30.,7.,camD)*smoothstep(.62,.9,lum)*vec3(.34,.32,.30);`,
      }),
    );
    terrain.receiveShadow = true;
    terrain.frustumCulled = false;
    add(terrain);
    yield;

    /* snowball */
    ball = new THREE.Mesh(
      yield* lumpyBall(lite ? 30 : 44, BALL_R, 1),
      snowMaterial({
        params: { vertexColors: true },
        normal: `
          { vec3 an=pow(abs(normalize(vOP)),vec3(4.)); an/=an.x+an.y+an.z;
            vec2 a=texture2D(uNoise,vOP.yz*.62).rg-.5, b=texture2D(uNoise,vOP.zx*.62+.3).rg-.5, c=texture2D(uNoise,vOP.xy*.62+.6).rg-.5;
            vec3 g=vec3(0.,a.x,a.y)*an.x+vec3(b.y,0.,b.x)*an.y+vec3(c.x,c.y,0.)*an.z;
            normal=normalize(normal-normalMatrix2*g*.7); }`,
        head: 'uniform mat3 normalMatrix2;',
        light: `
          { float lo=smoothstep(1.3,-.5,vWP.y-uGround); 
            vec3 nw=inverseTransformDirection(normal,viewMatrix);
            reflectedLight.indirectDiffuse*=(1.-.30*lo)*(.90+.30*dot(nw,normalize(vec3(.35,.75,.5)))); }`,
      }),
    );
    {
      const nm = { value: new THREE.Matrix3() }, gr = { value: 0 };
      const base = ball.material.onBeforeCompile;
      ball.material.onBeforeCompile = (s) => {
        base(s);
        s.uniforms.normalMatrix2 = nm;
        s.uniforms.uGround = gr;
        s.fragmentShader = s.fragmentShader.replace('uniform mat3 normalMatrix2;', 'uniform mat3 normalMatrix2; uniform float uGround;');
      };
      ball.userData = { nm, gr };
    }
    ball.castShadow = ball.receiveShadow = true;
    add(ball);
    yield;

    /* things standing on the hill */
    const R = rng(11);
    const addMover = (geo, mat, items, { span = PERIOD, near = 15, cast = true, behind = false } = {}) => {
      const mesh = new THREE.InstancedMesh(geo, mat, items.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      add(mesh);
      movers.push({ mesh, items, span, near, behind });
    };

    const treeItems = [[], [], []];
    const placed = [];
    for (let tries = 0; tries < 3000 && placed.length < (lite ? 60 : 88); tries++) {
      const u = 4.3 + 30 * Math.pow(R(), 1.5);
      const w = R() * PERIOD;
      if (placed.some((p) => Math.hypot(p.u - u, mod(p.w - w + PERIOD / 2, PERIOD) - PERIOD / 2) < 2.3)) continue;
      const it = { u, w, sc: (0.5 + 0.62 * R()) * (0.62 + 0.38 * smooth(4, 11, u)), rot: R() * 6.28, lean: (R() - 0.5) * 0.07, tree: true };
      placed.push(it);
      treeItems[placed.length % 3].push(it);
    }
    const treeMat = snowMaterial({ params: { vertexColors: true, side: THREE.DoubleSide }, haze: 0.0145 });
    for (const [i, items] of treeItems.entries()) {
      addMover(pineGeometry(i * 31 + 5), treeMat, items);
      yield;
    }

    const poleItems = Array.from({ length: POLES }, (_, i) => ({ u: -1.95, w: ((i + 0.5) * POLE_SPAN) / POLES, sc: 1, rot: 0, lean: 0.025 * Math.sin(i * 4.1), pole: true }));
    addMover(poleGeometry(), snowMaterial({ params: { vertexColors: true } }), poleItems, { span: POLE_SPAN, near: 9.5 });

    // crumbs thrown out beside the track
    const crumbs = Array.from({ length: lite ? 110 : 240 }, () => {
      const side = R() < 0.5 ? -1 : 1;
      return { u: side * (1.05 + 0.95 * Math.pow(R(), 2)), w: R() * PERIOD, sc: 0.035 + 0.085 * Math.pow(R(), 2.6), flat: 0.6 + 0.4 * R(), rot: R() * 6.28, lean: R() * 3, crumb: true };
    });
    addMover(yield* lumpyBall(3, 1, 1.6), snowMaterial({ params: { vertexColors: true } }), crumbs, { near: 8, behind: true });

    /* mountains */
    scene.add(mountains);
    for (const o of [
      { width: 420, depth: 80, z: -150, height: 23, freq: 1 / 80, seed: 3.3, cols: 240, rows: 44, calm: 0.42, haze: 0.0050 },
      { width: 640, depth: 110, z: -260, height: 50, freq: 1 / 150, seed: 17.9, cols: 300, rows: 56, calm: 0.5, haze: 0.0040 },
      { width: 900, depth: 130, z: -400, height: 88, freq: 1 / 230, seed: 41.2, cols: 300, rows: 50, calm: 0.6, haze: 0.0034 },
    ]) {
      const m = new THREE.Mesh(yield* mountainGeometry(o), snowMaterial({
        haze: o.haze,
        normal: `
          { vec3 nw=inverseTransformDirection(normal,viewMatrix);
            float rock=smoothstep(.80,.60,nw.y+(texture2D(uNoise,vWP.xz*.021).b-.5)*.34);
            diffuseColor.rgb=mix(vec3(.93,.95,.97),vec3(.24,.35,.48),rock*.8);
            vec2 g=(texture2D(uNoise,vWP.xz*.009).rg-.5)*.9+(texture2D(uNoise,vWP.xy*.03).rg-.5)*.6;
            normal=normalize((viewMatrix*vec4(normalize(nw+vec3(g.x,0.,g.y)),0.)).xyz); }`,
      }));
      m.position.y = -6;
      add(m, mountains);
      yield;
    }

    /* falling snow */
    const flakes = lite ? 420 : 950;
    const fp = new Float32Array(flakes * 3), fr = new Float32Array(flakes);
    for (let i = 0; i < flakes; i++) { fp.set([R(), R(), R()], i * 3); fr[i] = R(); }
    const flakeGeo = new THREE.BufferGeometry();
    flakeGeo.setAttribute('position', new THREE.BufferAttribute(fp, 3));
    flakeGeo.setAttribute('aR', new THREE.BufferAttribute(fr, 1));
    const snowfall = new THREE.Points(flakeGeo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: shared,
      vertexShader: `attribute float aR; uniform float uTime,uScale; varying float vA;
        void main(){
          vec3 box=vec3(34.,17.,30.);
          vec3 p=position*box;
          p.y-=uTime*(.55+.5*aR); p.x+=uTime*.28+.45*sin(uTime*(.35+.4*aR)+aR*40.); p.z-=uTime*.5;
          p=mod(p,box)-vec3(17.,6.5,31.);
          vec4 mv=viewMatrix*vec4(p+vec3(cameraPosition.x,cameraPosition.y,cameraPosition.z),1.);
          float d=-mv.z;
          gl_PointSize=clamp((.026+.034*aR)*uScale/d,1.2,uScale*.011);
          vA=smoothstep(1.2,3.,d)*(1.-smoothstep(20.,31.,d))*(.5+.45*aR);
          gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying float vA; void main(){
          float a=smoothstep(.5,.08,length(gl_PointCoord-.5))*vA; if(a<.01) discard;
          gl_FragColor=vec4(1.,1.,1.,a); }`,
    }));
    snowfall.frustumCulled = false;
    add(snowfall);

    /* wait for the shaders, then send one object at a time to the graphics card */
    const waiting = new Set(parts.map((o) => o.material));
    while (waiting.size) {
      for (const m of waiting) if (renderer.properties.get(m).currentProgram.isReady()) waiting.delete(m);
      if (waiting.size) yield 'wait';
    }
    layout();
    place();
    for (const part of parts) part.visible = false;
    for (const part of parts) {
      yield 'pause';
      part.visible = true;
      renderer.render(scene, camera);
      part.visible = false;
    }
    yield 'pause';
    for (const part of parts) part.visible = true;
  }

  /* ---------- framing ---------- */

  const view = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, treeScale: 1, treeIn: 1 };
  function layout() {
    const w = Math.max(1, parent.clientWidth), h = Math.max(1, parent.clientHeight);
    const s = small() && h > w, aspect = w / h; // a small phone held sideways gets the wide framing
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, s ? 1.25 : 1.75) * quality);
    renderer.setSize(w, h, false);
    camera.aspect = aspect;
    if (s) {
      camera.fov = 46;
      // Looking up keeps the poles below the intro text. Short screens also need a lower, more
      // distant camera, or the ball would drop out of view.
      if (h < 800) { view.pos.set(0, 1.3, 18); view.pitch = 0.225; }
      else { view.pos.set(0, 2.9, 14.5); view.pitch = 0.13; }
      const hw = Math.tan(THREE.MathUtils.degToRad(23)) * aspect;
      shared.uBend.value.set(hw * 14.5 * 0.16, -0.02, 0.0042);
      view.treeScale = 0.5;
      view.treeIn = 0.6;
      mountains.scale.set(1, 0.55, 1);
    } else {
      camera.fov = 35;
      view.pos.set(0, 2.25, 11.2);
      view.pitch = 0.012;
      // keep the action inside the right part of the frame at any width
      const hw = Math.tan(THREE.MathUtils.degToRad(17.5)) * aspect;
      shared.uBend.value.set(hw * 11.2 * 0.38, -0.05 * (aspect / 1.6), 0.0078 * (aspect / 1.6));
      view.treeScale = 1;
      view.treeIn = 1;
      mountains.scale.set(1, 1, 1);
    }
    camera.updateProjectionMatrix();
    const px = renderer.getPixelRatio();
    shared.uScale.value = (h * px) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  }

  /* ---------- per-frame state ---------- */

  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  const dummy = new THREE.Object3D();
  const axis = new THREE.Vector3(), dq = new THREE.Quaternion();
  let s = mod(options.startAt ?? STILL_AT, PERIOD), lastTime = 0;
  let quality = 1, slowFor = 0;

  function place() {
    const bend = shared.uBend.value;
    shared.uS.value = s;
    const bx = bend.x + pathX(s);
    const ground = macroY(pathX(s), s) - GROOVE;
    ball.position.set(bx, ground + BALL_R * 0.985, 0);
    ball.userData.gr.value = ground;
    for (const { mesh, items, span, near, behind } of movers) {
      items.forEach((it, i) => {
        const z = near - mod(near - (it.w - s), span);
        const w = z + s;
        const X = pathX(w) + it.u * (it.tree ? view.treeIn : 1);
        let y = envY(z) + macroY(X, w), sc = it.sc;
        if (it.tree) { sc *= view.treeScale; y -= 0.12; }
        if (it.crumb) y += 0.02 + sc * 0.3 + 0.12 * Math.exp(-(((Math.abs(it.u) - 1.12) / 0.21) ** 2));
        if (it.pole) { // rises out of the snow as the ball reaches it, shrinks away behind the crest
          sc *= smooth(-44.4, -38, z);
          y -= 3 * smooth(2.2, 5.2, z);
        }
        if (behind) sc *= smooth(-0.1, -0.9, z);
        dummy.position.set(bend.x + bend.y * z + bend.z * z * z + X, y, z);
        dummy.rotation.set(it.lean, it.rot, it.lean * 0.7);
        dummy.scale.setScalar(Math.max(sc, 1e-4));
        if (it.flat) dummy.scale.y *= it.flat;
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    camera.position.set(
      view.pos.x + pathX(s) * 0.35 + pointer.sx * 0.45,
      view.pos.y + ground * 0.5 + 0.2 - pointer.sy * 0.22,
      view.pos.z);
    camera.rotation.set(view.pitch + pointer.sy * 0.008, pointer.sx * 0.022, 0, 'YXZ');
    camera.updateMatrixWorld();
    ball.updateMatrixWorld();
    ball.userData.nm.value.getNormalMatrix(dummy.matrix.multiplyMatrices(camera.matrixWorldInverse, ball.matrixWorld));
  }

  function advance(dt) {
    // rotation follows the real distance covered, sideways drift included
    const ds = SPEED * dt;
    const dx = pathX(s + ds) - pathX(s) + shared.uBend.value.y * ds;
    const dist = Math.hypot(dx, ds);
    axis.set(ds, 0, -dx).normalize();
    dq.setFromAxisAngle(axis, dist / (BALL_R * 0.985));
    ball.quaternion.premultiply(dq).normalize();
    s = mod(s + ds, PERIOD);
    shared.uTime.value += dt;
  }

  function draw() {
    if (!built || failed || disposed) return;
    place();
    renderer.render(scene, camera);
  }

  function tick(now) {
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0;
    lastTime = now;
    const k = 1 - Math.exp(-dt * 2.6);
    pointer.sx += (pointer.x - pointer.sx) * k;
    pointer.sy += (pointer.y - pointer.sy) * k;
    advance(dt);
    draw();
    // about two seconds of slow frames: draw fewer pixels, at most twice
    slowFor = dt > 0.03 ? slowFor + dt : Math.max(0, slowFor - dt * 2);
    if (slowFor > 2 && quality > 0.7) { quality *= 0.78; slowFor = 0; layout(); draw(); }
  }

  /* ---------- running, pausing, cleaning up ---------- */

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let onScreen = true, running = false;
  const still = () => options.reducedMotion ?? motion.matches;
  function sync() {
    const go = !failed && !disposed && onScreen && !document.hidden && !still();
    if (go !== running) {
      running = go;
      lastTime = 0;
      renderer.setAnimationLoop(go ? tick : null);
    }
    if (!go && still()) draw();
  }

  const onPointer = (e) => {
    if (e.pointerType === 'touch') return;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  };
  const onLost = (e) => { e.preventDefault(); fail(new Error('WebGL context lost')); };

  const ro = new ResizeObserver(() => { layout(); draw(); });
  const io = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; sync(); });

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearTimeout(timer);
    renderer.setAnimationLoop(null);
    ro.disconnect();
    io.disconnect();
    window.removeEventListener('pointermove', onPointer);
    document.removeEventListener('visibilitychange', sync);
    motion.removeEventListener('change', sync);
    canvas.removeEventListener('webglcontextlost', onLost);
    scene.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
      if (o.isInstancedMesh || o.isLight) o.dispose();
    });
    shared.uNoise.value?.dispose();
    renderer.dispose();
  }

  function start() {
    built = true;
    layout(); // the size may have changed during the build
    draw();
    if (failed) return;
    canvas.style.visibility = '';
    window.addEventListener('pointermove', onPointer, { passive: true });
    document.addEventListener('visibilitychange', sync);
    motion.addEventListener('change', sync);
    ro.observe(parent);
    io.observe(canvas);
    sync();
  }

  // Work for a few milliseconds, then let the page scroll and paint.
  const steps = build();
  let timer = 0;
  function work() {
    if (failed || disposed) return;
    const until = performance.now() + 6;
    try {
      let step;
      do step = steps.next(); while (!step.done && !step.value && performance.now() < until);
      if (step.done) start();
      else timer = setTimeout(work, step.value === 'wait' ? 16 : 0);
    } catch (err) {
      fail(err);
    }
  }
  canvas.addEventListener('webglcontextlost', onLost);
  shared.uTime.value = 40;
  timer = setTimeout(work, 0);

  return { dispose, info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, frame: renderer.info.render.frame, distance: s }) };
}
