import { ruleDate, formatDate } from "../rules.js";
import { STATES, fetchHolidays, replacePublicHolidays } from "../holidays_api.js";
import { resolveYear } from "../app.js";
import { esc } from "../dom.js";


export const holidaySection = {
  id: "holidays", title: "Feiertage",
  render(box, { project, update }) {
    const year = () => resolveYear(project.year);
    box.innerHTML = `<h2>Feiertage und besondere Tage</h2>
      <label>Bundesland
        <select id="state">${STATES.map(s => `<option value="${s.code}" ${s.code === project.state ? "selected" : ""}>${s.name}</option>`).join("")}</select></label>
      <p id="holiday-status" class="hint" role="status"></p>
      <p class="hint">Beim Wechsel des Bundeslands werden die gesetzlichen Feiertage automatisch von openholidaysapi.org (offene Daten) geladen. Übertragen werden nur Jahr und Bundesland.
        Mit dem Haken in der ersten Spalte bestimmst du, welche Tage im Kalender erscheinen. Feiertage sind orange, andere Tage blau; an Feiertagen unter der Woche ist die Kita zu.</p>
      <table id="holidays"><thead><tr><th title="Im Kalender anzeigen">Zeigen</th><th>Name</th><th title="Gesetzlicher Feiertag">Feiertag</th><th>Datum</th></tr></thead><tbody></tbody></table>
      <p><button id="add-holiday">+ Hinzufügen</button> <button id="reset-holidays">Standard (Baden-Württemberg)</button></p>`;
    const body = box.querySelector("tbody"), status = box.querySelector("#holiday-status");
    const nameOf = code => STATES.find(s => s.code === code)?.name || "";
    const stateName = () => nameOf(project.state);
    const stale = project.holiday_source && project.holiday_source.year !== year();
    if (project.holiday_source) status.textContent = stale
      ? `⚠ Geladen für ${project.holiday_source.year}. Ändere das Jahr oder wähle das Bundesland erneut, um die Feiertage für ${year()} zu laden.` : `✓ Geladen für ${nameOf(project.holiday_source.state)} ${project.holiday_source.year}.`;

    box.querySelector("#state").onchange = async e => {  // a new state loads its holidays right away
      const code = e.target.value;
      update(p => { p.state = code; });
      status.textContent = `Feiertage ${year()} für ${nameOf(code)} werden geladen …`;
      try {
        const list = await fetchHolidays(year(), code);
        update(p => { p.holidays = replacePublicHolidays(p.holidays, list); p.holiday_source = { state: code, year: year() }; });
        this.render(box, { project, update });
      } catch (err) {
        status.textContent = `⚠ ${err.message}. Die bisherigen Einträge bleiben erhalten (Offline-Standard: Baden-Württemberg). Wähle das Bundesland erneut, um es noch einmal zu versuchen.`;
      }
    };

    const resolved = h => { try { return formatDate(ruleDate(year(), h)); } catch { return "—"; } };
    const iso = h => { try { return ruleDate(year(), h).toISOString().slice(0, 10); } catch { return ""; } };
    const draw = () => {
      body.replaceChildren();
      project.holidays.forEach((h, i) => {
        const tr = document.createElement("tr");
        tr.className = h.off ? "off" : "";
        // standard entries only show their date; the user's own entries (custom) get a date picker and a delete button
        tr.innerHTML = `<td><input type="checkbox" class="show" ${h.off ? "" : "checked"}></td>
          <td><input type="text" value="${esc(h.name)}"></td>
          <td><input type="checkbox" class="pub" ${h.holiday ? "checked" : ""}></td>
          <td class="resolved">${h.custom ? `<input type="date" value="${esc(iso(h))}"> <button title="Löschen">✕</button>` : resolved(h)}</td>`;
        const [show, name, pub, date] = tr.querySelectorAll("input");
        const apply = () => {
          update(p => {
            const cur = p.holidays[i], next = { ...cur, name: name.value, holiday: pub.checked };
            if (show.checked) delete next.off; else next.off = true;
            if (date && date.value) {  // a custom date repeats every year
              for (const k of ["fixed", "easter", "nth_weekday", "advent", "date"]) delete next[k];
              next.fixed = date.value.slice(5);
            }
            p.holidays[i] = next;
          });
          tr.className = show.checked ? "" : "off";
        };
        show.onchange = name.oninput = pub.onchange = apply;
        if (date) { date.onchange = apply; tr.querySelector("button").onclick = () => { update(p => p.holidays.splice(i, 1)); draw(); }; }
        body.append(tr);
      });
    };
    box.querySelector("#add-holiday").onclick = () => { update(p => p.holidays.push({ name: "Neuer Tag", holiday: false, fixed: "01-01", custom: true })); draw(); };
    box.querySelector("#reset-holidays").onclick = async () => {
      if (!confirm("Alle Feiertage durch den Standard (Baden-Württemberg) ersetzen?")) return;
      const d = await (await fetch(new URL("../../defaults/common_holiday.json", import.meta.url))).json();
      update(p => { p.holidays = d.holidays; p.state = "DE-BW"; delete p.holiday_source; });
      this.render(box, { project, update });
    };
    draw();
  },
};
