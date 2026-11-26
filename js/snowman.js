// Snowballs and snowmen (winter edition): loaded only by js/winter.js main(), on the main thread, so it may use
// three.js. Without winter.js nothing here runs.
//
// Step 1a: on foot, hold E and walk: a snowball rolls in front of you and grows with every metre, picking the
// snow up off the ground down to the earth, so a groove of bare ground is left behind it. Let go and it stays.
// Hold E at a ball lying in front of you and you roll it on.
import * as THREE from 'three';
import { height, surface } from './world.js';
import * as DEF from './snowdeform.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const R0 = 0.13, RMAX = 0.85, MAX_BALLS = 20, LIFT_T = 0.45;

export function snowman(game) {
  const { G, keys, walker, fx, scene, hooks } = game;
  // a lumpy ball of packed snow with bits of last year's grass and soil rolled into it
  const geo = new THREE.IcosahedronGeometry(1, 5), P = geo.attributes.position, col = new Float32Array(P.count * 3), NRM = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const k = 1 + 0.035 * Math.sin(x * 9.1 + y * 3.3) * Math.sin(y * 7.7 + z * 5.1) + 0.02 * Math.sin(z * 13 + x * 4.2) + 0.012 * Math.sin(y * 21 - z * 17);
    P.setXYZ(i, x * k, y * k, z * k);
    // (smooth normals from the sphere itself: this geometry has no shared vertices, computed ones would be flat facets)
    NRM[i * 3] = x; NRM[i * 3 + 1] = y; NRM[i * 3 + 2] = z;
    const h = Math.abs(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5) % 1, dirt = h > 0.95 ? 0.75 : h > 0.9 ? 0.35 : 0;
    const w = 0.76 + 0.04 * Math.sin(x * 31 + z * 23);
    col[i * 3] = w * (1 - dirt) + 0.2 * dirt; col[i * 3 + 1] = (w + 0.025) * (1 - dirt) + 0.17 * dirt; col[i * 3 + 2] = (w + 0.08) * (1 - dirt) + 0.11 * dirt;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(NRM, 3));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });

  const balls = [];
  let held = null, track = {}, hinted = false, noPrintT = 0, waitUp = false;
  const axis = new THREE.Vector3(), spin = new THREE.Quaternion();
  const topAt = (x, z) => game.terrain.meshTop(x, z) ?? height(x, z) + (surface(x, z).snow || 0);

  function make(x, z) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
    const b = { mesh: m, x, y: 0, z, r: R0 };
    balls.push(b);
    // (too many: the oldest ball lying loose goes; a built snowman stays)
    if (balls.length > MAX_BALLS) { const old = balls.findIndex(o => o !== b && !o.below && !o.above); if (old >= 0) { scene.remove(balls[old].mesh); balls.splice(old, 1); } }
    return b;
  }
  // The snow still lying at (x, z): what the land has, less what any groove, rut or print took out there
  // (snowdeform.js, the snow's height map).
  function snowLeft(x, z) { return Math.max(0, (surface(x, z).snow || 0) - DEF.depthAt(x, z)); }
  // The groove behind it: from the last point stamped to where it is now, into the snow's height map, as deep as it
  // sank; the earth shows on the floor when it went right down. Crossing any other groove is no matter there.
  function groove(b) {
    if (b.snow < 0.03) { track = {}; return; }
    const g = track.g, cur = { x: b.x, z: b.z, d: b.sink };
    if (!g) { track = { g: cur }; return; }
    const dl = Math.hypot(cur.x - g.x, cur.z - g.z);
    if (dl < 0.06) return;
    if (dl < 3) { const halfW = Math.min(0.6, b.r * 0.85); DEF.stroke(g.x, g.z, cur.x, cur.z, halfW, halfW * 0.7, Math.min(g.d, cur.d), b.sink >= b.snow * 0.85 ? 0.85 : 0.12); }
    track.g = cur;
  }
  // where a ball rests: pressed into the snow under it, the bigger the deeper, down to the ground; snow is what lies
  // just ahead of it (under it is its own groove)
  function settle(b, snow = surface(b.x, b.z).snow || 0) {
    // (b.top: the drawn snow's top; in an old groove the snow already taken lowers it)
    const all = surface(b.x, b.z).snow || 0;
    b.sink = Math.min(snow * 0.95, b.r * 0.75); b.snow = snow; b.top = topAt(b.x, b.z);
    b.y = b.top - Math.max(0, all - snow) - b.sink + b.r * 0.97;
    b.mesh.position.set(b.x, b.y, b.z); b.mesh.scale.setScalar(b.r);
  }

  // Step 1b: building. Push a ball against a bigger one lying there (or the top of a stack of two) and you lift it
  // on: it sits a little pressed into the one below. A third ball makes a snowman, and he gets his face.
  const bottomOf = b => { while (b.below) b = b.below; return b; };
  const levels = b => { let n = 1; while (b.below) { b = b.below; n++; } return n; };
  function stackOn(b) {
    for (const o of balls) {
      if (o === b || o.above || o.lift || b.r > o.r * 0.97 || levels(o) >= 3) continue;
      if (Math.hypot(b.x - o.x, b.z - o.z) > o.r + b.r * 0.55) continue;
      // (lifted from where it is to the top of the other, along a little arc)
      b.below = o; o.above = b;
      b.lift = { t: 0, x: b.x, y: b.y, z: b.z };
      held = null; track = {}; waitUp = true;
      const n = levels(b);
      game.toast(n >= 3 ? 'Sněhulák hotový!' : 'Ještě jednu menší kouli navrch', 3);
      return true;
    }
    return false;
  }
  function lifting(dt) {
    for (const b of balls) {
      const L = b.lift;
      if (!L) continue;
      const o = b.below, k = Math.min(1, (L.t += dt) / LIFT_T), e = k * k * (3 - 2 * k);
      const ty = o.y + o.r * 0.8 + b.r * 0.86;
      b.x = L.x + (o.x - L.x) * e; b.z = L.z + (o.z - L.z) * e;
      b.y = L.y + (ty - L.y) * e + Math.sin(k * Math.PI) * 0.35;
      b.mesh.position.set(b.x, b.y, b.z);
      if (k >= 1) { b.lift = null; if (levels(b) >= 3) decorate(b); }
    }
  }
  // the face, the buttons and the arms, turned toward you
  const coalM = new THREE.MeshStandardMaterial({ color: 0x1b1917, roughness: 0.75 });
  const carrotM = new THREE.MeshStandardMaterial({ color: 0xd8601a, roughness: 0.6 });
  const woodM = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.9 });
  const coalG = new THREE.IcosahedronGeometry(1, 1), carrotG = new THREE.ConeGeometry(1, 1, 10).rotateX(Math.PI / 2);
  const stickG = new THREE.CylinderGeometry(0.6, 1, 1, 6).translate(0, 0.5, 0);
  function decorate(head) {
    const mid = head.below, base = mid.below, p = walker.pos, yaw = Math.atan2(p.x - head.x, p.z - head.z);
    const on = (ball, dx, dy, dz) => { const l = Math.hypot(dx, dy, dz); return [dx / l * ball.r, dy / l * ball.r, dz / l * ball.r]; };
    const group = (ball) => { const g = new THREE.Group(); g.position.set(ball.x, ball.y, ball.z); g.rotation.y = yaw; scene.add(g); return g; };
    const add = (g, geo, m, pos, sc, rot) => { const o = new THREE.Mesh(geo, m); o.position.set(...pos); o.scale.set(...sc); if (rot) o.rotation.set(...rot); o.castShadow = true; g.add(o); return o; };
    const s = head.r;
    const H = group(head);
    // the carrot, poking out a little down from the middle
    const nose = on(head, 0, -0.05, 1);
    add(H, carrotG, carrotM, [nose[0], nose[1], nose[2] + s * 0.42], [s * 0.13, s * 0.13, s * 0.95]);
    // coal eyes, and a smile of five coals
    for (const x of [-0.32, 0.32]) add(H, coalG, coalM, on(head, x, 0.3, 0.9), [s * 0.085, s * 0.085, s * 0.06]);
    for (let i = 0; i < 5; i++) { const x = -0.34 + i * 0.17; add(H, coalG, coalM, on(head, x, -0.36 - 0.12 * (1 - (x / 0.34) ** 2), 0.86), [s * 0.06, s * 0.06, s * 0.05]); }
    const M = group(mid);
    for (const y of [0.42, 0.08, -0.26]) add(M, coalG, coalM, on(mid, 0, y, 0.92), [mid.r * 0.075, mid.r * 0.075, mid.r * 0.06]);
    // two arms of bare branch from the sides, raised a little, each with a forked twig at the end
    for (const sd of [-1, 1]) {
      const root = on(mid, sd, 0.28, 0.05), len = mid.r * 1.5;
      const arm = add(M, stickG, woodM, root, [mid.r * 0.045, len, mid.r * 0.045], [0, 0, -sd * 1.05]);
      for (const a of [-0.55, 0.5]) add(arm, stickG, woodM, [0, 0.78, 0], [0.55, 0.34, 0.55], [a, 0, 0]);
    }
    head.deco = [H, M];
  }

  // Step 1c: a car through a snowman (or any ball lying about). The ball it hits bursts, with everything stacked on
  // it: lumps of packed snow fly off with the car's speed and every which way, tumble, bounce once or twice and lie
  // where they land, each knocking a little dent into the snow; a cloud of powder hangs a moment; the carrot, the
  // coals and the branch arms go flying. The car loses a little speed for every ball. Driven over again, a lump
  // lying in the snow gets kicked on.
  const debris = [], MAX_DEBRIS = 320, POWDER = [0.92, 0.94, 0.97];
  // a lump broken off packed snow: a rough, angular clod, white (the dirt spots of a whole ball would be blots on it).
  // Its corners are pushed in and out by a hash of where they are, so the faces that share one stay joined.
  const clodG = new THREE.IcosahedronGeometry(1, 1), CP = clodG.attributes.position, ccol = new Float32Array(CP.count * 3);
  for (let i = 0; i < CP.count; i++) {
    const x = CP.getX(i), y = CP.getY(i), z = CP.getZ(i), h = Math.abs(Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 43758.5) % 1, k = 0.72 + 0.5 * h;
    CP.setXYZ(i, x * k, y * k * 0.85, z * k);
    const w = 0.74 + 0.08 * h; ccol[i * 3] = w; ccol[i * 3 + 1] = w + 0.02; ccol[i * 3 + 2] = w + 0.07;
  }
  clodG.setAttribute('color', new THREE.BufferAttribute(ccol, 3));
  clodG.computeVertexNormals();
  const tv = new THREE.Vector3(), tq = new THREE.Quaternion(), te = new THREE.Euler(), tq2 = new THREE.Quaternion();
  const R = (a, b) => a + Math.random() * (b - a);
  const restY = (x, z) => topAt(x, z) - DEF.depthAt(x, z);
  function launch(o, rad, vx, vy, vz, spin, dent) {
    debris.push({ o, rad, vx, vy, vz, sx: R(-1, 1) * spin, sy: R(-1, 1) * spin, sz: R(-1, 1) * spin, rest: false, dent, hits: 0 });
    if (debris.length > MAX_DEBRIS) { const d = debris.shift(); d.o.parent?.remove(d.o); }
  }
  function burst(b, car, sp) {
    const n = 5 + Math.round(b.r * 22);
    for (let i = 0; i < n; i++) {
      const s = b.r * R(0.2, 0.42), m = new THREE.Mesh(clodG, mat);
      m.castShadow = true; m.receiveShadow = true;
      m.scale.set(s, s * R(0.55, 0.9), s * R(0.75, 1.1));
      m.quaternion.setFromEuler(te.set(R(0, 6.3), R(0, 6.3), R(0, 6.3)));
      // out from all round the ball, more of it forward with the car
      tv.set(R(-1, 1), R(-0.3, 1), R(-1, 1)).normalize();
      m.position.set(b.x + tv.x * b.r * 0.6, b.y + tv.y * b.r * 0.6, b.z + tv.z * b.r * 0.6);
      scene.add(m);
      const kick = R(1, 3.5) * (0.5 + sp / 20), carK = R(0.45, 1.05);
      launch(m, s * 0.7, car.v.x * carK + tv.x * kick, R(1, 4) + sp * 0.06 + Math.max(0, tv.y) * kick, car.v.z * carK + tv.z * kick, R(3, 12), true);
    }
    // the powder: a white puff that hangs and drifts off
    for (let i = 0; i < 10 + b.r * 30; i++) fx.dust(b.x + R(-b.r, b.r), b.y + R(-b.r, b.r * 0.6), b.z + R(-b.r, b.r), car.v.x * 0.6, 0, car.v.z * 0.6, POWDER, 1.4 + b.r * 2);
  }
  // the face, buttons and arms: off their groups into the world, each flying on its own
  function fling(g, car, sp) {
    for (const c of [...g.children]) {
      scene.attach(c);
      tv.set(R(-1, 1), R(0.2, 1), R(-1, 1)).normalize();
      const kick = R(2, 5) * (0.6 + sp / 25), carK = R(0.6, 1.2);
      launch(c, 0.05, car.v.x * carK + tv.x * kick, R(2, 6) + sp * 0.08, car.v.z * carK + tv.z * kick, R(6, 20), false);
    }
    scene.remove(g);
  }
  function smash(b, car, sp) {
    const list = [];
    for (let o = b; o; o = o.above) list.push(o);
    if (b.below) b.below.above = null;
    let mass = 0;
    for (const o of list) {
      burst(o, car, sp);
      if (o.deco) for (const g of o.deco) fling(g, car, sp);
      scene.remove(o.mesh); balls.splice(balls.indexOf(o), 1);
      mass += o.r ** 3;
    }
    car.v.multiplyScalar(1 - Math.min(0.3, mass * 0.45));
    game.audio?.thud?.(Math.min(0.7, 0.2 + sp * 0.02 + mass));
  }
  // the car (yours) against every ball: the ball's centre in the car's own frame, inside its box grown by the ball
  function carHits() {
    const car = G.veh;
    if (!car?.half) return;
    const sp = car.v.length();
    if (sp < 2) return;
    tq.copy(car.q).invert();
    const h = car.half;
    for (const b of balls) {
      if (b.lift || b === held) continue;
      tv.set(b.x - car.pos.x, b.y - car.pos.y, b.z - car.pos.z).applyQuaternion(tq);
      // (the car's box: half.x across, zR..zF front to back, yLow..yTop up from its centre)
      if (Math.abs(tv.x) < h.x + b.r * 0.75 && tv.z < h.zF + b.r * 0.75 && tv.z > h.zR - b.r * 0.75 && tv.y > h.yLow - b.r && tv.y < h.yTop + b.r) { smash(b, car, sp); return; }
    }
    // lumps lying in the snow get kicked on by a car going through them
    for (const d of debris) {
      if (!d.rest) continue;
      tv.copy(d.o.position).sub(car.pos).applyQuaternion(tq);
      if (Math.abs(tv.x) < h.x + 0.1 && tv.z < h.zF + 0.1 && tv.z > h.zR - 0.1 && tv.y > h.yLow - 0.3 && tv.y < h.yTop) {
        d.rest = false; d.vx = car.v.x * R(0.6, 1.1); d.vz = car.v.z * R(0.6, 1.1); d.vy = R(1, 2.5) + sp * 0.05;
        d.sx = R(-8, 8); d.sy = R(-8, 8); d.sz = R(-8, 8);
      }
    }
  }
  function flying(dt) {
    for (const d of debris) {
      if (d.rest) continue;
      const p = d.o.position;
      d.vy -= 9.81 * dt;
      p.x += d.vx * dt; p.y += d.vy * dt; p.z += d.vz * dt;
      d.o.quaternion.premultiply(tq2.setFromEuler(te.set(d.sx * dt, d.sy * dt, d.sz * dt)));
      const g = restY(p.x, p.z) + d.rad * 0.55;
      if (p.y < g) {
        p.y = g;
        // a hard landing knocks a dent into the snow (only the first one or two)
        if (d.dent && d.vy < -2 && d.hits < 2) DEF.stroke(p.x, p.z, p.x + d.vx * 0.02, p.z + d.vz * 0.02, d.rad * 1.3, d.rad * 0.7, Math.min(0.1, d.rad * 0.5), 0);
        d.hits++;
        if (d.vy < -1.5) { d.vy = -d.vy * 0.22; d.vx *= 0.5; d.vz *= 0.5; d.sx *= 0.5; d.sy *= 0.5; d.sz *= 0.5; }
        else {
          // sliding to a stop in the snow
          d.vy = 0; const f = Math.max(0, 1 - dt * 7); d.vx *= f; d.vz *= f; d.sx *= f; d.sy *= f; d.sz *= f;
          if (Math.hypot(d.vx, d.vz) < 0.06) d.rest = true;
        }
      }
    }
  }

  // Step 1d: snowballs. On foot, a click scoops a handful (a little dent where you took it) and throws it where you
  // look, with a little lift. It flies (in three sub-steps, it's quick), and bursts on whatever it meets first:
  //  · the snow: a puff and a small dent;
  //  · your car: a flattened blob that sticks to the body (the windscreen too, so you see it from inside); the
  //    wipers (V) clear the front, speed blows them off, and after a while they slide off on their own;
  //  · a snowman: a puff, and a hit on the head may knock his carrot off;
  //  · a car in the traffic: the driver has a word to say, and the third time gets out to sort you out (angry.js).
  const shots = [], blobs = [], SHOT_R = 0.065, SPEED = 17;
  let shotT = 0, shotHint = false, stock = 0, scoopT = 0, noSnowSaid = 0;
  const STOCK = 12;
  const LINES = ['„Hej, co to má bejt?!“', '„Ty spratku jeden!“', '„Nech toho, nebo vylezu!“', 'Řidič na tebe zatroubil', '„Tohle si vyžereš!“'];
  const eye = new THREE.Vector3(), dir = new THREE.Vector3();
  function throwBall() {
    if (shotT > 0 || held) return;
    const p = walker.pos;
    // in snow you scoop it from just in front of your feet; elsewhere (the road) one from your stock (Q)
    if (snowLeft(p.x, p.z) >= 0.03) {
      const fx0 = -Math.sin(walker.yaw), fz0 = -Math.cos(walker.yaw);
      DEF.stroke(p.x + fx0 * 0.45, p.z + fz0 * 0.45, p.x + fx0 * 0.5, p.z + fz0 * 0.5, 0.11, 0.05, 0.05, 0);
    } else if (stock > 0) { stock--; ammoShow(); }
    else { game.toast(window.touchUI ? 'Nemáš koule: ve sněhu si je nabereš (NABER)' : 'Nemáš koule: ve sněhu si je nabereš (podrž Q)'); return; }
    shotT = 0.38;
    game.camera.getWorldDirection(dir);
    eye.copy(game.camera.position).addScaledVector(dir, 0.45);
    const m = new THREE.Mesh(geo, mat);
    m.scale.setScalar(SHOT_R); m.castShadow = true; m.position.copy(eye);
    scene.add(m);
    shots.push({ m, vx: dir.x * SPEED + walker.v.x, vy: dir.y * SPEED + 2.2 + walker.v.y * 0.5, vz: dir.z * SPEED + walker.v.z, t: 0 });
    game.audio?.burst?.(0.08, 900, 'lowpass', 0.05);
  }
  addEventListener('mousedown', e => {
    if (e.button !== 0 || G.mode !== 'play' || !G.onFoot || game.drone.view || !document.pointerLockElement) return;
    throwBall();
  });
  game.throwSnowball = throwBall;   // (for touch controls / tests)
  // on a phone (touch.js): HOĎ throws (held: again and again), NABER holds Q, VÁLEJ holds E
  const T = window.touchUI;
  if (T) {
    let rep = null;
    T.button('<b>HOĎ</b>', 'mid snowThrow', 'foot', () => { throwBall(); rep = setInterval(throwBall, 420); }, () => { clearInterval(rep); rep = null; }, 'Throw a snowball');
    T.keyBtn('<b>NABER</b>', 'mid snowScoop', 'foot', 'KeyQ', 'Scoop snowballs (hold)');
    T.keyBtn('<b>VÁLEJ</b>', 'mid snowRoll', 'foot', 'KeyE', 'Roll a snowball (hold)');
  }
  game.snowBlobs = blobs;

  function puff(x, y, z, n = 6, amt = 0.8) { for (let i = 0; i < n; i++) fx.dust(x, y, z, R(-1, 1), 0, R(-1, 1), POWDER, amt); }
  // a blob of snow on your car, stuck to its body where it hit: local point and the face's outward normal
  function stick(local, n) {
    const body = G.car?.body;
    if (!body) return;
    const m = new THREE.Mesh(clodG, mat), s = R(0.08, 0.13);
    m.scale.set(s, s, s * 0.35);
    m.position.copy(local);
    m.quaternion.setFromUnitVectors(tv.set(0, 0, 1), n);
    // (half sunk into the panel it hit, so it sits on it rather than hovering)
    m.userData.snowBlob = true;
    body.add(m);
    // (front: the windscreen and the bonnet, what the wipers sweep: facing forward, or up on the front half)
    blobs.push({ m, life: R(12, 22), front: Math.abs(local.x) < 0.72 && (n.z > 0.4 || (n.y > 0.3 && local.z > 0.2 && local.z < 1.6)) });
    if (blobs.length > 40) dropBlob(blobs[0]);
  }
  // off the car into the world: it falls as a little lump
  function dropBlob(b) {
    blobs.splice(blobs.indexOf(b), 1);
    scene.attach(b.m);
    const car = G.veh;
    launch(b.m, 0.05, car.v.x * 0.8 + R(-0.5, 0.5), R(0, 1), car.v.z * 0.8 + R(-0.5, 0.5), R(2, 6), false);
  }
  function blobsFrame(dt) {
    const sp = G.veh ? G.veh.v.length() : 0;
    for (const b of [...blobs]) {
      b.life -= dt * (1 + Math.max(0, sp - 12) * 0.6);   // (wind at speed takes them sooner)
      if (b.life <= 0 || (b.front && G.wipe > 1.2)) dropBlob(b);
    }
  }
  // A driver's throw (angry.js 'snow', through its hooks): from their hand at you, on foot your head, in the car the
  // windscreen; a lob that would land there (flight time from the distance), give or take half a metre.
  function npcThrow(from, P) {
    const car = G.veh, t = new THREE.Vector3();
    if (P.inCar && car) t.set(0, 0.75, 0.55).applyQuaternion(car.q).add(car.pos); else t.set(walker.pos.x, walker.pos.y + 1.55, walker.pos.z);
    t.x += R(-0.5, 0.5); t.y += R(-0.35, 0.35); t.z += R(-0.5, 0.5);
    const dx = t.x - from.x, dy = t.y - from.y, dz = t.z - from.z, T = Math.hypot(dx, dz) / 13 + 0.12;
    const m = new THREE.Mesh(geo, mat);
    m.scale.setScalar(SHOT_R); m.castShadow = true; m.position.copy(from);
    scene.add(m);
    shots.push({ m, vx: dx / T, vy: dy / T + 0.5 * 9.81 * T, vz: dz / T, t: 0, npc: true });
  }
  if (game.traffic.react) game.traffic.react.hooks.snowThrow = npcThrow;
  // snow in your face: white splats over the view that slide and fade off
  const splat = document.createElement('div');
  splat.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:40;opacity:0;transition:none';
  document.body.appendChild(splat);
  let splatA = 0;
  function faceful(head) {
    const g = [];
    for (let i = 0; i < (head ? 7 : 3); i++) { const x = R(20, 80), y = R(head ? 25 : 55, head ? 75 : 95), r = R(9, head ? 26 : 14); g.push(`radial-gradient(circle at ${x}% ${y}%, rgba(246,248,252,.97) 0, rgba(240,243,248,.9) ${r * 0.6}vmin, rgba(235,238,245,0) ${r}vmin)`); }
    splat.style.background = g.join(','); splatA = head ? 1 : 0.7;
    game.toast(head ? 'Přímo do obličeje!' : 'Trefa!', 1.6);
  }
  // the stock of snowballs you carry (Q in the snow fills it): a little counter at the bottom of the screen
  const ammo = document.createElement('div');
  ammo.style.cssText = 'position:fixed;left:50%;bottom:86px;transform:translateX(-50%);display:none;align-items:center;gap:8px;padding:6px 12px;border-radius:10px;background:rgba(10,14,20,.45);color:#fff;font:600 15px/1 system-ui,sans-serif;pointer-events:none;z-index:30';
  ammo.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><path d="M8 9.5c1.2-1.4 3-2 4.8-1.6"/></svg><span></span>';
  document.body.appendChild(ammo);
  let ammoT = 0;
  function ammoShow() { ammo.lastChild.textContent = stock + ' / ' + STOCK; ammoT = 3; }
  function ammoFrame(dt) {
    const show = G.onFoot && G.mode === 'play' && (stock > 0 || ammoT > 0);
    ammoT -= dt; ammo.style.display = show ? 'flex' : 'none';
    splatA = Math.max(0, splatA - dt * 0.32); splat.style.opacity = Math.min(1, splatA * 1.4);
    // Q held in the snow: one ball a third of a second into your stock
    if (!G.onFoot || !keys.has('KeyQ')) { scoopT = 0; return; }
    if ((scoopT -= dt) > 0) return;
    const p = walker.pos;
    if (stock >= STOCK) { ammoShow(); scoopT = 0.5; return; }
    if (snowLeft(p.x, p.z) < 0.03) { if (performance.now() - noSnowSaid > 3000) { noSnowSaid = performance.now(); game.toast('Tady není sníh'); } scoopT = 0.5; return; }
    const a = R(0, 6.28);
    DEF.stroke(p.x + Math.cos(a) * 0.4, p.z + Math.sin(a) * 0.4, p.x + Math.cos(a) * 0.45, p.z + Math.sin(a) * 0.45, 0.12, 0.06, 0.06, 0);
    stock++; scoopT = 0.32; ammoShow();
  }
  const lq = new THREE.Quaternion(), lv = new THREE.Vector3(), nv = new THREE.Vector3(), ray = new THREE.Raycaster();
  function hitShot(s) {
    const p = s.m.position;
    // your car (when you're out of it): its box, the ball's centre in the car's frame
    const car = G.veh;
    if (car?.half && (G.onFoot || s.npc)) {
      lq.copy(car.q).invert(); lv.copy(p).sub(car.pos).applyQuaternion(lq);
      const h = car.half, r = SHOT_R;
      const mg = 0.35;
      if (Math.abs(lv.x) < h.x + mg && lv.z < h.zF + mg && lv.z > h.zR - mg && lv.y > h.yLow - mg && lv.y < h.yTop + mg) {
        // near its box: the real thing, a ray along this sub-step against the car's own meshes (not the blobs)
        const sl = Math.hypot(s.vx, s.vy, s.vz) || 1, step = sl * s.h + SHOT_R;
        ray.set(tv.set(p.x - s.vx * s.h, p.y - s.vy * s.h, p.z - s.vz * s.h), dir.set(s.vx / sl, s.vy / sl, s.vz / sl));
        ray.far = step + 0.05;
        const hit = ray.intersectObject(G.car.root, true).find(i => !i.object.userData.snowBlob && i.face);
        if (hit) {
          const body = G.car.body;
          body.updateWorldMatrix(true, false);
          // the face's normal in the body's own frame (the mesh hit may sit deeper in the car's tree)
          nv.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
          if (nv.dot(dir) > 0) nv.negate();
          const inv = lq.setFromRotationMatrix(body.matrixWorld).invert();
          stick(body.worldToLocal(hit.point.clone()), nv.applyQuaternion(inv).normalize());
          puff(hit.point.x, hit.point.y, hit.point.z, 5, 0.6);
          return true;
        }
      }
    }
    // you, on foot, hit by a driver's snowball: a faceful
    if (s.npc && G.onFoot) {
      const w = walker.pos;
      if ((p.x - w.x) ** 2 + (p.z - w.z) ** 2 < 0.4 ** 2 && p.y > w.y && p.y < w.y + 1.9) { faceful(p.y - w.y > 1.4); puff(p.x, p.y, p.z, 6, 0.7); return true; }
    }
    // a driver out of their car (angry.js), hit back
    if (!s.npc) for (const a of game.traffic.react?.list || []) {
      if (!a.person || !a.m.driverOut || !a.pos) continue;
      if ((p.x - a.pos.x) ** 2 + (p.z - a.pos.z) ** 2 < 0.38 ** 2 && p.y > a.pos.y && p.y < a.pos.y + 1.85) {
        a.hitBy = (a.hitBy || 0) + 1; puff(p.x, p.y, p.z, 7, 0.7); return true;
      }
    }
    // a car in the traffic
    if (!s.npc) for (const m of game.traffic.movers || []) {
      if (!m.g?.visible || Math.abs(m.pos.x - p.x) > 8 || Math.abs(m.pos.z - p.z) > 8) continue;
      const c = Math.cos(m.heading), sn = Math.sin(m.heading), dx = p.x - m.pos.x, dz = p.z - m.pos.z;
      const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
      if (Math.abs(lx) < (m.hw || 1) + 0.05 && Math.abs(lz) < (m.hl || 2.2) + 0.05 && p.y > m.pos.y && p.y < m.pos.y + 1.7) {
        puff(p.x, p.y, p.z, 6, 0.7);
        m.snowHits = (m.snowHits || 0) + 1;
        const say = game.traffic.react?.hooks?.say || (t => game.toast(t));
        // the second one and they've had it: they pull up, get out, and it's a snowball fight (angry.js 'snow')
        if (m.snowHits >= 2 && m.driver && !m.react && !m.crashed) { say(LINES[Math.random() * LINES.length | 0]); game.traffic.react.start(m, 'snow'); m.snowHits = 0; }
        else say(LINES[Math.random() * LINES.length | 0]);
        return true;
      }
    }
    // a snowman (or a ball lying about)
    for (const b of balls) {
      if (b === held) continue;
      if ((p.x - b.x) ** 2 + (p.y - b.y) ** 2 + (p.z - b.z) ** 2 < (b.r + SHOT_R) ** 2) {
        puff(p.x, p.y, p.z, 7, 0.7);
        // a hit on a snowman's head may knock the carrot off
        const nose = b.deco?.[0]?.children.find(c => c.geometry === carrotG);
        if (nose && Math.random() < 0.4) {
          scene.attach(nose);
          launch(nose, 0.05, s.vx * 0.3 + R(-1, 1), R(1, 3), s.vz * 0.3 + R(-1, 1), R(6, 14), false);
          game.toast('Přišel o nos!');
        }
        return true;
      }
    }
    // the snow
    const g = restY(p.x, p.z);
    if (p.y < g + SHOT_R * 0.5) {
      puff(p.x, g + 0.05, p.z, 6, 0.7);
      DEF.stroke(p.x, p.z, p.x + s.vx * 0.01, p.z + s.vz * 0.01, 0.12, 0.06, 0.045, 0);
      return true;
    }
    return false;
  }
  function shotsFrame(dt) {
    shotT -= dt;
    for (const s of [...shots]) {
      let gone = (s.t += dt) > 6;
      for (let k = 0; k < 3 && !gone; k++) {
        const h = s.h = dt / 3;
        s.vy -= 9.81 * h;
        s.m.position.x += s.vx * h; s.m.position.y += s.vy * h; s.m.position.z += s.vz * h;
        gone = hitShot(s);
      }
      if (gone) { scene.remove(s.m); shots.splice(shots.indexOf(s), 1); }
    }
  }

  hooks.tick = dt => {
    carHits();
    flying(dt);
    shotsFrame(dt);
    blobsFrame(dt);
    ammoFrame(dt);
    if (G.onFoot && !shotHint && (surface(walker.pos.x, walker.pos.z).snow || 0) > 0.05 && hinted) { shotHint = true; setTimeout(() => { if (G.onFoot) game.toast(T ? 'HOĎ hází sněhovou kouli, NABER plní zásobu' : 'Kliknutím hodíš sněhovou kouli, Q nabírá zásobu', 4); else shotHint = false; }, 4500); }
    const out = G.onFoot && !game.drone.view;
    if (!out || !keys.has('KeyE')) { held = null; track = {}; waitUp = false; }
    lifting(dt);
    // (you walk in the ball's groove: no boot prints hanging in the air over its floor, for a moment after too)
    noPrintT = held ? 1.5 : noPrintT - dt;
    walker.noPrint = noPrintT > 0;
    if (!out) return;
    const p = walker.pos, fx0 = -Math.sin(walker.yaw), fz0 = -Math.cos(walker.yaw);
    if (!hinted && (surface(p.x, p.z).snow || 0) > 0.05) { hinted = true; game.toast(window.touchUI ? 'Podrž VÁLEJ a válej sněhovou kouli' : 'Podrž E a válej sněhovou kouli', 4); }
    if (!keys.has('KeyE') || waitUp) return;
    if (!held) {
      // a ball lying just in front of you: you take it on; else you scrape up a new one, if there's snow
      held = balls.find(b => { const d = 0.38 + b.r; return !b.below && !b.above && Math.hypot(p.x + fx0 * d - b.x, p.z + fz0 * d - b.z) < b.r + 0.35 && b.r < RMAX; }) || null;
      if (!held) {
        const x = p.x + fx0 * (0.38 + R0), z = p.z + fz0 * (0.38 + R0);
        if ((surface(x, z).snow || 0) < 0.05) return;
        held = make(x, z); settle(held);
      }
      track = {};
    }
    const b = held, d = 0.38 + b.r, tx = p.x + fx0 * d, tz = p.z + fz0 * d;
    const mx = tx - b.x, mz = tz - b.z, ds = Math.hypot(mx, mz);
    if (ds > 1.5) { b.x = tx; b.z = tz; settle(b); track = {}; return; }   // (turned on the spot: it comes round in front of you)
    if (ds < 1e-4) return;
    b.x = tx; b.z = tz;
    // Pushed ahead as you walk it rolls, however slowly; swung round beside you as you turn on the spot it only
    // skids: it doesn't grow and leaves no groove
    const rolling = walker.forwardSpeed > 0.12 && (mx * fx0 + mz * fz0) / ds > 0.2;
    // it grows by the snow it picks up just ahead of it: about 0.6 m of radius over 25 m of a field's snow, less
    // where it lies thin, nothing where a groove or a rut already took it
    const ux = mx / ds, uz = mz / ds, snow0 = snowLeft(b.x + ux * b.r * 0.6, b.z + uz * b.r * 0.6);
    if (rolling) b.r = Math.min(RMAX, b.r + ds * 0.026 * clamp(snow0 / 0.25, 0, 1));
    settle(b, snow0);
    // and it turns as it rolls, about the level axis across its way
    axis.set(mz / ds, 0, -mx / ds);
    b.mesh.quaternion.premultiply(spin.setFromAxisAngle(axis, ds / b.r));
    if (rolling) groove(b); else track = {};
    if (stackOn(b)) return;
    // a big ball is heavy work: you push it slowly
    const slow = 1 - 0.4 * clamp((b.r - 0.25) / 0.55, 0, 1);
    walker.v.x *= slow; walker.v.z *= slow;
  };
  // the balls lying about stop you like a post; the one you're rolling doesn't
  hooks.solids = list => { for (const b of balls) if (b !== held && !b.lift) list.push({ x: b.x, z: b.z, r: b.r * 0.92, top: b.y + b.r }); };
  game.snowballs = balls;
}
