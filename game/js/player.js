// First-person controller for a cube planet: "down" is always toward the
// planet centre, so the camera frame is carried around the surface as the
// player walks over an edge.
import * as THREE from "three";
import { HALF } from "./world.js";

const EYE = 1.62;
const RADIUS = 0.34;
const CAPSULE = [0.34, 0.95, 1.5]; // sphere samples up the body
const STEP = 1 / 120;
const GRAVITY = 22;
const JUMP = 8.1;
const WALK = 5.2;
const AIR_CONTROL = 3.0;

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const X_AXIS = new THREE.Vector3(1, 0, 0);

export class Player {
  constructor(world, camera) {
    this.world = world;
    this.camera = camera;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.orient = new THREE.Quaternion();
    this.up = new THREE.Vector3(0, 1, 0);
    this.yaw = 0;
    this.pitch = -0.08;
    this.grounded = true;
    this.accum = 0;
    this.upNext = new THREE.Vector3(0, 1, 0);
    this.spawnAt(world.spawn.x, world.spawn.y, world.spawn.z, 0);
  }

  spawnAt(x, y, z, yaw) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.world.normalAt(this.pos, this.upNext);
    this.up.copy(this.upNext);
    this.orient.setFromUnitVectors(Y_AXIS, this.up);
    this.yaw = yaw;
    this.pitch = -0.08;
    this.grounded = true;
  }

  look(dx, dy, sensitivity) {
    this.yaw -= dx * sensitivity;
    this.pitch -= dy * sensitivity;
    const lim = Math.PI / 2 - 0.02;
    this.pitch = Math.max(-lim, Math.min(lim, this.pitch));
  }

  // A stable tangent basis for the patch of planet we are standing on.
  basis(outRight, outForward) {
    outRight.set(1, 0, 0).applyQuaternion(this.orient);
    outForward.set(0, 0, -1).applyQuaternion(this.orient);
    return this.up;
  }

  update(dt, input) {
    // Carry the frame along as gravity turns with the planet's surface.
    this.world.normalAt(this.pos, this.upNext);
    v1.copy(this.upNext);
    q1.setFromUnitVectors(this.up, v1);
    this.orient.premultiply(q1);
    this.up.copy(v1);

    const jump = input.takeJump();
    this.accum = Math.min(this.accum + dt, 0.2);
    while (this.accum >= STEP) {
      this.step(STEP, input, jump);
      this.accum -= STEP;
    }

    this.placeCamera();
  }

  step(dt, input, jumpWanted) {
    const up = this.up;
    // Yaw is applied inside the local frame, matching the camera's own order.
    const right = v1.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).applyQuaternion(this.orient);
    const fwd = v2.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).applyQuaternion(this.orient);

    // wish direction in the tangent plane
    const wish = fwd.clone().multiplyScalar((input.forward ? 1 : 0) - (input.back ? 1 : 0));
    wish.addScaledVector(right, (input.right ? 1 : 0) - (input.left ? 1 : 0));
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(WALK);

    // split velocity into normal and tangential parts
    const vn = this.vel.dot(up);
    const vt = this.vel.clone().addScaledVector(up, -vn);

    if (this.grounded) {
      const t = Math.min(1, 12 * dt);
      vt.lerp(wish, t);
      vt.multiplyScalar(1 - 0.6 * dt);
      this.vel.copy(vt).addScaledVector(up, -0.6);
      if (jumpWanted) {
        this.vel.addScaledVector(up, JUMP);
        this.grounded = false;
      }
    } else {
      vt.lerp(wish, Math.min(1, AIR_CONTROL * dt * 0.5));
      this.vel.copy(vt).addScaledVector(up, vn - GRAVITY * dt);
    }

    // integrate, sub-stepped so fast falls cannot pass through a block
    const speed = this.vel.length();
    const steps = Math.max(1, Math.ceil((speed * dt) / 0.18));
    const sub = dt / steps;
    for (let i = 0; i < steps; i++) {
      const delta = this.vel.clone().multiplyScalar(sub);
      this.moveWithStepUp(delta);
    }

    const wasGrounded = this.grounded;
    this.grounded = this.checkGround();

    // Walking down the voxel stair-steps of an edge should not become a
    // series of little falls: if we were on the ground and only just left it,
    // snap down to the next step instead of going airborne.
    if (!this.grounded && wasGrounded && this.vel.dot(up) <= 0.6) {
      const before = this.pos.clone();
      for (let d = 0.12; d <= 0.56; d += 0.12) {
        this.pos.copy(before).addScaledVector(up, -d);
        if (this.checkGround()) {
          this.grounded = true;
          const vn2 = this.vel.dot(up);
          if (vn2 < 0) this.vel.addScaledVector(up, -vn2);
          break;
        }
      }
      if (!this.grounded) this.pos.copy(before);
    }
    this.wasGrounded = this.grounded;

    if (this.pos.length() > 400) this.spawnAt(this.world.spawn.x, this.world.spawn.y, this.world.spawn.z, this.yaw);
  }

  // Try the move; if a ledge blocks us and we are on the ground, hop up one
  // block and continue (keeps walking over the voxel stair-steps of an edge).
  moveWithStepUp(delta) {
    const start = this.pos.clone();
    this.pos.add(delta);
    this.resolve();

    if (!this.grounded) return;
    const intended = Math.hypot(delta.x, delta.y, delta.z);
    const reached = this.pos.distanceTo(start);
    if (intended < 1e-5 || reached > intended * 0.55) return;

    const lift = this.pos.clone().addScaledVector(this.up, 1.05);
    lift.add(delta);
    const before = lift.clone();
    this.pos.copy(lift);
    this.resolve();
    if (this.checkGround() && this.pos.distanceTo(before) < 1e-3) return;
    this.pos.copy(start);
    this.pos.add(delta);
    this.resolve();
  }

  // Push the capsule out of any solid voxel it overlaps.
  resolve() {
    for (let iter = 0; iter < 3; iter++) {
      let touched = false;
      for (const off of CAPSULE) {
        const c = this.pos.clone().addScaledVector(this.up, off);
        const minX = Math.floor(c.x - RADIUS + HALF);
        const maxX = Math.floor(c.x + RADIUS + HALF);
        const minY = Math.floor(c.y - RADIUS + HALF);
        const maxY = Math.floor(c.y + RADIUS + HALF);
        const minZ = Math.floor(c.z - RADIUS + HALF);
        const maxZ = Math.floor(c.z + RADIUS + HALF);

        for (let x = minX; x <= maxX; x++) {
          for (let y = minY; y <= maxY; y++) {
            for (let z = minZ; z <= maxZ; z++) {
              if (!this.world.cellSolid(x, y, z)) continue;
              const cell = new THREE.Vector3(x - HALF + 0.5, y - HALF + 0.5, z - HALF + 0.5);
              const nearest = new THREE.Vector3(
                Math.max(cell.x - 0.5, Math.min(c.x, cell.x + 0.5)),
                Math.max(cell.y - 0.5, Math.min(c.y, cell.y + 0.5)),
                Math.max(cell.z - 0.5, Math.min(c.z, cell.z + 0.5))
              );
              const push = c.clone().sub(nearest);
              const dist = push.length();
              if (dist >= RADIUS) continue;
              if (dist < 1e-5) {
                // Degenerate: the sample is inside the block, leave by the
                // shallowest face.
                const d = c.clone().sub(cell);
                const pen = [
                  [0.5 - Math.abs(d.x), d.x >= 0 ? 1 : -1, "x"],
                  [0.5 - Math.abs(d.y), d.y >= 0 ? 1 : -1, "y"],
                  [0.5 - Math.abs(d.z), d.z >= 0 ? 1 : -1, "z"],
                ].sort((a, b) => a[0] - b[0])[0];
                push.set(0, 0, 0);
                push[pen[2]] = pen[1] * (pen[0] + RADIUS);
              } else {
                push.multiplyScalar((RADIUS - dist) / dist);
              }
              this.pos.add(push);
              touched = true;
            }
          }
        }
      }
      if (!touched) break;
    }
  }

  checkGround() {
    const up = this.up;
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.orient);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.orient);
    const foot = this.pos.clone().addScaledVector(up, -0.07);
    const samples = [foot, foot.clone().addScaledVector(right, 0.22), foot.clone().addScaledVector(right, -0.22),
      foot.clone().addScaledVector(fwd, 0.22), foot.clone().addScaledVector(fwd, -0.22)];
    let hits = 0;
    for (const s of samples) if (this.world.solidAt(s.x, s.y, s.z)) hits++;
    if (this.vel.dot(up) > 1.2) return false;
    return hits > 0;
  }

  placeCamera() {
    this.camera.position.copy(this.pos).addScaledVector(this.up, EYE);
    const qYaw = new THREE.Quaternion().setFromAxisAngle(Y_AXIS, this.yaw);
    const qPitch = new THREE.Quaternion().setFromAxisAngle(X_AXIS, this.pitch);
    this.camera.quaternion.copy(this.orient).multiply(qYaw).multiply(qPitch);
    this.camera.updateMatrixWorld();
  }

  // World-space forward vector, for mining.
  aim(out = new THREE.Vector3()) {
    return out.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
  }

  // Point the camera at a world-space target. Works on any face, because the
  // direction is converted into the current up/yaw/pitch frame first.
  lookAtTarget(target) {
    this.placeCamera();
    const dir = new THREE.Vector3().subVectors(target, this.camera.position).normalize();
    const local = dir.clone().applyQuaternion(this.orient.clone().invert());
    this.pitch = Math.asin(Math.max(-1, Math.min(1, local.y)));
    this.yaw = Math.atan2(-local.x, -local.z);
    this.placeCamera();
  }
}
