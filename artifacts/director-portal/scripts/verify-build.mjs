import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { getPortalPaths } from './portal-routes.mjs';
const portal = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workspace = path.resolve(portal, '../..');
const output = path.join(portal, 'dist/public');
const manifest = await fs.readFile(path.join(portal, '.replit-artifact/artifact.toml'), 'utf8');
const base = manifest.match(/^BASE_PATH\s*=\s*"([^"]+)"/m)?.[1]?.replace(/\/+$/, '');
assert.ok(base);
const html = await fs.readFile(path.join(output, 'portal.html'), 'utf8');
const assets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match => match[1])
  .filter(url => url.startsWith('/') && !url.startsWith('//'));
assert.ok(assets.some(url => url.includes('/_expo/')), 'Real production web bundle must be present');
for (const asset of assets) {
  assert.ok(asset.startsWith(base + '/'), 'Runtime asset must stay inside portal prefix: ' + asset);
  await fs.access(path.join(output, asset.slice(base.length)));
}
assert.ok(html.includes('noindex,nofollow'), 'Internal portal must not advertise search indexing');
for (const destination of await getPortalPaths()) {
  for (const url of [destination, destination + '/']) {
    assert.ok(manifest.includes(`from = "${url}"`), 'Missing exact production refresh route: ' + url);
  }
}
assert.ok(!manifest.includes('from = "/*"'), 'Never apply the portal fallback to arbitrary paths/assets');
const mobile = path.join(workspace, 'artifacts/butterfield');
const nativeRoot = await fs.readFile(path.join(mobile, 'app/_layout.tsx'), 'utf8');
assert.ok(!nativeRoot.includes('DirectorBrowserShell'), 'Desktop shell must not be registered in the mobile root');
const nativeBuild = await fs.readFile(path.join(mobile, 'scripts/build.js'), 'utf8');
assert.ok(!nativeBuild.includes("'--platform', 'web'"), 'Portal must have an independent web build');
await assert.rejects(fs.access(path.join(mobile, 'app/director.tsx')), 'Browser sign-in must not be a native route');
console.log(`Verified production runtime, ${assets.length} prefixed assets, explicit route fallbacks and separate native entry/build.`);
