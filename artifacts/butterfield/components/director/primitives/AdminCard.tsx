import React, { type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SHADOWS,
  ADMIN_SPACING,
} from '../directorColors';

export type AdminCardVariant = 'default' | 'subtle' | 'outlined';

export interface AdminCardProps {
  children: ReactNode;
  variant?: AdminCardVariant;
  padded?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  header?: ReactNode;
  footer?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function AdminCard({
  children,
  variant = 'default',
  padded = true,
  onPress,
  accessibilityLabel,
  header,
  footer,
  style,
}: AdminCardProps) {
  const cardStyles = [
    styles.base,
    variant === 'default' && styles.variantDefault,
    variant === 'subtle' && styles.variantSubtle,
    variant === 'outlined' && styles.variantOutlined,
    padded && !header && !footer && styles.padded,
    style,
  ];

  const content = (
    <>
      {header ? <View style={styles.header}>{header}</View> : null}
      {header || footer ? (
        <View style={padded ? styles.bodyPadded : undefined}>{children}</View>
      ) : (
        children
      )}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [...cardStyles, pressed && styles.pressed]}
      >
        {content}
      </Pressable>
    );
  }

  return <View style={cardStyles}>{content}</View>;
}

const styles = StyleSheet.create({
  base: {
    borderRadius: ADMIN_RADII.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  variantDefault: {
    backgroundColor: ADMIN_COLORS.surface,
    borderColor: ADMIN_COLORS.border,
    ...ADMIN_SHADOWS.sm,
  },
  variantSubtle: {
    backgroundColor: ADMIN_COLORS.surfaceSubtle,
    borderColor: ADMIN_COLORS.border,
  },
  variantOutlined: {
    backgroundColor: ADMIN_COLORS.surface,
    borderColor: ADMIN_COLORS.borderStrong,
  },
  padded: {
    padding: ADMIN_SPACING.lg,
  },
  bodyPadded: {
    padding: ADMIN_SPACING.lg,
  },
  header: {
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingVertical: ADMIN_SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN_COLORS.borderSubtle,
  },
  footer: {
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingVertical: ADMIN_SPACING.md,
    borderTopWidth: 1,
    borderTopColor: ADMIN_COLORS.borderSubtle,
    backgroundColor: ADMIN_COLORS.surfaceSubtle,
  },
  pressed: {
    opacity: 0.85,
  },
});

export default AdminCard;
