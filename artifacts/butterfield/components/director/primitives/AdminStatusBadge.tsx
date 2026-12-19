import { Feather } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import {
  ADMIN_RADII,
  ADMIN_TYPOGRAPHY,
  STATUS_BADGE_TONES,
  resolveStatusBadge,
  type StatusBadgeDomain,
  type StatusBadgeTone,
} from '../directorColors';

export interface AdminStatusBadgeProps {
  /** Explicit display label; falls back to resolved status label when omitted. */
  label?: string;
  /** Semantic status string resolved automatically via domain palettes. */
  status?: string;
  domain?: StatusBadgeDomain;
  /** Explicit visual tone override. */
  tone?: StatusBadgeTone;
  size?: 'sm' | 'md';
  showDot?: boolean;
  icon?: React.ComponentProps<typeof Feather>['name'];
  style?: StyleProp<ViewStyle>;
}

export function AdminStatusBadge({
  label,
  status,
  domain,
  tone,
  size = 'md',
  showDot = false,
  icon,
  style,
}: AdminStatusBadgeProps) {
  const resolved = status ? resolveStatusBadge(status, domain) : null;
  const palette = tone
    ? STATUS_BADGE_TONES[tone]
    : resolved ?? STATUS_BADGE_TONES.neutral;
  const text = label ?? resolved?.label ?? '';

  return (
    <View
      style={[
        styles.base,
        size === 'sm' ? styles.sm : styles.md,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
        },
        style,
      ]}
    >
      {showDot ? <View style={[styles.dot, { backgroundColor: palette.dot }]} /> : null}
      {icon ? <Feather name={icon} size={size === 'sm' ? 10 : 12} color={palette.text} /> : null}
      <Text
        style={[
          styles.label,
          size === 'sm' && styles.labelSm,
          { color: palette.text },
        ]}
        numberOfLines={1}
      >
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: ADMIN_RADII.pill,
    borderWidth: 1,
    gap: 5,
  },
  sm: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  md: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    ...ADMIN_TYPOGRAPHY.badge,
  },
  labelSm: {
    fontSize: 10,
    lineHeight: 13,
  },
});

export default AdminStatusBadge;
