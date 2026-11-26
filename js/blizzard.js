// The blizzard (winter edition, "Vánice"): loaded by js/winter.js main(), main thread only (three.js).
// How strong it is here (B, 0..1) comes from the snowfall, a storm overhead and the wind; then:
//  2a · the air goes white: the low haze (post.js mist) thickens many times over and whitens, and in the gusts it
//       closes to a whiteout for a few seconds before it tears open again; the flakes fly slanting on the wind,
//       many more of them;
//  2b · snow blown along the ground: low streamers of powder racing downwind over the fields and across the road;
//  2c · drifts: tongues of snow the wind lays across the asphalt, growing as long as it blows, smooth and white.
//       They're solid (world.js ground() via SEASON.drift: a car climbs them, a boot stands on them), they hold a
//       car back, and a car driving through slowly flattens them, throwing up powder.
import * as THREE from 'three';
import { SEASON, KIND, surface, height } from './world.js';
import { snowMats } from './snowmat.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const R = (a, b) => a + Math.random() * (b - a);
const MAX_DRIFTS = 22, SNOW = [0.74, 0.77, 0.83];

export function blizzard(game) {
  const { G, hooks, fx, scene, rain, scenePass, terrain } = game;
  let B = 0, gustK = 0, t = 0, spawnT = 0;
  const topAt = (x, z) => terrain.meshTop(x, z) ?? height(x, z) + (surface(x, z).snow || 0);
  const wind = { x: 0, z: 0, speed: 0, gust: 1 };

  // ---- 2a: the air ----
  hooks.air = (dt, air) => {
    Object.assign(wind, air);
    t += dt;
    // how much of a blizzard it is here: snowing hard, under a storm, and the wind
    // (a snowstorm is a blizzard however the day's wind blows; a heavy fall needs the wind to become one)
    const want = sstep(0.3, 0.8, G.rain) * clamp((G.storm ? 0.85 : 0.25) + 0.45 * sstep(3, 12, air.speed), 0, 1);
    B += (want - B) * Math.min(1, dt * 0.25);
    // the gusts (weather.js air.gust, 1 the mean) and a slow swell of our own: a whiteout comes and goes
    const swell = 0.5 + 0.5 * Math.sin(t * 0.21) * Math.sin(t * 0.53 + 1.7);
    gustK += (clamp((air.gust - 0.85) * 1.6, 0, 1) * 0.6 + swell * 0.6 - gustK) * Math.min(1, dt * 1.5);
    // a storm's gust front lifts a wall of dust off dry land (post.js); in winter there's none, it's snow it raises
    { const m = scenePass.mistCol, k = (m.r + m.g + m.b) / 3 * 1.2; scenePass.dustCol.setRGB(k * 0.98, k, k * 1.05); }
    if (B < 0.01) { scenePass.white.w = 0; return; }
    scenePass.mist *= 1 + B * (1.5 + 4 * gustK * gustK);
    // white, not the grey-blue of a fog: the haze is lit snow
    const c = scenePass.mistCol, l = (c.r + c.g + c.b) / 3 * 1.25;
    c.lerp(tc.setRGB(l * 0.97, l, l * 1.05), B * 0.7);
    scenePass.shaft *= 1 - B;
    // The driven snow itself (post.js uWhite): it fills the air evenly every way you look, the sky included. In a
    // full blizzard you see ~150 m; in a gust it closes in to a few tens of metres, then opens again.
    const w = scenePass.white, dens = B * (0.02 + 0.07 * gustK * gustK * gustK);
    w.set(l * 0.98, l * 1.01, l * 1.06, dens);
  };
  const tc = new THREE.Color(), sc = new THREE.Color();
  // the flakes: many more, and slanting hard on the wind (rain.js snow moves at 0.45 of the wind it's given)
  const upd = rain.update.bind(rain), bw = { x: 0, z: 0 };
  rain.update = (dt, cam, camVel, amt, w, col) => {
    const k = 1 + 2.2 * B * (0.6 + 0.6 * gustK);
    bw.x = w.x * k; bw.z = w.z * k;
    return upd(dt, cam, camVel, Math.max(amt, B * 0.95), bw, col);
  };

  // ---- 2b: powder blown along the ground ----
  function streamers(dt) {
    if (B < 0.08 || wind.speed < 2) return;
    const f = game.G.onFoot ? game.walker.pos : G.veh.pos, s = wind.speed, ux = wind.x / s, uz = wind.z / s;
    // (white powder in the day's light: the haze's colour pulled well up toward white, dim only at night)
    const day = G.dark ? 0.22 : 0.95, c = scenePass.mistCol, k = 1;
    sc.setRGB(c.r + (day - c.r) * 0.7, c.g + (day * 1.01 - c.g) * 0.7, c.b + (day * 1.05 - c.b) * 0.7);
    for (let n = dt * 150 * B * (0.5 + gustK); n > Math.random(); n -= 1) {
      // spawned upwind, so it races past you
      const d = R(-6, 30), side = R(-28, 28), x = f.x - ux * d - uz * side, z = f.z - uz * d + ux * side;
      const y = topAt(x, z) + R(0.02, 0.3), v = R(0.9, 1.4) * Math.max(s, 6);
      fx.spawn(x, y, z, ux * v + R(-0.6, 0.6), R(0, 0.35), uz * v + R(-0.6, 0.6), R(1.2, 2.4), R(0.3, 0.8), R(0.4, 1),
        sc.r, sc.g, sc.b, R(0.12, 0.26) * (0.6 + 0.6 * B), 0.15, 0.05, false);
    }
  }

  // ---- 2c: drifts across the road ----
  // A drift: centre, its long axis (downwind) a, length L, width W, height now h of at most H. Its shape: steep and
  // full at the upwind end where it starts off the bank, tapering away downwind into a tongue, rounded across.
  const drifts = [];
  const mat = snowMats().bank;
  function shape(d, x, z) {
    const dx = x - d.x, dz = z - d.z, u = dx * d.ax + dz * d.az, v = -dx * d.az + dz * d.ax;
    const hu = 0.5 * d.L, hv = 0.5 * d.W;
    if (u < -hu || u > hu || v < -hv || v > hv) return 0;
    const q = (u + hu) / d.L;                                   // 0 upwind .. 1 downwind tip
    // (a rounded rise over the first third, the crest there, then the long tongue: never a wall)
    const along = sstep(0, 0.34, q) * Math.pow(1 - Math.max(0, q - 0.3) / 0.7, 0.8);
    const wob = 1 + 0.12 * Math.sin(u * 1.3 + d.seed) + 0.08 * Math.sin(v * 2.1 + d.seed * 2);
    const vv = v / (hv * (0.55 + 0.45 * (1 - q)));              // (narrower toward the tip)
    const across = vv * vv < 1 ? (1 - vv * vv) ** 2 : 0;
    return d.h * along * across * wob;
  }
  SEASON.drift = (x, z) => {
    let m = 0;
    for (const d of drifts) if (Math.abs(x - d.x) < d.r && Math.abs(z - d.z) < d.r) m = Math.max(m, shape(d, x, z));
    return m;
  };
  const NU = 28, NV = 12;
  function build(d) {
    const g = new THREE.PlaneGeometry(1, 1, NU, NV);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => SNOW[i % 3]), 3));
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    scene.add(m);
    d.mesh = m; reshape(d);
  }
  // the mesh laid on the drawn snow, raised by the drift's own shape (the same function the wheels stand on)
  function reshape(d) {
    const P = d.mesh.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) {
      // (the plane's own x, y → along and across, kept in that order so its faces stay facing up)
      const iu = i % (NU + 1), iv = Math.floor(i / (NU + 1)), u = (iu / NU - 0.5) * d.L, v = (0.5 - iv / NV) * d.W;
      const x = d.x + u * d.ax + v * d.az, z = d.z + u * d.az - v * d.ax;
      P.setXYZ(i, x, topAt(x, z) + shape(d, x, z) - 0.012, z);
    }
    P.needsUpdate = true; d.mesh.geometry.computeVertexNormals();
  }
  function spawnDrift() {
    const f = G.onFoot ? game.walker.pos : G.veh.pos, s = Math.max(wind.speed, 0.1);
    // somewhere on the asphalt round you, more likely ahead and not right under you
    for (let k = 0; k < 14; k++) {
      const a = R(0, 6.28), r = R(14, 70), x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r;
      if (surface(x, z).kind !== KIND.ROAD) continue;
      if (drifts.some(d => Math.hypot(d.x - x, d.z - z) < 7)) continue;
      const ax = wind.speed > 2 ? wind.x / s : Math.cos(a), az = wind.speed > 2 ? wind.z / s : Math.sin(a);
      const d = { x, z, ax, az, L: R(6, 11), W: R(2.2, 3.8), H: R(0.3, 0.55), h: 0.01, seed: R(0, 10), redo: 0 };
      d.r = Math.max(d.L, d.W) * 0.55 + 0.2;
      drifts.push(d); build(d);
      return;
    }
  }
  function driftsFrame(dt) {
    const car = G.veh, f = G.onFoot ? game.walker.pos : car.pos;
    // new ones while it blows hard
    if (B > 0.35 && drifts.length < MAX_DRIFTS && (spawnT -= dt * B) <= 0) { spawnT = 2.2; spawnDrift(); }
    for (const d of [...drifts]) {
      if (Math.hypot(d.x - f.x, d.z - f.z) > 260) { scene.remove(d.mesh); d.mesh.geometry.dispose(); drifts.splice(drifts.indexOf(d), 1); continue; }
      let change = false;
      // growing as long as it blows
      if (B > 0.3 && d.h < d.H) { d.h = Math.min(d.H, d.h + dt * 0.01 * B * (0.6 + gustK)); change = true; }
      // a car going through holds back and flattens it, throwing the powder up
      if (!G.onFoot) {
        const under = shape(d, car.pos.x, car.pos.z), sp = car.v.length();
        if (under > 0.03 && sp > 1) {
          car.v.multiplyScalar(1 - Math.min(0.5, dt * 2.2 * under));
          d.h = Math.max(0, d.h - dt * sp * 0.012); change = true;
          for (let n = dt * 40 * sp * under; n > Math.random(); n -= 1) fx.dust(car.pos.x + R(-1, 1), car.pos.y - 0.3, car.pos.z + R(-1, 1), car.v.x * 0.5, 0, car.v.z * 0.5, [0.92, 0.94, 0.97], 1.4);
        }
      }
      // (the mesh is reshaped twice a second at most)
      if (change && (d.redo -= dt) <= 0) { d.redo = 0.5; reshape(d); }
    }
  }

  const prev = hooks.tick;
  hooks.tick = dt => { prev?.(dt); streamers(dt); driftsFrame(dt); };
  game.blizzard = { get B() { return B; }, drifts, spawnDrift };
}
