import { Feather } from '@expo/vector-icons';
import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SHADOWS,
  ADMIN_SPACING,
  BLUE,
} from '../directorColors';

export interface AdminSegmentOption<T extends string = string> {
  key: T;
  label: string;
  count?: number;
  icon?: React.ComponentProps<typeof Feather>['name'];
}

export interface AdminSegmentedControlProps<T extends string = string> {
  options: readonly AdminSegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  variant?: 'pill' | 'underline';
  scrollable?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function AdminSegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  variant = 'pill',
  scrollable = false,
  style,
}: AdminSegmentedControlProps<T>) {
  const isUnderline = variant === 'underline';

  const items = options.map((opt) => {
    const active = opt.key === value;
    return (
      <Pressable
        key={opt.key}
        onPress={() => onChange(opt.key)}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        style={({ pressed }) => [
          isUnderline ? styles.underlineTab : styles.pillTab,
          !scrollable && styles.flexTab,
          active && (isUnderline ? styles.underlineTabActive : styles.pillTabActive),
          pressed && !active && { opacity: 0.75 },
        ]}
      >
        {opt.icon ? (
          <Feather
            name={opt.icon}
            size={14}
            color={active ? (isUnderline ? BLUE : ADMIN_COLORS.navy) : ADMIN_COLORS.inkMuted}
          />
        ) : null}
        <Text
          style={[
            styles.tabLabel,
            active && (isUnderline ? styles.underlineLabelActive : styles.pillLabelActive),
          ]}
          numberOfLines={1}
        >
          {opt.label}
        </Text>
        {typeof opt.count === 'number' ? (
          <View style={[styles.countPill, active && styles.countPillActive]}>
            <Text style={[styles.countText, active && styles.countTextActive]}>
              {opt.count}
            </Text>
          </View>
        ) : null}
      </Pressable>
    );
  });

  if (scrollable) {
    return (
      <View
        accessibilityRole="tablist"
        style={[isUnderline ? styles.underlineBar : styles.pillBar, style]}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {items}
        </ScrollView>
      </View>
    );
  }

  return (
    <View
      accessibilityRole="tablist"
      style={[isUnderline ? styles.underlineBar : styles.pillBar, styles.row, style]}
    >
      {items}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  scrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ADMIN_SPACING.xs,
  },
  pillBar: {
    backgroundColor: ADMIN_COLORS.surfaceMuted,
    borderRadius: ADMIN_RADII.md,
    padding: 3,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.borderSubtle,
  },
  underlineBar: {
    backgroundColor: ADMIN_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN_COLORS.border,
  },
  flexTab: {
    flex: 1,
  },
  pillTab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: ADMIN_SPACING.md,
    paddingVertical: 8,
    borderRadius: ADMIN_RADII.sm + 1,
  },
  pillTabActive: {
    backgroundColor: ADMIN_COLORS.surface,
    ...ADMIN_SHADOWS.sm,
  },
  underlineTab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: ADMIN_SPACING.md,
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  underlineTabActive: {
    borderBottomColor: BLUE,
  },
  tabLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: ADMIN_COLORS.inkMuted,
  },
  pillLabelActive: {
    color: ADMIN_COLORS.navy,
  },
  underlineLabelActive: {
    color: BLUE,
  },
  countPill: {
    backgroundColor: ADMIN_COLORS.border,
    borderRadius: ADMIN_RADII.pill,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  countPillActive: {
    backgroundColor: ADMIN_COLORS.brandSoft,
  },
  countText: {
    fontSize: 10,
    fontWeight: '700',
    color: ADMIN_COLORS.inkMuted,
  },
  countTextActive: {
    color: ADMIN_COLORS.brandDark,
  },
});

export default AdminSegmentedControl;
