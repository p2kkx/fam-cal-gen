// Editor for the season scenes (scenes.json): colours, trees, clouds, sun, decoration, seed, cover background.
const SEASON_NAMES = { winter: "Winter", spring: "Frühling", summer: "Sommer", autumn: "Herbst" };
const SEASON_MONTH = { winter: "01", spring: "04", summer: "07", autumn: "10" };  // month page that shows the season
const DECORATION = { flowers: "Blumen", leaves: "Laub", snow: "Schnee" };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export const backgroundSection = {
  id: "backgrounds", title: "Hintergründe",
  render(box, { project, update }) {
    const scenes = project.scenes;
    let name = box.dataset.season || "summer";
    box.innerHTML = `<h2>Hintergründe</h2>
      <p class="hint">Die gezeichneten Landschaften erscheinen hinter den Fotos, auf den Jahreszeiten-Schildern und auf Seiten ohne Fotos.</p>
      <label>Jahreszeit<select id="season">${Object.entries(SEASON_NAMES).map(([k, v]) => `<option value="${k}" ${k === name ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      <div id="season-fields"></div>
      <h3>Titelseite</h3>
      <label>Hintergrundfarbe<input type="color" id="cover-bg" value="${scenes.cover_bg}"></label>
      <label class="check"><input type="checkbox" id="cover-scenes" ${scenes.cover_uses_scenes ? "checked" : ""}> Ohne Titelbild die vier Jahreszeiten zeigen</label>
      <p><button id="reset-scenes">Standard wiederherstellen</button></p>`;
    const fields = box.querySelector("#season-fields");

    const set = (key, value) => update(p => { p.scenes.seasons[name][key] = value; });
    const colorRow = (label, key) => `<label>${label}<input type="color" data-k="${key}" value="${scenes.seasons[name][key]}"></label>`;

    const draw = () => {
      const s = scenes.seasons[name];
      fields.innerHTML = `
        ${colorRow("Himmel", "sky")}${colorRow("Boden", "ground")}
        <label>Baumkronen (Farben)<span id="crowns" class="colors"></span></label>
        <label>Baumart<select data-k="tree_style"><option value="round" ${s.tree_style === "round" ? "selected" : ""}>Laubbaum</option><option value="fir" ${s.tree_style === "fir" ? "selected" : ""}>Tanne</option></select></label>
        <label>Wolken<input type="range" min="0" max="10" data-k="clouds" value="${s.clouds}"></label>
        <label class="check"><input type="checkbox" data-k="sun" ${s.sun ? "checked" : ""}> Sonne</label>
        <label>Dekoration<select data-k="decoration">${Object.entries(DECORATION).map(([k, v]) => `<option value="${k}" ${k === s.decoration ? "selected" : ""}>${v}</option>`).join("")}</select></label>
        <label>Menge<input type="range" min="0" max="200" data-k="decoration_count" value="${s.decoration_count}"></label>
        <label>Dekorationsfarben<span id="decor" class="colors"></span></label>
        ${colorRow("Blütenmitte", "decoration_centre")}
        <label>Zufallswert <input type="number" id="seed" value="${s.seed ?? ""}" placeholder="Standard" style="width:8em"> <button id="reroll">Neu würfeln</button></label>
        <h3>Farben der Jahreszeit</h3>
        <label>Beschriftung<input type="text" data-k="label" value="${esc(s.label)}"></label>
        ${colorRow("Hauptfarbe", "main")}${colorRow("Dunkel", "dark")}${colorRow("Seitenhintergrund", "light")}`;
      fields.querySelectorAll("[data-k]").forEach(el => {
        const k = el.dataset.k;
        const read = () => (el.type === "checkbox" ? el.checked : el.type === "range" ? Number(el.value) : el.value);
        el[el.type === "checkbox" || el.tagName === "SELECT" ? "onchange" : "oninput"] = () => set(k, read());
      });
      colorList(fields.querySelector("#crowns"), "crowns");
      colorList(fields.querySelector("#decor"), "decoration_colors");
      fields.querySelector("#seed").oninput = e => set("seed", e.target.value === "" ? null : Math.trunc(Number(e.target.value)));
      fields.querySelector("#reroll").onclick = () => { set("seed", Math.floor(Math.random() * 1e6)); draw(); };
    };

    function colorList(el, key) {
      const list = scenes.seasons[name][key];
      list.forEach((c, i) => {
        const inp = Object.assign(document.createElement("input"), { type: "color", value: c });
        inp.oninput = () => update(p => { p.scenes.seasons[name][key][i] = inp.value; });
        el.append(inp);
      });
      const add = Object.assign(document.createElement("button"), { textContent: "+", title: "Farbe hinzufügen" });
      add.onclick = e => { e.preventDefault(); update(p => p.scenes.seasons[name][key].push(list[list.length - 1] || "#ffffff")); draw(); };
      el.append(add);
      if (list.length > 1) {
        const del = Object.assign(document.createElement("button"), { textContent: "−", title: "Letzte Farbe entfernen" });
        del.onclick = e => { e.preventDefault(); update(p => p.scenes.seasons[name][key].pop()); draw(); };
        el.append(del);
      }
    }

    const season = box.querySelector("#season");
    season.onchange = () => {
      name = season.value; box.dataset.season = name; draw();
      const page = document.getElementById("page");
      page.value = SEASON_MONTH[name]; page.onchange();  // show a month of this season
    };
    box.querySelector("#cover-bg").oninput = e => update(p => { p.scenes.cover_bg = e.target.value; });
    box.querySelector("#cover-scenes").onchange = e => update(p => { p.scenes.cover_uses_scenes = e.target.checked; });
    box.querySelector("#reset-scenes").onclick = async () => {
      if (!confirm("Alle Hintergründe auf die Standardwerte zurücksetzen?")) return;
      const d = await (await fetch(new URL("../../default_scenes.json", import.meta.url))).json();
      update(p => { p.scenes = d; });
      this.render(box, { project, update });
    };
    draw();
  },
};
