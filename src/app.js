import { loadProject, saveProject, onSaveError, flushOnLeave } from "./store.js";
import { render, onStatus } from "./render.js";
import { projectSection } from "./editors/project.js";
import { holidaySection } from "./editors/holidays.js";
import { closingSection } from "./editors/closing.js";
import { photosSection, addPhotos, redraws } from "./photos/tray.js";
import { backgroundSection } from "./editors/backgrounds.js";
import { printSection } from "./editors/print.js";
import { backupSection, exportZip, importZip, wipe } from "./backup.js";
import { unzipBlob } from "./render.js";
import { ensureHolidays } from "./holidays_sync.js";
import { showInfo } from "./info.js";
import { initResizer } from "./resizer.js";
import { buildImg, photoFiles, enabledCount } from "./photos/sync.js";

export const PAGES = ["cover", ...Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"))];
const PAGE_LABEL = ["Titelseite", "Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const $ = id => document.getElementById(id);

export const state = { project: null, page: "cover", sections: [] };
let previewTimer, previewUrl;

/** Spinner over the preview while something loads (Python start, rendering). */
export function setLoading(on, text = "", error = false) {
  const el = $("loading");
  el.hidden = !on;
  el.classList.toggle("error", error);
  if (text) $("loading-text").textContent = text;
}

export const resolveYear = y => (Number.isInteger(Number(y)) && Number(y) > 0 ? Number(y) : new Date().getFullYear() + 1);
export const renderProject = () => ({ ...state.project, year: resolveYear(state.project.year), img: buildImg(state.project) });

/** Change the project, autosave it and refresh the preview. */
export function update(fn) {
  fn(state.project);
  saveProject(state.project);
  refreshLabels();
  requestPreview();
}

export function requestPreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(async () => {
    setLoading(true, "Seite wird erstellt …");
    try {
      const blob = await render(renderProject(), [state.page], { files: await photoFiles(state.project, [state.page]), clearImg: true, preview: true });
      if (!blob) return;
      URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(blob);
      $("preview").src = previewUrl + "#toolbar=0&navpanes=0&view=Fit";
      $("status").textContent = "Bereit";
    } catch (e) { $("status").textContent = "Fehler beim Erzeugen: " + e.message; setLoading(true, "Fehler beim Erzeugen der Seite: " + e.message, true); }
    finally { if (!$("loading").classList.contains("error")) setLoading(false); }
  }, 400);
}

/** The whole calendar (cover + 12 months) as a PDF Blob. */
export async function renderAll() {
  return render(renderProject(), PAGES, { final: true, files: await photoFiles(state.project, PAGES), clearImg: true });
}

export function registerSection(section) { state.sections.push(section); }

/** Month labels show how many photos a month has (none = the drawn scene). */
function refreshLabels() {
  document.querySelectorAll("#page option").forEach((o, i) => {
    const n = o.value === "cover" ? 0 : enabledCount(state.project, o.value);
    o.textContent = PAGE_LABEL[i] + (n > 0 ? ` (${n})` : "");
  });
}

function showSection(id) {
  state.section = id;
  const s = state.sections.find(x => x.id === id);
  document.querySelectorAll("#nav button").forEach(b => b.classList.toggle("active", b.dataset.id === id));
  const box = $("panel");
  box.replaceChildren();
  s.render(box, { project: state.project, update });
}

async function main() {
  initResizer($("resizer"));
  flushOnLeave();
  onSaveError.handler = e => { $("status").textContent = "⚠ Automatisches Speichern fehlgeschlagen: " + e.message; };
  $("info").onclick = () => showInfo(state.project, () => showSection("print"));
  onStatus.handler = ({ text }) => {
    if (!text) return;  // the worker's plain "ready" message
    $("status").textContent = text;
    setLoading(true, text, /fehlgeschlagen|konnte nicht/i.test(text));  // a failed start keeps the message and stops the spinner
  };
  state.project = await loadProject();
  registerSection(projectSection);
  registerSection(holidaySection);
  registerSection(closingSection);
  registerSection(photosSection);
  registerSection(backgroundSection);
  registerSection(printSection);
  registerSection(backupSection);
  window.calGen = { state, update, renderAll, ensureHolidays: () => ensureHolidays(state.project, update), photos: { addPhotos, redraws }, backup: { exportZip: w => exportZip(state.project, w), importZip, wipe, readZip: unzipBlob } };  // handle for the browser tests
  window.calGen.persistRequested = true;
  if (!location.search.includes("nofetch")) window.calGen.ensureHolidays().catch(() => {});  // opening or creating a project: load the chosen state's holidays (the Feiertage tab shows the status)
  navigator.storage?.persist?.().then(ok => { window.calGen.persisted = ok; }, () => {});  // ask the browser not to evict our data

  const pick = $("page");
  PAGES.forEach((p, i) => pick.add(new Option(PAGE_LABEL[i], p)));
  pick.onchange = () => { state.page = pick.value; if (state.sections.find(x => x.id === state.section)?.perPage) showSection(state.section); requestPreview(); };
  $("prev").onclick = () => { pick.selectedIndex = Math.max(0, pick.selectedIndex - 1); pick.onchange(); };
  $("next").onclick = () => { pick.selectedIndex = Math.min(PAGES.length - 1, pick.selectedIndex + 1); pick.onchange(); };
  $("download").onclick = async () => {
    $("download").disabled = true;
    try {
      const blob = await renderAll();
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `calendar_${resolveYear(state.project.year)}.pdf` });
      a.click();
    } catch (e) { $("status").textContent = "Fehler beim Erzeugen: " + e.message; }
    $("download").disabled = false;
  };

  const nav = $("nav");
  for (const s of state.sections) {
    const b = Object.assign(document.createElement("button"), { textContent: s.title });
    b.dataset.id = s.id;
    b.onclick = () => showSection(s.id);
    nav.append(b);
  }
  showSection(state.sections[0].id);
  refreshLabels();
  requestPreview();
}
main();
