import { Feather } from '@expo/vector-icons';
import { router } from '@/lib/directorRouter';
import React, { type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { BrowserPageHeader } from './director/BrowserPageHeader';

interface Props {
  title: string;
  subtitle?: string;
  headerRight?: ReactNode;
  headerBottom?: ReactNode;
  children: ReactNode;
  backgroundColor?: string;
  onBack?: () => void;
  largeTitle?: boolean; // native-only presentation; the browser header already leads with the title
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
    <View dataSet={{ portalPage: 'true' }} style={{ flex: 1, minHeight: 0, backgroundColor: '#F5F8FD' }}>
      <BrowserPageHeader title={title} subtitle={subtitle} right={headerRight} left={
        <Pressable onPress={handleBack} accessibilityRole="button" accessibilityLabel="Go back"
          style={{ width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E6EBF2' }}>
          <Feather name="arrow-left" size={17} color="#1A2B4A" />
        </Pressable>
      } />
      {headerBottom ?? null}
      <View style={{ flex: 1, minHeight: 0 }}>{children}</View>
    </View>
  );
}
