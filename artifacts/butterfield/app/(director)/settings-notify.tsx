import React from 'react';
import { NotifyTab } from '@/components/director';
import { DirectorStandaloneScreen } from '@/components/DirectorStandaloneScreen';
import { MarketingTabs } from '@/components/director/MarketingTabs';

export default function DirectorNotifySettingsPage() {
  return (
    <DirectorStandaloneScreen
      title="Messages"
      subtitle="Push notifications and announcements"
      headerBottom={<MarketingTabs area="messages" active="settings-notify" />}
    >
      <NotifyTab />
    </DirectorStandaloneScreen>
  );
}
