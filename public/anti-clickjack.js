(function () {
  // OWASP clickjacking defense fallback for static hosts without custom
  // HTTP headers (e.g. GitHub Pages). External same-origin script so the
  // page can run under a strict CSP without 'unsafe-inline' (F7).
  var style = document.getElementById('antiClickjackStyle');
  if (window.self === window.top) {
    if (style) style.remove();
    return;
  }
  try {
    if (window.top && window.top !== window.self) {
      window.top.location.href = window.location.href;
    }
  } catch (error) {
    // Cross-origin top frame: fall through and keep the page hidden.
  }
  try {
    document.documentElement.replaceChildren();
  } catch (error) {
    // The hiding stylesheet (anti-clickjack.css) stays in place either way.
  }
})();
