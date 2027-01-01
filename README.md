# Vault AirBridge

[English](README.md) · [Italiano](README.it.md)

Sends a file from one device to another with light: one shows a fast sequence of QR codes, the other films them and rebuilds the
file. No cable, no network, no account. It runs in the browser and is free.

**App:** https://airbridge.vaultsemplice.com/

![A screen with a grid of codes and a phone that films it](public/img/bridge-light.webp)

![Receiving: the progress, the speed and the codes read so far](docs/receive.webp)

## Download

- [Latest release](https://github.com/diegobruvhrpiugvjrigjtibjte/vault-airbridge/releases/latest): a zip of the ready-to-serve site, with its SHA-256
- SHA-256 of 1.0.2: `fdfc592adfcb58cab962d5ed7a238f21b6e571336d37788324cf601ce041fdf1`
- [VirusTotal analysis](https://www.virustotal.com/gui/file/fdfc592adfcb58cab962d5ed7a238f21b6e571336d37788324cf601ce041fdf1): no detections on 1 January 2027
- [Guide with PDF, in five languages](https://documentation.vaultsemplice.com/?guide=airbridge)

## What it does

- Files up to 500 MB, several files together, or a text
- **Parallel optical transmission**: up to 24 independent codes side by side, 5 to 60 screens per second
- **Vault LightDelta**: when the other device already has an older version, only the missing pieces travel
- Countdown, pause, full screen, speed test between the two devices
- Any 128 packets rebuild a group: missed codes do not have to come back, and you can start filming at any moment
- Return code with the list of the missing parts; large transfers go on after the page is closed
- Optional password: Argon2id and AES-256-GCM, file name included
- CRC-32 on every code and group, SHA-256 of the whole file, six-digit session code on both devices
- Recorded videos instead of the live camera, offline mode, English and Italian

## Speed

| Speed | Codes | Screens per second | Data shown |
|---|---|---|---|
| Careful | 2 | 10 | 10 KB/s |
| Normal | 6 | 15 | 65 KB/s |
| Fast | 8 | 20 | 154 KB/s |
| Maximum | 18 | 30 | 518 KB/s |

What arrives depends on the camera and on the processor. Measured so far, 1 KB = 1000 bytes:

- Simulated camera (perspective, blur, noise, rolling shutter, 1080p): Maximum gives 454–518 KB/s at 60 pictures per second and
  346–386 at 30. Run it with `npm run camera 0/1 1080p/60`. These are short samples, and include partly read screens at both ends
- Real application in Chrome on an old Mac (Intel i5, 8 GB) reading a generated video: peak of 343 KB/s at Maximum, 128 at Fast
- **Real phones have not been measured yet**

## Limits

- It is slower than any cable or Wi-Fi
- Without a password, whoever films the screen can rebuild the file
- The three-colour mode is experimental
- The screen flashes: people sensitive to flashing lights should not look at it
- Tested in Chrome on a computer. Not yet tested on real phones, nor in Firefox and Safari

## Run it locally

```bash
npm run check   # every file the pages load exists, no private data in the site
npm test        # codes, fountain, losses, password, altered data, LightDelta, missing parts
npm run dev     # local preview with wrangler (downloaded by npx)
```

Node.js 20 or later. There is no build step. The camera works only on `https://` or `localhost`.

## Structure

```text
public/
  index.html, guide/, privacy/   Site
  app/                           Application: app.js, stage.js (screen), camera.js
  lib/
    qr.js                        Draws the codes
    gf.js                        Fountain code over GF(256)
    proto.js                     Packets, groups, windows
    parcel.js                    Compression, password, checks
    delta.js                     Vault LightDelta
    tx.js, eye.js, rx.js         Workers: sender, reader, rebuilder
  sw.js                          Offline mode
  vendor/                        Libraries, with their licences
tests/                           Engine tests and simulated camera
PROTOCOL.md                      The format
```

Other people's work, served from this site: [zxing-cpp](https://github.com/zxing-cpp/zxing-cpp) (Apache 2.0) through
[zxing-wasm](https://github.com/Sec-ant/zxing-wasm) (MIT), [hash-wasm](https://github.com/Daninet/hash-wasm) (MIT), icons from Font Awesome Free (CC BY 4.0).

## Documents

- [The format](PROTOCOL.md) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security policy](SECURITY.md)
- [License](LICENSE), [additional permissions](PERMISSIONS.md), [commercial license](COMMERCIAL.md)

## License

Copyright 2027 Diego Lacarbonara. The code is public but it is not open source: it is released under the [PolyForm Noncommercial License 1.0.0](LICENSE), like Vault Semplice, with [additional permissions](PERMISSIONS.md). The site airbridge.vaultsemplice.com is free for everyone, also for work, and your files are yours. Anyone may read and test the code. Putting the code in a product or service that makes money needs a [commercial license](COMMERCIAL.md). By sending a contribution you agree that Diego Lacarbonara may distribute it under the license of this repository and under commercial licenses.

Part of the [Vault Semplice](https://vaultsemplice.com/progetti) projects.
