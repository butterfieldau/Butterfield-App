import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { prepareVisualTheme } from './prepare-visual-theme.mjs';
import { aliases, sharedPages } from './portal-routes.mjs';

const portal = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workspace = path.resolve(portal, '../..');
const shared = path.join(workspace, 'artifacts/butterfield');
const stage = path.join(workspace, 'generated-artifacts/director-runtime');
export const output = path.join(workspace, 'generated-artifacts/director-web');
const require = createRequire(path.join(shared, 'package.json'));
const ts = require('typescript');
function mustReplace(source, needle, replacement) {
  if (!source.includes(needle)) throw new Error(`Shared layout contract changed: missing ${needle.slice(0, 70)}`);
  return source.replace(needle, replacement);
}

export async function prepareRuntime() {
  const base = (process.env.BASE_PATH || '/director-portal/').replace(/\/+$/, '');
  // Generated build assembly, not a fork of the maintained Director frontend.
  // No source files, native routes, manifests or app configuration are edited.
  await fs.rm(stage, { recursive: true, force: true });
  await fs.mkdir(stage, { recursive: true });
  for (const name of ['assets', 'components', 'constants', 'context', 'data', 'hooks', 'lib', 'plugins', 'stubs', 'types',
    'package.json', 'tsconfig.json', 'babel.config.js', 'react-native.config.js', 'expo-env.d.ts']) {
    await fs.cp(path.join(shared, name), path.join(stage, name), { recursive: true });
  }
  await fs.symlink(path.join(shared, 'node_modules'), path.join(stage, 'node_modules'), 'dir');
  await fs.mkdir(path.join(stage, 'app'), { recursive: true });
  const entries = await fs.readdir(path.join(shared, 'app'), { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === '(director)' || entry.name.startsWith('director-') || sharedPages.includes(entry.name)) {
      await fs.cp(path.join(shared, 'app', entry.name), path.join(stage, 'app', entry.name), { recursive: true });
    }
  }
  for (const [alias, screen] of Object.entries(aliases)) {
    await fs.writeFile(path.join(stage, 'app', alias + '.tsx'), `export { default } from './(director)/${screen}';\n`);
  }
  await fs.writeFile(path.join(stage, 'app/director-settings-directors.tsx'),
    "import React from 'react';\nimport Users from './(director)/users';\nexport default function Directors() { return <Users modeOverride=\"staff\" />; }\n");
  await fs.copyFile(path.join(portal, 'runtime/DirectorSignIn.tsx'), path.join(stage, 'app/director.tsx'));
  await fs.copyFile(path.join(portal, 'runtime/directorReturnTo.ts'), path.join(stage, 'lib/directorReturnTo.ts'));

  let layout = await fs.readFile(path.join(shared, 'app/_layout.tsx'), 'utf8');
  layout = "import '../portal-tokens.css';\nimport '../portal-theme.css';\nimport '../portal-shell.css';\nimport '@/lib/browserAlerts';\nimport { configureDirectorBrowserMode } from '@/lib/directorBrowserMode';\nimport { installBrowserFetchBoundary } from '@/lib/browserFetchBoundary';\n" + layout;
  layout = mustReplace(layout, 'import { router, Stack } from "expo-router";',
    'import { Stack } from "expo-router";\nimport { useQuery } from "@tanstack/react-query";\nimport { router } from "@/lib/directorRouter";\nimport { api } from "@/lib/api";\nimport { canAccessDirectorWebPortal } from "@/lib/directorNavigation";\nimport { DirectorBrowserShell } from "@/components/director/DirectorBrowserShell";\nimport { rememberDirectorDestination } from "@/lib/directorReturnTo";');
  layout = mustReplace(layout, 'setBaseUrl(process.env.EXPO_PUBLIC_DOMAIN ? `https://${process.env.EXPO_PUBLIC_DOMAIN}` : null);',
    'configureDirectorBrowserMode(true);\ninstallBrowserFetchBoundary();\ndocument.documentElement.dataset.butterfieldPortal = "true";\nsetBaseUrl(window.location.origin);');
  layout = mustReplace(layout, '<RootLayoutNav />', '<DirectorBrowserShell><RootLayoutNav /></DirectorBrowserShell>');
  // Native offline catalogue caching is not a portal account/session store.
  // Keep all portal query data in memory, eliminating hydration/account races.
  layout = mustReplace(layout, 'import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";',
    'import { QueryClientProvider } from "@tanstack/react-query";');
  const providerAst = ts.createSourceFile('_layout.tsx', layout, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const providerEdits = [];
  function findProvider(node) {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText(providerAst) === 'PersistQueryClientProvider') {
      providerEdits.push([node.openingElement.getStart(providerAst), node.openingElement.end, '<QueryClientProvider client={queryClient}>']);
      providerEdits.push([node.closingElement.getStart(providerAst), node.closingElement.end, '</QueryClientProvider>']);
    }
    ts.forEachChild(node, findProvider);
  }
  findProvider(providerAst);
  if (providerEdits.length !== 2) throw new Error('Shared query provider contract changed');
  for (const [start, end, replacement] of providerEdits.sort((a, b) => b[0] - a[0])) {
    layout = layout.slice(0, start) + replacement + layout.slice(end);
  }
  const ast = ts.createSourceFile('_layout.tsx', layout, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const nav = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'RootLayoutNav');
  if (!nav) throw new Error('Shared root no longer exposes RootLayoutNav');
  const routes = (await fs.readdir(path.join(stage, 'app'))).filter(name => name.startsWith('director-') && name.endsWith('.tsx'))
    .map(name => name.replace(/\.tsx$/, ''));
  const screens = [...routes, '(director)', ...sharedPages.map(name => name.replace(/\.tsx$/, ''))]
    .map(name => `<Stack.Screen name="${name}" options={directorStandaloneScreenOptions} />`).join('\n');
  layout = layout.slice(0, nav.getStart(ast)) + `
function RootLayoutNav() {
  const { user, isLoading } = useAuth();
  const isManager = user?.role === 'manager';
  const { data: managerProfileData, isLoading: managerPermsLoading } = useQuery({
    queryKey: ['manager-profile'],
    queryFn: () => api.manager.profile(),
    enabled: isManager,
    staleTime: 60_000,
  });
  if (isLoading || (isManager && managerPermsLoading)) {
    rememberDirectorDestination(window.location.pathname.slice(${JSON.stringify(base)}.length) + window.location.search);
    return <div role="status" style={{ padding: 32, fontFamily: 'system-ui' }}>Restoring your Director session…</div>;
  }
  const managerPerms = managerProfileData?.data?.permissions ?? [];
  const isDirectorOrMaster = user?.role === 'director' || user?.role === 'master';
  const allowed = isDirectorOrMaster || canAccessDirectorWebPortal(user?.role, managerPerms);
  return <Stack screenOptions={{ headerShown: false, animation: 'none' }}>
    <Stack.Screen name="director" />
    <Stack.Protected guard={allowed}>${screens}</Stack.Protected>
  </Stack>;
}
` + layout.slice(nav.end);
  await fs.writeFile(path.join(stage, 'app/_layout.tsx'), layout);

  const config = JSON.parse(await fs.readFile(path.join(shared, 'app.json'), 'utf8'));
  config.expo.web = { ...config.expo.web, output: 'single', title: 'Butterfield Director Portal',
    description: 'Butterfield Cookies Director management portal' };
  // Keep the mobile compiler setting untouched. The portal's large reused
  // management screens do not need the optional native React Compiler pass.
  config.expo.experiments = { ...config.expo.experiments, baseUrl: base, reactCompiler: false };
  await fs.writeFile(path.join(stage, 'app.json'), JSON.stringify(config, null, 2));
  // This web resolver is owned by the portal, never loaded by a native build.
  await fs.copyFile(path.join(portal, 'runtime/metro.config.cjs'), path.join(stage, 'metro.config.js'));
  await prepareVisualTheme(stage);
  return { stage, output };
}

export async function exportRuntime() {
  const { spawn } = await import('node:child_process');
  await prepareRuntime();
  await fs.rm(output, { recursive: true, force: true });
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(shared, 'node_modules/expo/bin/cli'), 'export',
      '--platform', 'web', '--max-workers', '2', '--output-dir', output], {
      cwd: stage, stdio: 'inherit',
      env: { ...process.env, CI: '1', EXPO_OFFLINE: '1', EXPO_NO_TELEMETRY: '1' },
    });
    child.on('error', reject);
    child.on('exit', code => code === 0 ? resolve() : reject(new Error(`Director runtime export failed (${code})`)));
  });
  const html = await fs.readFile(path.join(output, 'index.html'), 'utf8');
  await fs.writeFile(path.join(output, 'index.html'), html.replace('</head>', '<meta name="robots" content="noindex,nofollow"></head>'));
}
