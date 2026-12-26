import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('routers sharing the /director mount', () => {
  it('payroll guards only its own paths, so managers reach their permitted routes', () => {
    const source = readFileSync(new URL('../routes/director-payroll.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/router\.use\(\s*(requireRole|async)/);
    expect(source).toContain('router.use("/payroll", requireRole("director", "master"))');
  });
});
