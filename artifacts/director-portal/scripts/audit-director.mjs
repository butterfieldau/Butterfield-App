import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const portal = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workspace = path.resolve(portal, '../..');
const child = spawn(process.execPath, [path.join(workspace, 'artifacts/butterfield/scripts/audit-director.cjs')], {
  stdio: 'inherit',
  env: { ...process.env, DIRECTOR_SOURCE_ROOT: path.join(workspace, 'generated-artifacts/director-runtime'),
    DIRECTOR_DOCS_ROOT: path.join(portal, 'docs') },
});
child.on('exit', code => process.exit(code || 0));
