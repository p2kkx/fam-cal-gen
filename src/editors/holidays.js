import { KINDS, ruleKind, ruleText, ruleDate, parseRule, formatDate } from "../rules.js";
import { resolveYear } from "../app.js";

const KEY_TO_LABEL = Object.fromEntries(Object.entries(KINDS).map(([label, [key]]) => [key, label]));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export const holidaySection = {
  id: "holidays", title: "Holidays",
  render(box, { project, update }) {
    box.innerHTML = `<h2>Holidays and notable days</h2>
      <p class="hint">Public holidays are shown in orange-red (and close the Kita on weekdays), other days in blue.</p>
      <table id="holidays"><thead><tr><th>Name</th><th title="Public holiday">Hol.</th><th>Rule</th><th>Value</th><th>Date</th><th></th></tr></thead><tbody></tbody></table>
      <p><button id="add-holiday">+ Add</button> <button id="reset-holidays">Reset to defaults</button></p>`;
    const body = box.querySelector("tbody");

    const resolved = h => { try { return formatDate(ruleDate(resolveYear(project.year), h)); } catch { return "—"; } };
    const draw = () => {
      body.replaceChildren();
      project.holidays.forEach((h, i) => {
        const kind = ruleKind(h);
        const tr = document.createElement("tr");
        tr.innerHTML = `<td><input type="text" value="${esc(h.name)}"></td>
          <td><input type="checkbox" ${h.holiday ? "checked" : ""}></td>
          <td><select>${Object.entries(KINDS).map(([label, [key]]) => `<option value="${key}" ${key === kind ? "selected" : ""}>${label}</option>`).join("")}</select></td>
          <td><input type="text" value="${esc(ruleText(h))}" size="9"></td>
          <td class="resolved">${resolved(h)}</td>
          <td><button title="Delete">✕</button></td>`;
        const [name, hol, sel, value] = tr.querySelectorAll("input, select");
        const apply = () => {
          try {
            const rule = parseRule(sel.value, value.value);
            value.classList.remove("invalid");
            update(p => { p.holidays[i] = { name: name.value, holiday: hol.checked, ...rule }; });
            tr.querySelector(".resolved").textContent = resolved(project.holidays[i]);
          } catch (e) { value.classList.add("invalid"); value.title = e.message; }
        };
        name.oninput = hol.onchange = value.oninput = apply;
        sel.onchange = () => { value.value = ""; value.placeholder = KINDS[KEY_TO_LABEL[sel.value]][1]; value.focus(); };
        tr.querySelector("button").onclick = () => { update(p => p.holidays.splice(i, 1)); draw(); };
        body.append(tr);
      });
    };
    box.querySelector("#add-holiday").onclick = () => { update(p => p.holidays.push({ name: "New day", holiday: false, fixed: "01-01" })); draw(); };
    box.querySelector("#reset-holidays").onclick = async () => {
      if (!confirm("Replace all holidays with the defaults?")) return;
      const d = await (await fetch(new URL("../../defaults/common_holiday.json", import.meta.url))).json();
      update(p => { p.holidays = d.holidays; });
      draw();
    };
    draw();
  },
};
