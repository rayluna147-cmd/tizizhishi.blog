import fs from 'node:fs';
import path from 'node:path';

const HOST = 'tizizhishi.blog';
const SITE_URL = `https://${HOST}`;
const INDEXNOW_KEY = '7a9e4c2b8f1d6a3e5b0c9f4d2e8a1b7c';
const KEY_LOCATION = `${SITE_URL}/${INDEXNOW_KEY}.txt`;
const ENDPOINT = 'https://api.indexnow.org/indexnow';

const isDryRun = process.argv.includes('--dry-run');
const distDir = path.resolve(process.cwd(), 'dist');

function collectUrlsFromSitemaps() {
  if (!fs.existsSync(distDir)) {
    throw new Error('dist/ directory not found. Run `npm run build` first.');
  }
  const files = fs
    .readdirSync(distDir)
    .filter((f) => /^sitemap-\d+\.xml$/.test(f))
    .sort();

  const urls = new Set();
  for (const file of files) {
    const xml = fs.readFileSync(path.join(distDir, file), 'utf8');
    for (const match of xml.matchAll(/<loc>(.*?)<\/loc>/g)) {
      if (match[1]) urls.add(match[1].trim());
    }
  }
  return Array.from(urls);
}

async function main() {
  const urlList = collectUrlsFromSitemaps();
  if (urlList.length === 0) {
    console.error('[IndexNow] No URLs found in dist/sitemap-*.xml');
    process.exit(1);
  }

  const payload = {
    host: HOST,
    key: INDEXNOW_KEY,
    keyLocation: KEY_LOCATION,
    urlList,
  };

  console.log(`[IndexNow] Host: ${HOST}`);
  console.log(`[IndexNow] Key Location: ${KEY_LOCATION}`);
  console.log(`[IndexNow] Total URLs to submit: ${urlList.length}`);

  if (isDryRun) {
    console.log('[IndexNow] Dry run mode — payload preview:');
    console.log(JSON.stringify(payload, null, 2));
    return;
  }

  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
  });

  const bodyText = await res.text().catch(() => '');
  console.log(`[IndexNow] Response HTTP ${res.status} ${res.statusText}`);
  if (bodyText) console.log(`[IndexNow] Body: ${bodyText}`);

  if (res.status === 200 || res.status === 202) {
    console.log('[IndexNow] Submission accepted successfully.');
  } else {
    console.warn(
      '[IndexNow] Non-2xx response. Make sure the site is deployed and ' +
        KEY_LOCATION +
        ' is publicly accessible over HTTPS.'
    );
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('[IndexNow] Error:', err.message);
  process.exit(1);
});
