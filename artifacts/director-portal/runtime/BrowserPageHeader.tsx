import React, { type ReactNode } from 'react';
import { Text, View } from 'react-native';

export function BrowserPageHeader({ title, subtitle, left, right }: {
  title: string; subtitle?: string; left?: ReactNode; right?: ReactNode;
}) {
  return (
    <View dataSet={{ portalPageHeader: 'true' }} style={{
      flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12,
      paddingHorizontal: 28, paddingTop: 22, paddingBottom: 18,
      backgroundColor: '#F5F8FD', borderBottomWidth: 1, borderBottomColor: '#E6EBF2',
    }}>
      {left ?? null}
      <View style={{ flex: 1, minWidth: 140 }}>
        <Text accessibilityRole="header" style={{
          fontSize: 26, lineHeight: 33, fontWeight: '700', color: '#1A2B4A', letterSpacing: -0.8,
        }}>{title}</Text>
        {subtitle ? <Text style={{ fontSize: 13, lineHeight: 19, color: '#6B7280', marginTop: 4 }}>{subtitle}</Text> : null}
      </View>
      {right ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, maxWidth: '100%' }}>{right}</View> : null}
    </View>
  );
}
