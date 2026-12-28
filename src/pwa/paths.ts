export function getAppBaseUrl(): URL {
  const url = new URL(window.location.href);
  let path = url.pathname;

  if (path.endsWith('/remote/index.html')) {
    path = path.slice(0, -'/remote/index.html'.length) + '/';
  } else if (path.endsWith('/remote/')) {
    path = path.slice(0, -'/remote/'.length) + '/';
  } else if (path.endsWith('/remote')) {
    path = path.slice(0, -'/remote'.length) + '/';
  } else if (path.endsWith('/index.html')) {
    path = path.slice(0, -'/index.html'.length) + '/';
  }

  if (!path.endsWith('/')) path += '/';
  url.pathname = path;
  url.search = '';
  url.hash = '';
  return url;
}

export function getRemoteUrl(): URL {
  return new URL('remote/', getAppBaseUrl());
}

export function getManifestUrl(): string {
  return new URL('manifest.json', getAppBaseUrl()).toString();
}
