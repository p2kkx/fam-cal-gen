/** Working copy of an image file: EXIF applied, long edge capped, white behind transparency, JPEG. Returns {blob, width, height} (original size) or null. */
export async function workingCopy(file, maxPx) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { return null; }  // not an image
  const [ow, oh] = [bmp.width, bmp.height];  // close() resets the size to 0
  const k = Math.min(1, maxPx / Math.max(ow, oh));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(ow * k), height: Math.round(oh * k) });
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);  // transparent PNGs become white, not black
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return { blob: await new Promise(r => canvas.toBlob(r, "image/jpeg", 0.92)), width: ow, height: oh };
}
