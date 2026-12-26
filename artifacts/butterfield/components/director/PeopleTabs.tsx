import React from 'react';
import { View } from 'react-native';
import { useAuth } from '@/context/AuthContext';
import { Tabs, BG } from './kit';

export type PeopleTab = 'Staff' | 'Customers' | 'Roles' | 'Devices';

/** The People page tabs. Roles and POS devices are Director/Master tools. */
export function PeopleTabs({ value, onChange }: { value: PeopleTab; onChange: (tab: PeopleTab) => void }) {
  const { user } = useAuth();
  const director = user?.role === 'director' || user?.role === 'master';
  const items = (['Staff', 'Customers', ...(director ? ['Roles', 'Devices'] as const : [])] as PeopleTab[])
    .map(key => ({ key, label: key }));
  return (
    <View style={{ paddingHorizontal: 18, paddingVertical: 10, backgroundColor: BG }}>
      <Tabs items={items} value={value} onChange={onChange} />
    </View>
  );
}
