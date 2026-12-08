// Fetches the Kenney CC0 GLB props the film's world expects into public/<film>/kenney/.
// Assets are not committed (they are large and not ours to vendor): each render job
// downloads the handful it needs, and CI caches the folder between runs.
// Usage: node scripts/fetch-assets.mjs [film]   (default: bridge)
import fs from "node:fs";
import path from "node:path";

const film = process.argv[2] ?? process.env.FILM ?? "bridge";
const dest = path.join(process.cwd(), "public", film, "kenney");

// names the scene loads (kept in sync with src/videos/<film>/world.ts KENNEY)
const NAMES = ["tree_oak", "tree_default", "tree_detailed", "tree_fat", "tree_cone", "tree-high-round", "tree",
  "plant_bushLarge", "plant_bushDetailed", "plant_bush", "hedge", "flower_redA", "flower_yellowA", "flower_purpleA",
  "grass_large", "grass", "lily_large", "lantern", "cart", "stall-red", "stall-green", "stall-bench",
  "banner-red", "banner-green", "windmill", "canoe"];

// Kenney CC0 kits, mirrored in public GitHub repos
const SOURCES = [
  (n) => `https://raw.githubusercontent.com/kion-dgl/psz-godot/main/assets/kenney_nature-pack/${n}.glb`,
  (n) => `https://media.githubusercontent.com/media/ZephyrRaine/HotSummerJam/main/assets/kenney_fantasy_town_kit/${n}.glb`,
  (n) => `https://media.githubusercontent.com/media/DevHuang1/embervale-godot/main/assets/models/kenney_fantasy_town/${n}.glb`,
  (n) => `https://media.githubusercontent.com/media/series-ai/jam-ready-assets/main/kenney-fantasy-town-kit/3D/fantasy/Models/GLB%20format/${n}.glb`,
];

const isGlb = (buf) => buf.length > 1024 && buf.subarray(0, 4).toString("latin1") === "glTF";

async function fetchOne(name) {
  for (const make of SOURCES) {
    const url = make(name);
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (!isGlb(buf)) continue;
      fs.writeFileSync(path.join(dest, `${name}.glb`), buf);
      return { name, url, bytes: buf.length };
    } catch { /* try the next mirror */ }
  }
  return { name, url: null, bytes: 0 };
}

fs.mkdirSync(dest, { recursive: true });
const got = [];
const missing = [];
for (const name of NAMES) {
  const r = await fetchOne(name);
  if (r.url) got.push(r); else missing.push(name);
}
const total = got.reduce((s, r) => s + r.bytes, 0);
console.log(JSON.stringify({ film, dir: path.relative(process.cwd(), dest), found: got.length, totalBytes: total, missing }, null, 2));
for (const r of got) console.log(`  ok ${r.name} (${r.bytes} B)`);
if (missing.length) console.log(`  MISSING: ${missing.join(", ")}`);
