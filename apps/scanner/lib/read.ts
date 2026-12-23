import { prepareZXingModule, purgeZXingModule, readBarcodes } from "zxing-wasm/reader";

const overrides = { locateFile: (file: string, prefix: string) => (file.endsWith(".wasm") ? new URL("zxing-wasm/reader/zxing_reader.wasm", import.meta.url).href : prefix + file) };

/** Gets the QR reader from our own site (by default it comes from someone else's), before the first ticket needs it. */
export const loadReader = () =>
  prepareZXingModule({ overrides, fireImmediately: true }).catch((e) => {
    purgeZXingModule(); // it remembers a failure, so Try Again would never work
    throw e;
  });

/** The text of the QR in the picture, or "". Copes with tilted, blurred, dim and white on black codes. */
export async function readQr(image: ImageData): Promise<string> {
  const [found] = await readBarcodes(image, { formats: ["QRCode"], maxNumberOfSymbols: 1 });
  return found?.text ?? "";
}
