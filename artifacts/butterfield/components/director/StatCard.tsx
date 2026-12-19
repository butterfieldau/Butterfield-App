import { Feather } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import DeltaBadge from './DeltaBadge';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SHADOWS,
  ADMIN_SPACING,
  BLUE,
  RED,
  TEXT,
} from './directorColors';

export interface StatCardProps {
  label: string;
  value: string;
  /** Short secondary caption (report convention). */
  sub?: string;
  /** Alias for `sub` (card convention). */
  subtitle?: string;
  color?: string;
  icon?: string;
  /** Optional percentage delta rendered via DeltaBadge. */
  deltaPct?: number | null;
  /** Show an attention dot indicator. */
  alert?: boolean;
  /** `inline` matches report summary rows; `card` renders a bordered surface card. */
  variant?: 'inline' | 'card';
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function StatCard({
  label,
  value,
  sub,
  subtitle,
  color,
  icon,
  deltaPct,
  alert = false,
  variant = 'inline',
  onPress,
  style,
}: StatCardProps) {
  const caption = sub ?? subtitle;
  const isCard = variant === 'card';
  const accent = color ?? BLUE;

  const content = (
    <>
      {alert ? <View style={styles.alertDot} /> : null}
      {icon ? (
        <Feather
          name={icon as any}
          size={16}
          color={accent}
          style={isCard ? styles.cardIcon : styles.inlineIcon}
        />
      ) : null}
      <Text
        style={[
          isCard ? styles.cardValue : styles.inlineValue,
          { color: color ?? TEXT },
        ]}
        numberOfLines={1}
      >
        {value}
      </Text>
      <Text style={isCard ? styles.cardLabel : styles.inlineLabel} numberOfLines={2}>
        {label}
      </Text>
      {caption ? (
        <Text style={isCard ? styles.cardSub : styles.inlineSub} numberOfLines={1}>
          {caption}
        </Text>
      ) : null}
      {deltaPct != null ? (
        <View style={styles.deltaWrap}>
          <DeltaBadge pct={deltaPct} />
        </View>
      ) : null}
    </>
  );

  const containerStyle = [
    isCard ? styles.card : styles.inline,
    style,
  ];

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        style={({ pressed }) => [...containerStyle, pressed && styles.pressed]}
      >
        {content}
      </Pressable>
    );
  }

  return <View style={containerStyle}>{content}</View>;
}

const styles = StyleSheet.create({
  inline: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: ADMIN_SPACING.sm,
    position: 'relative',
  },
  inlineIcon: {
    marginBottom: 6,
  },
  inlineValue: {
    fontSize: 18,
    fontWeight: '700',
    color: TEXT,
  },
  inlineLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: ADMIN_COLORS.inkSubtle,
    marginTop: 2,
    textAlign: 'center',
  },
  inlineSub: {
    fontSize: 10,
    color: ADMIN_COLORS.inkSubtle,
    textAlign: 'center',
    marginTop: 1,
  },
  card: {
    flex: 1,
    backgroundColor: ADMIN_COLORS.surface,
    borderRadius: ADMIN_RADII.lg,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
    padding: ADMIN_SPACING.lg,
    gap: ADMIN_SPACING.xs,
    position: 'relative',
    ...ADMIN_SHADOWS.sm,
  },
  cardIcon: {
    marginBottom: ADMIN_SPACING.xs,
  },
  cardValue: {
    fontSize: 26,
    fontWeight: '700',
    color: TEXT,
    letterSpacing: -0.4,
  },
  cardLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: ADMIN_COLORS.inkMuted,
  },
  cardSub: {
    fontSize: 11,
    color: ADMIN_COLORS.inkSubtle,
  },
  deltaWrap: {
    marginTop: ADMIN_SPACING.xxs,
  },
  alertDot: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: RED,
  },
  pressed: {
    opacity: 0.85,
  },
});

export default StatCard;
