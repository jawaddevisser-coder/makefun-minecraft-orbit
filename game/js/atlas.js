// Runtime-generated block texture atlas. Every tile is greyscale detail that
// is tinted by the per-block vertex colour, so one texture covers all blocks.
// Nothing is loaded from disk or the network.
import * as THREE from "three";
import { makeRng } from "./rng.js";

const TILE = 64;
const COLS = 4;
const ROWS = 2;

export const TILE_INSET = 0.002; // UV padding so tiles never bleed into each other

export function makeBlockAtlas(seed) {
  const canvas = document.createElement("canvas");
  canvas.width = COLS * TILE;
  canvas.height = ROWS * TILE;
  const ctx = canvas.getContext("2d");
  const rng = makeRng(seed * 31 + 7);

  for (let i = 0; i < COLS * ROWS; i++) {
    const ox = (i % COLS) * TILE;
    const oy = Math.floor(i / COLS) * TILE;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy, TILE, TILE);
    ctx.clip();
    paintTile(ctx, ox, oy, i, rng);
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function paintTile(ctx, ox, oy, index, rng) {
  const shade = (v) => {
    const g = Math.round(Math.min(255, Math.max(0, v * 255)));
    return `rgb(${g},${g},${g})`;
  };

  ctx.fillStyle = shade(0.92);
  ctx.fillRect(ox, oy, TILE, TILE);

  // Per-block character: different speckle shapes read as different materials.
  if (index === 2) {
    // rock: blocky grains
    for (let i = 0; i < 90; i++) {
      const x = ox + Math.floor(rng() * TILE);
      const y = oy + Math.floor(rng() * TILE);
      const w = 2 + Math.floor(rng() * 6);
      const h = 2 + Math.floor(rng() * 6);
      ctx.fillStyle = shade(rng() < 0.5 ? 0.78 + rng() * 0.06 : 1.02 + rng() * 0.04);
      ctx.fillRect(x, y, w, h);
    }
  } else if (index === 3) {
    // bark: vertical grooves
    for (let x = 0; x < TILE; x += 6) {
      if (rng() < 0.35) continue;
      ctx.fillStyle = shade(0.74 + rng() * 0.08);
      ctx.fillRect(ox + x, oy, 2 + Math.floor(rng() * 3), TILE);
    }
  } else if (index === 4) {
    // canopy: soft clumps
    for (let i = 0; i < 120; i++) {
      const x = ox + rng() * TILE;
      const y = oy + rng() * TILE;
      const r = 1 + rng() * 3;
      ctx.fillStyle = shade(0.7 + rng() * 0.4);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (index === 5) {
    // crystal: a dense bed of small faceted shards over a dark seam. Keeping
    // each shard only a few pixels across stops a block face from reading as
    // one giant star, and makes a wall of crystals look like a cluster.
    ctx.fillStyle = shade(0.46);
    ctx.fillRect(ox, oy, TILE, TILE);
    // A dusting of tiny flecks fills the gaps between the larger shards.
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = shade(0.62 + rng() * 0.5);
      ctx.fillRect(ox + Math.floor(rng() * TILE), oy + Math.floor(rng() * TILE), 1, 1);
    }
    for (let i = 0; i < 14; i++) {
      const cx = ox + 6 + rng() * (TILE - 12);
      const cy = oy + 7 + rng() * (TILE - 14);
      const w = 2.6 + rng() * 3.4;
      const h = 5 + rng() * 8;
      const lean = (rng() - 0.5) * 0.7;
      const bright = 1.0 + rng() * 0.45;
      const tipX = cx + lean * h * 0.5;
      // Left facet first, then the shaded right facet, so each shard has a
      // visible lit edge and a dark seam against its neighbour.
      ctx.beginPath();
      ctx.moveTo(tipX, cy - h);
      ctx.lineTo(cx - w, cy - h * 0.15);
      ctx.lineTo(cx - w * 0.5, cy + h * 0.4);
      ctx.closePath();
      ctx.fillStyle = shade(Math.min(1.8, bright + 0.42));
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(tipX, cy - h);
      ctx.lineTo(cx + w, cy - h * 0.15);
      ctx.lineTo(cx + w * 0.5, cy + h * 0.4);
      ctx.closePath();
      ctx.fillStyle = shade(bright * 0.62);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(tipX, cy - h);
      ctx.lineTo(cx + w, cy - h * 0.15);
      ctx.lineTo(cx + w * 0.5, cy + h * 0.4);
      ctx.lineTo(cx - w * 0.5, cy + h * 0.4);
      ctx.lineTo(cx - w, cy - h * 0.15);
      ctx.closePath();
      ctx.strokeStyle = shade(0.3);
      ctx.lineWidth = 1;
      ctx.stroke();
      // A pinprick of hot glint on the tallest shards.
      if (h > 8 && rng() < 0.6) {
        ctx.fillStyle = shade(1.9);
        ctx.fillRect(Math.round(tipX) - 1, Math.round(cy - h) + 1, 1, Math.max(1, h * 0.35));
      }
    }
  } else if (index === 6) {
    // vent: a ringed grate with a bright core
    for (let i = 1; i < 4; i++) {
      ctx.strokeStyle = shade(0.62 + i * 0.05);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ox + TILE / 2, oy + TILE / 2, 8 + i * 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 72; i++) {
      const a = rng() * Math.PI * 2;
      const r = 4 + rng() * 26;
      ctx.fillStyle = shade(0.9 + rng() * 0.5);
      ctx.fillRect(ox + TILE / 2 + Math.cos(a) * r, oy + TILE / 2 + Math.sin(a) * r, 2, 2);
    }
    ctx.fillStyle = shade(1.35);
    ctx.beginPath();
    ctx.arc(ox + TILE / 2, oy + TILE / 2, 5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // soil / crust: fine grain
    for (let i = 0; i < 220; i++) {
      const x = ox + Math.floor(rng() * TILE);
      const y = oy + Math.floor(rng() * TILE);
      ctx.fillStyle = shade(0.8 + rng() * 0.26);
      ctx.fillRect(x, y, 1 + Math.floor(rng() * 2), 1 + Math.floor(rng() * 2));
    }
  }

  // Soft block outline, so stacked voxels stay legible without a hard grid.
  ctx.strokeStyle = shade(0.82);
  ctx.lineWidth = 2;
  ctx.strokeRect(ox + 1, oy + 1, TILE - 2, TILE - 2);
  ctx.strokeStyle = shade(1.04);
  ctx.lineWidth = 1;
  ctx.strokeRect(ox + 4, oy + 4, TILE - 8, TILE - 8);
}

// UV rectangle for a block id's tile (ids start at 1, tile 0 is unused).
export function tileUv(id) {
  const i = Math.max(0, Math.min(COLS * ROWS - 1, id - 1));
  const u0 = (i % COLS) / COLS + TILE_INSET;
  const v1 = 1 - Math.floor(i / COLS) / ROWS - TILE_INSET;
  const u1 = (i % COLS + 1) / COLS - TILE_INSET;
  const v0 = 1 - (Math.floor(i / COLS) + 1) / ROWS + TILE_INSET;
  return [u0, v0, u1, v1];
}
