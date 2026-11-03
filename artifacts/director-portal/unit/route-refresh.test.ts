import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getPortalPaths } from '../scripts/portal-routes.mjs';

const manifest = readFileSync(path.resolve(import.meta.dirname, '../.replit-artifact/artifact.toml'), 'utf8');
const entries = [...manifest.matchAll(/\[\[services\.production\.rewrites\]\]\s*from = "([^"]+)"\s*to = "([^"]+)"/g)];
const rewrites = new Map(entries.map(([, from, to]) => [from, to]));

describe('published Director page refreshes', () => {
  it('serves every real browser page through an exact production mapping', async () => {
    const routes = await getPortalPaths();
    expect(routes.length).toBeGreaterThan(35);
    for (const route of routes) {
      expect(rewrites.get(route), route).toBe('/portal.html');
      expect(rewrites.get(route + '/'), route + '/').toBe('/portal.html');
    }
  });
  it('covers dashboard, orders, wholesale account queries and reports', () => {
    for (const url of ['/director-dashboard', '/director-orders?tab=wholesale', '/director-users?mode=wholesale', '/director-reports', '/director-vault-recipe?id=fixture']) {
      expect(rewrites.get(new URL(url, 'https://portal.test').pathname)).toBe('/portal.html');
    }
  });
  it('does not rewrite API requests, missing assets, or other app areas', () => {
    for (const route of ['/api/director/stats', '/_expo/missing.js', '/assets/missing.png', '/shop-display', '/checkout', '/director-not-a-real-screen']) {
      expect(rewrites.has(route)).toBe(false);
    }
    expect([...rewrites.keys()].some(route => route.includes('*'))).toBe(false);
    expect(entries.length).toBe(rewrites.size);
  });
});
