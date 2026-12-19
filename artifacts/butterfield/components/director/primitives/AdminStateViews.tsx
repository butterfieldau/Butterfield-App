import { Feather } from '@expo/vector-icons';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SPACING,
  ADMIN_TYPOGRAPHY,
  BLUE,
} from '../directorColors';

// ── Loading State ────────────────────────────────────────────────────────────
export interface AdminLoadingStateProps {
  message?: string;
  size?: 'small' | 'large';
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function AdminLoadingState({
  message,
  size = 'small',
  compact = false,
  style,
}: AdminLoadingStateProps) {
  return (
    <View
      accessibilityRole="progressbar"
      style={[compact ? styles.compactCenter : styles.center, style]}
    >
      <ActivityIndicator color={BLUE} size={size} />
      {message ? <Text style={styles.loadingText}>{message}</Text> : null}
    </View>
  );
}

// ── Error State (explicit, never silent) ─────────────────────────────────────
export interface AdminErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  variant?: 'card' | 'banner';
  style?: StyleProp<ViewStyle>;
}

export function AdminErrorState({
  title = 'Unable to load data',
  message,
  onRetry,
  retryLabel = 'Try again',
  variant = 'card',
  style,
}: AdminErrorStateProps) {
  if (variant === 'banner') {
    return (
      <View accessibilityRole="alert" style={[styles.errorBanner, style]}>
        <Feather name="alert-circle" size={16} color={ADMIN_COLORS.dangerText} />
        <View style={styles.errorBannerCopy}>
          <Text style={styles.errorBannerTitle}>{title}</Text>
          <Text style={styles.errorBannerMsg}>{message}</Text>
        </View>
        {onRetry ? (
          <Pressable
            onPress={onRetry}
            accessibilityRole="button"
            style={({ pressed }) => [styles.bannerRetryBtn, pressed && { opacity: 0.7 }]}
          >
            <Text style={styles.bannerRetryText}>{retryLabel}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  return (
    <View accessibilityRole="alert" style={[styles.errorCard, style]}>
      <View style={styles.errorIconWrap}>
        <Feather name="alert-triangle" size={22} color={ADMIN_COLORS.dangerText} />
      </View>
      <Text style={styles.stateTitle}>{title}</Text>
      <Text style={styles.stateDesc}>{message}</Text>
      {onRetry ? (
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          style={({ pressed }) => [styles.actionBtn, pressed && { opacity: 0.8 }]}
        >
          <Feather name="refresh-cw" size={14} color={ADMIN_COLORS.inkOnBrand} />
          <Text style={styles.actionBtnText}>{retryLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// ── Empty State ──────────────────────────────────────────────────────────────
export interface AdminEmptyStateAction {
  label: string;
  onPress: () => void;
}

export interface AdminEmptyStateProps {
  icon: React.ComponentProps<typeof Feather>['name'];
  title: string;
  description?: string;
  action?: AdminEmptyStateAction;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function AdminEmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
  style,
}: AdminEmptyStateProps) {
  return (
    <View style={[compact ? styles.compactCenter : styles.emptyContainer, style]}>
      <Feather
        name={icon}
        size={compact ? 28 : 40}
        color={ADMIN_COLORS.borderStrong}
      />
      <Text style={compact ? styles.compactEmptyTitle : styles.stateTitle}>
        {title}
      </Text>
      {description ? <Text style={styles.stateDesc}>{description}</Text> : null}
      {action ? (
        <Pressable
          onPress={action.onPress}
          accessibilityRole="button"
          style={({ pressed }) => [styles.actionBtn, pressed && { opacity: 0.8 }]}
        >
          <Text style={styles.actionBtnText}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: ADMIN_SPACING.xxxl,
    paddingHorizontal: ADMIN_SPACING.xl,
    gap: ADMIN_SPACING.sm,
  },
  compactCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: ADMIN_SPACING.xxl,
    paddingHorizontal: ADMIN_SPACING.lg,
    gap: ADMIN_SPACING.sm,
  },
  loadingText: {
    ...ADMIN_TYPOGRAPHY.caption,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: ADMIN_SPACING.xxxl,
    gap: ADMIN_SPACING.sm,
  },
  compactEmptyTitle: {
    fontSize: 14,
    color: ADMIN_COLORS.inkSubtle,
    textAlign: 'center',
  },
  stateTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: ADMIN_COLORS.ink,
    textAlign: 'center',
    marginTop: ADMIN_SPACING.xs,
  },
  stateDesc: {
    fontSize: 13,
    lineHeight: 19,
    color: ADMIN_COLORS.inkSubtle,
    textAlign: 'center',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: ADMIN_SPACING.sm,
    paddingHorizontal: ADMIN_SPACING.xl,
    paddingVertical: 10,
    borderRadius: ADMIN_RADII.pill,
    backgroundColor: BLUE,
  },
  actionBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: ADMIN_COLORS.inkOnBrand,
  },
  errorCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: ADMIN_SPACING.xxl,
    borderRadius: ADMIN_RADII.lg,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.dangerBorder,
    backgroundColor: ADMIN_COLORS.dangerBg,
    gap: ADMIN_SPACING.sm,
  },
  errorIconWrap: {
    width: 44,
    height: 44,
    borderRadius: ADMIN_RADII.pill,
    backgroundColor: ADMIN_COLORS.surface,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.dangerBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ADMIN_SPACING.md,
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingVertical: ADMIN_SPACING.md,
    borderRadius: ADMIN_RADII.md,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.dangerBorder,
    backgroundColor: ADMIN_COLORS.dangerBg,
  },
  errorBannerCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  errorBannerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: ADMIN_COLORS.dangerText,
  },
  errorBannerMsg: {
    fontSize: 12,
    color: ADMIN_COLORS.inkSecondary,
  },
  bannerRetryBtn: {
    paddingHorizontal: ADMIN_SPACING.md,
    paddingVertical: 6,
    borderRadius: ADMIN_RADII.sm,
    backgroundColor: ADMIN_COLORS.surface,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.dangerBorder,
  },
  bannerRetryText: {
    fontSize: 12,
    fontWeight: '600',
    color: ADMIN_COLORS.dangerText,
  },
});

export default AdminEmptyState;
