import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import React, { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SPACING,
  type StatusBadgeTone,
} from '../directorColors';
import { AdminStatusBadge } from '../primitives/AdminStatusBadge';
import { initials } from './peopleFormatters';

export interface PeopleDirectoryPill {
  label: string;
  tone?: StatusBadgeTone;
}

export interface PeopleDirectoryRowProps {
  title: string;
  subtitle?: string | null;
  meta?: string | null;
  avatarUri?: string | null;
  avatarBg?: string;
  avatarColor?: string;
  statusLabel?: string | null;
  statusTone?: StatusBadgeTone;
  pills?: PeopleDirectoryPill[];
  rightValue?: string | null;
  rightSubvalue?: string | null;
  isLast?: boolean;
  onPress: () => void;
  footer?: ReactNode;
}

export const PeopleDirectoryRow = React.memo(function PeopleDirectoryRow({
  title,
  subtitle,
  meta,
  avatarUri,
  avatarBg = ADMIN_COLORS.brandSoft,
  avatarColor = ADMIN_COLORS.brandDark,
  statusLabel,
  statusTone = 'neutral',
  pills,
  rightValue,
  rightSubvalue,
  isLast = false,
  onPress,
  footer,
}: PeopleDirectoryRowProps) {
  return (
    <Pressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.row,
        !isLast && styles.rowBorder,
        pressed && styles.rowPressed,
      ]}
    >
      <View style={styles.mainRow}>
        {avatarUri ? (
          <Image source={{ uri: avatarUri }} style={styles.avatarImg} contentFit="cover" />
        ) : (
          <View style={[styles.avatar, { backgroundColor: avatarBg }]}>
            <Text style={[styles.avatarText, { color: avatarColor }]}>{initials(title)}</Text>
          </View>
        )}

        <View style={styles.body}>
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text>
          ) : null}
          {meta ? (
            <Text style={styles.meta} numberOfLines={1}>{meta}</Text>
          ) : null}
          {pills && pills.length > 0 ? (
            <View style={styles.pillRow}>
              {pills.map((p, idx) => (
                <AdminStatusBadge
                  key={`${p.label}-${idx}`}
                  label={p.label}
                  tone={p.tone ?? 'neutral'}
                  size="sm"
                />
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.rightCol}>
          {rightValue ? (
            <Text style={styles.rightValue} numberOfLines={1}>{rightValue}</Text>
          ) : null}
          {rightSubvalue ? (
            <Text style={styles.rightSubvalue} numberOfLines={1}>{rightSubvalue}</Text>
          ) : null}
          {statusLabel ? (
            <AdminStatusBadge label={statusLabel} tone={statusTone} size="sm" />
          ) : null}
        </View>

        <Feather name="chevron-right" size={17} color={ADMIN_COLORS.inkSubtle} />
      </View>

      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingVertical: ADMIN_SPACING.md + 2,
    backgroundColor: ADMIN_COLORS.surface,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: ADMIN_COLORS.border,
  },
  rowPressed: {
    backgroundColor: ADMIN_COLORS.surfaceSubtle,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ADMIN_SPACING.md,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarImg: {
    width: 42,
    height: 42,
    borderRadius: 21,
    flexShrink: 0,
  },
  avatarText: {
    fontSize: 15,
    fontWeight: '700',
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    color: ADMIN_COLORS.ink,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '400',
    color: ADMIN_COLORS.inkMuted,
  },
  meta: {
    fontSize: 12,
    fontWeight: '500',
    color: ADMIN_COLORS.inkSecondary,
    marginTop: 1,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 4,
  },
  rightCol: {
    alignItems: 'flex-end',
    gap: 3,
    flexShrink: 0,
  },
  rightValue: {
    fontSize: 13,
    fontWeight: '700',
    color: ADMIN_COLORS.ink,
  },
  rightSubvalue: {
    fontSize: 11,
    fontWeight: '500',
    color: ADMIN_COLORS.inkMuted,
  },
  footer: {
    marginTop: ADMIN_SPACING.md,
  },
});

export default PeopleDirectoryRow;
