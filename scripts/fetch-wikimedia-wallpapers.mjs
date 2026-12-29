/**
 * Fetches high-resolution CC0 / Public Domain landscape wallpapers from the
 * Wikimedia Commons API and saves them into public/wallpapers/.
 * Run locally on a machine with access to commons.wikimedia.org:
 *   node scripts/fetch-wikimedia-wallpapers.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve('public/wallpapers');
const ALLOWED_LICENSES = new Set(['CC0', 'Public domain']);
const QUERIES = [
  { file: '01-mountain-lake.jpg', query: 'filetype:bitmap alpine lake reflection' },
  { file: '02-northern-lights.jpg', query: 'filetype:bitmap aurora borealis landscape' },
  { file: '03-autumn-forest-lake.jpg', query: 'filetype:bitmap autumn forest lake' },
  { file: '04-coastal-cliffs.jpg', query: 'filetype:bitmap coastal cliffs ocean' },
  { file: '05-earth-orbit-horizon.jpg', query: 'filetype:bitmap NASA Earth aurora' }
];

async function searchCommons(query) {
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.searchParams.set('action', 'query');
  url.searchParams.set('format', 'json');
  url.searchParams.set('generator', 'search');
  url.searchParams.set('gsrnamespace', '6');
  url.searchParams.set('gsrsearch', query);
  url.searchParams.set('gsrlimit', '15');
  url.searchParams.set('prop', 'imageinfo');
  url.searchParams.set('iiprop', 'url|size|mime|extmetadata');

  const res = await fetch(url, { headers: { 'User-Agent': 'free-your-tv-bot/1.0' } });
  if (!res.ok) throw new Error(`Commons API error: ${res.status}`);
  const data = await res.json();
  const pages = Object.values(data?.query?.pages ?? {});

  for (const page of pages) {
    const info = page?.imageinfo?.[0];
    if (!info) continue;
    const license = info?.extmetadata?.LicenseShortName?.value ?? '';
    if (!ALLOWED_LICENSES.has(license)) continue;
    if (info.width < 1920 || info.height < 1080) continue;
    if (info.mime !== 'image/jpeg' && info.mime !== 'image/png') continue;
    return {
      title: page.title,
      url: info.url,
      license,
      author: (() => {
        let out = info?.extmetadata?.Artist?.value ?? 'Unknown';
        let prev = '';
        while (out !== prev) {
          prev = out;
          out = out.replace(/<[^>]+>/g, '');
        }
        return out.replace(/[<>]/g, '').trim();
      })()
    };
  }
  return null;
}

fs.mkdirSync(OUT_DIR, { recursive: true });

for (const entry of QUERIES) {
  const found = await searchCommons(entry.query);
  if (!found) {
    console.log(`SKIP ${entry.file}: no CC0/Public domain match found`);
    continue;
  }
  const imgRes = await fetch(found.url, { headers: { 'User-Agent': 'free-your-tv-bot/1.0' } });
  if (!imgRes.ok) {
    console.log(`FAIL ${entry.file}: HTTP ${imgRes.status}`);
    continue;
  }
  const buf = Buffer.from(await imgRes.arrayBuffer());
  fs.writeFileSync(path.join(OUT_DIR, entry.file), buf);
  console.log(`OK ${entry.file} | ${found.license} | ${found.title} | ${found.author}`);
}
