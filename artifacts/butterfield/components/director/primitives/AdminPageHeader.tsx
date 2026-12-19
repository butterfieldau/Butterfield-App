import { Feather } from '@expo/vector-icons';
import React, { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SPACING,
  ADMIN_TYPOGRAPHY,
} from '../directorColors';

export interface AdminPageHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  left?: ReactNode;
  right?: ReactNode;
  bottom?: ReactNode;
  bordered?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function AdminPageHeader({
  title,
  subtitle,
  onBack,
  left,
  right,
  bottom,
  bordered = true,
  style,
}: AdminPageHeaderProps) {
  return (
    <View style={[styles.wrapper, bordered && styles.bordered, style]}>
      <View style={styles.row}>
        {left ?? (onBack ? (
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={({ pressed }) => [styles.backBtn, pressed && styles.backBtnPressed]}
          >
            <Feather name="arrow-left" size={18} color={ADMIN_COLORS.navy} />
          </Pressable>
        ) : null)}

        <View style={styles.titleBlock}>
          <Text accessibilityRole="header" style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>

        {right ? <View style={styles.right}>{right}</View> : null}
      </View>

      {bottom ? <View style={styles.bottom}>{bottom}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: ADMIN_COLORS.surface,
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingVertical: ADMIN_SPACING.md,
  },
  bordered: {
    borderBottomWidth: 1,
    borderBottomColor: ADMIN_COLORS.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: ADMIN_SPACING.md,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: ADMIN_RADII.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ADMIN_COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
  },
  backBtnPressed: {
    opacity: 0.72,
  },
  titleBlock: {
    flex: 1,
    minWidth: 140,
  },
  title: {
    ...ADMIN_TYPOGRAPHY.pageTitle,
  },
  subtitle: {
    ...ADMIN_TYPOGRAPHY.caption,
    marginTop: ADMIN_SPACING.xxs,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: ADMIN_SPACING.sm,
  },
  bottom: {
    marginTop: ADMIN_SPACING.md,
  },
});

export default AdminPageHeader;
