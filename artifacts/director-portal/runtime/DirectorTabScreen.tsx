import React, { type ReactNode } from 'react';
import { View } from 'react-native';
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
    <View dataSet={{ portalPage: 'true' }} style={{ flex: 1, minHeight: 0, backgroundColor: '#F5F8FD' }}>
      {!hideHeader && <BrowserPageHeader title={title} subtitle={subtitle} left={headerLeft} right={headerRight} />}
      {headerBottom ?? null}
      <View style={{ flex: 1, minHeight: 0 }}>{children}</View>
    </View>
  );
}
