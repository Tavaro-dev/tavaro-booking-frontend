import assert from "node:assert/strict";
import { test } from "node:test";
import QRCode from "qrcode";
import { readQr } from "./read.ts";

const CODE = "R7536K2JNPCS5WED";

/** What a camera sees of a ticket held up to it: `tilt` narrows the far side, `turn` is in degrees, `size` is the QR's share of the picture. */
function photo({ tilt = 0, turn = 0, size = 0.6, x = 0.5, blur = 0, dark = 0, light = 255 } = {}): ImageData {
  const qr = QRCode.create(CODE, {}).modules, side = 720, a = (turn * Math.PI) / 180;
  const grey = new Float32Array(side * side);
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
    const u = (i / side - x) / size, v = (j / side - 0.5) / size;
    const s = u * Math.cos(a) + v * Math.sin(a), t = v * Math.cos(a) - u * Math.sin(a);
    const w = 1 - tilt * s; // further away to one side
    const col = Math.floor((s / w + 0.5) * qr.size), row = Math.floor((t / w + 0.5) * qr.size);
    const ink = col >= 0 && row >= 0 && col < qr.size && row < qr.size && qr.get(row, col);
    grey[j * side + i] = ink ? dark : light;
  }
  const data = new Uint8ClampedArray(side * side * 4);
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
    let sum = 0, n = 0;
    for (let q = -blur; q <= blur; q++) for (let p = -blur; p <= blur; p++) if (j + q >= 0 && j + q < side && i + p >= 0 && i + p < side) { sum += grey[(j + q) * side + i + p]; n++; }
    data.set([sum / n, sum / n, sum / n, 255], (j * side + i) * 4);
  }
  return { data, width: side, height: side, colorSpace: "srgb" } as ImageData;
}

for (const [name, how] of Object.entries({
  "held straight": {},
  "tilted and turned, as people hold a phone": { tilt: 0.35, turn: 12 },
  "upside down": { turn: 180 },
  "off to one side": { x: 0.3, size: 0.45, tilt: 0.25, turn: -8 },
  "far away": { size: 0.15 },
  "blurred": { blur: 6 },
  "in poor light": { dark: 40, light: 75 },
  "white on black": { dark: 255, light: 0 },
})) test(`reads a ticket ${name}`, async () => assert.equal(await readQr(photo(how)), CODE));

test("a picture with no QR reads as nothing", async () => assert.equal(await readQr(photo({ dark: 255 })), ""));
