/**
 * Static reachability inventory, not a claim of functional parity.
 * Run from this package: node scripts/audit-director.cjs
 * Results are recorded separately so regeneration cannot mark tests passed.
 */
const fs = require('fs');
const path = require('path');
const ts = require('typescript');
const root = process.env.DIRECTOR_SOURCE_ROOT || path.resolve(__dirname, '..');
const app = path.join(root, 'app');
const docs = process.env.DIRECTOR_DOCS_ROOT || path.join(root, 'docs');
const relative = file => path.relative(root, file).replaceAll('\\', '/');
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const file = path.join(dir, entry.name);
  return entry.isDirectory() ? walk(file) : [file];
});
const resolve = (from, specifier) => {
  if (!specifier.startsWith('.') && !specifier.startsWith('@/')) return null;
  const base = specifier.startsWith('@/') ? path.join(root, specifier.slice(2)) : path.resolve(path.dirname(from), specifier);
  return ['', '.tsx', '.ts', '.web.tsx', '.web.ts', '/index.tsx', '/index.ts'].map(ext => base + ext)
    .find(file => fs.existsSync(file) && fs.statSync(file).isFile()) || null;
};
const modules = new Map();
function inspect(file) {
  if (modules.has(file)) return modules.get(file);
  const source = fs.readFileSync(file, 'utf8');
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith('tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const info = { file: relative(file), dependencies: [], actions: [], dialogs: [], tabs: [], deviceImports: [] };
  modules.set(file, info);
  function visit(node) {
    const line = ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1;
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      const specifier = node.moduleSpecifier.text;
      const dependency = resolve(file, specifier);
      if (dependency && !dependency.endsWith('/lib/api.ts')) info.dependencies.push(dependency);
      if (/expo-(location|camera|local-authentication|secure-store|notifications|image-picker|print|sharing|file-system)|react-native-(tcp|star|maps)/.test(specifier)) info.deviceImports.push(specifier);
    }
    if (ts.isCallExpression(node)) {
      const operation = node.expression.getText(ast);
      if (/^api(?:\.[A-Za-z_$][\w$]*){2,}$/.test(operation)) info.actions.push({ id: `${info.file}:${operation}`, operation, line });
      if (/Alert\.(alert|prompt)$/.test(operation)) info.dialogs.push({ kind: operation, line, title: node.arguments[0]?.getText(ast) || '' });
    }
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && /Modal|Picker|Calendar/.test(node.tagName.getText(ast))) {
      info.dialogs.push({ kind: node.tagName.getText(ast), line });
    }
    if (ts.isVariableDeclaration(node) && /tabs|TABS|MODES|SECTIONS/i.test(node.name.getText(ast)) && node.initializer &&
        (ts.isArrayLiteralExpression(node.initializer) || ts.isAsExpression(node.initializer))) {
      info.tabs.push({ name: node.name.getText(ast), line, definition: node.initializer.getText(ast).slice(0, 1800) });
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  for (const dependency of info.dependencies) inspect(dependency);
  return info;
}
function reachable(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const dependency of inspect(file).dependencies) reachable(dependency, seen);
  return seen;
}
const grouped = walk(path.join(app, '(director)')).filter(file => file.endsWith('.tsx') && !path.basename(file).startsWith('_'));
const aliases = fs.readdirSync(app).filter(file => /^director(?:-.+)?\.tsx$/.test(file)).map(file => path.join(app, file));
const shared = ['notification-prefs.tsx', 'notifications.tsx', 'edit-details.tsx'].map(file => path.join(app, file)).filter(fs.existsSync);
const routes = [...aliases, ...grouped, ...shared].map(file => {
  const group = file.includes('/(director)/');
  const source = relative(file);
  const route = '/' + path.relative(app, file).replaceAll('\\', '/').replace(/\.tsx$/, '').replace(/\/index$/, '');
  const members = [...reachable(file)].map(f => inspect(f));
  const actionIds = [...new Set(members.flatMap(info => info.actions.map(action => action.id)))].sort();
  const name = path.basename(file, '.tsx');
  const helper = name === 'table-qr';
  let destination = route;
  if (group) {
    const screen = path.relative(path.join(app, '(director)'), file).replace(/\.tsx$/, '').replace(/\/index$/, '');
    destination = screen === 'index' ? '/director-dashboard' : '/director-' + screen;
    if (name === 'table-qr') destination = '/director-store-locations → edit store → Tables → QR';
  }
  destination = '/director-portal' + destination;
  return {
    id: route, source, destination,
    kind: helper ? 'embedded-component-not-page' : group ? 'grouped-screen' : 'alias-or-shared-screen',
    actionIds,
    modules: members.map(info => info.file).sort(),
    testCase: `route:${route}`,
  };
});
const operations = [...new Map([...modules.values()].flatMap(info => info.actions).map(action => [action.id, action])).values()].sort((a, b) => a.id.localeCompare(b.id));
const registry = fs.readFileSync(path.join(app, '(director)', '_moreCategories.ts'), 'utf8');
const comingSoon = [...registry.matchAll(/label:\s*'([^']+)'[^}\n]*soon:\s*true/g)].map(match => match[1]);
const inventory = {
  warning: 'Static inventory only. NOT_RUN is not functional verification. Alias rows share implementation but direct refresh must be checked separately.',
  routes,
  operations,
  embeddedUi: [...modules.values()].filter(info => info.dialogs.length || info.tabs.length).map(({ file, dialogs, tabs }) => ({ file, dialogs, tabs })),
  deviceDependencies: [...modules.values()].filter(info => info.deviceImports.length).map(({ file, deviceImports }) => ({ file, imports: [...new Set(deviceImports)] })),
  comingSoon,
};
fs.mkdirSync(docs, { recursive: true });
fs.writeFileSync(path.join(docs, 'director-parity-inventory.json'), JSON.stringify(inventory, null, 2) + '\n');
const resultsPath = path.join(docs, 'director-parity-results.json');
const results = fs.existsSync(resultsPath) ? JSON.parse(fs.readFileSync(resultsPath, 'utf8')) : {};
const status = id => results[id] ? `${results[id].status}: ${results[id].evidence}` : 'NOT_RUN';
const escape = value => String(value).replaceAll('|', '\\|').replaceAll('\n', ' ');
const lines = [
  '# Director browser parity acceptance checklist', '',
  '> Generated static coverage is NOT a passing browser test. No NOT_RUN item is complete.', '',
  'Regenerate with `node artifacts/director-portal/scripts/audit-director.mjs` from the workspace root after portal source assembly. Record execution evidence in `docs/director-parity-results.json` using the route/action IDs below, then regenerate.',
  'The machine-readable inventory includes the reachable import graph, individual API calls, nested tab definitions, every detected modal/dialog and device-related imports. Static discovery does not prove every conditional branch is reachable; reconcile it with the manual workflow matrix in `director-portal.md`.',
  '', '## Routes and standalone aliases', '',
  '| Source route | Browser destination | API actions | Test result |', '|---|---|---:|---|',
  ...routes.map(route => `| ${escape(route.id)} | ${escape(route.destination)} | ${route.actionIds.length} | ${escape(status('route:' + route.id))} |`),
  '', '## API-backed actions', '',
  'Each action must be exercised through its relevant screen/modal with an owned fixture. Read-only rendering does not verify create/edit/delete, payment, refund, notification or export behavior.',
  '', '| Action ID / source | Operation | Result |', '|---|---|---|',
  ...operations.map(action => `| ${escape(action.id)} | ${action.operation} | ${escape(status(action.id))} |`),
  '', '## Existing Coming Soon entries (excluded from completion)', '',
  ...comingSoon.map(label => '- ' + label),
  '', '## Device constraints', '', 'See the individually documented alternatives in `director-portal.md`; detected native imports are enumerated in `director-parity-inventory.json`.',
];
fs.writeFileSync(path.join(docs, 'director-parity-checklist.md'), lines.join('\n') + '\n');
console.log(`Inventoried ${routes.length} route/alias/component entries, ${operations.length} API-backed call sites and ${inventory.embeddedUi.length} modules with dialogs/tabs. Tests remain NOT_RUN until evidence is recorded.`);
