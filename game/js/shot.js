// ?shot=start|play|end&seed=7 staging for deterministic screenshots.
import { HALF, SIZE } from "./world.js";
import { CRYSTAL, isSolid } from "./blocks.js";

// Scan down from the sky at a lateral (x, z) cell and return the top surface.
function topSurface(world, cx, cz) {
  for (let y = SIZE - 1; y >= 0; y--) {
    if (isSolid(world.get(cx, y, cz))) return y;
  }
  return 0;
}

export function readStage() {
  const params = new URLSearchParams(location.search);
  const rawShot = params.get("shot");
  const shot = ["start", "play", "end"].includes(rawShot) ? rawShot : null;
  const seed = Number(params.get("seed") ?? 7) || 7;
  return { seed, shot };
}

// Shot 2: stand on the crust a few steps from the east rim, with a crystal
// vein on the lip under the crosshair. Past the vein the crust curves over the
// rounded edge, so the next face falls away behind it in the same frame.
function stagePlay(player, world) {
  const cx = Math.round(HALF + 17); // x = 41, near the east rim
  const cz = Math.round(HALF + 6); // z = 30
  const top = topSurface(world, cx, cz);

  const placed = [];
  const setC = (x, y, z) => {
    if (world.get(x, y, z) !== 0) return false;
    if (!world.set(x, y, z, CRYSTAL)) return false;
    placed.push({ x, y, z });
    return true;
  };

  // A vein of flush crystals across the lip with a small spire at its heart.
  const coreX = cx + 3;
  const coreZ = cz;
  const coreTop = topSurface(world, coreX, coreZ);
  for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) {
    const sx = coreX + dx;
    const sz = coreZ + dz;
    const sy = topSurface(world, sx, sz);
    if (world.get(sx, sy, sz) !== 0 && world.set(sx, sy, sz, CRYSTAL)) {
      placed.push({ x: sx, y: sy, z: sz });
    }
  }
  setC(coreX, coreTop + 1, coreZ);
  setC(coreX, coreTop + 2, coreZ);
  setC(coreX, coreTop + 1, coreZ + 1);

  player.spawnAt(
    cx + 0.5 - HALF,
    top + 1 - HALF + 0.06,
    cz + 0.5 - HALF,
    0
  );
  player.lookAtTarget({
    x: coreX + 0.5 - HALF,
    y: coreTop + 2.6 - HALF,
    z: coreZ + 0.5 - HALF,
  });
  return { cells: placed, face: "top" };
}

// Shot 3: a short walk south of the beacon on the top face, looking up at the
// lit column so the beam, the planet's rim and the full HUD share the frame.
function stageEnd(player, world) {
  const info = world.beacon;
  const cx = info && info.cell ? info.cell.x : Math.round(HALF + 7);
  const cz = info && info.cell ? info.cell.z : Math.round(HALF - 4);
  const standZ = Math.max(3, cz - 13);
  const top = topSurface(world, cx, standZ);
  player.spawnAt(
    cx + 0.5 - HALF,
    top + 1 - HALF + 0.06,
    standZ + 0.5 - HALF,
    Math.PI
  );
  const bx = cx + 0.5 - HALF;
  const bz = cz + 0.5 - HALF;
  const by = (info ? info.pos.y : 21);
  player.lookAtTarget({ x: bx, y: by + 4.5, z: bz });
  return { cells: [] };
}

export function stageForShot(player, world, shot) {
  if (shot === "play") return stagePlay(player, world);
  if (shot === "end") return stageEnd(player, world);
  return null;
}
