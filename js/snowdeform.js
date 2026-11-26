// The snow's own relief (winter edition): every groove a tyre, a boot, a snowball or the old traffic left in it,
// as ONE height map: how deep the snow has been taken away at each point, 4 cm cells, and how dirty it is there
// (down to the earth). Grooves that cross simply overlap in it (the deeper one wins), a car going round in circles
// crosses its own track cleanly, nothing stands up anywhere.
//
// The ground's shader (terrain.js, SNOWDEF) reads it: where the snow is cut, it follows the view ray down into the
// map (parallax: the walls hide the floor as they would), shades what it finds with the slope and the low sun's
// shadow there, and writes that point's depth, so a wheel or a snowball standing in a groove shows whole.
//
// CPU: tiles of 128 × 128 cells (5.12 m), two bytes a cell (depth in 2 mm steps, dirt 0-255). What's stamped as you
// go lives in `dyn` tiles; the tracks' old ruts come with each chunk (worker.js) as `static` sources and are drawn
// into a tile when it's built. GPU: one RG8 texture 2048² (81.92 m) round the player that wraps round, a tile in
// slot (tile mod 16), so moving on only sends up the tiles coming in.
import * as THREE from 'three';

const T = 128, CELL = 0.04, TW = T * CELL, SLOTS = 16, N = T * SLOTS, L = N * CELL, STEP = 0.002, MAX_DYN = 1600, MAX_BUILD = 12;
const tkey = (ti, tj) => (ti + 32768) * 65536 + (tj + 32768);
const kti = k => Math.floor(k / 65536) - 32768, ktj = k => (k % 65536) - 32768;

const dyn = new Map();      // tile → Uint8Array(T*T*2), what's been stamped as you went (kept, oldest dropped)
const statics = new Map();  // tile → Set of static sources (old ruts) lying in it
const comp = new Map();     // tile → Uint8Array, dyn + statics, for the tiles in the window
const slot = new Array(SLOTS * SLOTS).fill(null), dirty = new Set();
let gl = null, renderer = null, tex = null, ready = false, touch = 0;

// for the ground's shader: the map, the window's corner (x0, z0) and whether there's a map at all (z)
export const U = { uDef: { value: null }, uDefW: { value: new THREE.Vector3(0, 0, 0) } };

// A groove's stretch from (ax, az) to (bx, bz): depth metres at its middle, the floor flat out to floorW from the
// line, the walls sloping up to the surface at halfW; dirt 0..1 how much of the earth shows on its floor; the ends
// are round, so stretch after stretch makes one smooth groove. Into `into` (a tile → array map) at tile k.
function stampTile(A, k, ax, az, bx, bz, halfW, floorW, depth, dirt) {
  const ox = kti(k) * TW, oz = ktj(k) * TW;
  const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - halfW - ox) / CELL)), i1 = Math.min(T - 1, Math.floor((Math.max(ax, bx) + halfW - ox) / CELL));
  const j0 = Math.max(0, Math.floor((Math.min(az, bz) - halfW - oz) / CELL)), j1 = Math.min(T - 1, Math.floor((Math.max(az, bz) + halfW - oz) / CELL));
  if (i0 > i1 || j0 > j1) return false;
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9, wall = Math.max(0.01, halfW - floorW);
  const D = Math.min(255, depth / STEP), G = Math.min(255, dirt * 255);
  let any = false;
  for (let j = j0; j <= j1; j++) {
    const z = oz + (j + 0.5) * CELL;
    for (let i = i0; i <= i1; i++) {
      const x = ox + (i + 0.5) * CELL;
      const s = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), ex = ax + dx * s - x, ez = az + dz * s - z;
      const r = Math.sqrt(ex * ex + ez * ez);
      if (r >= halfW) continue;
      // the wall's profile: steep at the top, easing into the floor (smoothstep), so it rounds off when lit
      let u = Math.min(1, (halfW - r) / wall);
      u = u * u * (3 - 2 * u);
      const d = D * u, p = (j * T + i) * 2;
      if (d > A[p]) { A[p] = d; any = true; }
      // the dirt goes with how far down it is: the walls are dirty near the floor only
      const g = G * u * u;
      if (g > A[p + 1]) { A[p + 1] = g; any = true; }
    }
  }
  return any;
}
function tilesOf(ax, az, bx, bz, halfW, fn) {
  for (let ti = Math.floor((Math.min(ax, bx) - halfW) / TW); ti <= Math.floor((Math.max(ax, bx) + halfW) / TW); ti++)
    for (let tj = Math.floor((Math.min(az, bz) - halfW) / TW); tj <= Math.floor((Math.max(az, bz) + halfW) / TW); tj++) fn(tkey(ti, tj));
}

// A fresh groove's stretch (a tyre, a snowball, a boot print as a short one): kept in the dyn tiles, and straight
// into the window's map when it's there.
export function stroke(ax, az, bx, bz, halfW, floorW, depth, dirt = 0) {
  if (depth < 0.004) return;
  tilesOf(ax, az, bx, bz, halfW, k => {
    let A = dyn.get(k);
    if (!A) { dyn.set(k, A = new Uint8Array(T * T * 2)); A.t = 0; if (dyn.size > MAX_DYN) dropOldest(); }
    A.t = ++touch;
    stampTile(A, k, ax, az, bx, bz, halfW, floorW, depth, dirt);
    const C = comp.get(k);
    if (C && stampTile(C, k, ax, az, bx, bz, halfW, floorW, depth, dirt)) dirty.add(k);
  });
}
function dropOldest() {
  let old = null, ot = Infinity;
  for (const [k, A] of dyn) if (A.t < ot && !comp.has(k)) { ot = A.t; old = k; }
  if (old !== null) dyn.delete(old);
}

// The old ruts of the tracks in a chunk (worker.js): chains of points [x, z, depth, dirt, ...]; halfW / floorW.
// They're stamped into a tile whenever it's built; remove() when the chunk goes.
export function addStatic(chains, halfW, floorW) {
  const src = { chains, halfW, floorW, keys: new Set() };
  for (const c of chains) for (let p = 0; p + 7 < c.length; p += 4) tilesOf(c[p], c[p + 1], c[p + 4], c[p + 5], halfW, k => src.keys.add(k));
  for (const k of src.keys) {
    let s = statics.get(k); if (!s) statics.set(k, s = new Set());
    s.add(src);
    const C = comp.get(k);
    if (C) { stampStatic(C, k, src); dirty.add(k); }
  }
  return src;
}
export function removeStatic(src) {
  if (!src) return;
  for (const k of src.keys) {
    const s = statics.get(k);
    if (s) { s.delete(src); if (!s.size) statics.delete(k); }
    if (comp.has(k)) { build(k); }
  }
}
function stampStatic(C, k, src) {
  const ox = kti(k) * TW, oz = ktj(k) * TW, m = src.halfW + 0.1;
  for (const c of src.chains) for (let p = 0; p + 7 < c.length; p += 4) {
    const ax = c[p], az = c[p + 1], bx = c[p + 4], bz = c[p + 5];
    if (Math.max(ax, bx) < ox - m || Math.min(ax, bx) > ox + TW + m || Math.max(az, bz) < oz - m || Math.min(az, bz) > oz + TW + m) continue;
    // (each stretch at the shallower of its two ends' depths, so the floor never steps)
    stampTile(C, k, ax, az, bx, bz, src.halfW, src.floorW, Math.min(c[p + 2], c[p + 6]), (c[p + 3] + c[p + 7]) * 0.5);
  }
}
function build(k) {
  let C = comp.get(k);
  if (!C) comp.set(k, C = new Uint8Array(T * T * 2));
  const A = dyn.get(k);
  if (A) C.set(A); else C.fill(0);
  const s = statics.get(k);
  if (s) for (const src of s) stampStatic(C, k, src);
  dirty.add(k);
}

// winter only (main.js): the texture is made here, empty, and goes up whole the first time the ground is drawn
export function init(r) {
  renderer = r; gl = r.getContext();
  tex = new THREE.DataTexture(new Uint8Array(N * N * 2), N, N, THREE.RGFormat, THREE.UnsignedByteType);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.needsUpdate = true;
  U.uDef.value = tex;
}
function upload(sx, sy, C) {
  const p = renderer.properties.get(tex);
  if (!p.__webglTexture) return false;
  renderer.state.bindTexture(gl.TEXTURE_2D, p.__webglTexture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, sx * T, sy * T, T, T, gl.RG, gl.UNSIGNED_BYTE, C);
  return true;
}
// Every frame, round the player (x, z): the 16 × 16 tiles about them built and in the texture.
export function follow(x, z) {
  if (!gl) return;
  if (!ready) { if (!renderer.properties.get(tex).__webglTexture) return; ready = true; }
  const ci = Math.floor(x / TW) - SLOTS / 2, cj = Math.floor(z / TW) - SLOTS / 2;
  let built = 0;
  const want = new Set();
  for (let a = 0; a < SLOTS; a++) for (let b = 0; b < SLOTS; b++) {
    const ti = ci + a, tj = cj + b, k = tkey(ti, tj), s = (((ti % SLOTS) + SLOTS) % SLOTS) + (((tj % SLOTS) + SLOTS) % SLOTS) * SLOTS;
    want.add(k);
    if (slot[s] === k && !dirty.has(k)) continue;
    if (slot[s] !== k) {
      const busy = dyn.has(k) || statics.has(k);
      if (busy && built >= MAX_BUILD) continue;
      if (busy) built++;
      build(k);
    }
    if (upload(s % SLOTS, Math.floor(s / SLOTS), comp.get(k))) { slot[s] = k; dirty.delete(k); }
  }
  for (const k of comp.keys()) if (!want.has(k)) { comp.delete(k); dirty.delete(k); }
  U.uDefW.value.set(ci * TW, cj * TW, 1);
}
// how deep the snow has been taken away here, metres (a snowball: is there any left to pick up?)
export function depthAt(x, z) {
  const ti = Math.floor(x / TW), tj = Math.floor(z / TW), k = tkey(ti, tj), A = comp.get(k) || dyn.get(k);
  if (!A) return 0;
  const i = Math.floor((x - ti * TW) / CELL), j = Math.floor((z - tj * TW) / CELL);
  return A[(j * T + i) * 2] * STEP;
}

// The ground's shader (terrain.js, winter only): the parallax into the map. Needs vW (world position) and the
// sun's direction uSunDirG; sets defDepth, defDirt, defN (world normal of what's seen), defShadow and defHit.
export const GLSL_HEAD = /* glsl */`
uniform sampler2D uDef; uniform vec3 uDefW;
vec2 defAt(vec2 p) {
  vec2 r = p - uDefW.xy;
  if (uDefW.z < .5 || r.x < 0. || r.y < 0. || r.x >= ${L.toFixed(2)} || r.y >= ${L.toFixed(2)}) return vec2(0.);
  vec2 t = textureLod(uDef, fract(p / ${L.toFixed(2)}), 0.).rg;
  // (fading out over the window's last 8 m, so far grooves don't stop at a line)
  float edge = min(min(r.x, r.y), min(${L.toFixed(2)} - r.x, ${L.toFixed(2)} - r.y));
  return vec2(t.r * ${(255 * STEP).toFixed(3)} * smoothstep(0., 8., edge), t.g);
}`;
export const GLSL_MAIN = /* glsl */`
  float defDepth = 0., defDirt = 0., defShadow = 1.; vec3 defN = vec3(0., 1., 0.), defHit = vW;
  // the drawn ground's own slope (outside any branch), so the snow's top can be followed off the fragment's point
  vec3 defWn = normalize(cross(dFdx(vW), dFdy(vW))); defWn *= sign(defWn.y);
  {
    float d0 = defAt(vW.xz).x;
    if (d0 > .003) {
      vec2 sl = -defWn.xz / max(defWn.y, .3);      // top(q) = vW.y + dot(q.xz - vW.xz, sl)
      vec3 V = normalize(vW - cameraPosition);
      float hz = max(length(V.xz), .02), t1 = min(.56 / max(-V.y, .02), 1.8 / hz), a = 0., b = t1;
      for (int i = 1; i <= 24; i++) {
        float t = t1 * float(i) / 24.; vec3 q = vW + V * t;
        if (vW.y + dot(q.xz - vW.xz, sl) - q.y >= defAt(q.xz).x) { b = t; break; }
        a = t;
      }
      for (int i = 0; i < 6; i++) {
        float m = (a + b) * .5; vec3 q = vW + V * m;
        if (vW.y + dot(q.xz - vW.xz, sl) - q.y >= defAt(q.xz).x) b = m; else a = m;
      }
      defHit = vW + V * b;
      vec2 dh = defAt(defHit.xz); defDepth = dh.x; defDirt = dh.y;
      const float e = .035;
      float gx = defAt(defHit.xz + vec2(e, 0.)).x - defAt(defHit.xz - vec2(e, 0.)).x;
      float gz = defAt(defHit.xz + vec2(0., e)).x - defAt(defHit.xz - vec2(0., e)).x;
      defN = normalize(vec3(gx, 2. * e, gz) + vec3(-sl.x, 0., -sl.y) * 2. * e);
      // the walls throw the low sun's shadow over the floor: a few steps toward the sun
      vec3 Ls = normalize(uSunDirG);
      if (Ls.y > .01) for (int i = 1; i <= 7; i++) {
        vec3 q = defHit + Ls * (.04 * float(i) / max(Ls.y, .25));
        float under = (vW.y + dot(q.xz - vW.xz, sl) - defAt(q.xz).x) - q.y;
        if (under > .004) { defShadow = .25; break; }
      }
    }
  }
  // the depth of what's seen down there (untouched ground: its own, unchanged to the last bit)
  if (defDepth > .0005 || defHit != vW) { vec4 c = projectionMatrix * viewMatrix * vec4(defHit, 1.); gl_FragDepth = clamp(c.z / c.w * .5 + .5, 0., 1.); }
  else gl_FragDepth = gl_FragCoord.z;`;
