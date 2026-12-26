import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from '@/lib/directorRouter';
import React, { type ReactNode } from 'react';
import { Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const HEADER_BG  = '#F4F6F9';
const CONTENT_BG = '#F4F6F9';
const BORDER     = '#E5E7EB';
const NAVY       = '#1A2B4A';
const MUTED      = '#6B7280';

interface Props {
  title: string;
  subtitle?: string;
  headerRight?: ReactNode;
  headerBottom?: ReactNode;
  children: ReactNode;
  backgroundColor?: string;
  onBack?: () => void;
  /** Large left-aligned heading below the back / action row. */
  largeTitle?: boolean;
}

export function DirectorStandaloneScreen({
  title,
  subtitle,
  headerRight,
  headerBottom,
  children,
  backgroundColor = CONTENT_BG,
  onBack,
  largeTitle = false,
}: Props) {
  const insets = useSafeAreaInsets();

  const handleBack = () => {
    Haptics.selectionAsync();
    if (onBack) { onBack(); return; }
    if (router.canGoBack()) {
      try {
        router.back();
        return;
      } catch {
        // fall through — back was not handled (e.g. deep-linked directly)
      }
    }
    router.navigate('/(director)/more' as any);
  };

  return (
    <View style={{ flex: 1, backgroundColor }}>
      <StatusBar barStyle="dark-content" />

      {/* Fills the status-bar height so the header row starts below the camera */}
      <View style={{ height: insets.top, backgroundColor: largeTitle ? backgroundColor : HEADER_BG }} />

      {/* Three-column header row — title is always screen-centred */}
      {largeTitle ? (
        <View style={ss.largeWrap}>
          <View style={ss.largeRow}>
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={handleBack} style={ss.largeBack} hitSlop={12}>
              <Feather name="chevron-left" size={26} color={NAVY} />
            </Pressable>
            <Text accessibilityRole="header" style={ss.largeTitle} numberOfLines={1}>{title}</Text>
            {headerRight ?? null}
          </View>
          {subtitle ? <Text style={ss.largeSub} numberOfLines={1}>{subtitle}</Text> : null}
        </View>
      ) : (
      <View style={ss.header}>
        {/* Left side: back button, flex:1 mirrors the right side */}
        <View style={ss.sideLeft}>
          <Pressable accessibilityLabel="Go back" onPress={handleBack} style={ss.backBtn} hitSlop={12}>
            <Feather name="arrow-left" size={20} color={NAVY} />
          </Pressable>
        </View>

        {/* Centre: title + optional subtitle */}
        <View style={ss.center}>
          <Text style={ss.title} numberOfLines={1}>{title}</Text>
          {subtitle ? <Text style={ss.subtitle} numberOfLines={2}>{subtitle}</Text> : null}
        </View>

        {/* Right side: flex:1, content aligned to the trailing edge */}
        <View style={ss.sideRight}>
          {headerRight ?? null}
        </View>
      </View>
      )}

      {/* Optional sub-header row (search bar, filter chips, etc.) */}
      {headerBottom ?? null}

      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

const ss = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: HEADER_BG,
  },
  sideLeft:  { minWidth: 80, alignItems: 'flex-start' },
  sideRight: { minWidth: 100, alignItems: 'flex-end' },
  center:    { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  largeWrap:  { width: '100%', maxWidth: 880, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 10 },
  largeRow:   { flexDirection: 'row', alignItems: 'center', gap: 6 },
  largeBack:  { marginLeft: -6, width: 28, height: 44, alignItems: 'center', justifyContent: 'center' },
  largeTitle: { flex: 1, fontSize: 30, fontWeight: '800', letterSpacing: -0.8, color: NAVY },
  largeSub:   { fontSize: 14, color: MUTED },
  backBtn:   { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  title:     { fontSize: 16, fontWeight: '700', color: NAVY },
  subtitle:  { fontSize: 11, color: MUTED, marginTop: 2, textAlign: 'center' },
});
