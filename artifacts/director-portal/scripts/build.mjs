import { exportRuntime, output } from './prepare-runtime.mjs';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
// Manual builds use the same non-secret service configuration as the managed
// workflow; do not guess a second port or browser prefix.
const configuration = await fs.readFile('.replit-artifact/artifact.toml', 'utf8');
for (const key of ['BASE_PATH', 'PORT']) {
  const configured = configuration.match(new RegExp('^' + key + '\\s*=\\s*"([^"]+)"', 'm'))?.[1];
  if (!process.env[key] && configured) process.env[key] = configured;
}
await exportRuntime();
await new Promise((resolve, reject) => {
  const child = spawn('pnpm', ['exec', 'vite', 'build', '--config', 'vite.config.ts'], { stdio: 'inherit', env: process.env });
  child.on('error', reject);
  child.on('exit', code => code === 0 ? resolve() : reject(new Error(`Vite host build failed (${code})`)));
});
for (const name of await fs.readdir(output)) {
  await fs.cp(path.join(output, name), path.join('dist/public', name === 'index.html' ? 'portal.html' : name), { recursive: true });
}
// Fail the publish build if a newly added portal page lacks its direct-load
// mapping, rather than discovering the missing route after customers refresh.
await import('./verify-build.mjs');
