export const projectSection = {
  id: "project", title: "Project",
  render(box, { project, update }) {
    box.innerHTML = `
      <h2>Project</h2>
      <label>Calendar name<input id="project-name" type="text"></label>
      <label>Year<input id="project-year" type="number" min="2000" max="2100"></label>
      <label class="check"><input id="project-next" type="checkbox"> Always the next year</label>`;
    const name = box.querySelector("#project-name"), year = box.querySelector("#project-year"), next = box.querySelector("#project-next");
    name.value = project.name;
    next.checked = project.year === "next";
    year.value = next.checked ? new Date().getFullYear() + 1 : project.year;
    year.disabled = next.checked;
    name.oninput = () => update(p => { p.name = name.value; });
    year.oninput = () => { if (year.value) update(p => { p.year = Number(year.value); }); };
    next.onchange = () => { year.disabled = next.checked; update(p => { p.year = next.checked ? "next" : Number(year.value); }); };
  },
};
