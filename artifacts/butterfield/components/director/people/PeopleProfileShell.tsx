import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { type ReactNode } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SPACING,
  BG,
  BLUE,
  type StatusBadgeTone,
} from '../directorColors';
import {
  AdminSegmentedControl,
  type AdminSegmentOption,
} from '../primitives/AdminSegmentedControl';
import { AdminStatusBadge } from '../primitives/AdminStatusBadge';
import { AdminErrorState, AdminLoadingState } from '../primitives/AdminStateViews';
import { initials } from './peopleFormatters';

export interface PeopleProfileBadge {
  label: string;
  tone?: StatusBadgeTone;
}

export interface PeopleProfileShellProps<TTab extends string = string> {
  visible: boolean;
  onClose: () => void;
  headerTitle: string;
  name: string;
  subtitle?: string | null;
  avatarUri?: string | null;
  avatarBg?: string;
  avatarColor?: string;
  badges?: PeopleProfileBadge[];
  headerRight?: ReactNode;
  tabs: readonly AdminSegmentOption<TTab>[];
  activeTab: TTab;
  onTabChange: (tab: TTab) => void;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  refreshing?: boolean;
  onRefresh?: () => void;
  children: ReactNode;
}

export function PeopleProfileShell<TTab extends string = string>({
  visible,
  onClose,
  headerTitle,
  name,
  subtitle,
  avatarUri,
  avatarBg = ADMIN_COLORS.brandSoft,
  avatarColor = ADMIN_COLORS.brandDark,
  badges,
  headerRight,
  tabs,
  activeTab,
  onTabChange,
  isLoading = false,
  error = null,
  onRetry,
  refreshing = false,
  onRefresh,
  children,
}: PeopleProfileShellProps<TTab>) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        {/* Sticky top navigation bar */}
        <View style={[styles.topBar, { paddingTop: insets.top > 0 ? insets.top + 6 : 16 }]}>
          <Pressable
            onPress={onClose}
            style={styles.iconBtn}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Close profile"
          >
            <Feather name="arrow-left" size={20} color={ADMIN_COLORS.navy} />
          </Pressable>
          <Text style={styles.topBarTitle} numberOfLines={1}>{headerTitle}</Text>
          <View style={styles.headerRight}>{headerRight ?? <View style={{ width: 34 }} />}</View>
        </View>

        {isLoading ? (
          <AdminLoadingState message="Loading profile…" />
        ) : error ? (
          <AdminErrorState message={error} onRetry={onRetry} />
        ) : (
          <View style={{ flex: 1 }}>
            {/* Compact hero summary */}
            <View style={styles.hero}>
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={styles.heroAvatarImg} contentFit="cover" />
              ) : (
                <View style={[styles.heroAvatar, { backgroundColor: avatarBg }]}>
                  <Text style={[styles.heroAvatarText, { color: avatarColor }]}>{initials(name)}</Text>
                </View>
              )}
              <View style={styles.heroInfo}>
                <Text style={styles.heroName} numberOfLines={1}>{name}</Text>
                {subtitle ? (
                  <Text style={styles.heroSubtitle} numberOfLines={2}>{subtitle}</Text>
                ) : null}
                {badges && badges.length > 0 ? (
                  <View style={styles.badgeRow}>
                    {badges.map((b, idx) => (
                      <AdminStatusBadge
                        key={`${b.label}-${idx}`}
                        label={b.label}
                        tone={b.tone ?? 'neutral'}
                        size="sm"
                      />
                    ))}
                  </View>
                ) : null}
              </View>
            </View>

            {/* Consistent contextual profile tabs */}
            <AdminSegmentedControl
              options={tabs}
              value={activeTab}
              onChange={onTabChange}
              variant="underline"
              scrollable={tabs.length > 3}
            />

            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              refreshControl={
                onRefresh ? (
                  <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BLUE} />
                ) : undefined
              }
            >
              {children}
            </ScrollView>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BG,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: ADMIN_SPACING.md,
    paddingBottom: ADMIN_SPACING.md,
    backgroundColor: ADMIN_COLORS.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: ADMIN_COLORS.border,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '700',
    color: ADMIN_COLORS.navy,
    marginHorizontal: ADMIN_SPACING.sm,
  },
  headerRight: {
    minWidth: 34,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ADMIN_SPACING.md,
    paddingHorizontal: ADMIN_SPACING.lg,
    paddingVertical: ADMIN_SPACING.md + 2,
    backgroundColor: ADMIN_COLORS.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: ADMIN_COLORS.borderSubtle,
  },
  heroAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  heroAvatarImg: {
    width: 52,
    height: 52,
    borderRadius: 26,
    flexShrink: 0,
  },
  heroAvatarText: {
    fontSize: 18,
    fontWeight: '700',
  },
  heroInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  heroName: {
    fontSize: 18,
    fontWeight: '700',
    color: ADMIN_COLORS.navy,
  },
  heroSubtitle: {
    fontSize: 13,
    color: ADMIN_COLORS.inkMuted,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 5,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: ADMIN_SPACING.lg,
    gap: ADMIN_SPACING.md,
    paddingBottom: 80,
  },
});

export default PeopleProfileShell;
