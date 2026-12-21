// Main-thread client of worker.js. render() resolves with a PDF Blob, or null when a newer request replaced it.
const worker = new Worker(new URL("./worker.js", import.meta.url));
const waiting = new Map();
let nextId = 0, latest = 0;
export const onStatus = { handler: () => {} };

worker.onmessage = ({ data }) => {
  if (data.type) return onStatus.handler(data);
  const w = waiting.get(data.id);
  waiting.delete(data.id);
  if (data.error) w.reject(new Error(data.error));
  else if (w.raw) w.resolve(data);
  else w.resolve(w.final || data.id === latest ? new Blob([data.pdf], { type: "application/pdf" }) : null);  // previews: only the newest counts
};
worker.onerror = e => onStatus.handler({ text: "Das Programm konnte nicht gestartet werden: " + (e.message || "Worker-Fehler") });

const call = (msg, transfer) => new Promise((resolve, reject) => {
  const id = ++nextId;
  waiting.set(id, { resolve, reject, raw: true });
  worker.postMessage({ ...msg, id }, transfer);
});
/** files [{path, bytes: Uint8Array}] -> ZIP Blob */
export const zipFiles = async files => new Blob([(await call({ type: "zip", files })).bytes], { type: "application/zip" });
/** ZIP Blob -> [{path, bytes: Uint8Array}] */
export const unzipBlob = async blob => (await call({ type: "unzip", bytes: new Uint8Array(await blob.arrayBuffer()) })).files;

/** PDF of `pages`. Previews (final = false) resolve with null when a newer preview was requested meanwhile; final renders never do. */
export function render(project, pages, { files, clearImg, final = false, preview = false } = {}) {
  const id = ++nextId;
  if (!final) latest = id;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject, final });
    worker.postMessage({ id, project, pages, files, clearImg, preview });
  });
}
