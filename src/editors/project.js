import { fetchHolidays, replacePublicHolidays } from "../holidays_api.js";
import { esc } from "../dom.js";

export const projectSection = {
  id: "project", title: "Projekt",
  render(box, { project, update }) {
    box.innerHTML = `
      <h2>Projekt</h2>
      <label>Name des Kalenders (Titelseite)<input id="project-name" type="text" value="${esc(project.name)}"></label>
      <label>Jahr<input id="project-year" type="number" min="2000" max="2100" value="${esc(project.year)}"></label>
      <p id="year-status" class="hint" role="status"></p>`;
    const name = box.querySelector("#project-name"), year = box.querySelector("#project-year"), status = box.querySelector("#year-status");
    name.oninput = () => update(p => { p.name = name.value; });
    let timer;
    year.oninput = () => {
      if (!/^\d{4}$/.test(year.value)) return;
      const y = Number(year.value);
      update(p => { p.year = y; });
      clearTimeout(timer);
      const src = project.holiday_source;
      if (!src || src.year === y) return;
      status.textContent = `Feiertage werden für ${y} neu geladen …`;
      timer = setTimeout(async () => {  // loaded holidays are dated: reload them for the new year
        try {
          const list = await fetchHolidays(y, src.state);
          if (project.year !== y) return;  // the year changed again meanwhile
          update(p => { p.holidays = replacePublicHolidays(p.holidays, list); p.holiday_source = { state: src.state, year: y }; });
          status.textContent = `✓ Feiertage für ${y} geladen.`;
        } catch (e) {
          status.textContent = `⚠ Feiertage für ${y} konnten nicht geladen werden (${e.message}). Im Kalender fehlen sie, bis du sie unter „Feiertage“ neu lädst.`;
        }
      }, 500);
    };
  },
};
