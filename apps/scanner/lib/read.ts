import { prepareZXingModule, purgeZXingModule, readBarcodes } from "zxing-wasm/reader";

const overrides = { locateFile: (file: string, prefix: string) => (file.endsWith(".wasm") ? new URL("zxing-wasm/reader/zxing_reader.wasm", import.meta.url).href : prefix + file) };

/** Gets the QR reader from our own site (by default it comes from someone else's), before the first ticket needs it. */
export const loadReader = () =>
  prepareZXingModule({ overrides, fireImmediately: true }).catch((e) => {
    purgeZXingModule(); // it remembers a failure, so Try Again would never work
    throw e;
  });

/**
 * The text of the QR in the middle of the picture, or "": a page can hold a whole group's tickets. One further from the
 * middle than its own width is a neighbour, so it is left alone. Copes with tilted, blurred, dim and white on black codes.
 */
export async function readQr(image: ImageData): Promise<string> {
  const found = await readBarcodes(image, { formats: ["QRCode"], maxNumberOfSymbols: 8 });
  const [nearest] = found
    .map(({ text, position: { topLeft: a, topRight: b, bottomRight: c } }) => ({
      text, width: Math.hypot(b.x - a.x, b.y - a.y), off: Math.hypot((a.x + c.x - image.width) / 2, (a.y + c.y - image.height) / 2),
    }))
    .sort((a, b) => a.off - b.off);
  return nearest && nearest.off <= nearest.width ? nearest.text : "";
}
