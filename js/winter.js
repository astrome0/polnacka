// Zimní edice (winter edition): upload this one file for the holidays and delete it after.
// Without it the game is the summer one; with it the land is under snow. It's loaded twice, by the game
// (js/main.js) and by every bake worker (js/worker.js), so it must not import three.js (a worker can't
// resolve it): only world.js here, and whatever the game hands to main() below.
import { SEASON, KIND, noise, fbm, forestType, FOREST } from './world.js';

const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Snow over the finished summer ground sample S (world.js surface). I: where it lies (distance to the
// asphalt md and to a track pd, the slope up, past a stream's bank edge, bog ms, village va).
// cover 0..1 is how much of the summer colour the snow hides; the physics gets the grip of what's on top.
// S.snow: how deep the snow is here, metres; the tyres sink through most of it (physics.js), and their prints
// are drawn as grooves of about that depth (terrain.js ground shader)
function snow(S, x, z, I) {
  const k = S.kind;
  S.snow = 0;
  // still water is frozen (world.js ground() puts the wheels on top of it): glass-smooth ice, no mud.
  // A stream's bed under running water stays as it was.
  if (I.water && I.edge < 0) {
    if (I.water === 3 || I.water === 4) { S.mu = 0.12; S.rough = 0.002; S.drag = 0; S.mud = 0; S.mudV = 0; S.pud = 0; S.rut = 0; if (k !== KIND.REED) S.crop = 0; }
    return;
  }
  if (k === KIND.BED) return;
  const fine = noise(x * 0.6 + 3, z * 0.6 - 7), n = noise(x * 0.031 + 7, z * 0.031 - 3);
  const drift = fbm(x * 0.008 + 11, z * 0.008 - 5, 2);
  let cover = 0.94, mu = 0.5, drag = 0.02, keepCrop = false, rutDark = 0, depth = 0.3;
  if (k === KIND.ROAD) {
    // the asphalt is ploughed and gritted: wet and dark in the lanes, grey slush toward the edges
    const slush = sstep(2.9, 4.4, I.md + fine * 0.25);
    cover = 0.04 + 0.62 * slush + 0.1 * sstep(0.25, 0.6, n) * (1 - slush);
    S.r *= 0.8; S.g *= 0.8; S.b *= 0.82;
    mu = mix(0.86, 0.62, slush);
    // black ice: stretches of a few tens of metres where the road looks only wet and holds like glass
    const ice = sstep(0.36, 0.46, noise(x * 0.017 + 5.3, z * 0.017 - 9.1)) * (1 - slush);
    if (ice > 0) { mu = mix(mu, 0.24, ice); S.r *= 1 - 0.12 * ice; S.g *= 1 - 0.12 * ice; S.b *= 1 - 0.08 * ice; }
    drag = 0; depth = 0.02;
  } else if (k === KIND.PATH) {
    if (I.md < 6) {
      // the road's shoulder: the snow the plough threw off, piled up
      cover = 0.96; mu = 0.55; depth = 0.26;
    } else {
      // a track: as deep as the land round it (a field's or a forest's snow), so it lies level with it; its
      // two ruts are real grooves (worker.js / pits.js), cut into it where everyone before you drove
      const rut = Math.exp(-(((I.pd - 0.95) / 0.3) ** 2));
      cover = 0.98; mu = mix(0.5, 0.6, rut);
      drag = 0.012;
      depth = I.cell === KIND.FOREST ? (forestType(x, z) === FOREST.SPRUCE ? 0.14 : 0.22) : 0.3;
    }
  } else if (k === KIND.FOREST) {
    // the canopy holds some of it up, under the spruces most, but the floor is still white; only round the
    // trunks and in patches under the thickest spruce does the litter show through
    const ft = forestType(x, z);
    cover = (ft === FOREST.SPRUCE ? 0.76 : ft === FOREST.BIRCH ? 0.92 : 0.86) + 0.1 * drift + 0.06 * fine;
    mu = 0.55; drag = 0.03; keepCrop = fine > 0.12; depth = ft === FOREST.SPRUCE ? 0.14 : 0.22;
  } else if (k === KIND.PLOUGH) {
    // the furrows only just show through
    cover = 0.9 + 0.06 * fine; mu = 0.5; drag = 0.06;
  } else if (k === KIND.REED || k === KIND.FORD) {
    cover = k === KIND.FORD ? 0.4 : 0.75; keepCrop = k === KIND.REED; mu = 0.55; depth = k === KIND.FORD ? 0 : 0.16;
  } else if (k === KIND.MEADOW || k === KIND.VERGE || k === KIND.BANK || k === KIND.MARSH) {
    // a proper blanket; only the odd tall stalk stands up out of it
    cover = 0.97 - 0.04 * Math.max(0, fine); keepCrop = fine > 0.42 || (k === KIND.MARSH && fine > 0.25); drag = 0.055;
  } else {
    // the fields: one even white sheet, the crests a shade thinner where the wind took it
    cover = 0.99 - 0.04 * sstep(0.1, 0.5, drift); drag = 0.06; depth = 0.32 - 0.08 * sstep(0.1, 0.5, drift);
  }
  // nothing holds on the steep faces up in the range
  if (I.up !== undefined) cover *= sstep(0.5, 0.78, I.up);
  cover = Math.min(1, Math.max(0, cover));
  // the snow itself: white, a little blue where the wind scoured it thin, never one flat colour
  const v = 226 + fine * 8 + drift * 10;
  S.r = mix(S.r, v - 6, cover); S.g = mix(S.g, v - 2, cover); S.b = mix(S.b, v + 6, cover);
  if (rutDark) { S.r = mix(S.r, 96, rutDark); S.g = mix(S.g, 88, rutDark); S.b = mix(S.b, 78, rutDark); }
  if (!keepCrop) S.crop = 0;
  // frozen ground: no mud anywhere, the grip is the snow's
  S.mud = 0; S.mudV = 0; S.pud = 0; S.rut = 0;
  S.mu = Math.min(S.mu, mu * (0.92 + 0.08 * (1 - cover)) + (1 - cover) * 0.1 * S.mu);
  S.drag = Math.max(S.drag, drag);
  S.snow = depth * cover;
  // under the plough's bank (world.js bankAt, drawn by worker.js as a mesh of its own) the ground's snow is kept
  // low and smooth, so the coarse terrain mesh stays tucked under the bank and never pokes through it
  // (and nothing stands up out of it: the dry grass would poke through the bank)
  // A wheel on the bank climbs it (world.js ground()) and the heaped snow holds it back like the deepest drift.
  if (I.bank > 0) { S.snow = Math.min(S.snow, 0.27 * sstep(5.1, 7.1, I.md)); S.crop = 0; if (I.bank > 0.12) { S.drag = Math.max(S.drag, 0.09); S.mu = Math.min(S.mu, 0.5); } }
}

// The bank the plough threw up along the asphalt, metres over the ground at md metres from the road's middle:
// a steep face of slush rising from the tarmac's edge, a rounded crest ~half a metre high, the far side running
// down to the depth of the snow on the field. Its height drifts gently over tens of metres, never in lumps.
// (world.js bankAt; it carries the wheels and the boots too)
const PLOUGH_END = 7.1;
SEASON.plough = (md, along) => {
  if (md < 4.45 || md >= PLOUGH_END) return 0;
  // (swells of a few metres, the crest wandering in and out a little: a heap the blade left, not a pipe; nothing
  // shorter than ~2 m, the sections are 0.6 m apart and anything finer turns into steps)
  const H = 0.5 * (0.86 + 0.22 * noise(along * 0.03 + 2.1, 7.7) + 0.16 * noise(along * 0.21 - 4.4, 1.3) + 0.07 * noise(along * 0.45 + 9, md * 0.6));
  const c = 5.3 + 0.3 * noise(along * 0.12 + 5.5, 3.3);
  const rise = sstep(4.45, c, md), fall = 1 - 0.47 * sstep(c + 0.1, 7.0, md);
  return H * rise * fall * (1 + 0.1 * noise(along * 0.3 - 2, md * 1.1));
};
SEASON.ploughEnd = PLOUGH_END;

SEASON.name = 'winter';
SEASON.surface = snow;
// tufts that don't belong in December (crop atlas cells): wheat, rape, young cereal, flowers, wood
// anemone, cotton grass. The dry grass and the reeds stay, frosted white by the ground under them.
// In the forest the green undergrowth is gone too (blueberry, bramble, nettles, forest grass, bracken,
// anemone); the dead fern and twigs stay, tinted white by the snow, and so do the spruce saplings.
SEASON.noTuft = new Set([0, 1, 2, 4, 5, 8, 9, 10, 11, 12, 15, 19]);   // (5: the fern lies flat under the snow)
// no mushrooms in December
SEASON.noMushrooms = true;
// nor cones lying on top of the snow
SEASON.noCones = true;
// snow on the upper side of the spruce boughs (flora.js leaf shader)
SEASON.leafSnow = true;
// still water freezes: the bog pools and the ditches carry a car and a walker, the rivers and creeks still run
SEASON.frozen = true;

// The trees (main thread only, called by flora.js before it bakes the far cards). The crowns keep their
// shape; only the foliage atlas changes: the broadleaves stand bare, a fan of twigs where the leaves were,
// a little snow along the thicker branches; the spruce and dwarf pine keep their needles, snow lying on
// the upper side of every bough. Cells as in textures.js makeLeafAtlas: 0 beech, 1 spruce, 2 birch, 3 oak.
SEASON.leafAtlas = (THREE, summer) => {
  const old = summer.image, S = old.width / 2, c = document.createElement('canvas');
  c.width = old.width; c.height = old.height;
  const x = c.getContext('2d');
  const R = (a, b) => a + Math.random() * (b - a);
  // a twig fan grown from the bottom middle, each branch splitting into two or three thinner ones
  const twigs = (ci, cj, col, thick, spread, droop, snowy, bases = 5) => {
    x.save(); x.beginPath(); x.rect(ci * S, cj * S, S, S); x.clip(); x.translate(ci * S, cj * S);
    x.lineCap = 'round';
    const branch = (px, py, a, len, w, depth) => {
      const ex = px + Math.cos(a) * len, ey = py - Math.sin(a) * len + droop * len * (1 - depth / 6);
      const mx = (px + ex) / 2 + R(-len, len) * 0.12, my = (py + ey) / 2 + R(-len, len) * 0.12;
      x.strokeStyle = col; x.lineWidth = w;
      x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(mx, my, ex, ey); x.stroke();
      if (snowy && w > 3 && Math.random() < 0.55) {
        x.strokeStyle = 'rgba(236,240,246,.95)'; x.lineWidth = w * 0.55;
        x.beginPath(); x.moveTo(px, py - w * 0.45); x.quadraticCurveTo(mx, my - w * 0.45, ex, ey - w * 0.4); x.stroke();
      }
      if (depth <= 0) return;
      const kids = Math.random() < 0.4 ? 3 : 2;
      for (let k = 0; k < kids; k++) branch(ex, ey, a + R(-spread, spread), len * R(0.62, 0.8), Math.max(1.4, w * 0.66), depth - 1);
    };
    for (let i = 0; i < bases; i++) branch(S / 2 + R(-S * 0.18, S * 0.18), S * R(0.82, 0.98), Math.PI / 2 + R(-0.9, 0.9), S * R(0.16, 0.24), thick, 5);
    x.restore();
  };
  // airy fans of fine grey twigs: the sky has to show through a bare crown (the boughs are real geometry)
  twigs(0, 0, '#6f685f', 4.5, 0.7, 0.06, true, 3);   // beech: smooth silver-grey
  twigs(0, 1, '#6a4c40', 2.6, 0.5, 0.22, false, 2);  // birch: thin red-brown twigs hanging down
  twigs(1, 1, '#4f463c', 5, 0.95, 0.02, true, 3);    // oak: darker, crooked, wide-spreading
  // The spruce bough stays green: the snow on it is drawn by the leaf shader on the side of each card
  // that faces the sky (flora.js uSnow), so from under the tree the needles stay dark. Here only a thin
  // white crest along the bough's top outline, which is what the far cards (baked from this) show.
  x.drawImage(old, S, 0, S, S, S, 0, S, S);
  const d = x.getImageData(S, 0, S, S), a = d.data, B = 12, N = S / B;
  // the needles, coarse: a 12 px block is solid when it's mostly needles
  const solid = new Uint8Array(N * N);
  for (let bi = 0; bi < N; bi++) for (let bj = 0; bj < N; bj++) {
    let n = 0;
    for (let i = 0; i < B; i += 3) for (let j = 0; j < B; j += 3) if (a[((bj * B + j) * S + bi * B + i) * 4 + 3] > 128) n++;
    solid[bj * N + bi] = n > 8 ? 1 : 0;
  }
  x.save(); x.beginPath(); x.rect(S, 0, S, S); x.clip(); x.translate(S, 0);
  // a solid block with air above it is the top of a tier: a pad of snow lies along it
  for (let bi = 0; bi < N; bi++) for (let bj = 0; bj < N; bj++) {
    if (!solid[bj * N + bi] || (bj > 0 && solid[(bj - 1) * N + bi]) || Math.random() < 0.2) continue;
    x.fillStyle = `rgba(${R(228, 242) | 0},${R(232, 246) | 0},${R(240, 252) | 0},1)`;
    x.beginPath(); x.ellipse(bi * B + B / 2, bj * B + R(4, 8), R(7, 11), R(3.5, 6), 0, 0, 7); x.fill();
  }
  x.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = summer.colorSpace; t.anisotropy = summer.anisotropy; t.generateMipmaps = true; t.minFilter = summer.minFilter; t.magFilter = summer.magFilter;
  return t;
};

// The tufts (main thread, terrain.js, before any chunk is drawn): the bog's sedge and reeds and the reedmace
// keep their own colours in the summer atlas, all green. In December they're straw: their cells are
// recoloured, keeping the drawing's light and shade (canvas 'color' blend). Cells 16-18, row 4 of a 4×5 grid.
SEASON.cropAtlas = (THREE, summer) => {
  const old = summer.image, S = old.width / 4, c = document.createElement('canvas');
  c.width = old.width; c.height = old.height;
  const x = c.getContext('2d');
  x.drawImage(old, 0, 0);
  // (and the grass, cells 3 and 7: tinted by the ground under it, so it would come out green wherever the
  // snow lies thin, in the forest; as straw it's last year's dry grass over the snow)
  for (const [cell, col] of [[16, '#b49a62'], [17, '#a08a5c'], [18, '#b8a070'], [3, '#cdbb94'], [7, '#cbb791'], [5, '#8c6a46']]) {   // (5: the fern, dead and rust-brown)
    const i = cell % 4, j = Math.floor(cell / 4);
    x.save(); x.beginPath(); x.rect(i * S, j * S, S, S); x.clip();
    // only where something is drawn: the blend keeps the alpha, then the transparent gaps are restored
    x.globalCompositeOperation = 'color'; x.fillStyle = col; x.fillRect(i * S, j * S, S, S);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(old, i * S, j * S, S, S, i * S, j * S, S, S);
    x.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = summer.colorSpace; t.anisotropy = summer.anisotropy; t.generateMipmaps = true; t.minFilter = summer.minFilter;
  return t;
};

// what the weathers are called in winter (main.js WEATHERS: clear, fog, drizzle, rain, storm), and the
// names the clock in the corner gives the weather where you are (main.js wxName)
export const weatherNames = ['Jasno', 'Mrazivá mlha', 'Poprašek', 'Sněžení', 'Vánice'];
export const nameMap = { 'Déšť': 'Sněžení', 'Mrholení': 'Poprašek', 'Bouřka': 'Vánice', 'Mlha': 'Mrazivá mlha', 'Bouřka v dálce': 'Vánice v dálce', 'Kroupy': 'Krupky' };

// The game's side of it (main thread only): snow falls instead of rain, and the light is December's.
export async function main(game) {
  game.season = 'winter';
  // snowflakes: the rain's machine, slow and white, short streaks drawn as fat dots
  const r = game.rain;
  r.snow = true;
  // (a smaller box round the camera: the same number of flakes stands much thicker than the rain did)
  r.mat.uniforms.uStreak.value = 0.012; r.mat.uniforms.uPx.value = 4.6; r.mat.uniforms.uBox.value = 17;
  // the sun stays low all day, its light paler and colder; the snow throws a lot of light back up
  const sky = await import('./sky.js');
  for (const k of sky.DAY) if (k.elev > 20) k.elev = 13;
  const [, SUNNY, , NIGHT] = sky.PRESETS;
  for (const p of sky.PRESETS) p.hemiGnd = p.hemiGnd.map((v, i) => v * 1.7 + (p === NIGHT ? 0 : [0.06, 0.07, 0.1][i]));
  Object.assign(SUNNY, { elev: 13, sun: [2.6, 2.35, 2.0], sunI: SUNNY.sunI * 0.85, hemiSky: [0.64, 0.76, 1.04] });
  const G = game.G;
  game.sky.update(G.hour ?? 10, G.rain ?? 0, G.fog ?? 0, true);
  // snowballs and snowmen (js/snowman.js: three.js, so only here on the main thread, never in a worker)
  if (game.hooks) (await import('./snowman.js')).snowman(game);
  // and the blizzard: whiteouts, powder blown along the ground, drifts across the roads (js/blizzard.js)
  if (game.hooks) (await import('./blizzard.js')).blizzard(game);
}
