import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyPortalPalette } from '../scripts/prepare-visual-theme.mjs';

const workspace = path.resolve(import.meta.dirname, '../../..');
const runtime = path.join(workspace, 'generated-artifacts/director-runtime');
const read = (file: string) => readFileSync(file, 'utf8');

describe('browser-only visual graduation', () => {
  it('changes only known literal UI colours, not handlers, calculations or route targets', () => {
    const input = `const BG = '#F2F2F7'; const BLUE = '#007aff';
// Keep this colour mention #EFF6FF in a comment.
const pay = () => api.orders.pay(order.id, totalCents + fees);
const href = '/director-orders?tab=wholesale';
const text = "Unknown colour #EFF6FF";`;
    const output = applyPortalPalette(input, 'screen.tsx');
    expect(output).toContain('const BG = "#F5F8FD"');
    expect(output).toContain('const BLUE = "#1493FF"');
    expect(output).toContain('api.orders.pay(order.id, totalCents + fees)');
    expect(output).toContain("'/director-orders?tab=wholesale'");
    expect(output).toContain('Unknown colour #EFF6FF');
    expect(output).toContain('// Keep this colour mention #EFF6FF');
  });
  it('is idempotent and leaves unknown semantic colours untouched', () => {
    const source = `const s = {color:'#FF3B30', backgroundColor:'#FFFFFF', borderColor:'#E5E7EB'};`;
    const themed = applyPortalPalette(source, 'screen.tsx');
    expect(applyPortalPalette(themed, 'screen.tsx')).toBe(themed);
    expect(themed).toContain("'#FF3B30'");
    expect(themed).toContain("'#FFFFFF'");
    expect(themed).toContain('"#E6EBF2"');
  });
  it('installs the shared chrome and CSS only into the browser assembly', () => {
    const nativeRoot = read(path.join(workspace, 'artifacts/butterfield/app/_layout.tsx'));
    const portalRoot = read(path.join(runtime, 'app/_layout.tsx'));
    expect(nativeRoot).not.toContain('portal-shell.css');
    expect(nativeRoot).not.toContain('dataset.butterfieldPortal');
    expect(portalRoot).toContain("import '../portal-shell.css'");
    expect(portalRoot).toContain("import '../portal-theme.css'");
    expect(portalRoot).toContain('dataset.butterfieldPortal');
    expect(portalRoot).toContain('<DirectorBrowserShell><RootLayoutNav /></DirectorBrowserShell>');
    expect(portalRoot).toContain("user?.role === 'director' || user?.role === 'master'");
  });
  it('inherits the common page header without dropping page actions or content', () => {
    const tab = read(path.join(runtime, 'components/DirectorTabScreen.tsx'));
    const standalone = read(path.join(runtime, 'components/DirectorStandaloneScreen.tsx'));
    for (const source of [tab, standalone]) {
      expect(source).toContain('BrowserPageHeader');
      expect(source).toContain('headerBottom ?? null');
      expect(source).toContain('{children}');
      expect(source).toContain('right={headerRight}');
    }
    expect(tab).toContain('left={headerLeft}');
    expect(standalone).toContain('if (onBack)');
    expect(standalone).toContain('router.canGoBack()');
  });
  it('preserves dashboard queries and existing navigation actions while adapting layout', () => {
    const dashboard = read(path.join(runtime, 'app/(director)/index.tsx'));
    expect(dashboard).toContain('portalDashboardContent');
    expect(dashboard).toContain('portalKpiGrid');
    for (const call of ['api.director.stats()', 'api.director.orders()', 'api.director.insights()', 'api.director.activity()']) {
      expect(dashboard).toContain(call);
    }
    expect(dashboard).toContain("tab: 'wholesale'");
    expect(dashboard).toContain("tab: 'app'");
    expect(dashboard).toContain("tab: 'pos'");
  });
  it('never replaces statements or transaction screens with prototype content', () => {
    const statement = read(path.join(runtime, 'components/director/WholesaleStatementModal.tsx'));
    const orders = read(path.join(runtime, 'app/(director)/orders.tsx'));
    expect(statement).toContain('api.director.wholesaleStatement(accountId)');
    expect(statement).toContain('printStatementHtml(html');
    expect(orders).toContain('api.director.markWholesaleInvoicePaid');
    expect(orders).not.toContain('MOCK_LIVE_ORDERS');
    expect(orders).not.toContain('sampleSections');
  });
});
