// Snow pits and banks (winter edition) as plain arrays, no three.js: the bake workers build the old ruts of every
// track and the plough's banks along the roads with them, fx.js the fresh grooves of a tyre or a boot.
//
// A pit is a floor at some depth under the snow's surface, walls leaning in from the surface down to it, and an
// invisible lid at the surface. The terrain's snow is one solid sheet, so the opening is kept free of it by the
// drawing order alone (snowmat.js): pit insides first, then the lid (depth only), then the ground, which fails
// its depth test under the lid and leaves the inside showing there; outside the opening the ground covers it.

export const LID_V = 6, PIT_V = 30, LIP = 0.06;   // (the lid sits a little proud: the ground mesh is coarser than the true height)
export const SNOW = [0.74, 0.77, 0.83];

const set3 = (a, i, x, y, z) => { a[i * 3] = x; a[i * 3 + 1] = y; a[i * 3 + 2] = z; };

// One pit into the arrays: its lid at vertex lv of lid[], its inside at vertex pv of pos/nor/col.
// q: the top outline [a-left, a-right, b-left, b-right] as [x, y, z] (y the snow's surface there), f the floor
// outline the same way; endA / endB close that end with a wall; floorCol the floor's colour (linear rgb); lip how
// far the lid stands proud of the surface (more over rough ground, where the mesh strays from the true height).
export function writePit(lid, lv, pos, nor, col, pv, q, f, endA, endB, floorCol, lip = LIP, wallLo = null, wallHi = SNOW, soft = 0) {
  for (const j of [0, 2, 1, 1, 2, 3]) set3(lid, lv++, q[j][0], q[j][1] + lip, q[j][2]);
  let v = pv;
  // k: one colour for the face, or one per corner ([ka, kb, kc])
  const tri = (a, b, c, k) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }   // (every face of a pit is seen from above, from inside it)
    // soft: the normal bent toward the sky, so a wall facing the low sun doesn't blaze out of the snow round it
    if (soft) { const l0 = Math.hypot(nx, ny, nz) || 1; nx /= l0; ny = ny / l0 + soft * 2; nz /= l0; }
    const l = Math.hypot(nx, ny, nz) || 1;
    const per = Array.isArray(k[0]);
    [a, b, c].forEach((p, m) => { const kk = per ? k[m] : k; set3(pos, v, p[0], p[1], p[2]); set3(nor, v, nx / l, ny / l, nz / l); set3(col, v, kk[0], kk[1], kk[2]); v++; });
  };
  const quad = (a, b, c, d, k) => { if (Array.isArray(k[0])) { tri(a, b, c, [k[0], k[1], k[2]]); tri(c, b, d, [k[2], k[1], k[3]]); } else { tri(a, b, c, k); tri(c, b, d, k); } };
  // a groove is darker toward its floor: the sky only reaches down into it through the opening
  // (wallLo: the colour at the foot of the walls, for ruts dirtied down to the earth)
  // (floorCol: one colour, or one per floor corner [a-left, a-right, b-left, b-right], for a floor that changes
  // smoothly along the way; wallHi the colour at the top of the walls)
  const lo = wallLo || SNOW.map(c => c * 0.62), wall = [wallHi, wallHi, lo, lo];
  const top = j => [q[j][0], q[j][1] + lip, q[j][2]];
  quad(f[0], f[1], f[2], f[3], floorCol);
  quad(top(0), top(2), f[0], f[2], wall);   // left wall
  quad(top(1), top(3), f[1], f[3], wall);   // right wall
  if (endA) quad(top(0), top(1), f[0], f[1], wall); else quad(f[0], f[0], f[0], f[0], SNOW);
  if (endB) quad(top(2), top(3), f[2], f[3], wall); else quad(f[0], f[0], f[0], f[0], SNOW);
}

// The corners of one stretch of a groove from point a to point b (each { x, y, z, nx, nz, d }: the surface
// there, the unit normal across the way, the depth), halfW the half width at the top, the floor a little narrower.
export function grooveCorners(a, b, halfW, floorK = 0.8) {
  const h = halfW, hf = halfW * floorK;
  const q = [[a.x + a.nx * h, a.y, a.z + a.nz * h], [a.x - a.nx * h, a.y, a.z - a.nz * h], [b.x + b.nx * h, b.y, b.z + b.nz * h], [b.x - b.nx * h, b.y, b.z - b.nz * h]];
  const f = [[a.x + a.nx * hf, a.y - a.d, a.z + a.nz * hf], [a.x - a.nx * hf, a.y - a.d, a.z - a.nz * hf], [b.x + b.nx * hf, b.y - b.d, b.z + b.nz * hf], [b.x - b.nx * hf, b.y - b.d, b.z - b.nz * hf]];
  return [q, f];
}

// The plough's bank along a road edge: a ribbon of cross-sections at these distances from the road's middle,
// dense on the steep face, the height of each from world.js bankAt (js/winter.js SEASON.plough), so the picture is
// exactly what the wheels stand on. The last one is put on the snow lying on the field beyond it.
// (the sampled centre line can sit ~half a metre off the true middle, so the sections reach well past both ends)
export const BANK = [4.2, 4.4, 4.55, 4.7, 4.85, 5.0, 5.16, 5.34, 5.55, 5.8, 6.08, 6.38, 6.7, 7.0, 7.3, 7.6, 7.9];
// the face the blade pushed: grey slush with grit at the foot, cleaner toward the crest; the rest white
export const SLUSH = [0.36, 0.355, 0.35], SLUSH_HI = [0.6, 0.61, 0.64];
// the old ruts of a track: the traffic wore them down to the frozen earth, a churned mix of soil and dirty snow
// (the pit material is lit much brighter than the ground's own shader, ~3× with the winter bounce: hence so dark)
export const RUT_EARTH = [0.045, 0.031, 0.022], RUT_DIRT = [0.12, 0.108, 0.1];
