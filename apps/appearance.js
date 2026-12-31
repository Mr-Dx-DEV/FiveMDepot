/* global document,window,matchMedia */
// Set the palette before the stylesheet paints. site.js handles later changes.
(() => {
  let mode;
  try { mode=window.localStorage.getItem('kwelq.appearance'); } catch { /* Storage disabled */ }
  document.documentElement.dataset.appearance=mode==='dark'||mode==='light'?mode:
    (matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
})();
