import { Feather } from '@expo/vector-icons';
import React, { type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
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

export interface AdminModalSheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  variant?: 'sheet' | 'dialog';
  scrollable?: boolean;
  maxWidth?: number;
  footer?: ReactNode;
  children: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
}

export function AdminModalSheet({
  visible,
  onClose,
  title,
  subtitle,
  variant = Platform.OS === 'web' ? 'dialog' : 'sheet',
  scrollable = true,
  maxWidth = 560,
  footer,
  children,
  contentStyle,
}: AdminModalSheetProps) {
  const isSheet = variant === 'sheet';

  return (
    <Modal
      visible={visible}
      transparent
      animationType={isSheet ? 'slide' : 'fade'}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.backdrop, isSheet ? styles.backdropSheet : styles.backdropDialog]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Dismiss modal"
        />

        <View
          style={[
            styles.surface,
            isSheet ? styles.sheetSurface : [styles.dialogSurface, { maxWidth }],
          ]}
        >
          {isSheet ? <View style={styles.handle} /> : null}

          <View style={styles.header}>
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
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={8}
              style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.7 }]}
            >
              <Feather name="x" size={18} color={ADMIN_COLORS.inkSecondary} />
            </Pressable>
          </View>

          {scrollable ? (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={[styles.body, contentStyle]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {children}
            </ScrollView>
          ) : (
            <View style={[styles.body, contentStyle]}>{children}</View>
          )}

          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: ADMIN_COLORS.surfaceOverlay,
  },
  backdropSheet: {
    justifyContent: 'flex-end',
  },
  backdropDialog: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: ADMIN_SPACING.lg,
  },
  surface: {
    width: '100%',
    backgroundColor: ADMIN_COLORS.surface,
    borderColor: ADMIN_COLORS.border,
    borderWidth: 1,
    overflow: 'hidden',
    ...ADMIN_SHADOWS.lg,
  },
  sheetSurface: {
    borderTopLeftRadius: ADMIN_RADII.xl,
    borderTopRightRadius: ADMIN_RADII.xl,
    borderBottomWidth: 0,
    maxHeight: '90%',
  },
  dialogSurface: {
    borderRadius: ADMIN_RADII.xl,
    maxHeight: '88%',
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: ADMIN_COLORS.borderStrong,
    alignSelf: 'center',
    marginTop: ADMIN_SPACING.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ADMIN_SPACING.md,
    paddingHorizontal: ADMIN_SPACING.xl,
    paddingVertical: ADMIN_SPACING.lg,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN_COLORS.borderSubtle,
  },
  titleBlock: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    ...ADMIN_TYPOGRAPHY.sectionTitle,
    fontSize: 17,
  },
  subtitle: {
    ...ADMIN_TYPOGRAPHY.caption,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: ADMIN_RADII.pill,
    backgroundColor: ADMIN_COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flexShrink: 1,
  },
  body: {
    padding: ADMIN_SPACING.xl,
    gap: ADMIN_SPACING.md,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: ADMIN_SPACING.sm,
    paddingHorizontal: ADMIN_SPACING.xl,
    paddingVertical: ADMIN_SPACING.md,
    borderTopWidth: 1,
    borderTopColor: ADMIN_COLORS.borderSubtle,
    backgroundColor: ADMIN_COLORS.surfaceSubtle,
  },
});

export default AdminModalSheet;
