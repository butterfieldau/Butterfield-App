import { exportRuntime } from './prepare-runtime.mjs';
import { createServer } from 'vite';
const server = await createServer({ configFile: 'vite.config.ts' });
await server.listen();
server.printUrls();
process.on('SIGTERM', () => { void server.close().then(() => process.exit(0)); });
process.on('SIGINT', () => { void server.close().then(() => process.exit(0)); });
try {
  await exportRuntime();
  console.log('Director browser runtime is ready.');
} catch (error) {
  console.error(error);
  await server.close();
  process.exit(1);
}
