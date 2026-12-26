import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import { View } from 'react-native';
import { DirectorStandaloneScreen } from '@/components/DirectorStandaloneScreen';
import {
  AnalyticsTab, RegisterReportsTab, DownloadReportModal,
} from '@/components/director';
import ExportCentreTab from '@/components/director/ExportCentreTab';
import { Tabs } from '@/components/director/kit';

const TABS = [
  { key: 'Analytics', label: 'Analytics' },
  { key: 'Register Reports', label: 'Register' },
  { key: 'Export Centre', label: 'Export' },
] as const;

type TabId = typeof TABS[number]['key'];

export default function DirectorReportsScreen() {
  const [tab, setTab] = useState<TabId>('Analytics');
  const [showDownload, setShowDownload] = useState(false);

  const openDownload = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setShowDownload(true);
  };

  return (
    <DirectorStandaloneScreen title="Reports">
      <View style={{ paddingHorizontal: 18, paddingTop: 8, paddingBottom: 10 }}>
        <Tabs items={TABS} value={tab} onChange={value => { setTab(value); Haptics.selectionAsync(); }} />
      </View>

      {/* ── Content ───────────────────────────────────────────────────────── */}
      {tab === 'Analytics'        && <AnalyticsTab onDownloadPress={openDownload} />}
      {tab === 'Register Reports' && <RegisterReportsTab />}
      {tab === 'Export Centre'    && <ExportCentreTab onDownloadPress={openDownload} />}

      <DownloadReportModal visible={showDownload} onClose={() => setShowDownload(false)} />
    </DirectorStandaloneScreen>
  );
}
