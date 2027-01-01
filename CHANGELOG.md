# Changelog

## 1.0.2 — 2027-01-01

Fixes from a review of the whole code.

- Resuming: what has arrived is now saved every three seconds, unfinished blocks included. Before, when the camera lost more than about 9% of the codes, a reloaded page started again from zero.
- The camera no longer turns on if the tab or the window is closed while the browser is still asking for the permission.
- A password typed while the file is being prepared is no longer ignored: the file is prepared again.
- The code for the other device says so when a part of it does not load, on both sides, instead of waiting without a word.
- Stopping right after the start, or pressing Enter while the codes are on the screen, no longer leaves the page stuck.
- An empty list of missing parts is refused: it stopped the sender.
- A second speed test no longer adds up with the first, and the share of codes read is right after a change of speed.
- The screen is no longer kept on after the end of a transfer, and it is kept on again when you come back to the page.
- A problem while reading the old version of a file no longer deletes what has arrived.

## 1.0.1 — 2027-01-01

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
