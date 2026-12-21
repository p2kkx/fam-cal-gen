// Date rules of common_holiday.json. Mirrors rule_date() of render_core.py, used for the read-only "date" column.
// Dates are UTC midnight so that the local time zone never shifts a day.
const utc = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const addDays = (d, n) => new Date(d.getTime() + n * 864e5);

export function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const t = h + l - 7 * m + 114;
  return utc(year, Math.floor(t / 31), (t % 31) + 1);
}

export const KINDS = {  // label -> [rule key, hint for the value field]
  "Jährlich festes Datum": ["fixed", "MM-TT, z. B. 05-01"],
  "Ostern ± Tage": ["easter", "Tage nach Ostersonntag, z. B. -2 (Karfreitag)"],
  "n-ter Wochentag": ["nth_weekday", "Monat, Wochentag (Mo=0 … So=6), n — z. B. 5, 6, 2 = 2. Sonntag im Mai"],
  "Advent": ["advent", "1 bis 4"],
  "Einmaliges Datum": ["date", "JJJJ-MM-TT, z. B. 2027-05-27"],
};

export const ruleKind = rule => ["fixed", "easter", "nth_weekday", "advent", "date"].find(k => k in rule);
export const ruleText = rule => { const v = rule[ruleKind(rule)]; return Array.isArray(v) ? v.join(", ") : String(v); };

export function ruleDate(year, rule) {
  if ("date" in rule) { const [y, m, d] = rule.date.split("-").map(Number); return utc(y, m, d); }
  if ("fixed" in rule) {
    const [m, d] = rule.fixed.split("-").map(Number);
    const leap = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;
    return utc(year, m, m === 2 && d === 29 && !leap ? 28 : d);  // yearly 29 Feb: 28 Feb in other years
  }
  if ("easter" in rule) return addDays(easter(year), rule.easter);
  if ("nth_weekday" in rule) {
    const [month, wd, n] = rule.nth_weekday;
    const first = utc(year, month, 1);
    const firstWd = (first.getUTCDay() + 6) % 7;  // Monday = 0
    return addDays(first, ((wd - firstWd + 7) % 7) + 7 * (n - 1));
  }
  if ("advent" in rule) {  // 4th Advent = last Sunday before Dec 25
    const xmas = utc(year, 12, 25);
    const back = (((xmas.getUTCDay() + 6) % 7) + 1) % 7 || 7;
    return addDays(addDays(xmas, -back), -7 * (4 - rule.advent));
  }
  throw new Error("unknown date rule");
}

/** Rule object from the form fields; throws Error("Invalid value … Expected: …") for bad input. */
export function parseRule(label, text) {
  const key = Object.hasOwn(KINDS, label) ? KINDS[label][0] : label;
  const hint = Object.values(KINDS).find(v => v[0] === key)[1];
  const bad = () => new Error(`Ungültiger Wert. Erwartet: ${hint}`);
  if (key === "date") {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim());
    if (!m) throw bad();
    const d = utc(+m[1], +m[2], +m[3]);
    if (d.getUTCMonth() + 1 !== +m[2] || d.getUTCDate() !== +m[3]) throw bad();
    return { date: text.trim() };
  }
  if (key === "fixed") {
    const m = /^(\d{1,2})-(\d{1,2})$/.exec(text.trim());
    if (!m) throw bad();
    const [mm, dd] = [Number(m[1]), Number(m[2])];
    const d = utc(2024, mm, dd);  // 2024 is a leap year; a roll-over means an invalid date
    if (d.getUTCMonth() + 1 !== mm || d.getUTCDate() !== dd) throw bad();
    return { fixed: `${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}` };
  }
  const nums = text.split(/[,\s]+/).filter(Boolean).map(Number);
  if (nums.some(n => !Number.isInteger(n))) throw bad();
  if (key === "easter" && nums.length === 1) return { easter: nums[0] };
  if (key === "nth_weekday" && nums.length === 3 && nums[0] >= 1 && nums[0] <= 12 && nums[1] >= 0 && nums[1] <= 6 && nums[2] >= 1 && nums[2] <= 5) return { nth_weekday: nums };
  if (key === "advent" && nums.length === 1 && nums[0] >= 1 && nums[0] <= 4) return { advent: nums[0] };
  throw bad();
}

export const formatDate = d => d.toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
