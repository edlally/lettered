# HDRI lighting

Put an equirectangular environment image here (Radiance `.hdr` works best; `.jpg`, `.png` and `.webp` work too).
`npm run engine` (which also runs before `dev`, `live` and `build`) lists the files in `generated/hdri.ts`, and the
configurator then lights the ring with the first one (alphabetical order); with more than one, the Studio tab offers a
choice. The image is scaled to at most 2048 px wide in the browser, so a 2K file is plenty. Files are served as they are,
so keep them small (a 2K `.hdr` is about 6 MB).
