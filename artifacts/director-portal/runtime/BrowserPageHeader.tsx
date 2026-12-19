import React, { type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ADMIN_COLORS, ADMIN_SPACING, ADMIN_TYPOGRAPHY } from '@/components/director/directorColors';

export function BrowserPageHeader({ title, subtitle, left, right }: {
  title: string; subtitle?: string; left?: ReactNode; right?: ReactNode;
}) {
  return (
    <View dataSet={{ portalPageHeader: 'true' }} style={styles.header}>
      {left ?? null}
      <View style={styles.titleBlock}>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: ADMIN_SPACING.md,
    backgroundColor: ADMIN_COLORS.webCanvas,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN_COLORS.webBorder,
  },
  titleBlock: {
    flex: 1,
    minWidth: 140,
  },
  title: {
    ...ADMIN_TYPOGRAPHY.pageTitle,
    fontSize: 26,
    lineHeight: 33,
    letterSpacing: -0.8,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: ADMIN_COLORS.inkMuted,
    marginTop: ADMIN_SPACING.xs,
  },
  right: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: ADMIN_SPACING.sm,
    maxWidth: '100%',
  },
});
