import { Feather } from '@expo/vector-icons';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SPACING,
  BLUE,
  RED,
} from '../directorColors';

export type AdminButtonVariant = 'primary' | 'secondary' | 'subtle' | 'ghost' | 'danger';
export type AdminButtonSize = 'sm' | 'md' | 'lg';

export interface AdminButtonProps {
  label: string;
  onPress: () => void;
  variant?: AdminButtonVariant;
  size?: AdminButtonSize;
  icon?: React.ComponentProps<typeof Feather>['name'];
  iconRight?: React.ComponentProps<typeof Feather>['name'];
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

const SIZE_CONFIG: Record<AdminButtonSize, { height: number; px: number; fontSize: number; iconSize: number }> = {
  sm: { height: 34, px: 12, fontSize: 12, iconSize: 14 },
  md: { height: 42, px: 16, fontSize: 14, iconSize: 15 },
  lg: { height: 48, px: 20, fontSize: 15, iconSize: 17 },
};

export function AdminButton({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  loading = false,
  disabled = false,
  fullWidth = false,
  accessibilityLabel,
  style,
  textStyle,
}: AdminButtonProps) {
  const isDisabled = disabled || loading;
  const dims = SIZE_CONFIG[size];

  const fgColor =
    variant === 'primary'
      ? ADMIN_COLORS.inkOnBrand
      : variant === 'danger'
        ? ADMIN_COLORS.dangerText
        : variant === 'secondary'
          ? BLUE
          : variant === 'subtle'
            ? ADMIN_COLORS.ink
            : BLUE;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: dims.height,
          paddingHorizontal: dims.px,
        },
        variant === 'primary' && styles.primary,
        variant === 'secondary' && styles.secondary,
        variant === 'subtle' && styles.subtle,
        variant === 'ghost' && styles.ghost,
        variant === 'danger' && styles.danger,
        fullWidth && styles.fullWidth,
        isDisabled && styles.disabled,
        pressed && !isDisabled && styles.pressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fgColor} />
      ) : icon ? (
        <Feather name={icon} size={dims.iconSize} color={fgColor} />
      ) : null}

      <Text
        style={[
          styles.label,
          { fontSize: dims.fontSize, color: fgColor },
          textStyle,
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>

      {!loading && iconRight ? (
        <Feather name={iconRight} size={dims.iconSize} color={fgColor} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: ADMIN_SPACING.sm,
    borderRadius: ADMIN_RADII.md,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  fullWidth: {
    width: '100%',
  },
  primary: {
    backgroundColor: BLUE,
    borderColor: BLUE,
  },
  secondary: {
    backgroundColor: ADMIN_COLORS.brandSoft,
    borderColor: ADMIN_COLORS.brandBorder,
  },
  subtle: {
    backgroundColor: ADMIN_COLORS.surface,
    borderColor: ADMIN_COLORS.border,
  },
  ghost: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  },
  danger: {
    backgroundColor: ADMIN_COLORS.dangerBg,
    borderColor: ADMIN_COLORS.dangerBorder,
  },
  label: {
    fontWeight: '600',
  },
  disabled: {
    opacity: 0.55,
  },
  pressed: {
    opacity: 0.82,
  },
});

export default AdminButton;
