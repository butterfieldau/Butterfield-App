import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import {
  Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View,
} from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

function getErrorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return fallback;
}
import type { DirectorUserSummary } from '@/lib/api';
import { BG, BORDER, CARD, MUTED, RED, TEXT } from './kit/theme';
import { Button, Card, Empty, FormCard, Loading, Notice, Row, TextField } from './kit';

interface DirectorFormData { name: string; email: string; password: string; }
export function DirectorsTab() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['master-directors'],
    queryFn: () => api.director.directors.list(),
  });
  const directors: DirectorUserSummary[] = data?.data ?? [];

  const [createModal, setCreateModal] = useState(false);
  const [form, setForm] = useState<DirectorFormData>({ name: '', email: '', password: '' });
  const [creating, setCreating] = useState(false);

  const handleCreate = async () => {
    if (!form.name || !form.email || !form.password) {
      Alert.alert('Missing fields', 'Name, email and password are required.'); return;
    }
    if (form.password.length < 8) {
      Alert.alert('Password too short', 'Password must be at least 8 characters.'); return;
    }
    setCreating(true);
    try {
      await api.director.directors.create(form);
      await qc.invalidateQueries({ queryKey: ['master-directors'] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setCreateModal(false);
      setForm({ name: '', email: '', password: '' });
    } catch (e) {
      Alert.alert('Error', getErrorMessage(e));
    } finally { setCreating(false); }
  };

  const handleDelete = (id: string, name: string) => {
    Alert.alert('Remove Director', `Remove ${name}'s director access? This will permanently delete their account.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        try {
          await api.director.directors.delete(id);
          await qc.invalidateQueries({ queryKey: ['master-directors'] });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        } catch (e) { Alert.alert('Error', getErrorMessage(e)); }
      }},
    ]);
  };

  if (isLoading) return <Loading />;

  return (
    <>
      <ScrollView style={{ flex: 1, backgroundColor: BG }} contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 100 }} showsVerticalScrollIndicator={false}>
        <Notice tone="blue" icon="shield" text="Master account controls. Directors can manage store tools, but only a master can add or remove directors." />
        <Button title="Add director" icon="user-plus" onPress={() => { Haptics.selectionAsync(); setCreateModal(true); }} />
        <Card>
          {directors.length === 0 ? <Empty icon="users" title="No directors yet" text="Add a director account to grant portal access." /> :
            directors.map((d, index) => (
              <Row key={d.id} title={d.name} subtitle={d.email} avatar={d.name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase()}
                first={index === 0} badge={{ label: 'Director', tone: 'blue' }}
                right={<Pressable onPress={() => handleDelete(d.id, d.name)} accessibilityRole="button" accessibilityLabel={`Remove ${d.name}`}>
                  <Feather name="trash-2" size={17} color={RED} />
                </Pressable>} />
            ))}
        </Card>
      </ScrollView>

      <Modal visible={createModal} animationType="slide" presentationStyle="formSheet" onRequestClose={() => setCreateModal(false)}>
        <View style={{ flex: 1, backgroundColor: BG }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 18, borderBottomWidth: 1, borderBottomColor: BORDER, backgroundColor: CARD }}>
            <Pressable onPress={() => setCreateModal(false)}>
              <Text style={{ color: MUTED, fontSize: 14, fontWeight: '600' }}>Cancel</Text>
            </Pressable>
            <Text accessibilityRole="header" style={{ fontSize: 18, fontWeight: '700', color: TEXT }}>New Director</Text>
            <View style={{ width: 48 }} />
          </View>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
            <ScrollView contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 100 }}>
              <Notice tone="blue" icon="shield" text="Directors get store management access. Only master accounts can manage directors." />
              <FormCard title="Account details">
                <TextField label="Full name" value={form.name} onChangeText={name => setForm(current => ({ ...current, name }))} autoCapitalize="words" />
                <TextField label="Email address" value={form.email} onChangeText={email => setForm(current => ({ ...current, email }))} keyboardType="email-address" autoCapitalize="none" />
                <TextField label="Password (min. 8 characters)" value={form.password} onChangeText={password => setForm(current => ({ ...current, password }))} secureTextEntry autoComplete="new-password" />
              </FormCard>
              <Button title="Create director" onPress={handleCreate} loading={creating} disabled={creating} />
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </>
  );
}
