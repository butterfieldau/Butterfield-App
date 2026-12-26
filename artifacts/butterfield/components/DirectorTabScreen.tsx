import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useContext, type ReactNode } from 'react';
import { Pressable, StatusBar, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLayoutHandledSafeArea } from '@/context/LayoutSafeAreaContext';
import { DrillDownContext } from '@/context/DrillDownContext';
import { useFocusStatusBar } from '@/hooks/useScrollStatusBar';

const HEADER_BG  = '#F4F6F9';
const CONTENT_BG = '#F4F6F9';
const NAVY       = '#10253F';
const MUTED      = '#657387';

interface Props {
  title: string;
  subtitle?: string;
  headerLeft?: ReactNode;
  headerRight?: ReactNode;
  headerBottom?: ReactNode;
  children: ReactNode;
  backgroundColor?: string;
  /** Optional overrides — leave unset to keep the default light Director theme. */
  headerBackgroundColor?: string;
  titleColor?: string;
  subtitleColor?: string;
  statusBarStyle?: 'dark-content' | 'light-content';
  /** Hide the nav header row (title bar). Safe-area fill is still rendered. */
  hideHeader?: boolean;
}

export function DirectorTabScreen({
  title,
  subtitle,
  headerLeft,
  headerRight,
  headerBottom,
  children,
  backgroundColor = CONTENT_BG,
  headerBackgroundColor = HEADER_BG,
  titleColor = NAVY,
  subtitleColor = MUTED,
  statusBarStyle = 'dark-content',
  hideHeader = false,
}: Props) {
  const insets = useSafeAreaInsets();
  const compactHeader = useWindowDimensions().width < 360;
  const layoutHandledSA = useLayoutHandledSafeArea();
  useFocusStatusBar(statusBarStyle);
  const isDrillDown = useContext(DrillDownContext);
  const backButton = isDrillDown ? (
    <Pressable accessibilityRole="button" accessibilityLabel="Go back" hitSlop={12} style={ss.back}
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/(director)' as any))}>
      <Feather name="chevron-left" size={22} color={NAVY} />
    </Pressable>
  ) : null;

  return (
    <View style={{ flex: 1, backgroundColor }}>
      <StatusBar barStyle={statusBarStyle} translucent backgroundColor="transparent" />

      {/* Fills the status-bar height — skipped when the layout wrapper already did it */}
      {!layoutHandledSA && (
        <View style={{ height: insets.top, backgroundColor: headerBackgroundColor }} />
      )}

      {/* Large left-aligned header, matching the Director design kit */}
      {!hideHeader && (
        <View style={[ss.header, { backgroundColor: headerBackgroundColor }]}>
          {headerLeft ?? backButton}
          <View style={ss.center}>
            <Text accessibilityRole="header" style={[ss.title, compactHeader && { fontSize: 22 }, !!(headerLeft || isDrillDown) && ss.titlePushed, { color: titleColor }]} numberOfLines={1}>{title}</Text>
            {subtitle ? <Text style={[ss.subtitle, { color: subtitleColor }]} numberOfLines={2}>{subtitle}</Text> : null}
          </View>
          {headerRight ?? null}
        </View>
      )}

      {/* Optional sub-header row (chips, search bar, segment control…) */}
      {headerBottom ?? null}

      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

const ss = StyleSheet.create({
  header:     { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 8 },
  back:       { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  center:     { flex: 1, minWidth: 0 },
  title:      { fontSize: 28, fontWeight: '800', letterSpacing: -0.9, color: NAVY },
  titlePushed:{ fontSize: 22 },
  subtitle:   { fontSize: 12, fontWeight: '500', color: MUTED, marginTop: 1 },
});
