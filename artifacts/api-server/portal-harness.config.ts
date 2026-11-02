import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/__tests__/portal-browser-host.ts'],
    testTimeout: 3_600_000,
    hookTimeout: 120_000,
  },
});
