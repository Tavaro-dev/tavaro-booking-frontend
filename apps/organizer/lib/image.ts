/** Makes a photo small enough to keep in the browser. */
export async function shrink(file: Blob, width = 1600): Promise<string> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, width / img.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // a see-through PNG would turn black as a JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}

/** A photo from the booking system, to keep in the browser. A small JPEG stays as it is, so it doesn't lose a little each time the event is edited. Empty when it can't be read. */
export async function photoFrom(imageId: string | null): Promise<string> {
  if (!imageId) return "";
  try {
    const r = await fetch(`/photos/${imageId}`);
    if (!r.ok) return "";
    const file = await r.blob();
    if (file.type !== "image/jpeg" || file.size > 1_000_000) return await shrink(file);
    return await new Promise((done, fail) => { const x = new FileReader(); x.onload = () => done(String(x.result)); x.onerror = () => fail(x.error); x.readAsDataURL(file); });
  } catch { return ""; }
}
