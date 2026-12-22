import { loadHolidays, holidaysCurrent } from "../holidays_sync.js";
import { esc } from "../dom.js";
import { DEFAULT_COLORS } from "../store.js";

export const projectSection = {
  id: "project", title: "Projekt",
  render(box, { project, update }) {
    const landscape = project.orientation === "landscape";
    box.innerHTML = `
      <h2>Projekt</h2>
      <label>Name des Kalenders (Titelseite)<input id="project-name" type="text" value="${esc(project.name)}"></label>
      <label>Jahr<input id="project-year" type="number" min="2000" max="2100" value="${esc(project.year)}"></label>
      <p id="year-status" class="hint" role="status"></p>
      <label>Seitenformat (DIN A3)<select id="project-format">
        <option value="portrait" ${landscape ? "" : "selected"}>Hochformat</option>
        <option value="landscape" ${landscape ? "selected" : ""}>Querformat</option></select></label>
      <label class="row"><span>Farbe der Sonntage</span><input type="color" id="accent" value="${esc((project.colors || DEFAULT_COLORS).accent.toLowerCase())}"></label>`;
    box.querySelector("#accent").oninput = e => update(p => { p.colors = { accent: e.target.value }; });
    const format = box.querySelector("#project-format");
    format.onchange = () => {
      if (project.layouts && Object.keys(project.layouts).length && !confirm("Eigene Fotoanordnungen passen nicht zum anderen Format und werden zurückgesetzt. Fortfahren?")) {
        format.value = project.orientation || "portrait";
        return;
      }
      update(p => { p.orientation = format.value; delete p.layouts; });
    };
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
  },
};
