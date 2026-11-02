import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const portal = path.resolve(import.meta.dirname, '..');
const require = createRequire(path.join(portal, '../butterfield/package.json'));
const ts = require('typescript');
const palette = new Map([
  ['#F2F2F7', '#F5F8FD'], ['#EFF6FF', '#F5F8FD'],
  ['#007AFF', '#1493FF'], ['#0A84FF', '#1493FF'],
  ['#E5E7EB', '#E6EBF2'],
]);

// Transform literal colours in the disposable UI assembly only. Syntax-aware
// edits leave business calculations, routes, queries, strings and handlers intact.
export function applyPortalPalette(source, fileName) {
  const ast = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const edits = [];
  function visit(node) {
    if (ts.isStringLiteral(node)) {
      const replacement = palette.get(node.text.toUpperCase());
      if (replacement) edits.push([node.getStart(ast), node.end, JSON.stringify(replacement)]);
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  for (const [start, end, value] of edits.sort((a, b) => b[0] - a[0])) {
    source = source.slice(0, start) + value + source.slice(end);
  }
  return source;
}

async function rethemeDirectory(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) await rethemeDirectory(file);
    else if (/\.tsx?$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      const source = await fs.readFile(file, 'utf8');
      const output = applyPortalPalette(source, file);
      if (output !== source) await fs.writeFile(file, output);
    }
  }
}

export async function prepareVisualTheme(stage) {
  for (const folder of ['app', 'components', 'constants']) await rethemeDirectory(path.join(stage, folder));
  const runtime = path.join(portal, 'runtime');
  const overrides = [
    ['DirectorBrowserShell.tsx', 'components/director/DirectorBrowserShell.tsx'],
    ['DirectorBrowserNavigation.ts', 'components/director/DirectorBrowserNavigation.ts'],
    ['DirectorTabScreen.tsx', 'components/DirectorTabScreen.tsx'],
    ['DirectorStandaloneScreen.tsx', 'components/DirectorStandaloneScreen.tsx'],
    ['BrowserPageHeader.tsx', 'components/director/BrowserPageHeader.tsx'],
    ['portal-theme.css', 'portal-theme.css'],
    ['portal-shell.css', 'portal-shell.css'],
    ['portal-web.d.ts', 'portal-web.d.ts'],
  ];
  for (const [source, target] of overrides) {
    await fs.copyFile(path.join(runtime, source), path.join(stage, target));
  }
  const dashboardFile = path.join(stage, 'app/(director)/index.tsx');
  let dashboard = await fs.readFile(dashboardFile, 'utf8');
  const presentationEdits = [
    ['<View style={{ paddingHorizontal: 16, gap: 20, paddingTop: 20 }}>', '<View dataSet={{ portalDashboardContent: "true" }} style={{ paddingHorizontal: 16, gap: 20, paddingTop: 20 }}>'],
    ['style={styles.kpi4Grid}', 'dataSet={{ portalKpiGrid: "true" }} style={styles.kpi4Grid}'],
    ["{greeting},{'\\n'}{firstName}", "{greeting}, {firstName}."],
  ];
  for (const [needle, replacement] of presentationEdits) {
    if (!dashboard.includes(needle)) throw new Error(`Director dashboard visual contract changed: ${needle}`);
    dashboard = dashboard.replace(needle, replacement);
  }
  dashboard = dashboard.replace(/style=\{styles\.(revCard|kpiCard|channelCard|emptyCard)\}/g,
    'dataSet={{ portalCard: "true" }} style={styles.$1}');
  await fs.writeFile(dashboardFile, dashboard);
}
