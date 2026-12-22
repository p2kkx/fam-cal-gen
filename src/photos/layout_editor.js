// "Foto-Layout" tab: drag the photos of a month page to a new place, change size and tilt.
import { state, update } from "../app.js";
import { getPhoto } from "../store.js";
import { autoLayout, frameSize, AREA } from "./layout.js";

const NS = "http://www.w3.org/2000/svg";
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

  box.innerHTML = `<svg viewBox="0 0 ${AREA.w} ${AREA.h}" role="img" aria-label="Seitenhälfte mit den Fotos"></svg>
    <div class="tools">
      <label>Größe <input id="lay-size" type="range" min="30" max="200" step="1"> <span id="lay-size-v"></span></label>
      <label>Drehung <input id="lay-rot" type="range" min="-15" max="15" step="0.5"> <span id="lay-rot-v"></span></label>
      <button id="lay-auto" ${custom ? "" : "disabled"}>Automatisch anordnen</button>
    </div>
    <p class="hint">${custom ? "Eigene Anordnung." : "Automatische Anordnung."} Foto ziehen zum Verschieben, anklicken für Größe und Drehung. Oben bleibt ein Streifen für die Spiralbindung frei, unten der Jahreszeitenstreifen.</p>`;
  const svg = box.querySelector("svg");
  const el = (n, a, parent = svg) => { const e = document.createElementNS(NS, n); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); parent.appendChild(e); return e; };
  el("rect", { x: 0, y: 0, width: AREA.w, height: 20, fill: "#e03131", opacity: 0.18 });          // binding clearance
  el("rect", { x: 0, y: AREA.h - 7, width: AREA.w, height: 7, fill: "#2f9e44", opacity: 0.25 });  // season stripe
  const groups = layout.map((b, i) => {
    const f = frameSize(b.pw, framed), g = el("g", { class: "photo" + (i === selected ? " sel" : "") });
    el("rect", { class: "frame", x: -f.w / 2, y: -f.h / 2, width: f.w, height: f.h, fill: "#fff", rx: 1 }, g);
    el("image", { href: urls[i], x: -b.pw / 2, y: -f.h / 2 + f.top, width: b.pw, height: b.pw / 1.5, preserveAspectRatio: "xMidYMid slice" }, g);
    const place = (c) => g.setAttribute("transform", `translate(${c.cx} ${AREA.h - c.cy}) rotate(${-c.rot})`);
    place(b);
    g.addEventListener("pointerdown", e => start(e, i, g, place));
    return g;
  });
  const size = box.querySelector("#lay-size"), rot = box.querySelector("#lay-rot");
  const sync = () => { const b = layout[selected]; size.value = b.pw; rot.value = b.rot; box.querySelector("#lay-size-v").textContent = Math.round(b.pw) + " mm"; box.querySelector("#lay-rot-v").textContent = b.rot + "°"; };
  sync();

  const save = next => update(pr => { (pr.layouts ||= {})[page] = next.map(b => ({ cx: +b.cx.toFixed(2), cy: +b.cy.toFixed(2), pw: +b.pw.toFixed(2), rot: +b.rot.toFixed(2) })); });
  const change = (k, v) => { const next = layout.map(b => ({ ...b })); next[selected][k] = v; save(next); };
  size.onchange = () => change("pw", Number(size.value));
  rot.onchange = () => change("rot", Number(rot.value));
  size.oninput = () => { box.querySelector("#lay-size-v").textContent = size.value + " mm"; };
  rot.oninput = () => { box.querySelector("#lay-rot-v").textContent = rot.value + "°"; };
  box.querySelector("#lay-auto").onclick = () => { update(pr => { delete pr.layouts?.[page]; if (pr.layouts && !Object.keys(pr.layouts).length) delete pr.layouts; }); };

  function start(e, i, g, place) {
    e.preventDefault();
    selected = i;
    groups.forEach((x, j) => x.classList.toggle("sel", j === i));
    g.parentNode.appendChild(g);  // on top while dragging
    sync();
    const pt = ev => { const m = svg.getScreenCTM().inverse(); const q = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m); return { x: q.x, y: AREA.h - q.y }; };
    const from = pt(e), orig = { ...layout[i] }, cur = { ...orig };
    let moved = false;
    g.setPointerCapture(e.pointerId);
    g.onpointermove = ev => {
      const q = pt(ev), f = frameSize(cur.pw, framed);
      cur.cx = Math.min(AREA.w - f.w / 2, Math.max(f.w / 2, orig.cx + q.x - from.x));
      cur.cy = Math.min(AREA.h - 20 - f.h / 2, Math.max(7 + f.h / 2, orig.cy + q.y - from.y));  // stay inside the printable band
      moved = true; place(cur);
    };
    g.onpointerup = () => {
      g.onpointermove = g.onpointerup = null;
      if (!moved) return;
      const next = layout.map(b => ({ ...b })); next[i] = cur; save(next);
    };
  }
}
