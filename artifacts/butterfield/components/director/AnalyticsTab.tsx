import * as Haptics from 'expo-haptics';
import React, { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Body, Button, Chips, Stats } from './kit';
import { fmtAUD, toYMD } from './reportHelpers';
import ReportDateRangePicker, {
  type DateRange, type RangePreset, getPresetRange,
} from './ReportDateRangePicker';
import SalesSummarySection    from './SalesSummarySection';
import PaymentsSection        from './PaymentsSection';
import ProductsSection        from './ProductsSection';
import BusyTimesSection       from './BusyTimesSection';
import StaffSection           from './StaffSection';
import RefundsSection         from './RefundsSection';
import CustomerGrowthSection  from './CustomerGrowthSection';

// ── Sub-sections ──────────────────────────────────────────────────────────────
const SUB_SECTIONS = [
  { id: 'sales'      as const, label: 'Sales',       icon: 'trending-up'  as const },
  { id: 'payments'   as const, label: 'Payments',    icon: 'credit-card'  as const },
  { id: 'products'   as const, label: 'Products',    icon: 'shopping-bag' as const },
  { id: 'staff'      as const, label: 'Staff',       icon: 'users'        as const },
  { id: 'customers'  as const, label: 'Customers',   icon: 'user'         as const },
  { id: 'busytimes'  as const, label: 'Busy Times',  icon: 'clock'        as const },
] as const;

type SubSection = typeof SUB_SECTIONS[number]['id'];

// ── Helpers ───────────────────────────────────────────────────────────────────
function getPreviousPeriodRange(from: string, to: string): DateRange {
  const startDate = new Date(from + 'T12:00:00');
  const endDate   = new Date(to   + 'T12:00:00');
  // Both ends are inclusive, so one selected day compares with exactly one day.
  const durationDays = Math.max(1, Math.round(
    (endDate.getTime() - startDate.getTime()) / 86_400_000,
  ) + 1);
  const prevEnd   = new Date(startDate.getTime() - 86_400_000);
  const prevStart = new Date(prevEnd.getTime() - (durationDays - 1) * 86_400_000);
  return { from: toYMD(prevStart), to: toYMD(prevEnd) };
}

function calcDelta(curr: number, prev: number): { pct: string; up: boolean } | null {
  if (!prev) return null;
  const pct = ((curr - prev) / Math.abs(prev)) * 100;
  return { pct: `${Math.abs(pct).toFixed(0)}%`, up: pct >= 0 };
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function AnalyticsTab({ onDownloadPress }: { onDownloadPress: () => void }) {
  const [preset,      setPreset]      = useState<RangePreset>('today');
  const [customRange, setCustomRange] = useState<DateRange>(() => getPresetRange('today'));
  const [section,     setSection]     = useState<SubSection>('sales');

  const range = useMemo<DateRange>(() =>
    preset === 'custom' ? customRange : getPresetRange(preset),
    [preset, customRange],
  );
  const prevRange = useMemo(() => getPreviousPeriodRange(range.from, range.to), [range.from, range.to]);

  const handlePreset = useCallback((p: RangePreset) => {
    setPreset(p);
    if (p !== 'custom') setCustomRange(getPresetRange(p));
  }, []);

  const { data: curr } = useQuery({
    queryKey: ['reports-summary', range.from, range.to],
    queryFn:  () => api.director.reportsSummary(range.from, range.to),
    staleTime: 60_000,
  });
  const { data: prev } = useQuery({
    queryKey: ['reports-summary', prevRange.from, prevRange.to],
    queryFn:  () => api.director.reportsSummary(prevRange.from, prevRange.to),
    staleTime: 60_000,
  });

  const cd = curr?.data;
  const pd = prev?.data;

  const kpis = [
    {
      label:      'REVENUE',
      value: cd ? fmtAUD(cd.totalRevenueCents) : '—',
      delta: cd && pd ? calcDelta(cd.totalRevenueCents, pd.totalRevenueCents) : null,
    },
    {
      label: 'ORDERS',
      value: cd ? String(cd.orderCount) : '—',
      delta: cd && pd ? calcDelta(cd.orderCount, pd.orderCount) : null,
    },
    {
      label: 'AVG ORDER',
      value: cd ? fmtAUD(cd.avgOrderValueCents) : '—',
      delta: cd && pd ? calcDelta(cd.avgOrderValueCents, pd.avgOrderValueCents) : null,
    },
  ] as const;

  return (
    <Body contentStyle={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 40, gap: 14 }}>
      {/* Date range picker */}
      <ReportDateRangePicker
        preset={preset}
        range={range}
        onPreset={handlePreset}
        onCustomChange={setCustomRange}
      />

      {/* KPI strip */}
      <Stats items={kpis.map(kpi => ({
        label: kpi.label,
        value: kpi.value,
        note: kpi.delta ? `${kpi.delta.up ? '↑' : '↓'} ${kpi.delta.pct} vs last` : undefined,
      }))} />

      {/* Section sub-nav */}
      <Chips items={SUB_SECTIONS.map(sec => ({ key: sec.id, label: sec.label }))} value={section}
        onChange={value => { setSection(value); Haptics.selectionAsync(); }} />

      {/* Section content */}
      {section === 'sales' && (
        <>
          <SalesSummarySection from={range.from} to={range.to} />
          <RefundsSection      from={range.from} to={range.to} />
        </>
      )}
      {section === 'payments'  && <PaymentsSection       from={range.from} to={range.to} />}
      {section === 'products'  && <ProductsSection       from={range.from} to={range.to} />}
      {section === 'staff'     && <StaffSection          from={range.from} to={range.to} />}
      {section === 'customers' && <CustomerGrowthSection from={range.from} to={range.to} />}
      {section === 'busytimes' && <BusyTimesSection      from={range.from} to={range.to} />}

      {/* Download button */}
      <Button title="Download Excel Report" icon="download" onPress={onDownloadPress} />
    </Body>
  );
}
