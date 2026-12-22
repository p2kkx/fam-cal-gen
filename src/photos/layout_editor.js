// "Foto-Layout" tab: drag the photos of a month page to a new place, change size and tilt.
import { state, update } from "../app.js";
import { getPhoto } from "../store.js";
import { autoLayout, frameSize, AREA } from "./layout.js";

const NS = "http://www.w3.org/2000/svg";
const PAD = 12, MARGIN = 10, BIND = 20, STRIPE = 7, ROT_ARM = 9;  // mm: space around the page, side margin, binding clearance, season stripe, rotation handle distance
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const thumbs = new Map();  // photo id -> object URL
async function thumb(id) {
  if (!thumbs.has(id)) { const b = await getPhoto(id); thumbs.set(id, b ? URL.createObjectURL(b) : ""); }
  return thumbs.get(id);
}

/** Photo ids shown on a month page, in print order (empty slots are skipped, like the renderer does). */
const shownIds = (p, page) => (p.slots[page] || []).filter(id => id && p.photos[id] && !p.photos[id].crop?.disabled).slice(0, 8);

let selected = 0;

export async function renderLayoutEditor(box) {
  const p = state.project, page = state.page;
  const ids = page === "cover" ? [] : shownIds(p, page);
  if (!ids.length) {
    box.innerHTML = `<p class="hint">${page === "cover" ? "Das Titelbild hat kein Foto-Layout." : "Für diesen Monat sind keine Fotos platziert. Lege zuerst Fotos im Bereich „Fotos“ ab."}</p>`;
    return;
  }
  const framed = p.photo_frame !== false;
  const custom = p.layouts?.[page]?.length === ids.length;
  const layout = custom ? p.layouts[page] : autoLayout(ids.length, framed);
  selected = Math.min(selected, ids.length - 1);
  const urls = await Promise.all(ids.map(thumb));

  const others = Object.keys(p.layouts || {}).filter(m => m !== page).sort();
  box.innerHTML = `<svg viewBox="${-PAD} ${-PAD} ${AREA.w + 2 * PAD} ${AREA.h + 2 * PAD}" role="img" aria-label="Seitenhälfte mit den Fotos"></svg>
    <div class="tools">
      <label>Größe <input id="lay-size" type="range" min="30" max="200" step="1"> <span id="lay-size-v"></span></label>
      <label>Drehung <input id="lay-rot" type="range" min="-45" max="45" step="0.5"> <span id="lay-rot-v"></span></label>
      <button id="lay-auto" ${custom ? "" : "disabled"}>Automatisch anordnen</button>
      <label>Layout übernehmen von <select id="lay-copy" ${others.length ? "" : "disabled"}><option value="">${others.length ? "Monat wählen …" : "(kein anderes Layout)"}</option>${others.map(m => `<option value="${m}">${MONTHS[Number(m) - 1]}</option>`).join("")}</select></label>
    </div>
    <p class="hint">${custom ? "Eigene Anordnung." : "Automatische Anordnung."} Foto ziehen = verschieben. Foto anklicken: orangene Ecke = Größe, Punkt oben = Drehung. Rot = Rand, der frei bleibt (Seite und Spiralbindung), grün = Jahreszeitenstreifen.</p>`;
  const svg = box.querySelector("svg");
  const el = (n, a, parent = svg) => { const e = document.createElementNS(NS, n); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); parent.appendChild(e); return e; };
  el("rect", { x: 0, y: 0, width: AREA.w, height: AREA.h, fill: "#cfe6f7" });
  el("rect", { x: 0, y: 0, width: AREA.w, height: BIND, fill: "#e03131", opacity: 0.22 });                       // Wire-O binding
  el("rect", { x: 0, y: BIND, width: MARGIN, height: AREA.h - BIND, fill: "#e03131", opacity: 0.22 });           // side margins
  el("rect", { x: AREA.w - MARGIN, y: BIND, width: MARGIN, height: AREA.h - BIND, fill: "#e03131", opacity: 0.22 });
  el("rect", { x: 0, y: AREA.h - STRIPE, width: AREA.w, height: STRIPE, fill: "#2f9e44", opacity: 0.3 });        // season stripe
  el("rect", { x: MARGIN, y: BIND, width: AREA.w - 2 * MARGIN, height: AREA.h - BIND - STRIPE, fill: "none", stroke: "#c92a2a", "stroke-width": 0.5, "stroke-dasharray": "3 2" });
  el("rect", { x: 0, y: 0, width: AREA.w, height: AREA.h, fill: "none", stroke: "#333", "stroke-width": 0.8 });   // page edge

  const g = layout.map((b, i) => { const grp = el("g", { class: "photo" + (i === selected ? " sel" : "") }); return grp; });
  const cur = layout.map(b => ({ ...b }));
  const parts = [];
  const draw = i => {
    const c = cur[i], f = frameSize(c.pw, framed), { frame, img, hs, hr, stem } = parts[i];
    frame.setAttribute("x", -f.w / 2); frame.setAttribute("y", -f.h / 2); frame.setAttribute("width", f.w); frame.setAttribute("height", f.h);
    img.setAttribute("x", -c.pw / 2); img.setAttribute("y", -f.h / 2 + f.top); img.setAttribute("width", c.pw); img.setAttribute("height", c.pw / 1.5);
    hs.setAttribute("x", f.w / 2 - 3); hs.setAttribute("y", f.h / 2 - 3);
    hr.setAttribute("cy", -f.h / 2 - ROT_ARM); stem.setAttribute("y1", -f.h / 2); stem.setAttribute("y2", -f.h / 2 - ROT_ARM);
    g[i].setAttribute("transform", `translate(${c.cx} ${AREA.h - c.cy}) rotate(${-c.rot})`);
  };
  cur.forEach((b, i) => {
    const grp = g[i];
    const frame = el("rect", { class: "frame", fill: "#fff", rx: 1 }, grp);
    const img = el("image", { href: urls[i], preserveAspectRatio: "xMidYMid slice" }, grp);
    const stem = el("line", { class: "handle", x1: 0, x2: 0, stroke: "#e8590c", "stroke-width": 0.5 }, grp);
    const hr = el("circle", { class: "handle rot", cx: 0, r: 3, fill: "#fff", stroke: "#e8590c", "stroke-width": 0.8 }, grp);
    const hs = el("rect", { class: "handle scale", width: 6, height: 6, fill: "#e8590c" }, grp);
    parts[i] = { frame, img, hs, hr, stem };
    draw(i);
    grp.addEventListener("pointerdown", e => start(e, i, grp, "move"));
    hs.addEventListener("pointerdown", e => { e.stopPropagation(); start(e, i, hs, "scale"); });
    hr.addEventListener("pointerdown", e => { e.stopPropagation(); start(e, i, hr, "rotate"); });
  });
  const size = box.querySelector("#lay-size"), rot = box.querySelector("#lay-rot");
  const label = () => { const b = cur[selected]; box.querySelector("#lay-size-v").textContent = Math.round(b.pw) + " mm"; box.querySelector("#lay-rot-v").textContent = Math.round(b.rot * 2) / 2 + "°"; size.value = b.pw; rot.value = b.rot; };
  label();

  const save = () => update(pr => { (pr.layouts ||= {})[page] = cur.map(b => ({ cx: +b.cx.toFixed(2), cy: +b.cy.toFixed(2), pw: +b.pw.toFixed(2), rot: +b.rot.toFixed(2) })); });
  size.oninput = () => { cur[selected].pw = Number(size.value); clampInside(selected); draw(selected); label(); };
  rot.oninput = () => { cur[selected].rot = Number(rot.value); draw(selected); label(); };
  size.onchange = () => { size.oninput(); save(); };
  rot.onchange = () => { rot.oninput(); save(); };
  box.querySelector("#lay-auto").onclick = () => update(pr => { delete pr.layouts?.[page]; if (pr.layouts && !Object.keys(pr.layouts).length) delete pr.layouts; });
  box.querySelector("#lay-copy").onchange = e => {
    const from = p.layouts[e.target.value], auto = autoLayout(ids.length, framed);
    update(pr => { (pr.layouts ||= {})[page] = ids.map((_, i) => ({ ...(from[i] || auto[i]) })); });  // fewer photos: first ones; more photos: the rest stay automatic
  };

  function clampInside(i) {
    const c = cur[i], f = frameSize(c.pw, framed);
    c.cx = Math.min(AREA.w - MARGIN - f.w / 2, Math.max(MARGIN + f.w / 2, c.cx));
    c.cy = Math.min(AREA.h - BIND - f.h / 2, Math.max(STRIPE + f.h / 2, c.cy));  // stay inside the printable band
  }

  function start(e, i, target, mode) {
    e.preventDefault();
    selected = i;
    g.forEach((x, j) => x.classList.toggle("sel", j === i));
    g[i].parentNode.appendChild(g[i]);  // on top while dragging
    label();
    const pt = ev => { const q = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse()); return { x: q.x, y: AREA.h - q.y }; };
    const from = pt(e), orig = { ...cur[i] };
    const dist0 = Math.hypot(from.x - orig.cx, from.y - orig.cy) || 1;
    let moved = false;
    target.setPointerCapture?.(e.pointerId);
    target.onpointermove = ev => {
      const q = pt(ev), c = cur[i];
      if (mode === "move") { c.cx = orig.cx + q.x - from.x; c.cy = orig.cy + q.y - from.y; }
      else if (mode === "scale") c.pw = Math.min(200, Math.max(30, orig.pw * Math.hypot(q.x - orig.cx, q.y - orig.cy) / dist0));
      else c.rot = Math.max(-45, Math.min(45, Math.round(Math.atan2(-(q.x - orig.cx), q.y - orig.cy) * 180 / Math.PI * 2) / 2));
      clampInside(i); moved = true; draw(i); label();
    };
    target.onpointerup = () => { target.onpointermove = target.onpointerup = null; if (moved) save(); };
  }
}
