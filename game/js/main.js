// ORBIT entry point: renderer, scene, game mode and the main loop.
import * as THREE from "three";
import { World, CHUNK, HALF } from "./world.js";
import { PlanetMesh } from "./mesher.js";
import { createSky } from "./sky.js";
import { makeBlockAtlas } from "./atlas.js";
import { Player } from "./player.js";
import { Input } from "./input.js";
import { Hud } from "./hud.js";
import { Audio } from "./audio.js";
import { Objectives } from "./objectives.js";
import { PLACEABLE, AIR } from "./blocks.js";
import { readStage, stageForShot } from "./shot.js";

const stage = readStage();
const canvas = document.getElementById("view");

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x08101d, 34, 190);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.06, 2400);

// Sunlight from the distant sun; the far side of the planet falls into night.
const SUN_DIR = new THREE.Vector3(0.45, 0.72, -0.52).normalize();
const key = new THREE.DirectionalLight(0xfff0d2, 2.35);
key.position.copy(SUN_DIR).multiplyScalar(160);
scene.add(key);
scene.add(new THREE.HemisphereLight(0x9cc8f5, 0x0b1424, 0.72));
const fill = new THREE.DirectionalLight(0x3f6fb0, 0.3);
fill.position.set(-0.4, -0.9, 0.5).multiplyScalar(120);
scene.add(fill);
// Faint bounce from the opposite side, so the night face keeps its shape
// instead of collapsing into a black silhouette.
const bounce = new THREE.DirectionalLight(0x5a8fd0, 0.45);
bounce.position.set(0.1, -0.25, 1).multiplyScalar(120);
scene.add(bounce);

const world = new World(stage.seed);
const atlas = makeBlockAtlas(stage.seed);
atlas.anisotropy = renderer.capabilities.getMaxAnisotropy();
const planet = new PlanetMesh(world, scene, atlas);
// The rounded shell peaks just over 22 blocks from the centre; hug the rim
// glow to that instead of leaving a ring floating in space.
const sky = createSky(scene, stage.seed, 22.4);
sky.atmosphere.material.uniforms.glowColor.value.setHex(0x5ecfff);
const objectives = new Objectives(world, scene);

// Block highlight for the aimed cell.
const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.006, 1.006, 1.006)),
  new THREE.LineBasicMaterial({ color: 0xbff2ff, transparent: true, opacity: 0.85 })
);
highlight.visible = false;
scene.add(highlight);

const player = new Player(world, camera);
const audio = new Audio();

let mode = "title";
let staged = false;
let oxygen = 100;
let facesVisited = new Set([World.faceOf(player.pos)]);
let winPending = false;
let nearAir = false;
let airToast = 0;

const hud = new Hud({
  onPlay: () => startGame(),
  onAgain: () => goToTitle(),
  onSelect: (i) => hud.setSelection(i),
  onCycle: (dir) => hud.cycleSelection(dir),
});

hud.setSeed(stage.seed);
hud.setFace(World.faceOf(player.pos));
hud.setFaces(1);
hud.setShards(0);
hud.setOxygen(1);
hud.setCounts(0, 0);

const input = new Input(canvas, {
  onMine: () => mine(),
  onPlace: () => place(),
  onSelect: (i) => hud.setSelection(i),
  onCycle: (dir) => hud.cycleSelection(dir),
  onLockChange: () => {},
});

// ---- actions -----------------------------------------------------------

function heldBlock() {
  return PLACEABLE[hud.selection] ?? PLACEABLE[0];
}

function aimed() {
  return world.raycast(camera.position, player.aim(), 6);
}

function mine() {
  if (mode !== "play") return;
  const hit = aimed();
  if (!hit) {
    hud.toast("nothing in reach");
    return;
  }
  audio.start();
  audio.resume();
  world.remove(hit.x, hit.y, hit.z);
  planet.rebuildAround(hit.x, hit.y, hit.z);
  audio.mine();
  hud.setCounts(world.mined, world.placed);
}

function place() {
  if (mode !== "play") return;
  const hit = aimed();
  if (!hit) {
    hud.toast("aim at a block");
    return;
  }
  const x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz;
  if (world.get(x, y, z) !== AIR) return;

  // Do not seal the player inside a fresh block.
  const cell = new THREE.Vector3(x - HALF + 0.5, y - HALF + 0.5, z - HALF + 0.5);
  const body = player.pos.clone().addScaledVector(player.up, 0.9);
  if (cell.distanceTo(body) < 1.1) {
    hud.toast("too close");
    return;
  }

  audio.start();
  audio.resume();
  if (!world.place(x, y, z, heldBlock())) return;
  planet.rebuildAround(x, y, z);
  audio.place();
  hud.setCounts(world.mined, world.placed);
}

// ---- oxygen ------------------------------------------------------------

function breathe(dt) {
  let source = null;
  for (const s of world.airSources) {
    const dx = player.pos.x - s.x;
    const dy = player.pos.y - s.y;
    const dz = player.pos.z - s.z;
    if (dx * dx + dy * dy + dz * dz < s.radius * s.radius) {
      source = s;
      break;
    }
  }
  nearAir = !!source;
  if (nearAir) {
    oxygen = Math.min(100, oxygen + 24 * dt);
    if (airToast <= 0) {
      hud.toast("air pocket · recharging");
      airToast = 5;
    }
  } else {
    oxygen -= 1.55 * dt;
  }
  airToast = Math.max(0, airToast - dt);
  hud.setOxygen(oxygen / 100);
  if (oxygen <= 0) loseGame();
}

// ---- modes -------------------------------------------------------------

let orbitAngle = 0.86;
const titleTarget = new THREE.Vector3(-15, 1.5, 0);

function startGame() {
  if (mode === "play") return;
  audio.start();
  audio.resume();
  audio.drone();
  audio.ambient();
  mode = "play";
  staged = false;
  oxygen = 100;
  winPending = false;
  hud.setOxygen(1);
  hud.showGame();
  hud.setFace(World.faceOf(player.pos));
  facesVisited = new Set([World.faceOf(player.pos)]);
  hud.setFaces(1);
  input.enable();
}

function goToTitle() {
  input.disable();
  // A fresh planet for a fresh run; the query string would re-stage a shot.
  window.location.assign(window.location.pathname);
}

function loseGame() {
  if (mode !== "play" || staged) return;
  mode = "end";
  input.disable();
  hud.showEnd({
    won: false,
    summary: `The suit runs dry after ${world.mined} block${world.mined === 1 ? "" : "s"}. Six shards still wait out there, one on each face.`,
    button: "Restart from orbit",
  });
}

function winGame() {
  winPending = false;
  if (mode !== "play" || staged) return;
  mode = "end";
  input.disable();
  hud.showEnd({
    won: true,
    summary: `Six shards, six faces, one bright column into the dark. You mined ${world.mined} block${world.mined === 1 ? "" : "s"} and placed ${world.placed}.`,
    button: "Back to orbit",
  });
}

function onShardsChanged() {
  hud.setShards(objectives.collected);
  if (objectives.collected >= 6 && !objectives.lit) {
    objectives.lightBeacon();
    audio.chime();
    hud.toast("all six shards — the beacon is lit");
    winPending = true;
    setTimeout(() => {
      if (winPending) winGame();
    }, 2800);
  }
}

// ---- staging -----------------------------------------------------------

if (stage.shot === "play" || stage.shot === "end") {
  staged = true;
  mode = "play";
  const stagedInfo = stageForShot(player, world, stage.shot);
  for (const c of stagedInfo?.cells ?? []) planet.rebuildAround(c.x, c.y, c.z);
  if (stagedInfo?.cell) {
    planet.rebuildAround(stagedInfo.cell.x, stagedInfo.cell.y, stagedInfo.cell.z);
  }
  hud.showGame();
  hud.setFace(World.faceOf(player.pos));
  facesVisited = new Set([World.faceOf(player.pos)]);
  input.enabled = true;
  if (stage.shot === "play") {
    hud.setFaces(2);
    hud.setShards(1);
    oxygen = 76;
    hud.setOxygen(oxygen / 100);
  } else if (stage.shot === "end") {
    objectives.collectAll();
    hud.setShards(6);
    hud.setFaces(6);
    hud.setOxygen(1);
    oxygen = 100;
  }
}

// ---- loop --------------------------------------------------------------

function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener("resize", resize);

const clock = new THREE.Clock();

function updateHighlight() {
  const hit = mode === "play" ? aimed() : null;
  if (!hit) {
    highlight.visible = false;
    return;
  }
  highlight.visible = true;
  highlight.position.set(hit.x - HALF + 0.5, hit.y - HALF + 0.5, hit.z - HALF + 0.5);
}

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (mode === "play" || mode === "end") {
    if (mode === "play") {
      const look = input.takeLook();
      if (look.dx || look.dy) player.look(look.dx, look.dy, input.sensitivity);
      const wasGrounded = player.grounded;
      if (staged) player.placeCamera();
      else player.update(dt, input);
      if (!wasGrounded && player.grounded) audio.step(0.7);

      const face = World.faceOf(player.pos);
      hud.setFace(face);
      if (!facesVisited.has(face)) {
        facesVisited.add(face);
        hud.setFaces(facesVisited.size);
        hud.toast(`new face · ${face} · ${facesVisited.size}/6`);
        audio.pickup();
      }

      const picked = objectives.update(dt, player.pos);
      if (picked) {
        audio.pickup();
        onShardsChanged();
      }

      if (!staged) breathe(dt);
    } else {
      objectives.update(dt, null);
    }
    updateHighlight();
  } else {
    if (stage.shot !== "start") orbitAngle += dt * 0.035;
    const r = 70;
    camera.position.set(Math.cos(orbitAngle) * r, 12 + Math.sin(t * 0.18) * 2, Math.sin(orbitAngle) * r);
    camera.lookAt(titleTarget);
    objectives.update(dt, null);
  }

  sky.update(t);
  planet.glowMaterial.opacity = 0.52 + Math.sin(t * 1.6) * 0.1;
  renderer.render(scene, camera);
  if (!window.orbitReady) window.orbitReady = true;
}

frame();

window.orbit = {
  world, player, camera, scene, planet, objectives, CHUNK, input, hud, audio,
  mine, place, startGame, winGame, loseGame, onShardsChanged,
  get mode() { return mode; },
  get oxygen() { return oxygen; },
  setOxygen(v) { oxygen = v; hud.setOxygen(oxygen / 100); },
  get facesVisited() { return facesVisited.size; },
  get winPending() { return winPending; },
};
