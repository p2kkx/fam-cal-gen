import { loadProject, saveProject } from "./store.js";
import { render, onStatus } from "./render.js";
import { projectSection } from "./editors/project.js";
import { holidaySection } from "./editors/holidays.js";
import { closingSection } from "./editors/closing.js";

export const PAGES = ["cover", ...Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"))];
const PAGE_LABEL = ["Cover", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const $ = id => document.getElementById(id);

export const state = { project: null, page: "cover", sections: [] };
let previewTimer, previewUrl;

export const resolveYear = y => (y === "next" || y == null ? new Date().getFullYear() + 1 : Number(y));
export const renderProject = () => ({ ...state.project, year: resolveYear(state.project.year) });

/** Change the project, autosave it and refresh the preview. */
export function update(fn) {
  fn(state.project);
  saveProject(state.project);
  requestPreview();
}

export function requestPreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(async () => {
    $("busy").hidden = false;
    try {
      const blob = await render(renderProject(), [state.page]);
      if (!blob) return;
      URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(blob);
      $("preview").src = previewUrl + "#toolbar=0&navpanes=0&view=Fit";
      $("status").textContent = "Ready";
    } catch (e) { $("status").textContent = "Render error: " + e.message; }
    finally { $("busy").hidden = true; }
  }, 400);
}

export function registerSection(section) { state.sections.push(section); }

function showSection(id) {
  const s = state.sections.find(x => x.id === id);
  document.querySelectorAll("#nav button").forEach(b => b.classList.toggle("active", b.dataset.id === id));
  const box = $("panel");
  box.replaceChildren();
  s.render(box, { project: state.project, update });
}

async function main() {
  onStatus.handler = ({ text }) => { $("status").textContent = text; };
  state.project = await loadProject();
  registerSection(projectSection);
  registerSection(holidaySection);
  registerSection(closingSection);
  window.calGen = { state };  // handle for the browser tests

  const pick = $("page");
  PAGES.forEach((p, i) => pick.add(new Option(PAGE_LABEL[i], p)));
  pick.onchange = () => { state.page = pick.value; requestPreview(); };
  $("prev").onclick = () => { pick.selectedIndex = Math.max(0, pick.selectedIndex - 1); pick.onchange(); };
  $("next").onclick = () => { pick.selectedIndex = Math.min(PAGES.length - 1, pick.selectedIndex + 1); pick.onchange(); };
  $("download").onclick = async () => {
    $("download").disabled = true;
    try {
      const blob = await render(renderProject(), PAGES, { final: true });
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `calendar_${resolveYear(state.project.year)}.pdf` });
      a.click();
    } catch (e) { $("status").textContent = "Render error: " + e.message; }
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
  requestPreview();
}
main();
