# Changelog

## 1.0.1 (1 January 2027)

- A part of the application that does not load, for example on a weak connection, is started again up to three times. Before, the page stayed still with the codes read and the progress at 0%.
- If it still does not load, the page says so.
- Receiving no longer waits for the browser storage when it does not answer.

## 1.0.0 — 2027-01-01

First version.

- Files up to 500 MB, several files together, or a text, from a screen to a camera. Countdown, pause, full screen.
- Parallel optical transmission: up to 24 independent codes side by side, with a fountain code over GF(256).
- Vault LightDelta: only the missing pieces travel, when the sender or only the receiver has the old version.
- Return code with the list of the missing parts, progress kept when the page is closed, recorded videos.
- Optional password (Argon2id, AES-256-GCM), SHA-256 of the result, six-digit session code.
- Speed test between two devices, three-colour mode (experimental), offline mode.
- English and Italian, light, dark and automatic theme.
