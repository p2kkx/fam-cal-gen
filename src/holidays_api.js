// Public holidays per German state from the OpenHolidays API (https://www.openholidaysapi.org, open data, CORS enabled).
// Only the year and the state code are sent; no calendar data or photos.
export const STATES = [["BW", "Baden-Württemberg"], ["BY", "Bayern"], ["BE", "Berlin"], ["BB", "Brandenburg"], ["HB", "Bremen"], ["HH", "Hamburg"], ["HE", "Hessen"],
  ["MV", "Mecklenburg-Vorpommern"], ["NI", "Niedersachsen"], ["NW", "Nordrhein-Westfalen"], ["RP", "Rheinland-Pfalz"], ["SL", "Saarland"], ["SN", "Sachsen"],
  ["ST", "Sachsen-Anhalt"], ["SH", "Schleswig-Holstein"], ["TH", "Thüringen"]].map(([c, name]) => ({ code: "DE-" + c, name }));

/** API answer -> [{name, holiday: true, date}] sorted by date. */
export const normalize = list => list
  .map(h => ({ name: (h.name.find(n => n.language === "DE") || h.name[0]).text, holiday: true, date: h.startDate }))
  .sort((a, b) => a.date.localeCompare(b.date));

export async function fetchHolidays(year, stateCode, fetchFn = fetch) {
  if (!STATES.some(s => s.code === stateCode)) throw new Error(`Unbekanntes Bundesland: ${stateCode}`);
  const q = new URLSearchParams({ countryIsoCode: "DE", languageIsoCode: "DE", validFrom: `${year}-01-01`, validTo: `${year}-12-31`, subdivisionCode: stateCode });
  const res = await fetchFn(`https://openholidaysapi.org/PublicHolidays?${q}`);
  if (!res.ok) throw new Error(`Feiertags-Server antwortete mit ${res.status}`);
  const list = normalize(await res.json());
  if (!list.length) throw new Error("Der Server lieferte keine Feiertage für dieses Jahr");
  return list;
}

/** Swap all public holidays of the list for `fetched`; notable days (holiday: false) stay. */
export const replacePublicHolidays = (current, fetched) => [...fetched, ...current.filter(h => !h.holiday)];
