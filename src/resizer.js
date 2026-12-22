// Drag handle between sidebar and preview; the width is remembered in localStorage.
const KEY = "fam-cal-gen.sidebar", MIN = 300, MAX = 900;
const apply = w => document.body.style.setProperty("--side", `${Math.max(MIN, Math.min(MAX, w))}px`);

export function initResizer(handle) {
  apply(Number(localStorage.getItem(KEY)) || 400);
  handle.onpointerdown = e => {
    handle.setPointerCapture(e.pointerId);
    document.body.classList.add("resizing");  // keeps the preview iframe from swallowing pointer events
    handle.onpointermove = ev => apply(ev.clientX);
    handle.onpointerup = ev => {
      handle.onpointermove = handle.onpointerup = null;
      document.body.classList.remove("resizing");
      localStorage.setItem(KEY, String(Math.max(MIN, Math.min(MAX, ev.clientX))));
    };
  };
}
