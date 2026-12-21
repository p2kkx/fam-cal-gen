const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export const closingSection = {
  id: "closing", title: "Schließtage",
  render(box, { project, update }) {
    box.innerHTML = `<h2>Schließtage der Kita</h2>
      <p class="hint">„Bis“ leer lassen (oder gleich „Von“) für einen einzelnen Tag. Bei Zeiträumen erscheint jeder Tag mit einer Blase.</p>
      <table id="closing"><thead><tr><th>Name</th><th>Von</th><th>Bis</th><th></th></tr></thead><tbody></tbody></table>
      <p><button id="add-closing">+ Hinzufügen</button> <button id="reset-closing">Standard wiederherstellen</button></p>`;
    const body = box.querySelector("tbody");

    const draw = () => {
      body.replaceChildren();
      project.closing_days.forEach((c, i) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `<td><input type="text" value="${esc(c.name)}"></td>
          <td><input type="date" value="${c.from ?? c.date ?? ""}"></td>
          <td><input type="date" value="${c.to ?? ""}"></td>
          <td><button title="Löschen">✕</button></td>`;
        const [name, from, to] = tr.querySelectorAll("input");
        const apply = () => {
          const bad = !from.value || (to.value && to.value < from.value);
          to.classList.toggle("invalid", Boolean(bad && from.value));
          from.classList.toggle("invalid", !from.value);
          if (bad) return;
          update(p => { p.closing_days[i] = !to.value || to.value === from.value ? { name: name.value, date: from.value } : { name: name.value, from: from.value, to: to.value }; });
        };
        name.oninput = from.oninput = to.oninput = apply;
        tr.querySelector("button").onclick = () => { update(p => p.closing_days.splice(i, 1)); draw(); };
        body.append(tr);
      });
    };
    box.querySelector("#add-closing").onclick = () => {
      const today = new Date().toISOString().slice(0, 10);
      update(p => p.closing_days.push({ name: "Geschlossen", date: today }));
      draw();
    };
    box.querySelector("#reset-closing").onclick = async () => {
      if (!confirm("Alle Schließtage durch die Standardwerte ersetzen?")) return;
      const d = await (await fetch(new URL("../../defaults/kita_holiday.json", import.meta.url))).json();
      update(p => { p.closing_days = d.closing_days; });
      draw();
    };
    draw();
  },
};
