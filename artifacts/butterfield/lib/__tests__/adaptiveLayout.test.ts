import { describe, expect, it } from 'vitest';
import { computeAdaptiveLayout, DUO_SUPPORTED_ORIENTATIONS } from '../adaptiveLayout';

const ZERO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };

describe('computeAdaptiveLayout', () => {
  it('classifies compact outer cover displays (< 375pt) cleanly', () => {
    const metrics = computeAdaptiveLayout({
      width: 344,
      height: 760,
      insets: { top: 50, right: 0, bottom: 34, left: 0 },
      platform: 'ios',
      nativeGeometry: {
        sdkSupported: true,
        horizontalSizeClass: 'compact',
        verticalSizeClass: 'regular',
        foldAxis: 'none',
        foldRect: null,
        cameraOcclusionRects: [],
        verticalBarEdge: 'none',
        isMultitasking: false,
      },
    });

    expect(metrics.displayMode).toBe('compact-outer');
    expect(metrics.isCompactOuter).toBe(true);
    expect(metrics.isExpanded).toBe(false);
    expect(metrics.useSidebarLayout).toBe(false);
    expect(metrics.contentPaddingHorizontal).toBe(12);
    expect(metrics.getGridColumns(160, 4, 12)).toBe(1);
  });

  it('keeps standard iPhone portrait in standard mode without sidebar', () => {
    const metrics = computeAdaptiveLayout({
      width: 390,
      height: 844,
      insets: { top: 59, right: 0, bottom: 34, left: 0 },
      platform: 'ios',
    });

    expect(metrics.displayMode).toBe('standard');
    expect(metrics.isCompactOuter).toBe(false);
    expect(metrics.isExpanded).toBe(false);
    expect(metrics.useSidebarLayout).toBe(false);
    expect(metrics.horizontalSizeClass).toBe('compact');
    expect(metrics.verticalSizeClass).toBe('regular');
    expect(metrics.getGridColumns(160, 4, 12)).toBe(2);
  });

  it('does not enable sidebar or expanded layout on standard iPhone in landscape (compact vertical size class)', () => {
    const metrics = computeAdaptiveLayout({
      width: 844,
      height: 390,
      insets: { top: 0, right: 59, bottom: 21, left: 59 },
      platform: 'ios',
      nativeGeometry: {
        sdkSupported: false,
        horizontalSizeClass: 'regular',
        verticalSizeClass: 'compact',
      },
    });

    expect(metrics.isLandscape).toBe(true);
    expect(metrics.verticalSizeClass).toBe('compact');
    expect(metrics.isExpanded).toBe(false);
    expect(metrics.useSidebarLayout).toBe(false);
    expect(metrics.safeInsets.left).toBe(59);
    expect(metrics.safeInsets.right).toBe(59);
  });

  it('enables expanded and sidebar layout on iPhone Duo unfolded inner display without Platform.isPad', () => {
    const metrics = computeAdaptiveLayout({
      width: 784,
      height: 860,
      insets: { top: 32, right: 0, bottom: 24, left: 0 },
      platform: 'ios',
      nativeGeometry: {
        sdkSupported: true,
        horizontalSizeClass: 'regular',
        verticalSizeClass: 'regular',
        foldAxis: 'none',
        foldRect: null,
        cameraOcclusionRects: [],
        verticalBarEdge: 'none',
        isMultitasking: false,
      },
    });

    expect(metrics.displayMode).toBe('expanded-inner');
    expect(metrics.isExpanded).toBe(true);
    expect(metrics.useSidebarLayout).toBe(true);
    expect(metrics.readableMaxWidth).toBe(720);
    expect(metrics.sheetMaxWidth).toBe(560);
    expect(metrics.getGridColumns(170, 4, 10)).toBe(4);
  });

  it('computes leading and trailing pane spans for vertical fold (book pose)', () => {
    const metrics = computeAdaptiveLayout({
      width: 800,
      height: 840,
      insets: { top: 32, right: 10, bottom: 20, left: 10 },
      platform: 'ios',
      nativeGeometry: {
        sdkSupported: true,
        horizontalSizeClass: 'regular',
        verticalSizeClass: 'regular',
        foldAxis: 'vertical',
        foldRect: { x: 388, y: 0, width: 24, height: 840 },
        cameraOcclusionRects: [],
        verticalBarEdge: 'none',
      },
    });

    expect(metrics.displayMode).toBe('partially-folded');
    expect(metrics.fold.isActive).toBe(true);
    expect(metrics.fold.axis).toBe('vertical');
    expect(metrics.fold.leadingSpan).toBe(378);
    expect(metrics.fold.trailingSpan).toBe(378);
  });

  it('constrains bottom sheet max height to the lower pane in horizontal fold (tabletop pose)', () => {
    const metrics = computeAdaptiveLayout({
      width: 840,
      height: 800,
      insets: { top: 24, right: 0, bottom: 20, left: 0 },
      platform: 'ios',
      nativeGeometry: {
        sdkSupported: true,
        horizontalSizeClass: 'regular',
        verticalSizeClass: 'regular',
        foldAxis: 'horizontal',
        foldRect: { x: 0, y: 388, width: 840, height: 24 },
      },
    });

    expect(metrics.displayMode).toBe('partially-folded');
    expect(metrics.fold.isActive).toBe(true);
    expect(metrics.fold.axis).toBe('horizontal');
    expect(metrics.fold.topSpan).toBe(364);
    expect(metrics.fold.bottomSpan).toBe(368);
    expect(metrics.sheetMaxHeight).toBeLessThanOrEqual(356);
  });

  it('merges camera occlusion rects and vertical bar edge clearance into safeInsets', () => {
    const metrics = computeAdaptiveLayout({
      width: 820,
      height: 760,
      insets: { top: 20, right: 0, bottom: 20, left: 0 },
      platform: 'ios',
      nativeGeometry: {
        sdkSupported: true,
        horizontalSizeClass: 'regular',
        verticalSizeClass: 'regular',
        cameraOcclusionRects: [
          { x: 360, y: 8, width: 100, height: 34 },
          { x: 0, y: 320, width: 44, height: 120 },
        ],
        verticalBarEdge: 'trailing',
      },
    });

    expect(metrics.safeInsets.top).toBe(42);
    expect(metrics.safeInsets.left).toBe(44);
    expect(metrics.safeInsets.right).toBe(16);
    expect(metrics.verticalBarEdge).toBe('trailing');
  });

  it('detects Split View multitasking on narrow compact containers', () => {
    const metrics = computeAdaptiveLayout({
      width: 390,
      height: 820,
      insets: ZERO_INSETS,
      platform: 'ios',
      nativeGeometry: {
        sdkSupported: true,
        horizontalSizeClass: 'compact',
        verticalSizeClass: 'regular',
        isMultitasking: true,
      },
    });

    expect(metrics.displayMode).toBe('split-view');
    expect(metrics.isMultitasking).toBe(true);
    expect(metrics.useSidebarLayout).toBe(false);
  });

  it('remains deterministic across a full display-transition sequence without throwing', () => {
    const sequence = [
      { width: 344, height: 760, insets: { top: 50, right: 0, bottom: 34, left: 0 } },
      { width: 784, height: 860, insets: { top: 32, right: 0, bottom: 24, left: 0 } },
      { width: 860, height: 784, insets: { top: 24, right: 32, bottom: 20, left: 32 } },
      { width: 390, height: 844, insets: { top: 59, right: 0, bottom: 34, left: 0 } },
      { width: 344, height: 760, insets: { top: 50, right: 0, bottom: 34, left: 0 } },
    ];

    const modes = sequence.map((step) => computeAdaptiveLayout({ ...step, platform: 'ios' }).displayMode);
    expect(modes).toEqual([
      'compact-outer',
      'expanded-inner',
      'expanded-inner',
      'standard',
      'compact-outer',
    ]);
    expect(DUO_SUPPORTED_ORIENTATIONS).toContain('landscape-left');
    expect(DUO_SUPPORTED_ORIENTATIONS).toContain('portrait');
  });
});
