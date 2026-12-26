import React, { type ReactNode } from 'react';
import { View, Text } from 'react-native';
import { Badge } from './kit';
import * as T from './kit/theme';

export default function OrdersSectionHeader({ title, count, right }: { title: string; count: number; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10, marginTop: 4, justifyContent: 'space-between' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
        <Text style={{ fontSize: 17, fontWeight: '700', color: T.NAVY }}>{title}</Text>
        <Badge label={String(count)} />
      </View>
      {right ?? null}
    </View>
  );
}
