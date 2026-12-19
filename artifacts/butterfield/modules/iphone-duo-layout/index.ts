import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export type NativeSizeClass = 'compact' | 'regular' | 'unspecified';
export type FoldAxis = 'vertical' | 'horizontal' | 'none';
export type VerticalBarEdge = 'none' | 'leading' | 'trailing';

export interface NativeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface IphoneDuoNativeGeometry {
  sdkSupported: boolean;
  horizontalSizeClass: NativeSizeClass;
  verticalSizeClass: NativeSizeClass;
  windowWidth: number;
  windowHeight: number;
  safeAreaInsets: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
  foldRect: NativeRect | null;
  foldAxis: FoldAxis;
  cameraOcclusionRects: NativeRect[];
  verticalBarEdge: VerticalBarEdge;
  isMultitasking: boolean;
}

interface ButterfieldIphoneDuoNativeModule {
  getCurrentGeometry(): Partial<IphoneDuoNativeGeometry> | null;
  addListener?(
    eventName: 'onGeometryChange',
    listener: (payload: Partial<IphoneDuoNativeGeometry>) => void,
  ): { remove: () => void };
}

let cachedModule: ButterfieldIphoneDuoNativeModule | null | undefined;

function getNativeModule(): ButterfieldIphoneDuoNativeModule | null {
  if (Platform.OS !== 'ios') return null;
  if (cachedModule !== undefined) return cachedModule;
  try {
    cachedModule = requireOptionalNativeModule<ButterfieldIphoneDuoNativeModule>('ButterfieldIphoneDuo');
  } catch {
    cachedModule = null;
  }
  return cachedModule;
}

function sanitizeRect(raw: unknown): NativeRect | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const x = typeof r.x === 'number' && Number.isFinite(r.x) ? r.x : 0;
  const y = typeof r.y === 'number' && Number.isFinite(r.y) ? r.y : 0;
  const width = typeof r.width === 'number' && Number.isFinite(r.width) ? r.width : 0;
  const height = typeof r.height === 'number' && Number.isFinite(r.height) ? r.height : 0;
  if (width <= 0 || height <= 0) return null;
  return { x, y, width, height };
}

export function normalizeNativeGeometry(
  raw: Partial<IphoneDuoNativeGeometry> | null | undefined,
): IphoneDuoNativeGeometry | null {
  if (!raw || typeof raw !== 'object') return null;

  const hClass: NativeSizeClass =
    raw.horizontalSizeClass === 'compact' || raw.horizontalSizeClass === 'regular'
      ? raw.horizontalSizeClass
      : 'unspecified';
  const vClass: NativeSizeClass =
    raw.verticalSizeClass === 'compact' || raw.verticalSizeClass === 'regular'
      ? raw.verticalSizeClass
      : 'unspecified';

  const foldRect = sanitizeRect(raw.foldRect);
  const foldAxis: FoldAxis =
    foldRect == null
      ? 'none'
      : raw.foldAxis === 'vertical' || raw.foldAxis === 'horizontal'
        ? raw.foldAxis
        : foldRect.height >= foldRect.width
          ? 'vertical'
          : 'horizontal';

  const cameraOcclusionRects = Array.isArray(raw.cameraOcclusionRects)
    ? raw.cameraOcclusionRects.map(sanitizeRect).filter((r): r is NativeRect => r !== null)
    : [];

  const verticalBarEdge: VerticalBarEdge =
    raw.verticalBarEdge === 'leading' || raw.verticalBarEdge === 'trailing'
      ? raw.verticalBarEdge
      : 'none';

  const insets = raw.safeAreaInsets ?? { top: 0, right: 0, bottom: 0, left: 0 };

  return {
    sdkSupported: Boolean(raw.sdkSupported),
    horizontalSizeClass: hClass,
    verticalSizeClass: vClass,
    windowWidth: typeof raw.windowWidth === 'number' && Number.isFinite(raw.windowWidth) ? raw.windowWidth : 0,
    windowHeight: typeof raw.windowHeight === 'number' && Number.isFinite(raw.windowHeight) ? raw.windowHeight : 0,
    safeAreaInsets: {
      top: typeof insets.top === 'number' && Number.isFinite(insets.top) ? insets.top : 0,
      right: typeof insets.right === 'number' && Number.isFinite(insets.right) ? insets.right : 0,
      bottom: typeof insets.bottom === 'number' && Number.isFinite(insets.bottom) ? insets.bottom : 0,
      left: typeof insets.left === 'number' && Number.isFinite(insets.left) ? insets.left : 0,
    },
    foldRect,
    foldAxis,
    cameraOcclusionRects,
    verticalBarEdge,
    isMultitasking: Boolean(raw.isMultitasking),
  };
}

export function getIphoneDuoGeometry(): IphoneDuoNativeGeometry | null {
  const mod = getNativeModule();
  if (!mod || typeof mod.getCurrentGeometry !== 'function') return null;
  try {
    return normalizeNativeGeometry(mod.getCurrentGeometry());
  } catch {
    return null;
  }
}

export function subscribeIphoneDuoGeometry(
  listener: (geometry: IphoneDuoNativeGeometry | null) => void,
): () => void {
  const mod = getNativeModule();
  if (!mod || typeof mod.addListener !== 'function') {
    return () => {};
  }
  try {
    const sub = mod.addListener('onGeometryChange', (payload) => {
      listener(normalizeNativeGeometry(payload));
    });
    return () => {
      try {
        sub.remove();
      } catch {
        // Ignore cleanup errors during unmount
      }
    };
  } catch {
    return () => {};
  }
}
