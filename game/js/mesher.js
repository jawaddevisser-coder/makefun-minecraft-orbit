// Turns the voxel grid into render geometry, one chunk at a time.
// Only faces that touch air are emitted. Per-corner ambient occlusion (with an
// AO-aware quad diagonal), colour jitter and a second additive pass for
// self-lit blocks keep the stepped voxel surfaces readable — even on the night
// side of the planet.
import * as THREE from "three";
import { AIR, BLOCKS, blockGlow, blockEmissive } from "./blocks.js";
import { CHUNK, CHUNKS, HALF, SIZE } from "./world.js";
import { hash3 } from "./rng.js";
import { tileUv } from "./atlas.js";

// Face shading for the six world-space normals (light comes from above).
const SHADE = {
  "0,1,0": 1.0,
  "0,-1,0": 0.46,
  "1,0,0": 0.86,
  "-1,0,0": 0.7,
  "0,0,1": 0.8,
  "0,0,-1": 0.64,
};

const AO = [0.58, 0.74, 0.88, 1.0];

const AXES = [
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, 0, 1),
];

// Six faces: normal axis + sign, plus the two tangent axes chosen so that
// cross(t1, t2) === normal (keeps the winding counter-clockwise when seen from
// outside, so back faces can be culled).
const FACES = (() => {
  const out = [];
  for (let a = 0; a < 3; a++) {
    for (const s of [1, -1]) {
      const n = AXES[a].clone().multiplyScalar(s);
      const t1 = AXES[(a + 1) % 3];
      const t2 = new THREE.Vector3().crossVectors(n, t1);
      out.push({ n, t1, t2, key: `${n.x},${n.y},${n.z}` });
    }
  }
  return out;
})();

// Offsets used to sample the four corners of a face in the air cell in front
// of it: [t1, t2] for each vertex.
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]];

export class PlanetMesh {
  constructor(world, scene, texture) {
    this.world = world;
    this.scene = scene;
    // Front faces only: winding is outward for every face, so culling back
    // faces roughly halves the planet's fill cost.
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true, map: texture });
    // Self-lit blocks get a second, unlit additive pass so crystals still
    // glow when they sit on the night side of the planet.
    this.glowMaterial = new THREE.MeshBasicMaterial({
      vertexColors: true,
      map: texture,
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.group = new THREE.Group();
    this.group.name = "planet";
    scene.add(this.group);
    this.meshes = new Array(CHUNKS * CHUNKS * CHUNKS).fill(null);
    this.glowMeshes = new Array(CHUNKS * CHUNKS * CHUNKS).fill(null);
    this.buildAll();
  }

  buildAll() {
    for (let cz = 0; cz < CHUNKS; cz++)
      for (let cy = 0; cy < CHUNKS; cy++)
        for (let cx = 0; cx < CHUNKS; cx++)
          this.rebuild(cx + cy * CHUNKS + cz * CHUNKS * CHUNKS);
  }

  // Rebuild the chunk holding a cell, plus any neighbour the cell touches.
  rebuildAround(x, y, z) {
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), cz = Math.floor(z / CHUNK);
    const xs = new Set([cx]), ys = new Set([cy]), zs = new Set([cz]);
    if (x % CHUNK === 0 && cx > 0) xs.add(cx - 1);
    if (x % CHUNK === CHUNK - 1 && cx < CHUNKS - 1) xs.add(cx + 1);
    if (y % CHUNK === 0 && cy > 0) ys.add(cy - 1);
    if (y % CHUNK === CHUNK - 1 && cy < CHUNKS - 1) ys.add(cy + 1);
    if (z % CHUNK === 0 && cz > 0) zs.add(cz - 1);
    if (z % CHUNK === CHUNK - 1 && cz < CHUNKS - 1) zs.add(cz + 1);
    for (const ax of xs) for (const ay of ys) for (const az of zs)
      this.rebuild(ax + ay * CHUNKS + az * CHUNKS * CHUNKS);
  }

  rebuild(index) {
    const cx = index % CHUNKS;
    const cy = Math.floor(index / CHUNKS) % CHUNKS;
    const cz = Math.floor(index / (CHUNKS * CHUNKS));
    const { solid, glow } = buildChunk(this.world, cx, cy, cz);

    let mesh = this.meshes[index];
    if (!mesh) {
      mesh = new THREE.Mesh(solid, this.material);
      mesh.frustumCulled = false;
      this.meshes[index] = mesh;
      this.group.add(mesh);
    } else {
      mesh.geometry.dispose();
      mesh.geometry = solid;
    }
    // Empty chunks still own a mesh, but drawing them is wasted work.
    mesh.visible = solid.index.count > 0;

    let glowMesh = this.glowMeshes[index];
    if (!glowMesh) {
      glowMesh = new THREE.Mesh(glow, this.glowMaterial);
      glowMesh.frustumCulled = false;
      glowMesh.renderOrder = 2;
      this.glowMeshes[index] = glowMesh;
      this.group.add(glowMesh);
    } else {
      glowMesh.geometry.dispose();
      glowMesh.geometry = glow;
    }
    glowMesh.visible = glow.index.count > 0;
  }
}

function buildChunk(world, cx, cy, cz) {
  const x0 = cx * CHUNK, y0 = cy * CHUNK, z0 = cz * CHUNK;

  const pos = [];
  const nor = [];
  const col = [];
  const uvs = [];
  const idx = [];
  let vert = 0;

  const gpos = [];
  const gnor = [];
  const gcol = [];
  const guvs = [];
  const gidx = [];
  let gvert = 0;

  const solid = (x, y, z) => world.get(x, y, z) !== AIR;
  const cornerX = [0, 0, 0, 0];
  const cornerY = [0, 0, 0, 0];
  const cornerZ = [0, 0, 0, 0];
  const cornerAo = [1, 1, 1, 1];
  const cornerU = [0, 0, 0, 0];
  const cornerV = [0, 0, 0, 0];

  for (let z = z0; z < z0 + CHUNK; z++) {
    for (let y = y0; y < y0 + CHUNK; y++) {
      for (let x = x0; x < x0 + CHUNK; x++) {
        const id = world.get(x, y, z);
        if (id === AIR) continue;
        const def = BLOCKS[id];
        if (!def) continue;
        const jitter = 0.92 + hash3(x, y, z, 99) * 0.16;
        const [u0, v0, u1, v1] = tileUv(id);
        const glow = blockGlow(id);
        const emissive = blockEmissive(id);

        for (const face of FACES) {
          const ax = x + face.n.x, ay = y + face.n.y, az = z + face.n.z;
          if (solid(ax, ay, az)) continue;

          // Face origin: the cell's minimum corner pushed to the outward plane.
          const bx = x - HALF + (face.n.x > 0 ? 1 : 0);
          const by = y - HALF + (face.n.y > 0 ? 1 : 0);
          const bz = z - HALF + (face.n.z > 0 ? 1 : 0);

          const shade = SHADE[face.key] ?? 0.8;
          const lightBoost = def.light ? 1 + def.light : 1;
          const lit = (v) => Math.min(1.6, v * shade * jitter * lightBoost);

          for (let c = 0; c < 4; c++) {
            const [du, dv] = CORNERS[c];
            const su = du ? 1 : -1;
            const sv = dv ? 1 : -1;
            const t1x = face.t1.x * su, t1y = face.t1.y * su, t1z = face.t1.z * su;
            const t2x = face.t2.x * sv, t2y = face.t2.y * sv, t2z = face.t2.z * sv;
            // Corner AO sampled around the air cell in front of this face.
            const s1 = solid(ax + t1x, ay + t1y, az + t1z) ? 1 : 0;
            const s2 = solid(ax + t2x, ay + t2y, az + t2z) ? 1 : 0;
            const cc = solid(ax + t1x + t2x, ay + t1y + t2y, az + t1z + t2z) ? 1 : 0;
            const ao = s1 && s2 ? 0 : 3 - (s1 + s2 + cc);
            cornerAo[c] = AO[ao];
            cornerX[c] = bx + face.t1.x * du + face.t2.x * dv;
            cornerY[c] = by + face.t1.y * du + face.t2.y * dv;
            cornerZ[c] = bz + face.t1.z * du + face.t2.z * dv;
            cornerU[c] = u0 + du * (u1 - u0);
            cornerV[c] = v0 + dv * (v1 - v0);
            pos.push(cornerX[c], cornerY[c], cornerZ[c]);
            nor.push(face.n.x, face.n.y, face.n.z);
            uvs.push(cornerU[c], cornerV[c]);
            col.push(
              lit(def.base[0]) * cornerAo[c],
              lit(def.base[1]) * cornerAo[c],
              lit(def.base[2]) * cornerAo[c]
            );
          }
          // Split the quad along the brighter diagonal so AO gradients do not
          // fold into a visible seam across the middle of a face.
          if (cornerAo[0] + cornerAo[2] >= cornerAo[1] + cornerAo[3]) {
            idx.push(vert, vert + 1, vert + 2, vert, vert + 2, vert + 3);
          } else {
            idx.push(vert + 1, vert + 2, vert + 3, vert + 1, vert + 3, vert);
          }
          vert += 4;

          if (glow && emissive > 0) {
            const strength = Math.min(1, emissive);
            for (let c = 0; c < 4; c++) {
              gpos.push(cornerX[c], cornerY[c], cornerZ[c]);
              gnor.push(face.n.x, face.n.y, face.n.z);
              guvs.push(cornerU[c], cornerV[c]);
              // Corner AO still shades the glow a little, but never kills it.
              const k = (0.55 + 0.45 * cornerAo[c]) * strength;
              gcol.push(
                Math.min(1, glow[0] * k + 0.08),
                Math.min(1, glow[1] * k + 0.08),
                Math.min(1, glow[2] * k + 0.08)
              );
            }
            gidx.push(gvert, gvert + 1, gvert + 2, gvert, gvert + 2, gvert + 3);
            gvert += 4;
          }
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(idx);
  geometry.computeBoundingSphere();

  const glow = new THREE.BufferGeometry();
  glow.setAttribute("position", new THREE.Float32BufferAttribute(gpos, 3));
  glow.setAttribute("normal", new THREE.Float32BufferAttribute(gnor, 3));
  glow.setAttribute("color", new THREE.Float32BufferAttribute(gcol, 3));
  glow.setAttribute("uv", new THREE.Float32BufferAttribute(guvs, 2));
  glow.setIndex(gidx);
  glow.computeBoundingSphere();
  return { solid: geometry, glow };
}

export const PLANET_SIZE = SIZE;
