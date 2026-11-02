import { defineConfig } from 'vitest/config';
import { createRequire } from 'node:module';
import path from 'node:path';

// Exercise the exact shared sources assembled for the separate web runtime,
// not another maintained copy of the Director business logic.
const runtime = path.resolve(import.meta.dirname, '../../generated-artifacts/director-runtime');
const runtimeRequire = createRequire(path.join(runtime, 'package.json'));
const sharedModules = [
  'react', 'react/jsx-runtime', 'react-dom/client', '@tanstack/react-query',
  'react-native', '@react-native-async-storage/async-storage', 'expo-secure-store', 'expo-router',
];

export default defineConfig({
  resolve: { alias: [
    ...sharedModules.map(name => ({ find: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`),
      replacement: runtimeRequire.resolve(name) })),
    { find: '@', replacement: runtime },
  ] },
  test: {
    include: ['unit/**/*.test.ts'],
    setupFiles: ['unit/setup.ts'],
    environment: 'happy-dom',
    environmentOptions: { happyDOM: { url: 'https://portal.example.test/director-portal/director' } },
  },
});
