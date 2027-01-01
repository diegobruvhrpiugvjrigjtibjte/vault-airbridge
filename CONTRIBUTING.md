# Contributing

Thank you for your interest in Vault AirBridge. ([Italiano](#italiano))

1. Install Node.js 20 or later.
2. `npm run check` for the static checks, `npm test` for the engine, `npm run camera` for the simulated camera.
3. `npm run dev`, or serve `public/` with any static server. The camera needs `https://` or `localhost`.

There is no build step: edit the files in `public/` directly.

- Nothing leaves the browser: no uploads, trackers, accounts or files loaded from other sites.
- A change to the format needs a new number in the heading and must be written in [PROTOCOL.md](PROTOCOL.md).
- A file is offered only when its SHA-256 is right.
- Speeds written in the texts must come from a measurement, with its conditions.
- For security bugs follow [SECURITY.md](SECURITY.md).

## Italiano

Serve Node.js 20 o successivo: `npm run check`, `npm test`, `npm run camera`. Niente da compilare, si modificano i file in
`public/`. I file restano nel browser, un file si consegna solo se lo SHA-256 è giusto, e le velocità scritte nei testi devono
venire da una misura.
