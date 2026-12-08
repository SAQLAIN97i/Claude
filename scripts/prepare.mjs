// Copies a film source folder from the public template repo into src/videos/ and writes src/film.tsx.
// Usage: node scripts/prepare.mjs [filmFolder]   (default: bridge)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const TEMPLATE = process.env.TEMPLATE_REPO ?? "https://github.com/mromidev/claude-animated-shorts.git";
const film = process.argv[2] ?? process.env.FILM ?? "bridge";
const root = process.cwd();
const tmpl = path.join(root, ".template");

if (!fs.existsSync(path.join(tmpl, ".git"))) {
  fs.rmSync(tmpl, { recursive: true, force: true });
  execFileSync("git", ["clone", "--depth", "1", TEMPLATE, tmpl], { stdio: "inherit" });
}

const src = path.join(tmpl, "templates", film);
if (!fs.existsSync(src)) {
  const available = fs.readdirSync(path.join(tmpl, "templates")).join(", ");
  throw new Error(`film folder templates/${film} not found; available: ${available}`);
}

const dest = path.join(root, "src", "videos", film);
fs.rmSync(dest, { recursive: true, force: true });
fs.mkdirSync(dest, { recursive: true });
fs.cpSync(src, dest, { recursive: true });

const tsxFiles = fs.readdirSync(dest).filter((f) => f.endsWith(".tsx"));
if (!tsxFiles.length) throw new Error(`no .tsx found in ${dest}`);
const mainFile = tsxFiles.includes("Bridge.tsx") ? "Bridge.tsx" : tsxFiles[0];
const mainSrc = fs.readFileSync(path.join(dest, mainFile), "utf8");

const compMatch = mainSrc.match(/export const (\w+)\s*:\s*React\.FC/);
const framesMatch = mainSrc.match(/export const (\w*FRAMES\w*)\s*=/);
let framesExport = framesMatch?.[1];
const componentExport = compMatch?.[1] ?? "default";

if (!framesExport) {
  // fall back to TOTAL exported by story.ts imported by the main file
  const story = fs.readFileSync(path.join(dest, "story.ts"), "utf8");
  const total = story.match(/export const TOTAL\s*=\s*(\d+)/);
  if (!total) throw new Error("could not find frame count (BRIDGE_FRAMES / TOTAL)");
  framesExport = `FRAMES_CONST_${total[1]}`;
}

const modulePath = `./videos/${film}/${mainFile.replace(/\.tsx$/, "")}`;
const lines = [
  'import React from "react";',
  `import { ${componentExport} as FilmComponent${framesExport.startsWith("FRAMES_CONST_") ? "" : `, ${framesExport} as FILM_FRAMES`} } from "${modulePath}";`,
  "",
  `export const FILM_ID = "${film === "bridge" ? "BridgeShort" : film.replace(/[^a-zA-Z0-9]/g, "") + "Short"}";`,
];
if (framesExport.startsWith("FRAMES_CONST_")) {
  lines.push(`export const FILM_FRAMES = ${framesExport.replace("FRAMES_CONST_", "")};`);
} else {
  lines.push("export { FILM_FRAMES };");
}
lines.push("export const Film = FilmComponent as React.FC;");
lines.push("");
fs.writeFileSync(path.join(root, "src", "film.tsx"), lines.join("\n"));

const summary = { film, mainFile, componentExport, filmId: film, written: "src/film.tsx" };
console.log(JSON.stringify(summary));
