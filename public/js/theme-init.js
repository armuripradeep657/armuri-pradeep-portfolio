// Applies saved theme before first paint (avoids flash). External file to satisfy strict CSP.
(function () {
  try {
    var t = localStorage.getItem('ap-theme');
    if (!t) t = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
  } catch (e) { /* ignore */ }
})();
