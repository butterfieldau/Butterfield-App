import { Feather } from '@expo/vector-icons';
import { router } from '@/lib/directorRouter';
import React, { type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ADMIN_COLORS, ADMIN_RADII } from '@/components/director/directorColors';
import { BrowserPageHeader } from './director/BrowserPageHeader';

interface Props {
  title: string;
  subtitle?: string;
  headerRight?: ReactNode;
  headerBottom?: ReactNode;
  children: ReactNode;
  backgroundColor?: string;
  onBack?: () => void;
}

export function DirectorStandaloneScreen({ title, subtitle, headerRight, headerBottom, children, onBack }: Props) {
  const handleBack = () => {
    if (onBack) { onBack(); return; }
    if (router.canGoBack()) {
      try { router.back(); return; } catch { /* Existing deep-link fallback. */ }
    }
    router.navigate('/(director)/more' as any);
  };
  return (
    <View dataSet={{ portalPage: 'true' }} style={styles.page}>
      <BrowserPageHeader title={title} subtitle={subtitle} right={headerRight} left={
        <Pressable onPress={handleBack} accessibilityRole="button" accessibilityLabel="Go back" style={styles.backBtn}>
          <Feather name="arrow-left" size={17} color={ADMIN_COLORS.navy} />
        </Pressable>
      } />
      {headerBottom ?? null}
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    minHeight: 0,
    backgroundColor: ADMIN_COLORS.webCanvas,
  },
  content: {
    flex: 1,
    minHeight: 0,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: ADMIN_RADII.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ADMIN_COLORS.surface,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.webBorder,
  },
});
