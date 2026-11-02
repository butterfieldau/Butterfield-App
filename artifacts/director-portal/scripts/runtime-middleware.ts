import fs from 'node:fs';
import path from 'node:path';
import type { Plugin, ViteDevServer } from 'vite';

const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.json': 'application/json',
};
export function directorRuntime(base: string): Plugin {
  const prefix = base.replace(/\/+$/, '');
  function install(server: Pick<ViteDevServer, 'middlewares'>, root: string, index: string) {
      server.middlewares.use((req, res, next) => {
        let url: string;
        try { url = decodeURIComponent((req.url || '/').split('?')[0]); } catch { res.statusCode = 400; return res.end(); }
        if (!url.startsWith(prefix + '/')) return next();
        const route = url.slice(prefix.length);
        const screen = /^\/(?:director(?:-[a-z0-9-]+)?|notification-prefs|notifications|edit-details)\/?$/.test(route);
        const asset = route.startsWith('/_expo/') || route.startsWith('/assets/') || route === '/favicon.ico';
        if (!screen && !asset) return next();
        const file = path.resolve(root, screen ? index : '.' + route);
        if (!file.startsWith(root + path.sep)) { res.statusCode = 403; return res.end(); }
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
          res.statusCode = screen ? 503 : 404;
          if (screen) {
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.setHeader('Retry-After', '5');
            return res.end('<!doctype html><meta http-equiv="refresh" content="5"><title>Preparing Director Portal</title><main style="font:16px system-ui;padding:40px"><h1>Preparing the Director Portal</h1><p>The separate browser build is starting. This page will refresh automatically.</p></main>');
          }
          return res.end('Not found');
        }
        res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        if (screen) res.setHeader('Cache-Control', 'no-store');
        fs.createReadStream(file).pipe(res);
      });
  }
  return {
    name: 'shared-director-web-runtime',
    configureServer(server) {
      install(server, path.resolve(import.meta.dirname, '../../../generated-artifacts/director-web'), 'index.html');
    },
    configurePreviewServer(server) {
      install(server, path.resolve(import.meta.dirname, '../dist/public'), 'portal.html');
    },
  };
}
