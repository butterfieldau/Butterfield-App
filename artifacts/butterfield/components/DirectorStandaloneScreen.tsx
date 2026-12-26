import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from '@/lib/directorRouter';
import React, { type ReactNode } from 'react';
import { Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const CONTENT_BG = '#F4F6F9';
const NAVY       = '#10253F';
const MUTED      = '#657387';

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
      <View style={{ height: insets.top, backgroundColor }} />

      {/* Back button, large left-aligned title, actions */}
      <View style={ss.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={handleBack} style={ss.back} hitSlop={12}>
          <Feather name="chevron-left" size={22} color={NAVY} />
        </Pressable>
        <View style={ss.center}>
          <Text accessibilityRole="header" style={[ss.title, largeTitle && ss.titleLarge]} numberOfLines={1}>{title}</Text>
          {subtitle ? <Text style={ss.subtitle} numberOfLines={2}>{subtitle}</Text> : null}
        </View>
        {headerRight ?? null}
      </View>

      {/* Optional sub-header row (search bar, filter chips, etc.) */}
      {headerBottom ?? null}

      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

const ss = StyleSheet.create({
  header:     { flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%', maxWidth: 1180, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 10, paddingBottom: 8 },
  back:       { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  center:     { flex: 1, minWidth: 0 },
  title:      { fontSize: 22, fontWeight: '800', letterSpacing: -0.7, color: NAVY },
  titleLarge: { fontSize: 28 },
  subtitle:   { fontSize: 12, fontWeight: '500', color: MUTED, marginTop: 1 },
});
