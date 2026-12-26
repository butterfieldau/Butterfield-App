import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import {
  Alert, KeyboardAvoidingView, Modal, Platform, Pressable,
  ScrollView, Text, View,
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
import { Badge, Button, Card, Empty, FormCard, Loading, Row, TextField, ToggleField } from './kit';

const ALL_PERMISSIONS = [
  { key: 'dashboard',     label: 'Dashboard',     icon: 'grid'        },
  { key: 'orders',        label: 'Orders',        icon: 'shopping-bag'},
  { key: 'users',         label: 'Users',         icon: 'users'       },
  { key: 'timesheets',    label: 'Timesheets',    icon: 'clock'       },
  { key: 'tasks',         label: 'Tasks',         icon: 'clipboard'   },
  { key: 'products',      label: 'Products',      icon: 'package'     },
  { key: 'reports',       label: 'Reports',       icon: 'bar-chart-2' },
  { key: 'rewards',       label: 'Rewards',       icon: 'gift'        },
  { key: 'announcements', label: 'Announcements', icon: 'bell'        },
  { key: 'settings',      label: 'Settings',      icon: 'settings'    },
  { key: 'pricing',       label: 'Pricing',       icon: 'dollar-sign' },
  { key: 'banners',       label: 'Banner',        icon: 'image'       },
  { key: 'stock',         label: 'Stock',         icon: 'archive'     },
] as const;

interface ManagerFormData { name: string; email: string; password: string; notes: string; }
type ManagerFormFieldKey = keyof ManagerFormData;

function togglePerm(set: string[], key: string, setter: (v: string[]) => void) {
  Haptics.selectionAsync();
  setter(set.includes(key) ? set.filter(p => p !== key) : [...set, key]);
}

export function ManagersTab() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['director-managers'],
    queryFn: () => api.director.managers.list(),
  });
  const managers: DirectorUserSummary[] = data?.data ?? [];

  const [createModal, setCreateModal] = useState(false);
  const [form, setForm] = useState<ManagerFormData>({ name: '', email: '', password: '', notes: '' });
  const [creating, setCreating] = useState(false);
  const [formPerms, setFormPerms] = useState<string[]>([]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPerms, setEditPerms] = useState<string[]>([]);
  const [savingPerms, setSavingPerms] = useState(false);

  const handleCreate = async () => {
    if (!form.name || !form.email || !form.password) {
      Alert.alert('Missing fields', 'Name, email and password are required.'); return;
    }
    setCreating(true);
    try {
      await api.director.managers.create({ ...form, permissions: formPerms });
      await qc.invalidateQueries({ queryKey: ['director-managers'] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setCreateModal(false);
      setForm({ name: '', email: '', password: '', notes: '' });
      setFormPerms([]);
    } catch (e) {
      Alert.alert('Error', getErrorMessage(e));
    } finally { setCreating(false); }
  };

  const handleSavePerms = async (id: string) => {
    setSavingPerms(true);
    try {
      await api.director.managers.updatePermissions(id, { permissions: editPerms });
      await qc.invalidateQueries({ queryKey: ['director-managers'] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setEditingId(null);
    } catch (e) {
      Alert.alert('Error', getErrorMessage(e));
    } finally { setSavingPerms(false); }
  };

  const handleDelete = (id: string, name: string) => {
    Alert.alert('Remove Manager', `Remove ${name}'s manager access? Their account will become a staff account.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        try {
          await api.director.managers.delete(id);
          await qc.invalidateQueries({ queryKey: ['director-managers'] });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        } catch (e) { Alert.alert('Error', getErrorMessage(e)); }
      }},
    ]);
  };

  if (isLoading) return <Loading />;

  return (
    <>
      <ScrollView style={{ flex: 1, backgroundColor: BG }} contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 100 }} showsVerticalScrollIndicator={false}>
        <Button title="Add manager" icon="user-plus" onPress={() => { Haptics.selectionAsync(); setCreateModal(true); }} />
        {managers.length === 0 ? <Empty icon="users" title="No managers yet" text="Create a manager account to set access permissions." /> :
          managers.map((m) => (
            <FormCard key={m.id} title="Manager access">
              <Row title={m.name} subtitle={m.email} avatar={m.name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase()}
                badge={{ label: 'Manager', tone: 'blue' }}
                right={<Pressable onPress={() => handleDelete(m.id, m.name)} accessibilityLabel={`Remove ${m.name}`}>
                  <Feather name="trash-2" size={17} color={RED} />
                </Pressable>} />
              {m.notes ? <Text style={{ fontSize: 12, color: MUTED }}>{m.notes}</Text> : null}
              {editingId === m.id ? (
                <>
                  {ALL_PERMISSIONS.map(p => (
                    <ToggleField key={p.key} label={p.label} value={editPerms.includes(p.key)}
                      onChange={() => togglePerm(editPerms, p.key, setEditPerms)} />
                  ))}
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Button title="Cancel" kind="secondary" onPress={() => setEditingId(null)} />
                    <Button title="Save permissions" onPress={() => handleSavePerms(m.id)} loading={savingPerms} disabled={savingPerms} />
                  </View>
                </>
              ) : (
                <>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {(m.permissions as string[]).length === 0 ? <Badge label="No permissions" tone="amber" /> :
                      (m.permissions as string[]).map(permission => <Badge key={permission} label={permission} tone="blue" />)}
                  </View>
                  <Button title="Edit permissions" kind="secondary" icon="edit-2" onPress={() => { setEditingId(m.id); setEditPerms([...(m.permissions as string[])]); }} />
                </>
              )}
            </FormCard>
          ))}
      </ScrollView>

      <Modal visible={createModal} animationType="slide" presentationStyle="formSheet" onRequestClose={() => setCreateModal(false)}>
          <View style={{ flex: 1, backgroundColor: BG }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 18, borderBottomWidth: 1, borderBottomColor: BORDER, backgroundColor: CARD }}>
            <Pressable onPress={() => setCreateModal(false)}>
              <Text style={{ color: MUTED, fontSize: 14, fontWeight: '600' }}>Cancel</Text>
            </Pressable>
            <Text accessibilityRole="header" style={{ color: TEXT, fontSize: 18, fontWeight: '700' }}>New Manager</Text>
            <View style={{ width: 42 }} />
          </View>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
            <ScrollView contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 40 }}>
              <FormCard title="Contact">
                <TextField label="Full name" value={form.name} onChangeText={name => setForm(current => ({ ...current, name }))} autoCapitalize="words" />
                <TextField label="Email address" value={form.email} onChangeText={email => setForm(current => ({ ...current, email }))} keyboardType="email-address" autoCapitalize="none" />
                <TextField label="Password" value={form.password} onChangeText={password => setForm(current => ({ ...current, password }))} secureTextEntry autoComplete="new-password" />
                <TextField label="Notes (optional)" value={form.notes} onChangeText={notes => setForm(current => ({ ...current, notes }))} />
              </FormCard>
              <FormCard title="Initial permissions">
                {ALL_PERMISSIONS.map(p => (
                  <ToggleField key={p.key} label={p.label} value={formPerms.includes(p.key)}
                    onChange={() => togglePerm(formPerms, p.key, setFormPerms)} />
                ))}
              </FormCard>
              <Button title="Create manager" onPress={handleCreate} loading={creating} disabled={creating} />
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </>
  );
}
