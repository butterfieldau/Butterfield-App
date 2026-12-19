export type SizeClass = 'compact' | 'regular';
export type FoldAxis = 'vertical' | 'horizontal' | 'none';
export type VerticalBarEdge = 'none' | 'leading' | 'trailing';
export type DisplayMode =
  | 'compact-outer'
  | 'standard'
  | 'expanded-inner'
  | 'split-view'
  | 'partially-folded';

export interface EdgeInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface LayoutRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DuoNativeGeometryInput {
  sdkSupported?: boolean;
  horizontalSizeClass?: 'compact' | 'regular' | 'unspecified';
  verticalSizeClass?: 'compact' | 'regular' | 'unspecified';
  foldRect?: LayoutRect | null;
  foldAxis?: FoldAxis;
  cameraOcclusionRects?: LayoutRect[];
  verticalBarEdge?: VerticalBarEdge;
  isMultitasking?: boolean;
}

export interface AdaptiveLayoutInput {
  width: number;
  height: number;
  insets: EdgeInsets;
  platform?: string;
  nativeGeometry?: DuoNativeGeometryInput | null;
}

export interface FoldGeometry {
  isActive: boolean;
  axis: FoldAxis;
  rect: LayoutRect | null;
  /** Safe usable width to the left of a vertical fold (0 if no vertical fold). */
  leadingSpan: number;
  /** Safe usable width to the right of a vertical fold (0 if no vertical fold). */
  trailingSpan: number;
  /** Safe usable height above a horizontal fold (0 if no horizontal fold). */
  topSpan: number;
  /** Safe usable height below a horizontal fold (0 if no horizontal fold). */
  bottomSpan: number;
}

export interface AdaptiveLayoutMetrics {
  width: number;
  height: number;
  isLandscape: boolean;
  horizontalSizeClass: SizeClass;
  verticalSizeClass: SizeClass;
  displayMode: DisplayMode;
  isCompactOuter: boolean;
  isExpanded: boolean;
  isMultitasking: boolean;
  /** True when the window has enough width and height for a persistent sidebar (iPhone Duo inner display / iPad). */
  useSidebarLayout: boolean;
  /** Safe insets combining system safe areas with Duo camera occlusions and vertical bar clearance. */
  safeInsets: EdgeInsets;
  /** Raw system safe area insets before Duo adjustments. */
  systemInsets: EdgeInsets;
  fold: FoldGeometry;
  cameraOcclusions: LayoutRect[];
  verticalBarEdge: VerticalBarEdge;
  /** Recommended horizontal padding for primary screen content. */
  contentPaddingHorizontal: number;
  /** Bounded max width for readable forms, cards, and modals on expanded displays. */
  readableMaxWidth: number;
  /** Bounded max width for bottom sheets and floating bars on expanded displays. */
  sheetMaxWidth: number;
  /** Recommended max height for modal sheets respecting top/bottom safe areas and horizontal folds. */
  sheetMaxHeight: number;
  /** Computes an adaptive grid column count based on available usable width. */
  getGridColumns: (minItemWidth: number, maxColumns?: number, gap?: number, horizontalPadding?: number) => number;
}

/** Standard iOS orientations supported across modals on standard iPhone, iPad, and iPhone Duo. */
export const DUO_SUPPORTED_ORIENTATIONS: Array<
  'portrait' | 'portrait-upside-down' | 'landscape' | 'landscape-left' | 'landscape-right'
> = ['portrait', 'portrait-upside-down', 'landscape', 'landscape-left', 'landscape-right'];

const VERTICAL_BAR_CLEARANCE = 16;

function clampNonNegative(n: number): number {
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function mergeCameraOcclusionInsets(
  base: EdgeInsets,
  occlusions: LayoutRect[],
  width: number,
  height: number,
): EdgeInsets {
  let { top, right, bottom, left } = base;

  for (const rect of occlusions) {
    if (rect.width <= 0 || rect.height <= 0) continue;

    // Top-edge camera cutout / island
    if (rect.y <= 24 && rect.y + rect.height < height * 0.25) {
      top = Math.max(top, Math.ceil(rect.y + rect.height));
    }
    // Bottom-edge occlusion
    if (rect.y + rect.height >= height - 24 && rect.y > height * 0.75) {
      bottom = Math.max(bottom, Math.ceil(height - rect.y));
    }
    // Leading (left) edge camera cutout (common in landscape)
    if (rect.x <= 24 && rect.x + rect.width < width * 0.25) {
      left = Math.max(left, Math.ceil(rect.x + rect.width));
    }
    // Trailing (right) edge camera cutout (common in landscape-right)
    if (rect.x + rect.width >= width - 24 && rect.x > width * 0.75) {
      right = Math.max(right, Math.ceil(width - rect.x));
    }
  }

  return { top, right, bottom, left };
}

function computeFoldGeometry(
  foldRect: LayoutRect | null | undefined,
  explicitAxis: FoldAxis | undefined,
  width: number,
  height: number,
  safeInsets: EdgeInsets,
): FoldGeometry {
  if (!foldRect || foldRect.width <= 0 || foldRect.height <= 0) {
    return {
      isActive: false,
      axis: 'none',
      rect: null,
      leadingSpan: 0,
      trailingSpan: 0,
      topSpan: 0,
      bottomSpan: 0,
    };
  }

  const axis: FoldAxis =
    explicitAxis === 'vertical' || explicitAxis === 'horizontal'
      ? explicitAxis
      : foldRect.height >= foldRect.width
        ? 'vertical'
        : 'horizontal';

  if (axis === 'vertical') {
    const leadingSpan = Math.max(0, Math.floor(foldRect.x - safeInsets.left));
    const trailingSpan = Math.max(0, Math.floor(width - (foldRect.x + foldRect.width) - safeInsets.right));
    return {
      isActive: true,
      axis: 'vertical',
      rect: foldRect,
      leadingSpan,
      trailingSpan,
      topSpan: 0,
      bottomSpan: 0,
    };
  }

  const topSpan = Math.max(0, Math.floor(foldRect.y - safeInsets.top));
  const bottomSpan = Math.max(0, Math.floor(height - (foldRect.y + foldRect.height) - safeInsets.bottom));
  return {
    isActive: true,
    axis: 'horizontal',
    rect: foldRect,
    leadingSpan: 0,
    trailingSpan: 0,
    topSpan,
    bottomSpan,
  };
}

export function computeAdaptiveLayout(input: AdaptiveLayoutInput): AdaptiveLayoutMetrics {
  const width = clampNonNegative(input.width) || 390;
  const height = clampNonNegative(input.height) || 844;
  const isLandscape = width > height;

  const systemInsets: EdgeInsets = {
    top: clampNonNegative(input.insets.top),
    right: clampNonNegative(input.insets.right),
    bottom: clampNonNegative(input.insets.bottom),
    left: clampNonNegative(input.insets.left),
  };

  const native = input.nativeGeometry ?? null;
  const cameraOcclusions = native?.cameraOcclusionRects ?? [];
  const verticalBarEdge: VerticalBarEdge = native?.verticalBarEdge ?? 'none';

  let safeInsets = mergeCameraOcclusionInsets(systemInsets, cameraOcclusions, width, height);
  if (verticalBarEdge === 'leading') {
    safeInsets = { ...safeInsets, left: Math.max(safeInsets.left, VERTICAL_BAR_CLEARANCE) };
  } else if (verticalBarEdge === 'trailing') {
    safeInsets = { ...safeInsets, right: Math.max(safeInsets.right, VERTICAL_BAR_CLEARANCE) };
  }

  const horizontalSizeClass: SizeClass =
    native?.horizontalSizeClass === 'compact' || native?.horizontalSizeClass === 'regular'
      ? native.horizontalSizeClass
      : width >= 660
        ? 'regular'
        : 'compact';

  const verticalSizeClass: SizeClass =
    native?.verticalSizeClass === 'compact' || native?.verticalSizeClass === 'regular'
      ? native.verticalSizeClass
      : height >= 500
        ? 'regular'
        : 'compact';

  const fold = computeFoldGeometry(native?.foldRect, native?.foldAxis, width, height, safeInsets);
  const isMultitasking = Boolean(native?.isMultitasking);

  // Expanded layout requires both sufficient width and regular vertical height
  // (excludes standard iPhones rotated into landscape where height < 500pt).
  const isExpanded = horizontalSizeClass === 'regular' && verticalSizeClass === 'regular' && width >= 660 && height >= 500;
  const isCompactOuter = width < 375;

  // Sidebar navigation (Shop Display / POS) is enabled on expanded inner displays
  // and iPads (>= 768pt wide with regular vertical height), never on standard iPhones
  // in landscape where verticalSizeClass is compact.
  const useSidebarLayout = width >= 768 && height >= 500 && verticalSizeClass === 'regular';

  let displayMode: DisplayMode = 'standard';
  if (fold.isActive) {
    displayMode = 'partially-folded';
  } else if (isMultitasking && !isExpanded) {
    displayMode = 'split-view';
  } else if (isExpanded) {
    displayMode = 'expanded-inner';
  } else if (isCompactOuter) {
    displayMode = 'compact-outer';
  }

  const basePad = isCompactOuter ? 12 : 16;
  const contentPaddingHorizontal = Math.max(basePad, safeInsets.left, safeInsets.right);
  const usableWidth = Math.max(240, width - safeInsets.left - safeInsets.right);

  const readableMaxWidth = isExpanded ? Math.min(usableWidth, 720) : usableWidth;
  const sheetMaxWidth = isExpanded ? Math.min(usableWidth - 24, 560) : usableWidth;

  const usableHeight = Math.max(280, height - safeInsets.top - safeInsets.bottom);
  let sheetMaxHeight = Math.round(usableHeight * (isLandscape && !isExpanded ? 0.92 : 0.86));
  if (fold.isActive && fold.axis === 'horizontal' && fold.bottomSpan >= 240) {
    // Keep bottom sheets cleanly within the lower pane in tabletop / flex pose.
    sheetMaxHeight = Math.min(sheetMaxHeight, fold.bottomSpan - 12);
  }

  const getGridColumns = (
    minItemWidth: number,
    maxColumns = 4,
    gap = 12,
    horizontalPadding = contentPaddingHorizontal,
  ): number => {
    const safeMin = Math.max(80, minItemWidth);
    const available = Math.max(safeMin, width - horizontalPadding * 2);
    const raw = Math.floor((available + gap) / (safeMin + gap));
    return Math.max(1, Math.min(maxColumns, raw));
  };

  return {
    width,
    height,
    isLandscape,
    horizontalSizeClass,
    verticalSizeClass,
    displayMode,
    isCompactOuter,
    isExpanded,
    isMultitasking,
    useSidebarLayout,
    safeInsets,
    systemInsets,
    fold,
    cameraOcclusions,
    verticalBarEdge,
    contentPaddingHorizontal,
    readableMaxWidth,
    sheetMaxWidth,
    sheetMaxHeight,
    getGridColumns,
  };
}
