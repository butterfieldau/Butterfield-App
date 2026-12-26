import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable,
  ScrollView, Text, View,
} from 'react-native';
import { api } from '@/lib/api';

function getErrorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return fallback;
}
import type { DirectorAnnouncement } from '@/lib/api';
import { styles } from './settingsStyles';
import { Button, FormCard, TextField, ToggleField, BLUE, BORDER, MUTED, TEXT, RED, TRACK, CARD, NAVY } from './kit';


const TARGET_ROLES = ['customer', 'staff', 'wholesale'];

export default function AnnouncementModal({ visible, announcement, onClose, onSuccess }: {
  visible: boolean;
  announcement: DirectorAnnouncement | null;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [title,       setTitle]       = useState('');
  const [body,        setBody]        = useState('');
  const [isPinned,    setIsPinned]    = useState(false);
  const [isActive,    setIsActive]    = useState(true);
  const [targetRoles, setTargetRoles] = useState<string[]>(['customer']);
  const [loading,     setLoading]     = useState(false);
  const [error,       setError]       = useState('');

  useEffect(() => {
    if (announcement) {
      setTitle(announcement.title); setBody(announcement.body);
      setIsPinned(announcement.isPinned); setIsActive(announcement.isActive);
      setTargetRoles(announcement.targetRoles);
    } else {
      setTitle(''); setBody(''); setIsPinned(false); setIsActive(true); setTargetRoles(['customer']);
    }
    setError('');
  }, [announcement, visible]);

  const toggleRole = (role: string) => {
    setTargetRoles(prev => prev.includes(role) ? prev.filter(r => r !== role) : [...prev, role]);
    Haptics.selectionAsync();
  };

  const submit = async () => {
    setError('');
    if (!title.trim()) { setError('Title is required.'); return; }
    if (!body.trim())  { setError('Body is required.'); return; }
    if (targetRoles.length === 0) { setError('Select at least one audience.'); return; }
    setLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const payload = { title: title.trim(), body: body.trim(), isPinned, isActive, targetRoles };
      if (announcement?.id) await api.director.updateAnnouncement(announcement.id, payload);
      else                   await api.director.createAnnouncement(payload);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onSuccess();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally { setLoading(false); }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.modalHeader, { borderBottomColor: BORDER }]}>
          <Pressable onPress={onClose}><Text style={[styles.modalCancel, { color: MUTED }]}>Cancel</Text></Pressable>
          <Text style={styles.modalTitle}>{announcement ? 'Edit Announcement' : 'New Announcement'}</Text>
          <Pressable onPress={submit} disabled={loading}>
            {loading ? <ActivityIndicator color={BLUE} /> : <Text style={[styles.modalSave, { color: BLUE }]}>Publish</Text>}
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
          {error ? <Text accessibilityRole="alert" style={{ color: RED, fontSize: 13 }}>{error}</Text> : null}
          <FormCard title="Announcement">
            <TextField label="Title *" value={title} onChangeText={setTitle} placeholder="e.g. New Summer Menu!" />
            <TextField label="Message *" value={body} onChangeText={setBody} multiline
              placeholder="What do you want to tell your customers?" />
          </FormCard>
          <FormCard title="Audience">
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {TARGET_ROLES.map(role => (
                <Pressable key={role} onPress={() => toggleRole(role)}
                  style={[styles.chip, { backgroundColor: targetRoles.includes(role) ? NAVY : TRACK, borderColor: targetRoles.includes(role) ? NAVY : BORDER }]}>
                  <Text style={[styles.chipText, { color: targetRoles.includes(role) ? CARD : TEXT }]}>
                    {role.charAt(0).toUpperCase() + role.slice(1)}
                  </Text>
                </Pressable>
              ))}
            </View>
            <ToggleField label="Pin to top of feed" value={isPinned} onChange={v => { setIsPinned(v); Haptics.selectionAsync(); }} />
            <ToggleField label="Active (visible to users)" value={isActive} onChange={v => { setIsActive(v); Haptics.selectionAsync(); }} />
          </FormCard>
          <Button title={announcement ? 'Save announcement' : 'Publish announcement'} icon="send"
            onPress={submit} loading={loading} disabled={loading} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
