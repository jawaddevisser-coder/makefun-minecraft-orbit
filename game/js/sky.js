// Starry sky: gradient dome, twinkling seeded stars (with a denser band across
// the sky), a distant sun with a soft bloom, and a rim glow around the planet
// that warms on the sunlit side and cools on the night side.
import * as THREE from "three";
import { makeRng } from "./rng.js";

function randomDirection(rng, banded) {
  // Uniform point on a sphere; banded points cluster near the y = 0 plane.
  const u = rng() * 2 - 1;
  const theta = rng() * Math.PI * 2;
  let y = u;
  if (banded) y *= 0.22;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  return new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r).normalize();
}

// A soft round glow drawn once into a canvas, used for the sun's bloom.
function makeGlowTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.12, "rgba(255,247,220,0.95)");
  grad.addColorStop(0.32, "rgba(255,214,150,0.34)");
  grad.addColorStop(0.62, "rgba(255,186,120,0.09)");
  grad.addColorStop(1, "rgba(255,170,90,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createSky(scene, seed, planetRadius) {
  const rng = makeRng(seed * 9767 + 13);
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

  // Deep gradient dome, a touch warmer toward the sun side of the sky.
  const domeGeo = new THREE.SphereGeometry(900, 32, 20);
  const sunDir = new THREE.Vector3(0.45, 0.72, -0.52).normalize();
  const colors = [];
  const top = new THREE.Color(0x050814);
  const bottom = new THREE.Color(0x0c1626);
  const warm = new THREE.Color(0x1d2436);
  const pos = domeGeo.attributes.position;
  const dir = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    dir.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    const t = THREE.MathUtils.clamp(dir.y * 0.5 + 0.5, 0, 1);
    c.copy(bottom).lerp(top, t);
    // Faint glow in the half of the sky that faces the sun.
    const facing = Math.max(0, dir.dot(sunDir));
    c.lerp(warm, facing * facing * 0.5);
    colors.push(c.r, c.g, c.b);
  }
  domeGeo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const dome = new THREE.Mesh(
    domeGeo,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false, fog: false })
  );
  dome.renderOrder = -3;
  scene.add(dome);

  // Stars, in two layers. Each star is drawn by a tiny shader so it is round
  // and soft, with its own size and a slow twinkle phase.
  const layers = [
    { count: 2600, size: 2.1, bandedChance: 0.45, brightness: 0.9 },
    { count: 260, size: 4.0, bandedChance: 0.6, brightness: 1.0 },
  ];
  const tints = [0xffffff, 0xcfe4ff, 0xffe6c4, 0x9fd8ff, 0xffd9e6];
  const starMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    },
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      attribute vec3 aColor;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vColor = aColor;
        vTwinkle = 0.72 + 0.28 * sin(uTime * 0.7 + aPhase);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * uPixelRatio;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        float core = smoothstep(0.5, 0.0, d);
        float alpha = pow(core, 2.4) * vTwinkle;
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(vColor * (0.85 + 0.7 * core), alpha);
      }
    `,
  });

  const tint = new THREE.Color();
  for (const layer of layers) {
    const count = layer.count;
    const positions = new Float32Array(count * 3);
    const starColors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const banded = rng() < layer.bandedChance;
      const d = randomDirection(rng, banded).multiplyScalar(500 + rng() * 300);
      positions[i * 3] = d.x;
      positions[i * 3 + 1] = d.y;
      positions[i * 3 + 2] = d.z;
      tint.setHex(tints[Math.floor(rng() * tints.length)]);
      const dim = (0.5 + rng() * 0.5) * layer.brightness;
      starColors[i * 3] = tint.r * dim;
      starColors[i * 3 + 1] = tint.g * dim;
      starColors[i * 3 + 2] = tint.b * dim;
      sizes[i] = layer.size * (0.65 + rng() * 0.7);
      phases[i] = rng() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("aColor", new THREE.BufferAttribute(starColors, 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    const stars = new THREE.Points(geo, starMaterial);
    stars.frustumCulled = false;
    stars.renderOrder = -2;
    scene.add(stars);
  }

  // A distant sun: small core inside a soft, additive bloom.
  const sunPos = sunDir.clone().multiplyScalar(620);
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(7.5, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0xfff6df, fog: false })
  );
  sun.position.copy(sunPos);
  scene.add(sun);

  const bloom = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeGlowTexture(),
      color: 0xffe2b0,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      fog: false,
    })
  );
  bloom.position.copy(sunPos);
  bloom.scale.setScalar(150);
  bloom.renderOrder = -1;
  scene.add(bloom);

  // Rim glow hugging the planet's outer shell. It is strongest on the sunlit
  // limb and fades to a faint cool halo around the night side, so the planet
  // never looks pasted onto the sky.
  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(planetRadius * 1.035, 64, 40),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      uniforms: {
        glowColor: { value: new THREE.Color(0x54c8ff) },
        warmColor: { value: new THREE.Color(0xffc98a) },
        sunDir: { value: sunDir.clone() },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vWorldNormal;
        varying vec3 vView;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 glowColor;
        uniform vec3 warmColor;
        uniform vec3 sunDir;
        uniform float uTime;
        varying vec3 vNormal;
        varying vec3 vWorldNormal;
        varying vec3 vView;
        void main() {
          float rim = pow(1.0 - abs(dot(vNormal, vView)), 3.0);
          float lit = clamp(dot(normalize(vWorldNormal), normalize(sunDir)) * 0.5 + 0.5, 0.0, 1.0);
          lit = lit * lit;
          vec3 col = mix(glowColor, warmColor, lit * 0.7);
          float shimmer = 0.94 + 0.06 * sin(uTime * 0.6 + vWorldNormal.y * 4.0);
          float alpha = rim * (0.16 + 0.3 * lit) * shimmer;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    })
  );
  atmosphere.renderOrder = 1;
  scene.add(atmosphere);

  return {
    sunDir,
    sunPos,
    atmosphere,
    update(elapsed) {
      starMaterial.uniforms.uTime.value = elapsed;
      atmosphere.material.uniforms.uTime.value = elapsed;
      // A very slow breathing bloom keeps the sun from feeling frozen.
      bloom.material.opacity = 0.84 + Math.sin(elapsed * 0.22) * 0.06;
    },
  };
}
