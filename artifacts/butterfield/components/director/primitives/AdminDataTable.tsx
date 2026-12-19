import { Feather } from '@expo/vector-icons';
import React, { type ReactNode } from 'react';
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
  ADMIN_TYPOGRAPHY,
} from '../directorColors';

// ── Responsive Data Table ────────────────────────────────────────────────────
export interface AdminTableColumn<T> {
  key: string;
  label: string;
  flex?: number;
  width?: number;
  align?: 'left' | 'center' | 'right';
  render: (row: T, index: number) => ReactNode;
}

export interface AdminDataTableProps<T> {
  columns: readonly AdminTableColumn<T>[];
  rows: readonly T[];
  keyExtractor: (row: T, index: number) => string;
  onRowPress?: (row: T, index: number) => void;
  minTableWidth?: number;
  emptyView?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function AdminDataTable<T>({
  columns,
  rows,
  keyExtractor,
  onRowPress,
  minTableWidth,
  emptyView,
  style,
}: AdminDataTableProps<T>) {
  const tableBody = (
    <View style={[styles.tableInner, minTableWidth ? { minWidth: minTableWidth } : undefined]}>
      <View style={styles.headerRow}>
        {columns.map((col) => (
          <View
            key={col.key}
            style={[
              styles.cell,
              col.width ? { width: col.width, flexGrow: 0, flexShrink: 0 } : { flex: col.flex ?? 1 },
              col.align === 'right' && styles.alignRight,
              col.align === 'center' && styles.alignCenter,
            ]}
          >
            <Text style={styles.headerText} numberOfLines={1}>
              {col.label}
            </Text>
          </View>
        ))}
      </View>

      {rows.length === 0 ? (
        emptyView ?? (
          <View style={styles.emptyFallback}>
            <Text style={styles.emptyFallbackText}>No records to display</Text>
          </View>
        )
      ) : (
        rows.map((row, idx) => {
          const cells = columns.map((col) => (
            <View
              key={col.key}
              style={[
                styles.cell,
                col.width ? { width: col.width, flexGrow: 0, flexShrink: 0 } : { flex: col.flex ?? 1 },
                col.align === 'right' && styles.alignRight,
                col.align === 'center' && styles.alignCenter,
              ]}
            >
              {col.render(row, idx)}
            </View>
          ));

          const rowKey = keyExtractor(row, idx);
          if (onRowPress) {
            return (
              <Pressable
                key={rowKey}
                onPress={() => onRowPress(row, idx)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.dataRow,
                  idx > 0 && styles.rowBorder,
                  pressed && styles.rowPressed,
                ]}
              >
                {cells}
              </Pressable>
            );
          }

          return (
            <View key={rowKey} style={[styles.dataRow, idx > 0 && styles.rowBorder]}>
              {cells}
            </View>
          );
        })
      )}
    </View>
  );

  return (
    <View style={[styles.tableCard, style]}>
      {minTableWidth ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {tableBody}
        </ScrollView>
      ) : (
        tableBody
      )}
    </View>
  );
}

// ── Structured List Row ──────────────────────────────────────────────────────
export interface AdminListRowProps {
  title: string;
  subtitle?: string;
  meta?: string;
  left?: ReactNode;
  right?: ReactNode;
  badge?: ReactNode;
  showChevron?: boolean;
  bordered?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function AdminListRow({
  title,
  subtitle,
  meta,
  left,
  right,
  badge,
  showChevron = false,
  bordered = false,
  onPress,
  accessibilityLabel,
  style,
}: AdminListRowProps) {
  const inner = (
    <>
      {left ? <View style={styles.listLeft}>{left}</View> : null}
      <View style={styles.listCopy}>
        <View style={styles.listTitleRow}>
          <Text style={styles.listTitle} numberOfLines={1}>
            {title}
          </Text>
          {badge ?? null}
        </View>
        {subtitle ? (
          <Text style={styles.listSubtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
        {meta ? (
          <Text style={styles.listMeta} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
      {right ? <View style={styles.listRight}>{right}</View> : null}
      {showChevron ? (
        <Feather name="chevron-right" size={16} color={ADMIN_COLORS.inkFaint} />
      ) : null}
    </>
  );

  const rowStyles = [styles.listRow, bordered && styles.rowBorder, style];

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        style={({ pressed }) => [...rowStyles, pressed && styles.rowPressed]}
      >
        {inner}
      </Pressable>
    );
  }

  return <View style={rowStyles}>{inner}</View>;
}

const styles = StyleSheet.create({
  tableCard: {
    backgroundColor: ADMIN_COLORS.surface,
    borderRadius: ADMIN_RADII.lg,
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
    overflow: 'hidden',
    ...ADMIN_SHADOWS.sm,
  },
  tableInner: {
    width: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ADMIN_COLORS.surfaceSubtle,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN_COLORS.border,
    paddingHorizontal: ADMIN_SPACING.md,
    paddingVertical: 10,
    gap: ADMIN_SPACING.sm,
  },
  headerText: {
    ...ADMIN_TYPOGRAPHY.overline,
    fontSize: 10,
  },
  dataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: ADMIN_SPACING.md,
    paddingVertical: ADMIN_SPACING.md,
    gap: ADMIN_SPACING.sm,
  },
  rowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: ADMIN_COLORS.borderSubtle,
  },
  rowPressed: {
    backgroundColor: ADMIN_COLORS.surfaceSubtle,
  },
  cell: {
    minWidth: 0,
    justifyContent: 'center',
  },
  alignRight: {
    alignItems: 'flex-end',
  },
  alignCenter: {
    alignItems: 'center',
  },
  emptyFallback: {
    paddingVertical: ADMIN_SPACING.xxl,
    alignItems: 'center',
  },
  emptyFallbackText: {
    ...ADMIN_TYPOGRAPHY.caption,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ADMIN_SPACING.md,
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingVertical: ADMIN_SPACING.md,
  },
  listLeft: {
    flexShrink: 0,
  },
  listCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  listTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ADMIN_SPACING.sm,
  },
  listTitle: {
    ...ADMIN_TYPOGRAPHY.bodyStrong,
    flexShrink: 1,
  },
  listSubtitle: {
    ...ADMIN_TYPOGRAPHY.caption,
  },
  listMeta: {
    fontSize: 11,
    color: ADMIN_COLORS.inkFaint,
  },
  listRight: {
    flexShrink: 0,
    alignItems: 'flex-end',
  },
});

export default AdminDataTable;
