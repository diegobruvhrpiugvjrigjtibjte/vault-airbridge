# The AirBridge format, version 1

All numbers are big-endian. Sizes are in bytes.

## 1. Parcel

`heading` is UTF-8 JSON, `body` is a sequence of bytes.

| Field | Meaning |
|---|---|
| `v` | 1 |
| `k` | kind: `file`, `delta`, `index`, `want`, `patch`, `missing` |
| `p` | size of the body |
| `n`, `t`, `s`, `h` | name, type, size and SHA-256 (hex) of the final file |
| `z` | 1 when the body is compressed with raw DEFLATE |
| `d` | data of LightDelta, see section 5 |
| `e` | only with a password: `s` salt, `i` nonce prefix, `m` encrypted fields, all base64 |

With a password `n`, `t`, `s`, `h`, `z` and `d` are not in clear: they are the JSON encrypted in `e.m`. The key is
Argon2id(password in NFC, salt of 16 bytes, 64 MiB, 3 passes, 1 lane, 32 bytes). Everything is AES-256-GCM with additional data
`airbridge1|<kind>` and nonce = 8 random bytes + a 4-byte counter: 0 for `e.m`, then 1, 2, 3… for the chunks of 1 MiB of the body.
Compression comes before encryption.

`SHA-256(heading)`: bytes 0–3 are the session number; bytes 4–7 modulo 1,000,000 are the six digits shown to people.

## 2. Groups and windows

The body is cut into groups of 30,716 bytes, the last one filled with zeros. A group ends with the CRC-32 of those bytes, so it is
128 pieces of 240 bytes. 64 groups make a window; the last window can be shorter.

Packet `e` of group `g` is piece `e` when `e < 128`. Otherwise it is the sum over GF(2^8), polynomial 0x11D, of all the pieces
multiplied by 128 coefficients, produced by a generator that starts from `g` and `e` (function `coefs` in `public/lib/gf.js`).
Any 128 packets rebuild a group with probability above 99%; each extra packet makes a failure about 256 times rarer.

## 3. Code

One QR code, byte mode, error correction L, mask 0, holds one packet:

| Bytes | Content |
|---|---|
| 0 | 0xAB |
| 1 | type: 1 data, 2 heading, 3 single group, 4 speed test |
| 2–5 | session |
| 6–8 | window (type 1), offset in the heading (type 2), group (type 3) |
| 9–12 | counter (1), size of the heading (2), first packet (3) |
| 13 | position of the code on the screen |
| 14 | number of the screen, modulo 256 |
| 15–18 | CRC-32 of bytes 0–14 followed by the content |
| 19… | content: 1 to 12 pieces, or a part of the heading |

The content is combined with a fixed noise that depends on session, counter and window, only to avoid regular drawings. For type 1,
piece `i` of a code belongs to group `(counter + i) mod groups` of the window, packet `floor((counter + i) / groups)`.

Versions in use and pieces carried: 10→1, 15→2, 19→3, 22→4, 25→5, 27→6, 30→7, 40→12.

In the three-colour mode three codes share the same place: each one is dark in one channel (red, green, blue).

## 4. Order

The first screens carry only the heading, which then comes back about once every 0.8 seconds. The windows follow one another with
10% extra packets, then 32 more packets per group go round without end. A receiver can start at any moment.

## 5. Vault LightDelta

Cut points come from a rolling hash (gear) on the content, with average size between 1 and 128 KiB chosen from the size of the
file, minimum a quarter and maximum four times the average. The identifier of a piece is the first 8 bytes of its SHA-256.

- **The sender has both versions** (`delta`): `d.b`, `d.n`, `d.s` are SHA-256, name and size of the old version. The body is a list
  of operations (copy from the old version, or take the next new bytes), followed by the new bytes.
- **Only the receiver has the old version**: an `index` goes first (identifier and length of every piece, `d.a` = average size). The
  receiver answers with `want`: one bit for each missing piece, `d.o` = session of the index. Then `patch` carries those pieces.

Whatever the way, the result is accepted only if its SHA-256 is `h`.

## 6. Missing parts

`missing` lists the incomplete groups (distance from the previous one and packets still needed, as variable-length integers), with
`d.o` = session of the transfer. The sender answers with type 3 packets, 20% more than requested.
