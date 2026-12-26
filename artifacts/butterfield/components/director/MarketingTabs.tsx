import React from 'react';
import { View } from 'react-native';
import { router } from '@/lib/directorRouter';
import { Tabs } from './kit';

type MarketingArea = 'messages' | 'rewards';

const MESSAGE_TABS = [
  { key: 'settings-notify', label: 'Send now' },
  { key: 'settings-scheduled-notifications', label: 'Scheduled' },
  { key: 'customer-segments', label: 'Segments' },
] as const;

const REWARD_TABS = [
  { key: 'settings-rewards', label: 'Rewards' },
  { key: 'settings-loyalty-tiers', label: 'Loyalty tiers' },
] as const;

export function MarketingTabs({ area, active }: { area: MarketingArea; active: string }) {
  const items: ReadonlyArray<{ key: string; label: string }> =
    area === 'messages' ? MESSAGE_TABS : REWARD_TABS;
  return (
    <View style={{ paddingHorizontal: 18, paddingBottom: 8 }}>
      <Tabs
        items={items}
        value={active}
        onChange={(key) => router.replace(`/(director)/${key}` as never)}
      />
    </View>
  );
}
