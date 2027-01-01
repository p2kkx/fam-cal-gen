import { printOf } from "./editors/print.js";
import { esc } from "./dom.js";

export const REPO_URL = "https://github.com/p2kkx/fam-cal-gen";

export function showInfo(project) {
  const p = printOf(project), landscape = project.orientation === "landscape", [w, h] = landscape ? [420, 297] : [297, 420];
  const dlg = document.createElement("dialog");
  dlg.id = "info-dialog";
  dlg.innerHTML = `<h2>Über den Familien Kalender Generator</h2>
    <h3>Datenschutz</h3>
    <p>Die gesamte Verarbeitung findet <b>in deinem Browser</b> statt: Fotos zuschneiden, Kalender zeichnen und das PDF erzeugen. Deine Daten und Bilder
    <b>verlassen dein Gerät nie</b>; es gibt keinen Server, der sie empfangen könnte. Gespeichert wird nur in diesem Browser (und in der Sicherungsdatei, die du selbst herunterlädst).</p>
    <p class="hint">Zwei Verbindungen gibt es trotzdem: Beim Start lädt die Seite das Python-Laufzeitsystem von cdn.jsdelivr.net. Das ist die Software, die den Kalender zeichnet und das PDF erstellt; sie läuft danach direkt in deinem Browser. Beim Laden der Feiertage gehen
    Jahr und Bundesland an openholidaysapi.org. Fotos, Namen und eigene Termine werden nie übertragen.</p>
    <h3>Druckdaten</h3>
    <p>Das PDF ist für den Druck optimiert (A3-Wandkalender mit Wire-O-Bindung):</p>
    <table class="info-table">
      <tr><td>Endformat</td><td>${w} × ${h} mm (DIN A3, ${landscape ? "quer" : "hoch"})</td></tr>
      <tr><td>Beschnitt</td><td>${esc(p.bleed_mm)} mm → Datenformat ${w + 2 * Number(p.bleed_mm)} × ${h + 2 * Number(p.bleed_mm)} mm, mit Endformat-Box (TrimBox)</td></tr>
      <tr><td>Abstand zur Bindung</td><td>${esc(p.binding_mm)} mm oben</td></tr>
      <tr><td>Fotos</td><td>1 bis 8 pro Monat, Größe je nach Anzahl, JPEG-Qualität ${esc(p.jpeg_quality)} %, Warnung unter ${esc(p.min_dpi)} dpi</td></tr>
      <tr><td>Auflösung im PDF</td><td>Monatsfotos bis 1800 px, Titelbild bis 3500 px, Hintergrundbild bis 2600 px (aus der gespeicherten Arbeitskopie mit höchstens 3500 px)</td></tr>
    </table>
    <h3>Kalender für die Kita</h3>
    <p><a href="https://p2kkx.github.io/kita-cal-gen/" target="_blank" rel="noopener">Kita Kalender Generator</a>: der Wandkalender für die Kita mit Schließtagen und Hintergründen je Jahreszeit.</p>
    <h3>Quellcode</h3>
    <p>${REPO_URL ? `<a href="${REPO_URL}" target="_blank" rel="noopener">${REPO_URL}</a>` : "Das Git-Repository folgt in Kürze."} · Lizenz: GPL-3.0</p>
    <p><button id="info-close" class="primary">Schließen</button></p>`;
  document.body.append(dlg);
  dlg.querySelector("#info-close").onclick = () => dlg.close();
  dlg.onclose = () => dlg.remove();
  dlg.showModal();
}
