import { Feather } from '@expo/vector-icons';
import React, { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { LinkedAccountsInfo } from '@/lib/api';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SPACING,
  BLUE,
} from '../directorColors';
import { AdminStatusBadge } from '../primitives/AdminStatusBadge';

export function ProfileSectionCard({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>{title}</Text>
          {subtitle ? <Text style={styles.cardSubtitle}>{subtitle}</Text> : null}
        </View>
        {action ?? null}
      </View>
      <View style={styles.cardBody}>{children}</View>
    </View>
  );
}

export function ProfileKeyValueRow({
  label,
  value,
  valueColor,
  isLast = false,
}: {
  label: string;
  value: string;
  valueColor?: string;
  isLast?: boolean;
}) {
  return (
    <View style={[styles.kvRow, !isLast && styles.kvBorder]}>
      <Text style={styles.kvLabel}>{label}</Text>
      <Text style={[styles.kvValue, valueColor ? { color: valueColor } : null]} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

export function ProfileMetricStrip({
  metrics,
}: {
  metrics: Array<{ label: string; value: string; accent?: string }>;
}) {
  return (
    <View style={styles.metricStrip}>
      {metrics.map((m, idx) => (
        <View key={`${m.label}-${idx}`} style={styles.metricTile}>
          <Text style={[styles.metricValue, m.accent ? { color: m.accent } : null]} numberOfLines={1}>
            {m.value}
          </Text>
          <Text style={styles.metricLabel} numberOfLines={1}>{m.label}</Text>
        </View>
      ))}
    </View>
  );
}

export function ProfilePrivacyNotice({ text }: { text: string }) {
  return (
    <View style={styles.privacyBanner}>
      <Feather name="lock" size={14} color={ADMIN_COLORS.inkSecondary} />
      <Text style={styles.privacyText}>{text}</Text>
    </View>
  );
}

export function ProfileIdentityBanner({
  linked,
  currentContext,
  onOpenWholesale,
  onOpenStaff,
  onOpenCustomer,
}: {
  linked?: LinkedAccountsInfo | null;
  currentContext: 'customer' | 'wholesale' | 'staff';
  onOpenWholesale?: (accountId: string) => void;
  onOpenStaff?: (userId: string) => void;
  onOpenCustomer?: (userId: string) => void;
}) {
  if (!linked) return null;
  const links: Array<{ label: string; onPress?: () => void }> = [];
  if (currentContext !== 'customer' && linked.hasCustomerProfile) {
    links.push({
      label: 'Customer profile',
      onPress: onOpenCustomer ? () => onOpenCustomer(linked.userId) : undefined,
    });
  }
  if (currentContext !== 'wholesale' && linked.hasWholesaleAccount && linked.wholesaleAccountId) {
    links.push({
      label: linked.wholesaleCompanyName
        ? `Wholesale · ${linked.wholesaleCompanyName}`
        : 'Wholesale account',
      onPress: onOpenWholesale ? () => onOpenWholesale(linked.wholesaleAccountId!) : undefined,
    });
  }
  if (currentContext !== 'staff' && linked.hasStaffProfile) {
    links.push({
      label: linked.staffEmployeeId ? `Staff · ${linked.staffEmployeeId}` : 'Staff profile',
      onPress: onOpenStaff ? () => onOpenStaff(linked.userId) : undefined,
    });
  }

  if (links.length === 0) return null;

  return (
    <View style={styles.identityBanner}>
      <View style={styles.identityHeader}>
        <Feather name="link-2" size={14} color={BLUE} />
        <Text style={styles.identityTitle}>Linked on this user account</Text>
      </View>
      <View style={styles.identityChips}>
        {links.map((item) =>
          item.onPress ? (
            <Pressable key={item.label} onPress={item.onPress} style={styles.identityChipBtn}>
              <Text style={styles.identityChipText}>{item.label}</Text>
              <Feather name="arrow-up-right" size={12} color={BLUE} />
            </Pressable>
          ) : (
            <AdminStatusBadge key={item.label} label={item.label} tone="info" size="sm" />
          ),
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: ADMIN_COLORS.surface,
    borderRadius: ADMIN_RADII.lg,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
    overflow: 'hidden',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ADMIN_SPACING.sm,
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingTop: ADMIN_SPACING.md + 2,
    paddingBottom: ADMIN_SPACING.sm,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: ADMIN_COLORS.navy,
  },
  cardSubtitle: {
    fontSize: 12,
    color: ADMIN_COLORS.inkMuted,
    marginTop: 2,
  },
  cardBody: {
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingBottom: ADMIN_SPACING.md + 2,
  },
  kvRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ADMIN_SPACING.md,
    paddingVertical: 10,
  },
  kvBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: ADMIN_COLORS.borderSubtle,
  },
  kvLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: ADMIN_COLORS.inkMuted,
    flexShrink: 0,
  },
  kvValue: {
    fontSize: 13,
    fontWeight: '600',
    color: ADMIN_COLORS.ink,
    textAlign: 'right',
    flex: 1,
  },
  metricStrip: {
    flexDirection: 'row',
    gap: ADMIN_SPACING.sm,
  },
  metricTile: {
    flex: 1,
    backgroundColor: ADMIN_COLORS.surface,
    borderRadius: ADMIN_RADII.md,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 2,
  },
  metricValue: {
    fontSize: 16,
    fontWeight: '700',
    color: ADMIN_COLORS.navy,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: ADMIN_COLORS.inkMuted,
  },
  privacyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ADMIN_COLORS.surfaceMuted,
    borderRadius: ADMIN_RADII.md,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  privacyText: {
    flex: 1,
    fontSize: 12,
    color: ADMIN_COLORS.inkSecondary,
    lineHeight: 17,
  },
  identityBanner: {
    backgroundColor: ADMIN_COLORS.brandSoft,
    borderRadius: ADMIN_RADII.md,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  identityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  identityTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: ADMIN_COLORS.navy,
  },
  identityChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  identityChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: ADMIN_COLORS.surface,
    borderRadius: ADMIN_RADII.pill,
    borderWidth: 1,
    borderColor: '#93C5FD',
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  identityChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: BLUE,
  },
});
