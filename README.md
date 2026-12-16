# Filmy

Find a true IMAX screen near you. Filmy maps the world's open IMAX theaters and
shows which have 15/70mm film projectors, which are digital, and which have a
giant screen. It also compares film and digital camera sensors at the same scale.

Live at [filmy-green.vercel.app](https://filmy-green.vercel.app).

## How it works

- **Next.js 15, React 19, TypeScript, Tailwind CSS.** Pages are prerendered. There
  is no database and no login.
- **The home-page globe** is a small 2D canvas fed by `public/globe.json`, so the
  landing page needs neither WebGL nor a map library.
- **The theater map** uses MapLibre, loaded only on `/screens` and only after search
  is ready. Without WebGL, search and "Near me" still work.
- **Location stays in the browser.** "Near me" distances are worked out on the
  device. Map tiles for the area on screen come from CARTO and Esri.

## Run it

Needs Node 22.18 or newer.

```bash
npm install
npm run dev     # http://localhost:3000
npm test
npm run build
```

The map, search, globe and sensors need no environment variables. The contact form
uses `RESEND_API_KEY`, `SMTP_FROM` and `CONTACT_EMAILS`.

## Theater data

`src/data/screens.json` is the source of truth. The map files in `public/` are
generated from it.

```bash
npm run data:sync              # report what changed upstream
npm run data:sync -- --write   # save it and rebuild the map files
npm run data:geojson           # rebuild the map files only
```

A GitHub Action runs the sync once a day and commits only when a theater changed.
Each run downloads one file. Only theaters that are new to us are looked up on
OpenStreetMap's Nominatim, at one request per second, and every answer is cached in
`src/data/geocodes.json`.

When only the city can be found, the theater is marked `approximate` and the site
says so.

## Credits

- Theater list: [r-imax/imaxguide](https://github.com/r-imax/imaxguide) (MIT)
- Locations and map data: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL)
- Basemaps: © [CARTO](https://carto.com/attributions), Esri
- Globe land outline: [Natural Earth](https://www.naturalearthdata.com) (public domain)

Filmy is not affiliated with IMAX.
