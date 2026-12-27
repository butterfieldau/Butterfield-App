import * as Haptics from 'expo-haptics';
import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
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
  const params = useLocalSearchParams<{ registerSessionId?: string | string[] }>();
  const registerSessionId = Array.isArray(params.registerSessionId)
    ? params.registerSessionId[0]
    : params.registerSessionId;
  const [tab, setTab] = useState<TabId>(registerSessionId ? 'Register Reports' : 'Analytics');
  const [showDownload, setShowDownload] = useState(false);

  useEffect(() => {
    if (registerSessionId) setTab('Register Reports');
  }, [registerSessionId]);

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
      {tab === 'Register Reports' && (
        <RegisterReportsTab key={registerSessionId ?? 'default'} initialReportId={registerSessionId} />
      )}
      {tab === 'Export Centre'    && <ExportCentreTab onDownloadPress={openDownload} />}

      <DownloadReportModal visible={showDownload} onClose={() => setShowDownload(false)} />
    </DirectorStandaloneScreen>
  );
}
