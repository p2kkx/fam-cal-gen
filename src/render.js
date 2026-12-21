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
  else w.resolve(data.id === latest ? new Blob([data.pdf], { type: "application/pdf" }) : null);
};

export function render(project, pages, { files, clearImg, final = false } = {}) {
  const id = ++nextId;
  if (!final) latest = id;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve: b => resolve(final && b === null ? null : b), reject });
    if (final) latest = id;
    worker.postMessage({ id, project, pages, files, clearImg });
  });
}
