# Security

([Italiano](#italiano))

## How the project works

Vault AirBridge is a static site. There is no server code and no upload: the Content Security Policy only lets the pages
contact the site itself. The camera is used only while receiving, and its pictures are not stored.

- **Whoever sees the screen can film it.** Without a password the codes can be read by anyone in front of the screen.
- **With a password** content, name and type are encrypted with AES-256-GCM in chunks of 1 MiB, with the position of each chunk in
  its nonce. The key comes from Argon2id (64 MiB, 3 passes, random 16-byte salt). The size of the encrypted parcel stays visible.
- **Integrity**: CRC-32 on every packet and every group finds reading errors. The SHA-256 of the whole file is compared before the
  file is offered. Without a password these checks do not prove who showed the codes: compare the six digits and the screen.
- **Partial transfers** above 256 KB stay in IndexedDB until they are complete, at most 7 days from the next opening. They are as
  encrypted as the transfer is.
- File names and texts that arrive are shown as text, never as HTML. Only images, audio, video and plain text have a preview.

Code from a received transfer that runs in the page, data that leave the browser, a file accepted with a wrong SHA-256 or an
encrypted transfer that opens without its password are all security bugs.

## Reporting a vulnerability

Do not publish details or real files in an issue. Use **Security → Report a vulnerability** in this GitHub repository, or write to
info@vaultsemplice.com with the version, the browser, the steps to reproduce and the expected impact.

## Italiano

Vault AirBridge è un sito statico: nessun caricamento, e la fotocamera serve solo per ricevere. Chi vede lo schermo può filmarlo:
per i contenuti riservati usa una password (Argon2id, AES-256-GCM). Lo SHA-256 del file viene sempre controllato prima di
consegnarlo, ma senza password non dimostra chi ha mostrato i codici: confronta le sei cifre.

Per una vulnerabilità non pubblicare dettagli né file veri in una issue: usa **Security → Report a vulnerability** del repository
oppure scrivi a info@vaultsemplice.com con versione, browser, passaggi per riprodurre e impatto.
