// Block registry: ids, names, palette and glow metadata for ORBIT.
//
// base:      rgb 0..1 flat colour, multiplied by the block texture and light.
// light:     how much the block lifts its own shading (0..1).
// glow:      rgb tint for the additive self-lit pass; null for matte blocks.
// emissive:  0..1 strength of that self-lit pass (crystals burn, vents simmer).
// solid:     blocks the player and hides the neighbouring voxel face.

export const AIR = 0;
export const BLOOM = 1; // the green surface crust
export const LOAM = 2; // brown soil under the crust
export const BASALT = 3; // grey inner rock
export const BARK = 4; // spire trunks
export const CANOPY = 5; // teal leaf clusters
export const CRYSTAL = 6; // star crystal, faintly self-lit
export const VENT = 7; // air vent, breathes oxygen back into the suit

export const BLOCKS = [
  null,
  { name: "bloom",  base: [0.24, 0.62, 0.35], solid: true, light: 0,    glow: null,              emissive: 0 },
  { name: "loam",   base: [0.45, 0.30, 0.21], solid: true, light: 0,    glow: null,              emissive: 0 },
  { name: "basalt", base: [0.33, 0.36, 0.43], solid: true, light: 0,    glow: null,              emissive: 0 },
  { name: "bark",   base: [0.38, 0.26, 0.19], solid: true, light: 0,    glow: null,              emissive: 0 },
  { name: "canopy", base: [0.12, 0.42, 0.34], solid: true, light: 0,    glow: null,              emissive: 0 },
  { name: "star",   base: [0.24, 0.72, 1.00], solid: true, light: 0.22, glow: [0.18, 0.72, 1.0],  emissive: 0.5 },
  { name: "vent",   base: [0.46, 0.70, 0.78], solid: true, light: 0.18, glow: [0.5, 0.92, 0.95], emissive: 0.28 },
];

// The six blocks the player can build with (hotbar order).
export const PLACEABLE = [BLOOM, LOAM, BASALT, BARK, CANOPY, CRYSTAL];

export function blockName(id) {
  const b = BLOCKS[id];
  return b ? b.name : "air";
}

export function isSolid(id) {
  const b = BLOCKS[id];
  return !!(b && b.solid);
}

export function blockColor(id) {
  const b = BLOCKS[id] ?? BLOCKS[BASALT];
  return b.base;
}

// Additive glow tint for blocks that should stay visible on the night side.
export function blockGlow(id) {
  const b = BLOCKS[id];
  return b && b.glow ? b.glow : null;
}

export function blockEmissive(id) {
  const b = BLOCKS[id];
  return b ? b.emissive : 0;
}

// CSS colour for hotbar swatches.
export function blockCss(id) {
  const [r, g, b] = blockColor(id);
  const to = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255);
  return `rgb(${to(r * 1.12)}, ${to(g * 1.12)}, ${to(b * 1.12)})`;
}
