// Editor for the look of the pages: background and photo frame colour, one for the whole year, optionally an own one per page. Pattern or uploaded picture.
import { esc, hint } from "../dom.js";
import { putPhoto, getPhoto, deletePhoto, DEFAULT_BACKGROUND } from "../store.js";
import { workingCopy } from "../photos/work.js";
import { mountCrop } from "../photos/crop.js";
import { state } from "../app.js";
import { area, backgroundAspect, frameColor } from "../photos/layout.js";

const PATTERNS = { twigs: "Zweige", dots: "Punkte", stripes: "Streifen", zigzag: "Zickzack", triangles: "Dreiecke", honeycomb: "Waben",
  waves: "Wellen", fans: "Fächer", diamonds: "Rauten", terrazzo: "Terrazzo", none: "Einfarbig" };

const row = (label, control) => `<label class="row"><span>${label}</span>${control}</label>`;
const slider = (k, min, max, value) => `<span class="slider"><input type="range" min="${min}" max="${max}" data-k="${k}" value="${value}"><output>${value} %</output></span>`;

export const backgroundSection = {
  id: "backgrounds", title: "Gestaltung", perPage: true,
  render(box, { project, update }) {
    const page = state.page, own = project.month_backgrounds?.[page];
    const bg = own || project.background, key = own ? page : "all";
    const label = document.querySelector(`#page option[value="${page}"]`).textContent.replace(/ \(\d+\)$/, "");
    const redraw = () => this.render(box, { project, update });
    const set = (k, v) => update(p => { (own ? p.month_backgrounds[page] : p.background)[k] = v; });
    // a picture is only deleted when it belongs to the background being edited
    const dropImage = async () => { if (bg.image === `bg_${key}`) await deletePhoto(bg.image); };

    box.innerHTML = `<h2>Gestaltung ${hint("„Alle Seiten“ gilt für jede Seite ohne eigenen Hintergrund. Für einen einzelnen Monat oben die Seite wählen und auf „Nur …“ klicken; „Alle Seiten“ verwirft diesen eigenen Hintergrund wieder.")}</h2>
      <div id="bg-scope" role="group" aria-label="Gilt für">
        <button id="bg-all" class="${own ? "" : "active"}" aria-pressed="${!own}">Alle Seiten</button>
        <button id="bg-own" class="${own ? "active" : ""}" aria-pressed="${!!own}">Nur ${esc(label)}</button>
      </div>
      <fieldset class="group"><legend>Eigenes Bild</legend>
        ${bg.image ? `<div id="bg-crop"></div><p class="actions"><button id="bg-remove">Bild entfernen</button></p>`
          : `<p class="actions"><label class="link">Bild hochladen …<input id="bg-file" type="file" accept="image/*" hidden></label></p>`}
      </fieldset>
      <fieldset class="group"><legend>Muster</legend>
        <div id="patterns">${Object.entries(PATTERNS).map(([k, v]) => `<button data-pattern="${k}" class="${!bg.image && k === bg.pattern ? "active" : ""}">
          <img src="assets/patterns/${k}.png" alt=""><span>${v}</span></button>`).join("")}</div>
        ${bg.image ? `<p class="hint">Ein Klick auf ein Muster ersetzt das Bild.</p>` : ""}
      </fieldset>
      <fieldset class="group"><legend>Darstellung</legend>
        ${row("Grundfarbe", `<input type="color" data-k="base" value="${esc(bg.base)}">`)}
        ${bg.image ? "" : row("Musterfarbe", `<input type="color" data-k="color" value="${esc(bg.color)}">`)}
        ${row("Deckkraft", slider("opacity", 5, 100, Math.round(bg.opacity * 100)))}
        ${bg.image ? "" : row("Mustergröße", slider("scale", 50, 250, Math.round(bg.scale * 100)))}
      </fieldset>
      <fieldset class="group"><legend>Rahmen ${hint("Sichtbar, wenn im Reiter „Fotos“ der Haken „Fotos mit Rahmen“ gesetzt ist.")}</legend>
        ${row("Rahmenfarbe der Fotos", `<input type="color" data-k="frame_color" value="${esc(frameColor(project, page))}">`)}
      </fieldset>
      ${own ? "" : `<p class="actions"><button id="bg-reset">Standard wiederherstellen</button></p>`}`;

    box.querySelector("#bg-own").onclick = async () => {
      if (own) return;
      const copy = { ...project.background, crop: { ...project.background.crop } };
      if (copy.image) { await putPhoto(`bg_${page}`, await getPhoto(copy.image)); copy.image = `bg_${page}`; }
      update(p => { (p.month_backgrounds ||= {})[page] = copy; });
      redraw();
    };
    box.querySelector("#bg-all").onclick = async () => {
      if (!own || !confirm(`Den eigenen Hintergrund für „${label}“ verwerfen?`)) return;
      await dropImage();
      update(p => { delete p.month_backgrounds[page]; });
      redraw();
    };
    box.querySelectorAll("[data-k]").forEach(el => {
      el.oninput = () => {
        if (el.type === "range") el.nextElementSibling.textContent = el.value + " %";
        set(el.dataset.k, el.type === "range" ? Number(el.value) / 100 : el.value);
      };
    });
    box.querySelectorAll("[data-pattern]").forEach(b => { b.onclick = async () => {
      if (bg.image) await dropImage();
      update(p => { const t = own ? p.month_backgrounds[page] : p.background; if (t.image) t.opacity = DEFAULT_BACKGROUND.opacity; delete t.image; delete t.crop; t.pattern = b.dataset.pattern; });
      redraw();
    }; });
    box.querySelector("#bg-file")?.addEventListener("change", async e => {
      const copy = e.target.files[0] && await workingCopy(e.target.files[0], 3500);
      if (!copy) return;
      await putPhoto(`bg_${key}`, copy.blob);
      update(p => { const t = own ? p.month_backgrounds[page] : p.background; t.image = `bg_${key}`; t.opacity = 1; delete t.crop; });
      redraw();
    });
    box.querySelector("#bg-remove")?.addEventListener("click", async () => {
      await dropImage();
      update(p => { const t = own ? p.month_backgrounds[page] : p.background; delete t.image; delete t.crop; });
      redraw();
    });
    box.querySelector("#bg-reset")?.addEventListener("click", async () => {
      if (!confirm("Die Gestaltung für das ganze Jahr auf den Standard zurücksetzen?")) return;
      await dropImage();
      update(p => { p.background = { ...DEFAULT_BACKGROUND }; });
      redraw();
    });
    if (bg.image) mountCrop(box.querySelector("#bg-crop"), { project, id: bg.image, page, update, target: bg, simple: true, aspect: backgroundAspect(project), widthMm: area(project).w + 6 });  // same editor as for photos
  },
};
