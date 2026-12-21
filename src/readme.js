// README.txt inside the backup ZIP: what the file is, how to restore it and where the app lives.
export const APP_URL = "";  // set when the app has a fixed public address

/** Address of this app: the configured one, else the current page when it is hosted (not localhost / file), else "". */
export function appUrl(configured, loc) {
  if (configured) return configured;
  if (!/^https?:$/.test(loc.protocol) || ["localhost", "127.0.0.1", "[::1]"].includes(loc.hostname)) return "";
  return loc.origin + loc.pathname.replace(/[^/]*$/, "");
}

export function buildReadme({ url, repo, withPhotos, year, name }) {
  return `Kita Kalender Generator – Sicherung
====================================

Kalender: ${name} ${year}
Inhalt:   ${withPhotos ? "mit Fotos" : "ohne Fotos (die Fotos müssen neu hinzugefügt werden)"}

So stellst du die Sicherung wieder her
--------------------------------------
1. Öffne den Kita Kalender Generator im Browser:
   ${url || "(Die Adresse folgt – sie wird hier eingetragen, sobald die Seite öffentlich ist.)"}
2. Wähle den Bereich „Sichern“ und dann „Sicherungsdatei öffnen …“.
3. Wähle diese ZIP-Datei. Das aktuelle Projekt im Browser wird dabei ersetzt.

Alle Daten bleiben auf deinem Gerät: Die Seite verarbeitet alles im Browser, Fotos und Texte werden nie übertragen.
${repo ? `\nQuellcode: ${repo}\n` : ""}
Dateien in dieser ZIP
---------------------
project.json          das komplette Projekt (nur diese Datei wird beim Wiederherstellen gelesen)
calendar.json, common_holiday.json, kita_holiday.json, img.json, scenes.json   lesbare Kopien der Einstellungen
photos/               die Fotos (nur bei einer Sicherung mit Fotos)
`;
}
