import { useEffect, useMemo, useState } from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getIphoneDuoGeometry,
  subscribeIphoneDuoGeometry,
  type IphoneDuoNativeGeometry,
} from '@/modules/iphone-duo-layout';
import {
  computeAdaptiveLayout,
  type AdaptiveLayoutMetrics,
} from '@/lib/adaptiveLayout';

/**
 * Reactive adaptive layout hook combining live window dimensions, all four
 * safe-area insets, and native iPhone Duo UIKit geometry (size classes,
 * fold divisions, camera occlusions, vertical-bar edge, and multitasking).
 *
 * Updates in-place without unmounting parent navigators or clearing state.
 */
export function useAdaptiveLayout(): AdaptiveLayoutMetrics {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [nativeGeometry, setNativeGeometry] = useState<IphoneDuoNativeGeometry | null>(() =>
    getIphoneDuoGeometry(),
  );

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    // Sync immediately in case geometry settled after initial render.
    const current = getIphoneDuoGeometry();
    if (current) {
      setNativeGeometry(current);
    }
    return subscribeIphoneDuoGeometry((next) => {
      setNativeGeometry(next);
    });
  }, []);

  return useMemo(
    () =>
      computeAdaptiveLayout({
        width,
        height,
        insets,
        platform: Platform.OS,
        nativeGeometry,
      }),
    [width, height, insets.top, insets.right, insets.bottom, insets.left, nativeGeometry],
  );
}
