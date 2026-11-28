// The cube planet: a 48 x 48 x 48 voxel grid, centred on the origin.
// One world unit is one block. Cell (x,y,z) covers [x-24, x-23] etc.
import { AIR, BLOOM, LOAM, BASALT, BARK, CANOPY, CRYSTAL, VENT, isSolid } from "./blocks.js";
import { fbm3, hash3, noise3 } from "./rng.js";

export const SIZE = 48; // blocks per edge
export const HALF = SIZE / 2;
export const CHUNK = 12; // chunks per axis: SIZE / CHUNK = 4
export const CHUNKS = SIZE / CHUNK;

const FACE_DEFS = [
  { name: "top", axis: 1, sign: 1 },
  { name: "under", axis: 1, sign: -1 },
  { name: "east", axis: 0, sign: 1 },
  { name: "west", axis: 0, sign: -1 },
  { name: "north", axis: 2, sign: 1 },
  { name: "south", axis: 2, sign: -1 },
];

// The two lateral axes used to address a point on a face.
const LATERAL = [[1, 2], [0, 2], [0, 1]];

export class World {
  constructor(seed) {
    this.seed = seed;
    this.data = new Uint8Array(SIZE * SIZE * SIZE);
    this.mined = 0;
    this.placed = 0;
    this.spawn = { x: 0, y: HALF + 3, z: 0 };
    this.trees = [];
    this.vents = [];
    this.crystalPoints = [];
    this.shards = [];
    this.airSources = [];
    this.#generate();
    this.#plantTrees();
    this.#placeVents();
    this.#findSpawn();
    this.#placeShards();
    this.#placeBeacon();
    this.#collectCrystalPoints();
    this.airSources = [
      ...this.vents.map((v) => ({ ...v, radius: 7 })),
      ...this.trees.map((t) => ({ ...t, radius: 5.5 })),
    ];
  }

  get(x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x >= SIZE || y >= SIZE || z >= SIZE) return AIR;
    return this.data[x + y * SIZE + z * SIZE * SIZE];
  }

  set(x, y, z, id) {
    if (x < 0 || y < 0 || z < 0 || x >= SIZE || y >= SIZE || z >= SIZE) return false;
    this.data[x + y * SIZE + z * SIZE * SIZE] = id;
    return true;
  }

  // World-space lookup; block units.
  solidAt(wx, wy, wz) {
    return isSolid(this.get(Math.floor(wx + HALF), Math.floor(wy + HALF), Math.floor(wz + HALF)));
  }

  blockAt(wx, wy, wz) {
    return this.get(Math.floor(wx + HALF), Math.floor(wy + HALF), Math.floor(wz + HALF));
  }

  // Distance from the planet centre, used for gravity and face naming.
  static faceOf(p) {
    const ax = Math.abs(p.x), ay = Math.abs(p.y), az = Math.abs(p.z);
    if (ay >= ax && ay >= az) return p.y >= 0 ? "top" : "under";
    if (ax >= az) return p.x >= 0 ? "east" : "west";
    return p.z >= 0 ? "north" : "south";
  }

  // ---- generation -------------------------------------------------------

  // A rounded cube: blend the cube radius (Chebyshev) with the sphere radius so
  // the six faces stay broad and flat while the twelve edges and eight corners
  // step down gently. Walking over an edge is then a slope of voxels.
  radiusAt(px, py, pz) {
    // Superellipsoid: a cube with soft corners and edges. p = 7 keeps each
    // face broad and nearly flat while the last few blocks round over.
    const ax = Math.abs(px), ay = Math.abs(py), az = Math.abs(pz);
    return Math.pow(ax ** 9 + ay ** 9 + az ** 9, 1 / 9);
  }

  // Inward direction of the planet's surface: the analytic gradient of the
  // shape above. It is the face normal in the middle of a face, rolls
  // smoothly through 45 degrees over an edge, and meets the radial direction
  // at the eight corners. Gravity follows this, so "down" is always into the
  // planet and the ground underfoot is level as the player walks a face and
  // over the rim onto the next.
  normalAt(p, out) {
    out = out || { x: 0, y: 0, z: 0 };
    const ax = Math.abs(p.x), ay = Math.abs(p.y), az = Math.abs(p.z);
    let gx = Math.sign(p.x) * ax ** 8;
    let gy = Math.sign(p.y) * ay ** 8;
    let gz = Math.sign(p.z) * az ** 8;
    const gl = Math.hypot(gx, gy, gz);
    if (gl === 0) {
      out.x = 0; out.y = 1; out.z = 0;
      return out;
    }
    out.x = gx / gl;
    out.y = gy / gl;
    out.z = gz / gl;
    return out;
  }

  surfaceAt(px, py, pz) {
    const h = fbm3(px * 0.062 + 11.3, py * 0.062 + 4.7, pz * 0.062 + 19.1, this.seed);
    return 20.6 + h * 2.0;
  }

  #generate() {
    const seed = this.seed;
    for (let z = 0; z < SIZE; z++) {
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const px = x + 0.5 - HALF, py = y + 0.5 - HALF, pz = z + 0.5 - HALF;
          const surface = this.surfaceAt(px, py, pz);
          const depth = surface - this.radiusAt(px, py, pz);
          if (depth <= 0) continue;

          let id;
          if (depth < 0.95) id = BLOOM;
          else if (depth < 3.4) id = LOAM;
          else id = BASALT;

          // Star-crystal veins: sinuous pockets that surface here and there.
          const vein = noise3(px * 0.17, py * 0.17, pz * 0.17, seed + 91);
          const core = noise3(px * 0.05, py * 0.05, pz * 0.05, seed + 55);
          if (id === BASALT && vein > 0.63 && core > 0.44) id = CRYSTAL;
          else if (id === BLOOM && vein > 0.8 && hash3(x, y, z, seed + 31) < 0.35) id = CRYSTAL;

          this.data[x + y * SIZE + z * SIZE * SIZE] = id;
        }
      }
    }
  }

  // Trees grow outward along whichever axis their face points at, so the
  // underside of the planet gets forests too.
  #plantTrees() {
    const seed = this.seed;
    for (let z = 0; z < SIZE; z++) {
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          if (this.get(x, y, z) !== BLOOM) continue;
          const px = x + 0.5 - HALF, py = y + 0.5 - HALF, pz = z + 0.5 - HALF;
          const ax = Math.abs(px), ay = Math.abs(py), az = Math.abs(pz);
          let dx = 0, dy = 0, dz = 0;
          if (ay >= ax && ay >= az) dy = py >= 0 ? 1 : -1;
          else if (ax >= az) dx = px >= 0 ? 1 : -1;
          else dz = pz >= 0 ? 1 : -1;

          // Only on an exposed surface, and keep trunks off the very edges.
          if (this.get(x + dx, y + dy, z + dz) !== AIR) continue;
          if (Math.max(ax, ay, az) > HALF - 3) continue;
          if (hash3(x, y, z, seed + 4242) > 0.0045) continue;

          const height = 2 + Math.floor(hash3(x, y, z, seed + 77) * 3);
          let tx = x, ty = y, tz = z;
          for (let i = 0; i < height; i++) {
            tx += dx; ty += dy; tz += dz;
            if (this.get(tx, ty, tz) !== AIR) break;
            this.set(tx, ty, tz, BARK);
          }
          this.trees.push({
            x: tx + 0.5 - HALF,
            y: ty + 0.5 - HALF,
            z: tz + 0.5 - HALF,
          });
          // Crown: a chunky cap, square at the bottom and rounded on top.
          const put = (lx, ly, lz) => {
            if (this.get(lx, ly, lz) === AIR) this.set(lx, ly, lz, CANOPY);
          };
          for (let oy = 0; oy <= 2; oy++) {
            const r = oy === 2 ? 0 : 1;
            for (let oz = -r; oz <= r; oz++) {
              for (let ox = -r; ox <= r; ox++) {
                if (r === 1 && Math.abs(ox) === 1 && Math.abs(oz) === 1) continue;
                put(tx + ox, ty + oy, tz + oz);
              }
            }
          }
        }
      }
    }
  }

  // Cell on a face at lateral offsets (u, v), found by scanning inward from
  // the face's outer shell. Returns the cell, its outer surface point and the
  // outward normal.
  #surfacePoint(def, u, v) {
    const [la, lb] = LATERAL[def.axis];
    const a = Math.max(1, Math.min(SIZE - 2, Math.round(HALF + u)));
    const b = Math.max(1, Math.min(SIZE - 2, Math.round(HALF + v)));
    const fixed = def.sign > 0 ? SIZE - 1 : 0;
    const step = -def.sign;
    for (let i = 0; i < SIZE; i++) {
      const f = fixed + step * i;
      const c = [0, 0, 0];
      c[def.axis] = f;
      c[la] = a;
      c[lb] = b;
      if (isSolid(this.get(c[0], c[1], c[2]))) {
        const out = [0, 0, 0];
        out[def.axis] = def.sign;
        return {
          cell: { x: c[0], y: c[1], z: c[2] },
          out: { x: out[0], y: out[1], z: out[2] },
          surface: {
            x: c[0] + 0.5 - HALF + out[0] * 0.5,
            y: c[1] + 0.5 - HALF + out[1] * 0.5,
            z: c[2] + 0.5 - HALF + out[2] * 0.5,
          },
        };
      }
    }
    return null;
  }

  // Air vents: little ringed grates punched into exposed crust. They are
  // oxygen sources, and they give the faces a landmark to navigate by.
  #placeVents() {
    for (let i = 0; i < FACE_DEFS.length + 1; i++) {
      const def = FACE_DEFS[i % FACE_DEFS.length];
      const ring = i >= FACE_DEFS.length ? 1 : 0;
      const spread = HALF - 6;
      const u = (hash3(i, ring, 3, this.seed + 901) * 2 - 1) * spread;
      const v = (hash3(i, 11, ring, this.seed + 977) * 2 - 1) * spread;
      const hit = this.#surfacePoint(def, u, v);
      if (!hit) continue;
      const [la, lb] = LATERAL[def.axis];
      const spots = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [du, dv] of spots) {
        const p = this.#surfacePoint(def, u + du, v + dv);
        if (!p) continue;
        const id = this.get(p.cell.x, p.cell.y, p.cell.z);
        if (id === BLOOM || id === LOAM || id === BASALT) {
          this.set(p.cell.x, p.cell.y, p.cell.z, VENT);
        }
      }
      void la; void lb;
      this.vents.push({
        face: def.name,
        x: hit.surface.x + hit.out.x * 0.4,
        y: hit.surface.y + hit.out.y * 0.4,
        z: hit.surface.z + hit.out.z * 0.4,
      });
    }
  }

  // One star shard hidden on each face, resting in a little pocket of crystal.
  #placeShards() {
    for (let i = 0; i < FACE_DEFS.length; i++) {
      const def = FACE_DEFS[i];
      const spread = HALF - 7;
      let hit = null;
      let u = 0, v = 0;
      for (let attempt = 0; attempt < 12 && !hit; attempt++) {
        u = (hash3(i, attempt, 5, this.seed + 1201) * 2 - 1) * spread;
        v = (hash3(i, attempt, 9, this.seed + 1301) * 2 - 1) * spread;
        // Keep the top-face shards away from the spawn and the beacon.
        if (def.name === "top" && Math.abs(u) < 5 && Math.abs(v) < 5) continue;
        hit = this.#surfacePoint(def, u, v);
      }
      if (!hit) continue;
      this.shards.push({
        face: def.name,
        x: hit.surface.x + hit.out.x * 1.2,
        y: hit.surface.y + hit.out.y * 1.2,
        z: hit.surface.z + hit.out.z * 1.2,
        out: hit.out,
        collected: false,
      });
    }
  }

  #placeBeacon() {
    const hit = this.#surfacePoint(FACE_DEFS[0], 7, -4);
    this.beacon = hit
      ? { pos: hit.surface, cell: hit.cell, out: hit.out, face: "top" }
      : { pos: { x: 0, y: HALF, z: 0 }, cell: null, out: { x: 0, y: 1, z: 0 }, face: "top" };
  }

  // Exposed crystal faces, so the renderer can make them glimmer.
  #collectCrystalPoints() {
    const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    for (let z = 0; z < SIZE; z++) {
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          if (this.get(x, y, z) !== CRYSTAL) continue;
          for (const [dx, dy, dz] of dirs) {
            if (this.get(x + dx, y + dy, z + dz) !== AIR) continue;
            this.crystalPoints.push({
              x: x + 0.5 - HALF + dx * 0.58,
              y: y + 0.5 - HALF + dy * 0.58,
              z: z + 0.5 - HALF + dz * 0.58,
            });
            break;
          }
          if (this.crystalPoints.length > 2400) return;
        }
      }
    }
  }

  #findSpawn() {
    const x = HALF, z = HALF;
    for (let y = SIZE - 1; y >= 0; y--) {
      if (isSolid(this.get(x, y, z))) {
        this.spawn = { x: x + 0.5 - HALF, y: y + 1 - HALF + 0.15, z: z + 0.5 - HALF };
        return;
      }
    }
  }

  // ---- editing ----------------------------------------------------------

  remove(x, y, z) {
    const id = this.get(x, y, z);
    if (!isSolid(id)) return 0;
    this.set(x, y, z, AIR);
    this.mined++;
    return id;
  }

  place(x, y, z, id) {
    if (this.get(x, y, z) !== AIR) return false;
    this.set(x, y, z, id);
    this.placed++;
    return true;
  }

  // ---- picking ----------------------------------------------------------

  // Voxel DDA. Returns the first solid cell, the face normal we entered by,
  // and the exact hit point for effects.
  raycast(origin, dir, maxDist = 6) {
    let x = Math.floor(origin.x + HALF);
    let y = Math.floor(origin.y + HALF);
    let z = Math.floor(origin.z + HALF);
    const stepX = dir.x > 0 ? 1 : -1;
    const stepY = dir.y > 0 ? 1 : -1;
    const stepZ = dir.z > 0 ? 1 : -1;
    const tDeltaX = dir.x === 0 ? Infinity : Math.abs(1 / dir.x);
    const tDeltaY = dir.y === 0 ? Infinity : Math.abs(1 / dir.y);
    const tDeltaZ = dir.z === 0 ? Infinity : Math.abs(1 / dir.z);
    const ox = origin.x + HALF, oy = origin.y + HALF, oz = origin.z + HALF;
    let tMaxX = dir.x === 0 ? Infinity : ((stepX > 0 ? x + 1 - ox : ox - x) / Math.abs(dir.x));
    let tMaxY = dir.y === 0 ? Infinity : ((stepY > 0 ? y + 1 - oy : oy - y) / Math.abs(dir.y));
    let tMaxZ = dir.z === 0 ? Infinity : ((stepZ > 0 ? z + 1 - oz : oz - z) / Math.abs(dir.z));

    let nx = 0, ny = 0, nz = 0;
    let t = 0;
    for (let i = 0; i < 400; i++) {
      if (this.get(x, y, z) !== AIR) {
        return {
          x, y, z,
          id: this.get(x, y, z),
          nx, ny, nz,
          dist: t,
          point: { x: origin.x + dir.x * t, y: origin.y + dir.y * t, z: origin.z + dir.z * t },
        };
      }
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX; t = tMaxX; tMaxX += tDeltaX; nx = -stepX; ny = 0; nz = 0;
      } else if (tMaxY < tMaxZ) {
        y += stepY; t = tMaxY; tMaxY += tDeltaY; nx = 0; ny = -stepY; nz = 0;
      } else {
        z += stepZ; t = tMaxZ; tMaxZ += tDeltaZ; nx = 0; ny = 0; nz = -stepZ;
      }
      if (t > maxDist) return null;
    }
    return null;
  }

  // Solid test used by collision: a cell counts if it is inside the grid.
  cellSolid(x, y, z) {
    return isSolid(this.get(x, y, z));
  }
}
