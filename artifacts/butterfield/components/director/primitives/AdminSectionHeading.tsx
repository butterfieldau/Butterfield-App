import { Feather } from '@expo/vector-icons';
import React, { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SPACING,
  ADMIN_TYPOGRAPHY,
  BLUE,
} from '../directorColors';

export interface AdminSectionHeadingProps {
  title: string;
  subtitle?: string;
  icon?: React.ComponentProps<typeof Feather>['name'];
  count?: number;
  variant?: 'default' | 'overline';
  actionLabel?: string;
  onAction?: () => void;
  right?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function AdminSectionHeading({
  title,
  subtitle,
  icon,
  count,
  variant = 'default',
  actionLabel,
  onAction,
  right,
  style,
}: AdminSectionHeadingProps) {
  const isOverline = variant === 'overline';

  return (
    <View style={[styles.container, style]}>
      <View style={styles.left}>
        <View style={styles.titleRow}>
          {icon ? (
            <Feather
              name={icon}
              size={isOverline ? 13 : 15}
              color={isOverline ? ADMIN_COLORS.inkMuted : ADMIN_COLORS.navy}
            />
          ) : null}
          <Text
            accessibilityRole="header"
            style={isOverline ? styles.overlineTitle : styles.defaultTitle}
            numberOfLines={1}
          >
            {title}
          </Text>
          {typeof count === 'number' ? (
            <View style={styles.countBadge}>
              <Text style={styles.countText}>{count}</Text>
            </View>
          ) : null}
        </View>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>

      {right ?? (actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          style={({ pressed }) => [styles.actionBtn, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.actionText}>{actionLabel}</Text>
          <Feather name="chevron-right" size={14} color={BLUE} />
        </Pressable>
      ) : null)}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ADMIN_SPACING.md,
    marginBottom: ADMIN_SPACING.sm,
  },
  left: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ADMIN_SPACING.sm,
  },
  defaultTitle: {
    ...ADMIN_TYPOGRAPHY.sectionTitle,
    flexShrink: 1,
  },
  overlineTitle: {
    ...ADMIN_TYPOGRAPHY.overline,
    flexShrink: 1,
  },
  subtitle: {
    ...ADMIN_TYPOGRAPHY.caption,
    marginTop: ADMIN_SPACING.xxs,
  },
  countBadge: {
    backgroundColor: ADMIN_COLORS.brandSoft,
    borderRadius: ADMIN_RADII.pill,
    paddingHorizontal: ADMIN_SPACING.sm,
    paddingVertical: 2,
  },
  countText: {
    ...ADMIN_TYPOGRAPHY.badge,
    color: ADMIN_COLORS.brandDark,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ADMIN_SPACING.xxs,
    paddingVertical: ADMIN_SPACING.xs,
  },
  actionText: {
    fontSize: 13,
    fontWeight: '600',
    color: BLUE,
  },
});

export default AdminSectionHeading;
