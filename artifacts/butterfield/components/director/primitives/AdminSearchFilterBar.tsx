import { Feather } from '@expo/vector-icons';
import React, { type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SPACING,
  BLUE,
} from '../directorColors';

export interface AdminFilterChip<T extends string = string> {
  key: T;
  label: string;
  count?: number;
}

export interface AdminSearchFilterBarProps<T extends string = string> {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  onClear?: () => void;
  autoFocus?: boolean;
  filters?: readonly AdminFilterChip<T>[];
  selectedFilter?: T;
  onSelectFilter?: (key: T) => void;
  right?: ReactNode;
  bordered?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function AdminSearchFilterBar<T extends string = string>({
  value,
  onChangeText,
  placeholder = 'Search…',
  onClear,
  autoFocus = false,
  filters,
  selectedFilter,
  onSelectFilter,
  right,
  bordered = true,
  style,
}: AdminSearchFilterBarProps<T>) {
  return (
    <View style={[styles.container, bordered && styles.bordered, style]}>
      <View style={styles.searchRow}>
        <View style={styles.inputWrap}>
          <Feather name="search" size={16} color={ADMIN_COLORS.inkSubtle} />
          <TextInput
            value={value}
            onChangeText={onChangeText}
            placeholder={placeholder}
            placeholderTextColor={ADMIN_COLORS.inkSubtle}
            style={styles.input}
            autoFocus={autoFocus}
            returnKeyType="search"
            clearButtonMode="never"
          />
          {value.length > 0 ? (
            <Pressable
              onPress={() => {
                onChangeText('');
                onClear?.();
              }}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              hitSlop={8}
              style={styles.clearBtn}
            >
              <Feather name="x-circle" size={16} color={ADMIN_COLORS.inkSubtle} />
            </Pressable>
          ) : null}
        </View>
        {right ?? null}
      </View>

      {filters && filters.length > 0 && onSelectFilter ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {filters.map((chip) => {
            const active = chip.key === selectedFilter;
            return (
              <Pressable
                key={chip.key}
                onPress={() => onSelectFilter(chip.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  styles.chip,
                  active && styles.chipActive,
                  pressed && !active && { opacity: 0.78 },
                ]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {chip.label}
                </Text>
                {typeof chip.count === 'number' ? (
                  <Text style={[styles.chipCount, active && styles.chipCountActive]}>
                    {chip.count}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingVertical: ADMIN_SPACING.sm,
    backgroundColor: ADMIN_COLORS.surface,
    gap: ADMIN_SPACING.sm,
  },
  bordered: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: ADMIN_COLORS.border,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ADMIN_SPACING.sm,
  },
  inputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ADMIN_COLORS.surfaceMuted,
    borderRadius: ADMIN_RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.borderSubtle,
  },
  input: {
    flex: 1,
    fontSize: 14,
    fontWeight: '400',
    color: ADMIN_COLORS.ink,
    padding: 0,
    margin: 0,
  },
  clearBtn: {
    padding: 2,
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ADMIN_SPACING.sm,
    paddingVertical: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: ADMIN_RADII.pill,
    backgroundColor: ADMIN_COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
  },
  chipActive: {
    backgroundColor: BLUE,
    borderColor: BLUE,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: ADMIN_COLORS.inkSecondary,
  },
  chipTextActive: {
    color: ADMIN_COLORS.inkOnBrand,
  },
  chipCount: {
    fontSize: 11,
    fontWeight: '700',
    color: ADMIN_COLORS.inkMuted,
  },
  chipCountActive: {
    color: 'rgba(255,255,255,0.85)',
  },
});

export default AdminSearchFilterBar;
