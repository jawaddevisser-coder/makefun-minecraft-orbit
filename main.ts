// ORBIT hand-in program.
//
// Runtime: Node 22 with no dependencies at all (the standard library only; the
// TypeScript here is erasable, so `node main.ts` runs it directly).
//
// What it does, in order:
//   1. work out the output directory (MAKEFUN_OUTPUT_DIR, or /output)
//   2. copy the game/ folder that sits next to this file into that directory
//   3. copy the screenshots/ folder that sits next to this file into it too
//   4. hand the directory to the vendored make.fun library and save the
//      dossier it returns as <output>/dossier.json
//
// Nothing is fetched from the network and nothing outside the output directory
// is written.

import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { buildDossier } from "./vendor/makefun-game.ts";

/** The directory this program lives in: game/ and screenshots/ are beside it. */
const programDir: string = dirname(fileURLToPath(import.meta.url));

/** Where the entry is assembled. Relative paths are taken from the cwd. */
function outputDir(): string {
  const configured = process.env["MAKEFUN_OUTPUT_DIR"];
  const chosen = configured === undefined || configured === "" ? "/output" : configured;
  return isAbsolute(chosen) ? chosen : resolve(process.cwd(), chosen);
}

/**
 * Copy one directory tree beside the program into the output directory,
 * replacing whatever was there before so a second run lands the same bytes.
 */
function copyBeside(name: string, into: string): void {
  cpSync(join(programDir, name), join(into, name), {
    recursive: true,
    force: true,
    dereference: false,
  });
}

/** The caps the bounty's gate.json holds; the library needs only their shape. */
const dossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
};

const into = outputDir();
mkdirSync(into, { recursive: true });
copyBeside("game", into);
copyBeside("screenshots", into);

const dossier = buildDossier(into, dossierCaps);
writeFileSync(join(into, "dossier.json"), dossier);

console.log(`ORBIT: wrote ${join(into, "dossier.json")} (${dossier.length} bytes)`);
