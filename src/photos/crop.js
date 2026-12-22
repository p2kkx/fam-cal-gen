// Crop panel for one placed photo: pan (drag / arrows), zoom (wheel / + -), rotate, reset, disable, note.
import { cropBox, cropDpi } from "./crop_math.js";
import { photoWidthMm } from "./sync.js";
import { getPhoto } from "../store.js";
import { photoAspect, layoutItem } from "./layout.js";

const W = 340;

/** target: object that holds the crop (default: the photo's record); simple: no disable button / note (backgrounds). */
export async function mountCrop(box, { project, id, page, update, target, simple = false, aspect = photoAspect(project, page, id), widthMm }) {
  const minDpi = project.print?.min_dpi ?? 150;
  const photo = target || project.photos[id];
  const H = Math.round(W / aspect);
  const bitmap = await createImageBitmap(await getPhoto(id));  // before touching the DOM so the buttons never exist without handlers
  box.innerHTML = `<canvas id="crop-canvas" width="${W}" height="${H}"></canvas>
    <div class="crop-bar">
      <button id="crop-rotate-ccw" title="Gegen den Uhrzeigersinn drehen (L)">⟲</button>
      <button id="crop-rotate-cw" title="Im Uhrzeigersinn drehen (R)">⟳</button>
      <button id="crop-zoom-out" title="Verkleinern (-)">−</button>
      <button id="crop-zoom-in" title="Vergrößern (+)">+</button>
      <button id="crop-reset" title="Zurücksetzen (Z)">Zurücksetzen</button>
      ${simple ? "" : `<button id="crop-disable" title="Nicht im Kalender verwenden (D)"></button>`}
    </div>
    <div id="crop-low" class="warn" hidden>GERINGE AUFLÖSUNG: dieser Ausschnitt druckt mit weniger als ${minDpi} dpi</div>
    ${simple ? "" : `<label>Notiz<input id="crop-note" type="text"></label>`}`;
  const canvas = box.querySelector("#crop-canvas"), ctx = canvas.getContext("2d");
  const c = () => photo.crop || (photo.crop = {});
  const get = () => ({ rotate: c().rotate || 0, zoom: c().zoom || 1, ox: c().offset_x || 0, oy: c().offset_y || 0 });
  const set = patch => update(() => { Object.assign(c(), patch); draw(); });

  function draw() {
    const { rotate, zoom, ox, oy } = get();
    const b = cropBox(bitmap.width, bitmap.height, aspect, zoom, ox, oy, rotate);
    const s = W / (b.right - b.left);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
    ctx.translate(-b.left * s + (b.rw / 2) * s, -b.top * s + (b.rh / 2) * s);
    ctx.rotate((rotate * Math.PI) / 180);
    ctx.drawImage(bitmap, (-bitmap.width / 2) * s, (-bitmap.height / 2) * s, bitmap.width * s, bitmap.height * s);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const low = cropDpi(b, widthMm ?? layoutItem(project, page, id)?.pw ?? photoWidthMm(project, page)) < minDpi;  // measured on the stored copy: that is what the PDF is rendered from
    box.querySelector("#crop-low").hidden = !low;
    canvas.style.outline = low ? "3px solid #d1353a" : "3px solid #e6c200";
    if (!simple) box.querySelector("#crop-disable").textContent = c().disabled ? "Verwenden" : "Auslassen";
    canvas.style.opacity = c().disabled && !simple ? 0.4 : 1;
  }

  const pan = (dx, dy) => {  // dx, dy in canvas pixels: dragging moves the image, so the window moves the other way
    const { rotate, zoom, ox, oy } = get();
    const b = cropBox(bitmap.width, bitmap.height, aspect, zoom, ox, oy, rotate);
    const s = W / (b.right - b.left), vw = b.right - b.left, vh = b.bottom - b.top;
    const clamp = v => Math.max(-1, Math.min(1, v));
    set({ offset_x: b.rw - vw > 0 ? clamp(ox - (dx / s) * 2 / (b.rw - vw)) : 0, offset_y: b.rh - vh > 0 ? clamp(oy - (dy / s) * 2 / (b.rh - vh)) : 0 });
  };
  const zoomBy = f => set({ zoom: Math.max(1, Math.min(8, get().zoom * f)) });
  const rotateBy = d => set({ rotate: (((get().rotate + d) % 360) + 360) % 360 });

  let last;
  canvas.onpointerdown = e => { last = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = e => { if (last) { pan(e.clientX - last[0], e.clientY - last[1]); last = [e.clientX, e.clientY]; } };
  canvas.onpointerup = () => { last = null; };
  canvas.onwheel = e => { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1); };
  box.querySelector("#crop-rotate-cw").onclick = () => rotateBy(90);
  box.querySelector("#crop-rotate-ccw").onclick = () => rotateBy(-90);
  box.querySelector("#crop-zoom-in").onclick = () => zoomBy(1.1);
  box.querySelector("#crop-zoom-out").onclick = () => zoomBy(1 / 1.1);
  box.querySelector("#crop-reset").onclick = () => set({ rotate: 0, zoom: 1, offset_x: 0, offset_y: 0 });
  if (!simple) {
    box.querySelector("#crop-disable").onclick = () => set({ disabled: !c().disabled });
    const note = box.querySelector("#crop-note");
    note.value = c().note || "";
    note.oninput = () => update(() => { c().note = note.value; });
  }

  const keys = e => {
    if (!box.isConnected) return document.removeEventListener("keydown", keys);
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
    const step = e.shiftKey ? 40 : 10;
    const map = { ArrowLeft: () => pan(step, 0), ArrowRight: () => pan(-step, 0), ArrowUp: () => pan(0, step), ArrowDown: () => pan(0, -step),
      "+": () => zoomBy(1.1), "=": () => zoomBy(1.1), "-": () => zoomBy(1 / 1.1), r: () => rotateBy(90), l: () => rotateBy(-90),
      z: () => box.querySelector("#crop-reset").click(), d: () => box.querySelector("#crop-disable")?.click() };
    if (map[e.key]) { e.preventDefault(); map[e.key](); }
  };
  document.addEventListener("keydown", keys);
  draw();
}
