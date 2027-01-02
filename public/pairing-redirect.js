(function () {
  // Top-level pairing links (?tv=...&token=...) land on the TV app first;
  // forward them to the phone remote with the secret in the URL fragment,
  // which is never sent to the server (F1/F7). External script: no inline
  // JavaScript is required anywhere under the strict CSP.
  var params = new URLSearchParams(window.location.search);
  var tv = params.get('tv');
  var token = params.get('token');
  if (!tv && !token && !params.has('pair')) return;
  var path = window.location.pathname;
  var remotePath = path.endsWith('/') ? path + 'remote/' : path + '/remote/';
  var remoteUrl = new URL(remotePath, window.location.origin);
  if (tv && token) {
    var hash = new URLSearchParams();
    hash.set('tv', tv);
    hash.set('token', token);
    var exp = params.get('exp');
    if (exp) hash.set('exp', exp);
    remoteUrl.hash = hash.toString();
    var lang = params.get('lang');
    if (lang) remoteUrl.searchParams.set('lang', lang);
  } else {
    // Legacy truncated ?pair= links are forwarded as-is; the remote app
    // rejects them and shows the missing-pair guidance (never authenticates).
    remoteUrl.search = window.location.search;
    remoteUrl.hash = '';
  }
  window.location.replace(remoteUrl.toString());
})();
