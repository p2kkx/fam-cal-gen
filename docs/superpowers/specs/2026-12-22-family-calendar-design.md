# Family calendar: design (approved 2026-12-22)

**Intent:** kita-cal-gen as a family calendar, usually with an own picture as background.

**Approaches:** (A) calendar part as on the reference wall calendar (plain panel, spaced month title, week numbers,
holidays as footnote). (B) keep the colourful kita grid and only move the holidays into a footnote: less work, still
looks like a day-care centre. A was chosen.

**Decisions:** A3 portrait by default, landscape selectable in the project tab; calendar part 105 mm high in both.
Closing days and season scenes removed. Ten geometric/leaf patterns with colour, opacity and size, or an uploaded
picture; one for the year, overridable per page. Photos straight and unframed by default. Own IndexedDB database,
because both apps are served from the same github.io origin.

**Update:** up to twelve photos, arrangement templates (`src/photos/templates.js`, stored as layout items with `ph`),
selectable fonts, Projekt as first tab.
