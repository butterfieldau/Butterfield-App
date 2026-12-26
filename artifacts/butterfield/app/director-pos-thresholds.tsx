import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Text } from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type PosThresholds } from '@/lib/api';
import { DirectorStandaloneScreen } from '@/components/DirectorStandaloneScreen';
import { Body, Section, FormCard, ToggleField, TextField, Notice, Button, Row, Loading } from '@/components/director/kit';
import * as T from '@/components/director/kit/theme';

export default function DirectorPosThresholdsScreen() {
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['director', 'pos-thresholds'],
    queryFn: () => api.director.posThresholds(),
  });

  const thresholds = data?.data;

  const [refundRequiresPin, setRefundRequiresPin] = useState(false);
  const [discountCents, setDiscountCents] = useState('0');
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!thresholds) return;
    setRefundRequiresPin(thresholds.refundRequiresPin);
    setDiscountCents(String(thresholds.discountPinThresholdCents));
    setDirty(false);
  }, [thresholds]);

  const { mutate: save, isPending } = useMutation({
    mutationFn: (d: Partial<PosThresholds>) => api.director.updatePosThresholds(d),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['director', 'pos-thresholds'] });
      setDirty(false);
      Alert.alert('Saved', 'POS thresholds updated.');
    },
    onError: () => Alert.alert('Error', 'Failed to save. Please try again.'),
  });

  function handleSave() {
    const cents = parseInt(discountCents) || 0;
    save({ refundRequiresPin, discountPinThresholdCents: cents });
  }

  function centsToDollars(cents: string) {
    const n = parseInt(cents) || 0;
    return `$${(n / 100).toFixed(2)}`;
  }

  if (isLoading) {
    return (
      <DirectorStandaloneScreen title="POS Thresholds">
        <Loading />
      </DirectorStandaloneScreen>
    );
  }

  return (
    <DirectorStandaloneScreen title="POS Thresholds" subtitle="Manager PIN gate for sensitive POS actions">
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Body>
          <Notice tone="blue" icon="info" text="These settings control when staff must enter a manager PIN before completing a POS action. Set a threshold to 0 to disable that gate." />
          <Section title="Refunds">
            <FormCard>
              <ToggleField label="Require PIN for all refunds" value={refundRequiresPin}
                onChange={v => { setRefundRequiresPin(v); setDirty(true); }} />
              <Text style={{ color: T.MUTED, fontSize: 12 }}>Staff must enter a manager PIN before processing any POS refund.</Text>
            </FormCard>
          </Section>
          <Section title="Discounts">
            <FormCard>
              <Text style={{ color: T.MUTED, fontSize: 12 }}>Require manager PIN when a manual discount exceeds this amount. Set to 0 to disable.</Text>
              <TextField label="Discount PIN threshold (cents)" value={discountCents}
                onChangeText={v => { setDiscountCents(v.replace(/[^0-9]/g, '')); setDirty(true); }}
                keyboardType="number-pad" placeholder="0" />
              <Text style={{ color: T.MUTED }}>Equals {centsToDollars(discountCents)}</Text>
            </FormCard>
          </Section>
          <Button title={isPending ? 'Saving…' : 'Save Changes'} onPress={handleSave} disabled={!dirty || isPending} icon="save" />
          <Section title="Current settings">
            <FormCard>
              <Row first icon="shield" title="Refund PIN gate" value={refundRequiresPin ? 'Required' : 'Disabled'}
                badge={{ label: refundRequiresPin ? 'Required' : 'Disabled', tone: refundRequiresPin ? 'red' : 'green' }} />
              <Row icon="percent" title="Discount threshold"
                value={parseInt(discountCents) > 0 ? centsToDollars(discountCents) : 'Disabled'} />
            </FormCard>
          </Section>
        </Body>
      </KeyboardAvoidingView>
    </DirectorStandaloneScreen>
  );
}

