// Mirrors crop_box() of render_core.py. Rotation is clockwise degrees, applied before the crop (expand=True).
export function rotatedSize(iw, ih, deg) {
  const a = (deg * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  return [iw * c + ih * s, iw * s + ih * c];
}

/** Visible part {left, top, right, bottom} (in rotated-image pixels) plus the rotated size {rw, rh}. */
export function cropBox(iw, ih, aspect, zoom = 1, offX = 0, offY = 0, rotate = 0) {
  const [rw, rh] = rotate ? rotatedSize(iw, ih, rotate) : [iw, ih];
  let [vw, vh] = rw / rh > aspect ? [rh * aspect, rh] : [rw, rw / aspect];
  vw /= zoom; vh /= zoom;
  const left = ((rw - vw) / 2) * (1 + offX), top = ((rh - vh) / 2) * (1 + offY);
  return { left, top, right: left + vw, bottom: top + vh, rw, rh };
}

/** Print resolution of a crop shown `widthMm` wide. */
export const cropDpi = (box, widthMm) => (box.right - box.left) / (widthMm / 25.4);
