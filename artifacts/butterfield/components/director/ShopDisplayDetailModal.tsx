import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import {
  Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { ShopDisplayUser, StaffStoreAssignment, StoreSummary } from '@/lib/api';
import { modal } from '@/components/director/usersStyles';
import { BG, BORDER, CARD, MUTED, TEXT } from './kit/theme';
import { Button, Card, Dropdown, Empty, FormCard, Row, TextField, ToggleField } from './kit';

function getErrorMessage(error: unknown, fallback = 'Something went wrong.') {
  return error instanceof Error ? error.message : fallback;
}

function ShopDisplayDetailModal({ user, visible, onClose, onRefresh }: {
  user: ShopDisplayUser | null; visible: boolean; onClose: () => void; onRefresh: () => void;
}) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [status, setStatus] = useState<'active' | 'inactive' | 'suspended'>('active');
  const [password, setPassword] = useState('');
  const [displayPermissions, setDisplayPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setName(user?.name ?? '');
    setEmail(user?.email ?? '');
    setPhone(user?.phone ?? '');
    setStatus(user?.status === 'inactive' || user?.status === 'suspended' ? user.status : 'active');
    setPassword('');
    setDisplayPermissions(user?.permissions ?? []);
  }, [user]);

  const { data: assignData, refetch: refetchAssignments } = useQuery({
    queryKey: ['director-shop-display-assignments', user?.id],
    queryFn: () => api.director.staffAssignments(user!.id),
    enabled: visible && !!user?.id,
  });
  const { data: storesData } = useQuery({
    queryKey: ['director-stores'],
    queryFn: () => api.director.storesList(),
    enabled: visible,
    staleTime: 60000,
  });
  const assignments: StaffStoreAssignment[] = assignData?.data ?? [];
  const stores: StoreSummary[] = storesData?.data ?? [];

  const handleAddAssignment = () => {
    if (!user) return;
    const assigned = assignments.map((assignment) => assignment.storeId);
    const available = stores.filter((store) => store.status !== 'closed' && !assigned.includes(store.id));
    if (available.length === 0) {
      Alert.alert('No stores left', 'This shop display is already assigned to every active store.');
      return;
    }
    Alert.alert('Assign Shop Display', 'Select a store for this counter iPad login:', [
      ...available.map((store) => ({
        text: `${store.name}${store.suburb ? ` – ${store.suburb}` : ''}`,
        onPress: async () => {
          try {
            await api.director.createAssignment({ staffId: user.id, storeId: store.id, isPrimary: assignments.length === 0 });
            await Promise.all([
              refetchAssignments(),
              qc.invalidateQueries({ queryKey: ['director-users'] }),
            ]);
          } catch (error) {
            Alert.alert('Error', getErrorMessage(error, 'Unable to assign this store right now.'));
          }
        },
      })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  };

  const handleSetPrimary = async (assignmentId: string) => {
    try {
      await api.director.updateAssignment(assignmentId, { isPrimary: true });
      await refetchAssignments();
    } catch (error) {
      Alert.alert('Error', getErrorMessage(error, 'Unable to update the primary store.'));
    }
  };

  const handleRemoveAssignment = (assignmentId: string, storeName: string) => {
    Alert.alert('Remove store', `Remove ${storeName} from this shop display login?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.director.deleteAssignment(assignmentId);
            await Promise.all([
              refetchAssignments(),
              qc.invalidateQueries({ queryKey: ['director-users'] }),
            ]);
          } catch (error) {
            Alert.alert('Error', getErrorMessage(error, 'Unable to remove this store assignment.'));
          }
        },
      },
    ]);
  };

  const save = async () => {
    if (!user) return;
    setLoading(true);
    try {
      await api.director.updateShopDisplay(user.id, {
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        status,
        permissions: displayPermissions,
      });
      if (password.trim()) {
        await api.director.resetShopDisplayPassword(user.id, password);
      }
      await onRefresh();
      onClose();
    } catch (error) {
      Alert.alert('Error', getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const remove = () => {
    if (!user) return;
    Alert.alert('Delete shop display', `Delete ${user.name}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.director.deleteShopDisplay(user.id);
            await onRefresh();
            onClose();
          } catch (error) {
            Alert.alert('Error', getErrorMessage(error));
          }
        },
      },
    ]);
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: CARD }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[modal.header, { borderBottomColor: BORDER, backgroundColor: BG, paddingHorizontal: 18, paddingVertical: 16 }]}>
          <Pressable onPress={onClose} style={modal.closeBtn}>
            <Feather name="x" size={18} color={TEXT} />
          </Pressable>
          <Text accessibilityRole="header" style={[modal.title, { color: TEXT, fontSize: 20 }]}>Manage Shop Display</Text>
        </View>
        <ScrollView style={{ flex: 1, backgroundColor: BG }} contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 38 }}>
          <FormCard title="Contact">
            <TextField label="Full name" value={name} onChangeText={setName} autoCapitalize="words" />
            <TextField label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
            <TextField label="Phone (optional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
            <TextField label="Reset password (optional)" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
            <Dropdown items={[
              { key: 'active', label: 'Active' },
              { key: 'inactive', label: 'Inactive' },
              { key: 'suspended', label: 'Suspended' },
            ]} value={status} onChange={value => { setStatus(value); Haptics.selectionAsync(); }} />
          </FormCard>
          <FormCard title="Assigned stores">
            <Button title="Assign store" kind="secondary" icon="plus" onPress={handleAddAssignment} />
            {assignments.length === 0 ? (
              <Empty icon="map-pin" title="No stores assigned" text="Assign this counter login to the locations where it will be used." />
            ) : (
              <Card>{assignments.map((assignment, index) => (
                <Row key={assignment.id} title={assignment.storeName ?? assignment.storeId}
                  subtitle={assignment.storeSuburb ?? 'Store assignment'} first={index === 0}
                  badge={assignment.isPrimary ? { label: 'Primary', tone: 'blue' } : undefined}
                  right={<View style={{ gap: 6 }}>
                    {!assignment.isPrimary && <Button title="Set primary" kind="secondary" onPress={() => { void handleSetPrimary(assignment.id); }} />}
                    <Button title="Remove" kind="danger" onPress={() => handleRemoveAssignment(assignment.id, assignment.storeName ?? 'this store')} />
                  </View>} />
              ))}</Card>
            )}
          </FormCard>
          <FormCard title="Display permissions">
            <Text style={{ fontSize: 13, color: MUTED, lineHeight: 18 }}>Enable optional tabs on this Shop Display iPad login.</Text>
            {([
              { key: 'products',  label: 'Products tab',  sub: 'View product catalogue & availability', icon: 'package' },
              { key: 'customers', label: 'Customers tab', sub: 'Loyalty lookup by name, email or phone',  icon: 'users'   },
            ] as { key: string; label: string; sub: string; icon: React.ComponentProps<typeof Feather>['name'] }[]).map(({ key, label, sub, icon }) => (
              <View key={key} style={{ gap: 4 }}>
                <ToggleField label={label} value={displayPermissions.includes(key)} onChange={(val) => {
                    Haptics.selectionAsync();
                    setDisplayPermissions((prev) => val ? [...prev.filter((p) => p !== key), key] : prev.filter((p) => p !== key));
                  }} />
                <Text style={{ color: MUTED, fontSize: 12 }}>{sub}</Text>
              </View>
            ))}
          </FormCard>
          <Button title="Save changes" onPress={save} loading={loading} disabled={loading} />
          <Button title="Delete login" kind="danger" onPress={remove} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export { ShopDisplayDetailModal };
