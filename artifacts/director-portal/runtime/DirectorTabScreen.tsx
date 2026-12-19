import React, { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { ADMIN_COLORS } from '@/components/director/directorColors';
import { BrowserPageHeader } from './director/BrowserPageHeader';

interface Props {
  title: string;
  subtitle?: string;
  headerRight?: ReactNode;
  headerLeft?: ReactNode;
  headerBottom?: ReactNode;
  children: ReactNode;
  backgroundColor?: string;
  headerBackgroundColor?: string;
  titleColor?: string;
  subtitleColor?: string;
  statusBarStyle?: 'default' | 'light-content' | 'dark-content';
  hideHeader?: boolean;
}

// This implementation is copied into the browser assembly only. The native
// screen and every page's actions, children, filters and state stay untouched.
export function DirectorTabScreen({
  title, subtitle, headerRight, headerLeft, headerBottom, children, hideHeader = false,
}: Props) {
  return (
    <View dataSet={{ portalPage: 'true' }} style={styles.page}>
      {!hideHeader && <BrowserPageHeader title={title} subtitle={subtitle} left={headerLeft} right={headerRight} />}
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
});
