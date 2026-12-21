export const projectSection = {
  id: "project", title: "Projekt",
  render(box, { project, update }) {
    box.innerHTML = `
      <h2>Projekt</h2>
      <label>Name des Kalenders (Titelseite)<input id="project-name" type="text"></label>
      <label>Jahr<input id="project-year" type="number" min="2000" max="2100"></label>
      <p class="hint">Beim ersten Start ist automatisch das nächste Jahr eingestellt.</p>`;
    const name = box.querySelector("#project-name"), year = box.querySelector("#project-year");
    name.value = project.name;
    year.value = project.year;
    name.oninput = () => update(p => { p.name = name.value; });
    year.oninput = () => { if (/^\d{4}$/.test(year.value)) update(p => { p.year = Number(year.value); }); };
  },
};
