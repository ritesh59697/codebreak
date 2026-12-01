import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const esbuildBin = path.join(ROOT, "web", "node_modules", ".bin", "esbuild");
const entry = path.join(ROOT, "desk", "lib", "break-handler.mjs");
const outfile = path.join(ROOT, "desk", "dist", "break.mjs");

fs.mkdirSync(path.dirname(outfile), { recursive: true });
execFileSync(esbuildBin, [
  entry,
  "--bundle",
  "--platform=node",
  "--format=esm",
  '--banner:js=import { createRequire as __cbRequire } from "node:module"; const require = __cbRequire(import.meta.url);',
  `--outfile=${outfile}`,
], { stdio: "inherit" });
