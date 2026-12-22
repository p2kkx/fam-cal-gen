// Editor for the season scenes (scenes.json): colours, trees, clouds, sun, decoration, seed, cover background.
import { esc } from "../dom.js";
import { putPhoto, deletePhoto } from "../store.js";
import { workingCopy } from "../photos/work.js";
import { mountCrop } from "../photos/crop.js";

const SEASON_NAMES = { winter: "Winter", spring: "Frühling", summer: "Sommer", autumn: "Herbst" };
const SEASON_MONTH = { winter: "01", spring: "04", summer: "07", autumn: "10" };  // month page that shows the season
const DECORATION = { flowers: "Blumen", leaves: "Laub", snow: "Schnee" };

const row = (label, control) => `<label class="row"><span>${label}</span>${control}</label>`;

export const backgroundSection = {
  id: "backgrounds", title: "Hintergründe",
  render(box, { project, update }) {
    const scenes = project.scenes;
    let name = box.dataset.season || "summer";
    box.innerHTML = `<h2>Hintergründe</h2>
      <p class="hint">Die gezeichneten Landschaften erscheinen hinter den Fotos, auf den Jahreszeiten-Schildern und auf Seiten ohne Fotos.</p>
      <div class="seasons" role="tablist">${Object.entries(SEASON_NAMES).map(([k, v]) => `<button role="tab" data-season="${k}" class="${k === name ? "active" : ""}">${v}</button>`).join("")}</div>
      <div id="season-fields"></div>
      <fieldset class="group"><legend>Titelseite</legend>
        ${row("Hintergrundfarbe", `<input type="color" id="cover-bg" value="${esc(scenes.cover_bg)}">`)}
        <label class="row check"><span>Ohne Titelbild die vier Jahreszeiten zeigen</span><input type="checkbox" id="cover-scenes" ${scenes.cover_uses_scenes ? "checked" : ""}></label>
      </fieldset>
      <p class="actions"><button id="reset-season">Diesen Hintergrund zurücksetzen</button> <button id="reset-scenes">Alle Hintergründe zurücksetzen</button></p>`;
    const fields = box.querySelector("#season-fields");

    const set = (key, value) => update(p => { p.scenes.seasons[name][key] = value; });
    const color = key => `<input type="color" data-k="${key}" value="${esc(scenes.seasons[name][key])}">`;

    const draw = async () => {
      const s = scenes.seasons[name];
      fields.innerHTML = `
        <fieldset class="group"><legend>Eigenes Hintergrundbild</legend>
          <p class="hint">Ersetzt die gezeichnete Landschaft dieser Jahreszeit (Monatsseiten, Schilder, Titelseite).</p>
          ${s.image ? `<div id="bg-crop"></div><p class="actions"><button id="bg-remove">Bild entfernen</button></p>`
            : `<p class="actions"><label class="link">Bild hochladen …<input id="bg-file" type="file" accept="image/*" hidden></label></p>`}
        </fieldset>
        ${s.image ? "" : `
        <fieldset class="group"><legend>Landschaft</legend>
          ${row("Himmel", color("sky"))}
          ${row("Boden", color("ground"))}
          ${row("Baumkronen", `<span id="crowns" class="colors"></span>`)}
          ${row("Baumart", `<select data-k="tree_style"><option value="round" ${s.tree_style === "round" ? "selected" : ""}>Laubbaum</option><option value="fir" ${s.tree_style === "fir" ? "selected" : ""}>Tanne</option></select>`)}
          ${row("Wolken", `<span class="slider"><input type="range" min="0" max="10" data-k="clouds" value="${esc(s.clouds)}"><output>${esc(s.clouds)}</output></span>`)}
          <label class="row check"><span>Sonne</span><input type="checkbox" data-k="sun" ${s.sun ? "checked" : ""}></label>
        </fieldset>
        <fieldset class="group"><legend>Dekoration</legend>
          ${row("Art", `<select data-k="decoration">${Object.entries(DECORATION).map(([k, v]) => `<option value="${k}" ${k === s.decoration ? "selected" : ""}>${v}</option>`).join("")}</select>`)}
          ${row("Menge", `<span class="slider"><input type="range" min="0" max="200" data-k="decoration_count" value="${esc(s.decoration_count)}"><output>${esc(s.decoration_count)}</output></span>`)}
          ${row("Farben", `<span id="decor" class="colors"></span>`)}
          ${row("Blütenmitte", color("decoration_centre"))}
          ${row("Zufallswert", `<span class="colors"><input type="number" id="seed" value="${esc(s.seed ?? "")}" placeholder="Standard"><button id="reroll" title="Neue zufällige Anordnung">🎲 Würfeln</button></span>`)}
        </fieldset>`}
        <fieldset class="group"><legend>Farben der Jahreszeit</legend>
          ${row("Beschriftung", `<input type="text" data-k="label" value="${esc(s.label)}">`)}
          ${row("Hauptfarbe", color("main"))}
          ${row("Dunkel", color("dark"))}
          ${row("Seitenhintergrund", color("light"))}
        </fieldset>`;
      fields.querySelectorAll("[data-k]").forEach(el => {
        const k = el.dataset.k;
        const read = () => (el.type === "checkbox" ? el.checked : el.type === "range" ? Number(el.value) : el.value);
        const handler = () => { set(k, read()); if (el.type === "range") el.nextElementSibling.textContent = el.value; };
        el[el.type === "checkbox" || el.tagName === "SELECT" ? "onchange" : "oninput"] = handler;
      });
      fields.querySelector("#bg-file")?.addEventListener("change", async e => {
        const copy = e.target.files[0] && await workingCopy(e.target.files[0], 2400);
        if (!copy) return;
        const id = `bg_${name}`;
        await putPhoto(id, copy.blob);
        update(p => { p.scenes.seasons[name].image = id; });
        draw();
      });
      fields.querySelector("#bg-remove")?.addEventListener("click", async () => {
        await deletePhoto(scenes.seasons[name].image);
        update(p => { delete p.scenes.seasons[name].image; delete p.scenes.seasons[name].crop; });
        draw();
      });
      if (s.image) return mountCrop(fields.querySelector("#bg-crop"), { project, id: s.image, page: "cover", update, target: s, simple: true });  // same editor as for photos
      colorList(fields.querySelector("#crowns"), "crowns");
      colorList(fields.querySelector("#decor"), "decoration_colors");
      fields.querySelector("#seed").oninput = e => set("seed", e.target.value === "" ? null : Math.abs(Math.trunc(Number(e.target.value))));
      fields.querySelector("#reroll").onclick = () => { set("seed", Math.floor(Math.random() * 1e6)); draw(); };
    };

    function colorList(el, key) {
      const list = scenes.seasons[name][key];
      list.forEach((c, i) => {
        const inp = Object.assign(document.createElement("input"), { type: "color", value: c });
        inp.oninput = () => update(p => { p.scenes.seasons[name][key][i] = inp.value; });
        el.append(inp);
      });
      const btn = (text, title, fn) => { const b = Object.assign(document.createElement("button"), { textContent: text, title, className: "mini" }); b.onclick = e => { e.preventDefault(); fn(); draw(); }; el.append(b); };
      btn("+", "Farbe hinzufügen", () => update(p => p.scenes.seasons[name][key].push(list[list.length - 1] || "#ffffff")));
      if (list.length > 1) btn("−", "Letzte Farbe entfernen", () => update(p => p.scenes.seasons[name][key].pop()));
    }

    box.querySelectorAll(".seasons button").forEach(b => {
      b.onclick = () => {
        name = b.dataset.season; box.dataset.season = name;
        box.querySelectorAll(".seasons button").forEach(x => x.classList.toggle("active", x === b));
        draw();
        const page = document.getElementById("page");
        page.value = SEASON_MONTH[name]; page.onchange();  // show a month of this season
      };
    });
    box.querySelector("#cover-bg").oninput = e => update(p => { p.scenes.cover_bg = e.target.value; });
    box.querySelector("#cover-scenes").onchange = e => update(p => { p.scenes.cover_uses_scenes = e.target.checked; });
    const defaults = async () => (await fetch(new URL("../../default_scenes.json", import.meta.url))).json();
    box.querySelector("#reset-season").onclick = async () => {
      const season = name;  // another tab may be chosen while we wait
      if (!confirm(`Den Hintergrund „${SEASON_NAMES[season]}“ auf die Standardwerte zurücksetzen?`)) return;
      const d = await defaults();
      await deletePhoto(`bg_${season}`);
      update(p => { p.scenes.seasons[season] = d.seasons[season]; });
      draw();
    };
    box.querySelector("#reset-scenes").onclick = async () => {
      if (!confirm("Alle Hintergründe auf die Standardwerte zurücksetzen?")) return;
      const d = await defaults();
      for (const n of Object.keys(SEASON_NAMES)) await deletePhoto(`bg_${n}`);  // uploaded backgrounds go too
      update(p => { p.scenes = d; });
      this.render(box, { project, update });
    };
    draw();
  },
};
