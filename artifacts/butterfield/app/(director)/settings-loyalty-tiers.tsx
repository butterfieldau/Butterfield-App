import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Text } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { DirectorStandaloneScreen } from '@/components/DirectorStandaloneScreen';
import { MarketingTabs } from '@/components/director/MarketingTabs';
import { api, type LoyaltyTierKey, type LoyaltyTierSetting, type LoyaltyTierSettings } from '@/lib/api';
import { Body, Button, FormCard, Loading, Notice, TextField, NAVY } from '@/components/director/kit';

const TIER_ORDER: LoyaltyTierKey[] = ['blue', 'silver', 'gold', 'black'];

type EditableTierState = LoyaltyTierSetting & {
  spendThresholdDollars: string;
  benefitsText: string;
};

function toEditableState(settings: LoyaltyTierSettings): Record<LoyaltyTierKey, EditableTierState> {
  return {
    blue: {
      ...settings.blue,
      spendThresholdDollars: String(Math.round(settings.blue.spendThresholdCents / 100)),
      benefitsText: settings.blue.benefits.join('\n'),
    },
    silver: {
      ...settings.silver,
      spendThresholdDollars: String(Math.round(settings.silver.spendThresholdCents / 100)),
      benefitsText: settings.silver.benefits.join('\n'),
    },
    gold: {
      ...settings.gold,
      spendThresholdDollars: String(Math.round(settings.gold.spendThresholdCents / 100)),
      benefitsText: settings.gold.benefits.join('\n'),
    },
    black: {
      ...settings.black,
      spendThresholdDollars: String(Math.round(settings.black.spendThresholdCents / 100)),
      benefitsText: settings.black.benefits.join('\n'),
    },
  };
}

function parseDollarInput(value: string) {
  const amount = Number(value.replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(amount) || amount < 0) return null;
  return Math.round(amount * 100);
}

function buildPayload(state: Record<LoyaltyTierKey, EditableTierState>): LoyaltyTierSettings | null {
  const payload = {} as LoyaltyTierSettings;

  for (const key of TIER_ORDER) {
    const tier = state[key];
    const threshold = parseDollarInput(tier.spendThresholdDollars);
    if (threshold === null) return null;
    payload[key] = {
      key,
      label: tier.label.trim() || tier.key[0].toUpperCase() + tier.key.slice(1),
      spendThresholdCents: threshold,
      gradient: [tier.gradient[0].trim() || '#00ADEE', tier.gradient[1].trim() || '#0088BD'],
      accent: tier.accent.trim() || '#00ADEE',
      progressColor: tier.progressColor.trim() || '#7FD3FF',
      benefits: tier.benefitsText
        .split('\n')
        .map((item) => item.trim())
        .filter(Boolean),
      rewardSettings: tier.rewardSettings.trim(),
    };
  }

  if (
    payload.silver.spendThresholdCents < payload.blue.spendThresholdCents ||
    payload.gold.spendThresholdCents < payload.silver.spendThresholdCents ||
    payload.black.spendThresholdCents < payload.gold.spendThresholdCents
  ) {
    return null;
  }

  return payload;
}

function formatCurrency(cents: number) {
  return `$${(cents / 100).toLocaleString('en-AU')}`;
}

function TierEditor({
  tier,
  onChange,
}: {
  tier: EditableTierState;
  onChange: (patch: Partial<EditableTierState>) => void;
}) {
  return (
    <FormCard title={tier.label}>
      <Text style={{ fontSize: 13, lineHeight: 19, color: NAVY }}>
            {tier.key === 'blue'
              ? 'Base member tier. The spend figure here is the visible Blue milestone.'
              : `Customers auto-upgrade to ${tier.label} when lifetime spend reaches ${formatCurrency(tier.spendThresholdCents)}.`}
      </Text>
      <TextField label="Tier name" value={tier.label} onChangeText={(label) => onChange({ label })} placeholder="Tier name" />
      <TextField label="Spend threshold (AUD)" value={tier.spendThresholdDollars}
        onChangeText={(spendThresholdDollars) => onChange({ spendThresholdDollars })} keyboardType="decimal-pad" placeholder="0" />
      <TextField label="Gradient start" value={tier.gradient[0]}
        onChangeText={(value) => onChange({ gradient: [value, tier.gradient[1]] as [string, string] })}
        autoCapitalize="characters" placeholder="Gradient start colour" />
      <TextField label="Gradient end" value={tier.gradient[1]}
        onChangeText={(value) => onChange({ gradient: [tier.gradient[0], value] as [string, string] })}
        autoCapitalize="characters" placeholder="Gradient end colour" />
      <TextField label="Accent colour" value={tier.accent} onChangeText={(accent) => onChange({ accent })}
        autoCapitalize="characters" placeholder="Accent colour" />
      <TextField label="Progress colour" value={tier.progressColor} onChangeText={(progressColor) => onChange({ progressColor })}
        autoCapitalize="characters" placeholder="Progress colour" />
      <TextField label="Tier benefits (one per line)" value={tier.benefitsText}
        onChangeText={(benefitsText) => onChange({ benefitsText })} multiline placeholder="One benefit per line" />
      <TextField label="Tier reward settings" value={tier.rewardSettings}
        onChangeText={(rewardSettings) => onChange({ rewardSettings })} multiline placeholder="Describe the reward setup for this tier" />
    </FormCard>
  );
}

export default function DirectorLoyaltyTiersPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['director-loyalty-tier-settings'],
    queryFn: () => api.director.loyaltyTierSettings(),
  });

  const [draft, setDraft] = useState<Record<LoyaltyTierKey, EditableTierState> | null>(null);

  useEffect(() => {
    if (data?.data) setDraft(toEditableState(data.data));
  }, [data]);

  const mutation = useMutation({
    mutationFn: (settings: LoyaltyTierSettings) => api.director.updateLoyaltyTierSettings(settings),
    onSuccess: (res) => {
      qc.setQueryData(['director-loyalty-tier-settings'], res);
      qc.invalidateQueries({ queryKey: ['loyalty-profile'] });
      Alert.alert('Saved', 'Loyalty tier settings have been updated.');
    },
    onError: (error: any) => {
      Alert.alert('Could not save', error?.message ?? 'Please try again.');
    },
  });

  const canSave = useMemo(() => {
    if (!draft) return false;
    return buildPayload(draft) !== null;
  }, [draft]);

  const handleSave = () => {
    if (!draft) return;
    const payload = buildPayload(draft);
    if (!payload) {
      Alert.alert(
        'Check tier thresholds',
        'Please keep the tier thresholds in order so Blue is lowest, then Silver, Gold, and Black.',
      );
      return;
    }
    mutation.mutate(payload);
  };

  return (
    <DirectorStandaloneScreen
      title="Rewards"
      subtitle="Customer loyalty"
      headerBottom={<MarketingTabs area="rewards" active="settings-loyalty-tiers" />}
    >
      <Body>
        <FormCard title="Tier setup only">
          <Text style={{ fontSize: 13, lineHeight: 19, color: NAVY }}>
            Use this screen to manage Blue, Silver, Gold and Black tier names, spend thresholds, colours,
            benefits and reward notes. Reward items and vouchers stay in Reward Catalogue.
          </Text>
        </FormCard>

        <Notice tone="blue" icon="trending-up" text={
          'Customer upgrade logic: customers move up automatically based on lifetime spend. Blue stays the base member tier, then Silver, Gold and Black unlock in that order as thresholds are reached.'
        } />

        {isLoading || !draft ? (
          <Loading />
        ) : (
          TIER_ORDER.map((key) => (
            <TierEditor
              key={key}
              tier={draft[key]}
              onChange={(patch) => setDraft((current) => current ? ({ ...current, [key]: { ...current[key], ...patch } }) : current)}
            />
          ))
        )}

        <Button title={mutation.isPending ? 'Saving…' : 'Save Loyalty Tiers'} icon="save"
          onPress={handleSave} disabled={!canSave || mutation.isPending} loading={mutation.isPending} />
      </Body>
    </DirectorStandaloneScreen>
  );
}

