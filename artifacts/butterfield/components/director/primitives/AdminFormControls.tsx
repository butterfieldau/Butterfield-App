import { Feather } from '@expo/vector-icons';
import React, { useState, type ReactNode } from 'react';
import {
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SHADOWS,
  ADMIN_SPACING,
  ADMIN_TYPOGRAPHY,
  BLUE,
} from '../directorColors';

// ── Field Label ──────────────────────────────────────────────────────────────
export interface AdminFieldLabelProps {
  label: string;
  required?: boolean;
  helper?: string;
  error?: string;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function AdminFieldLabel({
  label,
  required = false,
  helper,
  error,
  children,
  style,
}: AdminFieldLabelProps) {
  return (
    <View style={[styles.fieldWrap, style]}>
      <Text style={styles.label}>
        {label}
        {required ? <Text style={styles.required}> *</Text> : null}
      </Text>
      {children}
      {error ? (
        <Text accessibilityRole="alert" style={styles.errorText}>
          {error}
        </Text>
      ) : helper ? (
        <Text style={styles.helperText}>{helper}</Text>
      ) : null}
    </View>
  );
}

// ── Text Input ───────────────────────────────────────────────────────────────
export interface AdminTextInputProps extends TextInputProps {
  label?: string;
  required?: boolean;
  helper?: string;
  error?: string;
  leftIcon?: React.ComponentProps<typeof Feather>['name'];
  right?: ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
}

export function AdminTextInput({
  label,
  required,
  helper,
  error,
  leftIcon,
  right,
  containerStyle,
  style,
  multiline,
  editable = true,
  onFocus,
  onBlur,
  ...rest
}: AdminTextInputProps) {
  const [focused, setFocused] = useState(false);

  const inputBox = (
    <View
      style={[
        styles.inputBox,
        multiline && styles.inputBoxMultiline,
        focused && styles.inputBoxFocused,
        Boolean(error) && styles.inputBoxError,
        !editable && styles.inputBoxDisabled,
      ]}
    >
      {leftIcon ? (
        <Feather
          name={leftIcon}
          size={16}
          color={focused ? BLUE : ADMIN_COLORS.inkSubtle}
          style={multiline ? styles.iconMultiline : undefined}
        />
      ) : null}
      <TextInput
        {...rest}
        editable={editable}
        multiline={multiline}
        placeholderTextColor={ADMIN_COLORS.inkSubtle}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          multiline && styles.inputMultiline,
          style,
        ]}
      />
      {right ?? null}
    </View>
  );

  if (label || helper || error) {
    return (
      <AdminFieldLabel
        label={label ?? ''}
        required={required}
        helper={helper}
        error={error}
        style={containerStyle}
      >
        {inputBox}
      </AdminFieldLabel>
    );
  }

  return <View style={containerStyle}>{inputBox}</View>;
}

// ── Switch Row ───────────────────────────────────────────────────────────────
export interface AdminSwitchRowProps {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  bordered?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function AdminSwitchRow({
  label,
  description,
  value,
  onValueChange,
  disabled = false,
  bordered = false,
  style,
}: AdminSwitchRowProps) {
  return (
    <View style={[styles.switchRow, bordered && styles.switchBordered, style]}>
      <View style={styles.switchCopy}>
        <Text style={styles.switchLabel}>{label}</Text>
        {description ? <Text style={styles.switchDesc}>{description}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ false: ADMIN_COLORS.borderStrong, true: BLUE }}
        thumbColor={ADMIN_COLORS.surface}
      />
    </View>
  );
}

// ── Form Section Card ────────────────────────────────────────────────────────
export interface AdminFormSectionProps {
  title?: string;
  description?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function AdminFormSection({
  title,
  description,
  children,
  style,
}: AdminFormSectionProps) {
  return (
    <View style={[styles.sectionWrap, style]}>
      {title ? <Text style={styles.sectionTitle}>{title}</Text> : null}
      {description ? <Text style={styles.sectionDesc}>{description}</Text> : null}
      <View style={styles.sectionCard}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  fieldWrap: {
    gap: 6,
  },
  label: {
    ...ADMIN_TYPOGRAPHY.label,
  },
  required: {
    color: ADMIN_COLORS.danger,
  },
  helperText: {
    ...ADMIN_TYPOGRAPHY.caption,
  },
  errorText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: ADMIN_COLORS.dangerText,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ADMIN_SPACING.sm,
    minHeight: 42,
    paddingHorizontal: ADMIN_SPACING.md,
    borderRadius: ADMIN_RADII.md,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
    backgroundColor: ADMIN_COLORS.surfaceInput,
  },
  inputBoxMultiline: {
    alignItems: 'flex-start',
    paddingVertical: ADMIN_SPACING.sm + 2,
    minHeight: 92,
  },
  inputBoxFocused: {
    borderColor: ADMIN_COLORS.borderFocus,
    backgroundColor: ADMIN_COLORS.surface,
  },
  inputBoxError: {
    borderColor: ADMIN_COLORS.danger,
    backgroundColor: ADMIN_COLORS.dangerBg,
  },
  inputBoxDisabled: {
    opacity: 0.6,
  },
  iconMultiline: {
    marginTop: 2,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: ADMIN_COLORS.ink,
    padding: 0,
    margin: 0,
  },
  inputMultiline: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ADMIN_SPACING.md,
    paddingVertical: ADMIN_SPACING.sm,
  },
  switchBordered: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: ADMIN_COLORS.borderSubtle,
  },
  switchCopy: {
    flex: 1,
    gap: 2,
  },
  switchLabel: {
    ...ADMIN_TYPOGRAPHY.bodyStrong,
  },
  switchDesc: {
    ...ADMIN_TYPOGRAPHY.caption,
  },
  sectionWrap: {
    gap: 6,
  },
  sectionTitle: {
    ...ADMIN_TYPOGRAPHY.overline,
    paddingHorizontal: 2,
  },
  sectionDesc: {
    ...ADMIN_TYPOGRAPHY.caption,
    paddingHorizontal: 2,
    marginBottom: 2,
  },
  sectionCard: {
    backgroundColor: ADMIN_COLORS.surface,
    borderRadius: ADMIN_RADII.lg,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
    padding: ADMIN_SPACING.lg,
    gap: ADMIN_SPACING.md,
    ...ADMIN_SHADOWS.sm,
  },
});

export default AdminTextInput;
