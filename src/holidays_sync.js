// Keeps the holidays in the project in line with the chosen state and year.
import { fetchHolidays, replacePublicHolidays } from "./holidays_api.js";

export const holidaysCurrent = p => p.holiday_source?.state === p.state && p.holiday_source?.year === p.year;

/** Load the public holidays of `state` for `year` and put them into the project (throws when the server cannot be reached). */
export async function loadHolidays(project, update, state = project.state, year = project.year) {
  const list = await fetchHolidays(year, state);
  update(p => { p.state = state; p.holidays = replacePublicHolidays(p.holidays, list); p.holiday_source = { state, year }; });
}

/** On opening or creating a project: load the holidays unless they already match state and year. */
export const ensureHolidays = (project, update) => (holidaysCurrent(project) ? Promise.resolve() : loadHolidays(project, update));
