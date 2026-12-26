import React from 'react';
import { RewardsTab } from '@/components/director';
import { DirectorStandaloneScreen } from '@/components/DirectorStandaloneScreen';
import { MarketingTabs } from '@/components/director/MarketingTabs';

export default function DirectorRewardsSettingsPage() {
  return (
    <DirectorStandaloneScreen
      title="Rewards"
      subtitle="Customer loyalty"
      headerBottom={<MarketingTabs area="rewards" active="settings-rewards" />}
    >
      <RewardsTab />
    </DirectorStandaloneScreen>
  );
}
