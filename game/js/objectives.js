// The six star shards, the beacon they light, and the glow of exposed crystal.
// All visuals are built from primitives and a canvas-drawn glow sprite, so the
// game still ships with no image or audio files.
import * as THREE from "three";

function makeGlowTexture() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.22, "rgba(190,245,255,0.85)");
  grad.addColorStop(0.55, "rgba(90,205,255,0.22)");
  grad.addColorStop(1, "rgba(40,140,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class Objectives {
  constructor(world, scene) {
    this.world = world;
    this.scene = scene;
    this.collected = 0;
    this.lit = false;
    this.glowMap = makeGlowTexture();
    this.group = new THREE.Group();
    this.group.name = "objectives";
    scene.add(this.group);

    this.shards = world.shards.map((s, i) => this.#buildShard(s, i));
    this.beacon = this.#buildBeacon(world.beacon);
    this.#buildCrystalGlow(world.crystalPoints);
    this.time = 0;
  }

  #buildShard(data, index) {
    const group = new THREE.Group();
    group.position.set(data.x, data.y, data.z);

    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.34, 0),
      new THREE.MeshBasicMaterial({ color: 0xe8fdff })
    );
    group.add(core);

    const shell = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.52, 0),
      new THREE.MeshBasicMaterial({
        color: 0x67dcff,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    group.add(shell);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowMap,
        color: 0x7fe9ff,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.scale.setScalar(3.2);
    group.add(halo);

    this.group.add(group);
    return { data, group, core, shell, halo, baseY: data.y, index, phase: index * 1.7 };
  }

  #buildBeacon(info) {
    const root = new THREE.Group();
    root.position.set(info.pos.x, info.pos.y, info.pos.z);
    this.group.add(root);

    const baseMat = new THREE.MeshLambertMaterial({ color: 0x2c3d50 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.55, 12), baseMat);
    base.position.y = 0.27;
    root.add(base);

    const columnMat = new THREE.MeshLambertMaterial({ color: 0x3d5a70 });
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 2.4, 8), columnMat);
    column.position.y = 1.55;
    root.add(column);

    const coreMat = new THREE.MeshBasicMaterial({ color: 0x17394a });
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.46, 0), coreMat);
    core.position.y = 3.05;
    root.add(core);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowMap,
        color: 0x9ff2ff,
        transparent: true,
        opacity: 0.12,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.position.y = 3.05;
    halo.scale.setScalar(3.4);
    root.add(halo);

    // The vertical beacon beam is only visible once all six shards are in.
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x8cecff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.42, 54, 12, 1, true), beamMat);
    beam.position.y = 30;
    beam.visible = false;
    root.add(beam);

    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x4bd8ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamHalo = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.7, 54, 12, 1, true), haloMat);
    beamHalo.position.y = 30;
    beamHalo.visible = false;
    root.add(beamHalo);

    return { root, core, coreMat, halo, beam, beamMat, beamHalo, haloMat };
  }

  #buildCrystalGlow(points) {
    if (!points.length) return;
    const pos = new Float32Array(points.length * 3);
    points.forEach((p, i) => {
      pos[i * 3] = p.x;
      pos[i * 3 + 1] = p.y;
      pos[i * 3 + 2] = p.z;
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 1.15,
      map: this.glowMap,
      color: 0x6fe0ff,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const glints = new THREE.Points(geo, mat);
    glints.frustumCulled = false;
    this.crystalGlints = glints;
    this.group.add(glints);
  }

  lightBeacon() {
    if (this.lit) return;
    this.lit = true;
    this.beacon.coreMat.color.setHex(0xcdffff);
    this.beacon.halo.material.color.setHex(0xaef4ff);
    this.beacon.halo.material.opacity = 0.95;
    this.beacon.beam.visible = true;
    this.beacon.beamHalo.visible = true;
  }

  collectAll() {
    for (const shard of this.shards) {
      if (shard.data.collected) continue;
      shard.data.collected = true;
      shard.group.visible = false;
      this.collected++;
    }
    this.lightBeacon();
  }

  // Returns the number of shards picked up this frame.
  update(dt, playerPos) {
    this.time += dt;
    const t = this.time;
    let picked = 0;

    for (const shard of this.shards) {
      if (shard.data.collected) continue;
      const bob = Math.sin(t * 1.4 + shard.phase) * 0.16;
      shard.group.position.y = shard.baseY + bob;
      shard.group.rotation.y += dt * 0.9;
      shard.core.rotation.x += dt * 1.7;
      shard.halo.material.opacity = 0.65 + Math.sin(t * 2.1 + shard.phase) * 0.18;

      if (!playerPos) continue;
      const dx = playerPos.x - shard.group.position.x;
      const dy = playerPos.y + 0.9 - shard.group.position.y;
      const dz = playerPos.z - shard.group.position.z;
      if (dx * dx + dy * dy + dz * dz < 2.4 * 2.4) {
        shard.data.collected = true;
        shard.group.visible = false;
        this.collected++;
        picked++;
      }
    }

    if (this.crystalGlints) {
      this.crystalGlints.material.opacity = 0.42 + Math.sin(t * 1.3) * 0.12;
    }

    if (this.lit) {
      const pulse = 0.75 + Math.sin(t * 2.4) * 0.25;
      this.beacon.beamMat.opacity = 0.2 + pulse * 0.16;
      this.beacon.haloMat.opacity = 0.05 + pulse * 0.05;
      this.beacon.halo.scale.setScalar(3.4 + Math.sin(t * 2.4) * 0.6);
      this.beacon.core.rotation.y += dt * 1.2;
      this.beacon.core.scale.setScalar(1 + Math.sin(t * 3) * 0.06);
    }

    return picked;
  }
}
