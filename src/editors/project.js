import { loadHolidays, holidaysCurrent } from "../holidays_sync.js";
import { esc } from "../dom.js";
import { DEFAULT_COLORS } from "../store.js";
import { toggleSidebarSide, toggleTheme, themeLabel } from "../resizer.js";
import { area, calHeight } from "../photos/layout.js";
import { templateOf, templateItems, templatesFor } from "../photos/templates.js";

const TEXT_FONTS = { sans: "Klar (DejaVu Sans)", serif: "Klassisch (DejaVu Serif)", quicksand: "Rund (Quicksand)" };
const TITLE_FONTS = { ...TEXT_FONTS, patrick: "Handschrift (Patrick Hand)", pacifico: "Schwungvoll (Pacifico)", greatvibes: "Elegant (Great Vibes)", amatic: "Schmal (Amatic SC)" };
const options = (list, chosen) => Object.entries(list).map(([k, v]) => `<option value="${k}" ${k === chosen ? "selected" : ""}>${v}</option>`).join("");
const sizeSlider = (k, label, project) => `<label>${label}: <span id="size-${k}-label">${project.font_sizes?.[k] ?? 100} %</span>
            <input id="size-${k}" type="range" min="70" max="130" step="5" value="${project.font_sizes?.[k] ?? 100}"></label>`;

export const projectSection = {
  id: "project", title: "Projekt",
  render(box, { project, update }) {
    const landscape = project.orientation === "landscape";
    box.innerHTML = `
      <div class="project-fill">
        <div>
          <h2>Projekt</h2>
          <label>Name des Kalenders (Titelseite)<input id="project-name" type="text" value="${esc(project.name)}"></label>
          <label>Jahr<input id="project-year" type="number" min="2000" max="2100" value="${esc(project.year)}"></label>
          <p id="year-status" class="hint" role="status"></p>
          <label>Seitenformat (DIN A3)<select id="project-format">
            <option value="portrait" ${landscape ? "" : "selected"}>Hochformat</option>
            <option value="landscape" ${landscape ? "selected" : ""}>Querformat</option></select></label>
          <label>Höhe des Kalendariums: <span id="cal-height-label"></span>
            <input id="cal-height" type="range" min="65" max="105" step="1" value="${calHeight(project)}"></label>
          <label>Schrift für Titel und Monatsnamen<select id="font-title">${options(TITLE_FONTS, project.fonts?.title || "sans")}</select></label>
          ${sizeSlider("title", "Schriftgröße Titel", project)}
          <label>Schrift im Kalender<select id="font-text">${options(TEXT_FONTS, project.fonts?.text || "sans")}</select></label>
          ${sizeSlider("text", "Schriftgröße Kalender", project)}
          <fieldset class="group"><legend>Farben</legend>
            <label class="row"><span>Farbe der Werktage</span><input type="color" id="weekday"></label>
            <label class="row"><span>Farbe der Sonntage</span><input type="color" id="accent"></label>
            <p class="actions"><button id="reset-colors">Farben zurücksetzen</button></p>
          </fieldset>
        </div>
        <p><button id="toggle-side">Seitenleiste nach links/rechts</button> <button id="toggle-theme">${themeLabel()}</button></p>
      </div>`;
    const fill = () => { for (const k of ["weekday", "accent"]) box.querySelector(`#${k}`).value = ({ ...DEFAULT_COLORS, ...project.colors })[k].toLowerCase(); };
    fill();
    for (const k of ["weekday", "accent"]) box.querySelector(`#${k}`).oninput = e => update(p => { p.colors = { ...p.colors, accent: p.colors?.accent || DEFAULT_COLORS.accent, [k]: e.target.value }; });
    box.querySelector("#reset-colors").onclick = () => { update(p => { p.colors = { accent: DEFAULT_COLORS.accent }; }); fill(); };
    for (const k of ["title", "text"]) box.querySelector(`#font-${k}`).onchange = e => update(p => { p.fonts = { ...p.fonts, [k]: e.target.value }; });
    const format = box.querySelector("#project-format");
    format.onchange = () => {
      if (project.layouts && Object.keys(project.layouts).length && !confirm("Eigene Fotoanordnungen passen nicht zum anderen Format und werden zurückgesetzt. Fortfahren?")) {
        format.value = project.orientation || "portrait";
        return;
      }
      update(p => { p.orientation = format.value; delete p.layouts; });
    };
    const height = box.querySelector("#cal-height"), showHeight = () => { box.querySelector("#cal-height-label").textContent = `${height.value} mm`; };
    showHeight();
    height.oninput = () => update(p => {
      showHeight();
      const before = area(p), framed = p.photo_frame === true;
      const found = Object.entries(p.layouts || {}).map(([page, lay]) => [page, lay, templateOf(lay, framed, before)]);
      p.cal_height = Number(height.value);
      const after = area(p);
      for (const [page, lay, t] of found)  // templates fill the new area, hand-placed photos keep their size and relative height
        p.layouts[page] = t >= 0 ? templateItems(templatesFor(lay.length)[t], framed, after) : lay.map(b => ({ ...b, cy: b.cy * after.h / before.h }));
    });
    for (const k of ["title", "text"]) box.querySelector(`#size-${k}`).oninput = e => update(p => {
      box.querySelector(`#size-${k}-label`).textContent = `${e.target.value} %`;
      p.font_sizes = { ...p.font_sizes, [k]: Number(e.target.value) };
    });
    const name = box.querySelector("#project-name"), year = box.querySelector("#project-year"), status = box.querySelector("#year-status");
    name.oninput = () => update(p => { p.name = name.value; });
    let timer;
    year.oninput = () => {
      if (!/^\d{4}$/.test(year.value)) return;
      const y = Number(year.value);
      update(p => { p.year = y; });
      clearTimeout(timer);
      if (holidaysCurrent(project)) return;
      status.textContent = `Feiertage werden für ${y} neu geladen …`;
      timer = setTimeout(async () => {  // loaded holidays are dated: reload them for the new year
        try {
          if (project.year !== y) return;  // the year changed again meanwhile
          await loadHolidays(project, update, project.state, y);
          status.textContent = `✓ Feiertage für ${y} geladen.`;
        } catch (e) {
          status.textContent = `⚠ Feiertage für ${y} konnten nicht geladen werden (${e.message}). Im Kalender fehlen sie, bis du sie unter „Feiertage“ neu lädst.`;
        }
      }, 500);
    };
    box.querySelector("#toggle-side").onclick = toggleSidebarSide;
    box.querySelector("#toggle-theme").onclick = e => { e.target.textContent = toggleTheme(); };
  },
};
