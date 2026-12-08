# Claude
## Props (3D asset files)

The film's world loads Kenney CC0 props from `public/<film>/kenney/*.glb` (trees, plants,
flowers, lantern, cart, market stalls, banners, windmill, canoe). They are small (a few hundred
KB in total) and are committed under `public/bridge/kenney/`, so a render needs no network
access for assets. For a new film, `node scripts/fetch-assets.mjs <film>` downloads the same
set from public Kenney mirrors (Kenney Nature Kit and Fantasy Town Kit, CC0) — adjust the
`NAMES` list to whatever the new `world.ts` loads. Attribution: Kenney (kenney.nl), CC0 1.0.
