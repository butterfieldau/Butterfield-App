import React, { useEffect, useState } from 'react';
import { Alert, Modal, ScrollView, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api, type StaffTask } from '@/lib/api';
import { BG, MUTED, NAVY } from '@/components/director/kit/theme';
import { Button, Dropdown, FormCard } from '@/components/director/kit';
import { StaffHubChoices, StaffHubField } from './StaffHubFields';

type TaskCadence = 'daily' | 'weekly' | 'one_off';
type TaskCategory = 'daily' | 'opening' | 'closing' | 'prep' | 'cleaning' | 'training';

export type TaskEditorPayload = {
  title: string;
  description?: string;
  category: string;
  cadence: TaskCadence;
  assignedToUserId?: string | null;
  assignedToName?: string | null;
};

export type EditableTask = Partial<StaffTask & { completedBy?: string | null }>;

const CATEGORY_LABELS: Record<string, string> = {
  opening: 'Opening', closing: 'Closing', prep: 'Coffee Bar',
  cleaning: 'Cleaning', daily: 'General Shift', training: 'Stock Check / One-Off',
};
const CADENCE_LABELS: Record<TaskCadence, string> = {
  daily: 'Daily', weekly: 'Weekly', one_off: 'One-Off',
};

export default function TaskEditorModal({
  visible, task, onClose, onSubmit,
}: {
  visible: boolean;
  task: EditableTask | null;
  onClose: () => void;
  onSubmit: (payload: TaskEditorPayload) => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TaskCategory>('daily');
  const [cadence, setCadence] = useState<TaskCadence>('daily');
  const [saving, setSaving] = useState(false);
  const [assignedToUserId, setAssignedToUserId] = useState<string | null>(null);
  const [assignedToName, setAssignedToName] = useState<string | null>(null);
  const { data: staffData } = useQuery({
    queryKey: ['director-staff-list'],
    queryFn: () => api.director.staffList(),
    staleTime: 60_000,
  });
  const staffMembers = staffData?.data ?? [];

  useEffect(() => {
    setTitle(task?.title ?? '');
    setDescription(task?.description ?? '');
    setCategory((task?.category as TaskCategory | undefined) ?? 'daily');
    setCadence((task?.cadence as TaskCadence | undefined) ?? 'daily');
    setAssignedToUserId(task?.assignedToUserId ?? null);
    setAssignedToName(task?.assignedToName ?? null);
    setSaving(false);
  }, [task, visible]);

  const submit = async () => {
    if (!title.trim()) {
      Alert.alert('Missing task name', 'Please give the task a name.');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim() || undefined,
        category,
        cadence,
        assignedToUserId,
        assignedToName,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: BG }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 12 }}>
          <Button title="Close" kind="secondary" icon="x" onPress={onClose} />
          <Text style={{ flex: 1, fontSize: 20, fontWeight: '700', color: NAVY }}>
            {task?.id ? 'Edit task' : 'New task'}
          </Text>
          <View style={{ width: 72 }} />
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 14, paddingBottom: 28, gap: 14 }}>
          <FormCard title="Task details">
            <StaffHubField label="Task name" value={title} onChangeText={setTitle} placeholder="e.g. Turn on coffee machine" />
            <StaffHubField label="Description" value={description} onChangeText={setDescription} multiline placeholder="Optional details for staff" />
            <StaffHubChoices
              label="Task type"
              items={Object.entries(CATEGORY_LABELS).map(([key, label]) => ({ key: key as TaskCategory, label }))}
              value={category}
              onChange={setCategory}
            />
            <StaffHubChoices
              label="Cadence"
              items={(Object.keys(CADENCE_LABELS) as TaskCadence[]).map(key => ({ key, label: CADENCE_LABELS[key] }))}
              value={cadence}
              onChange={setCadence}
            />
          </FormCard>
          <FormCard title="Assignment">
            <Text style={{ color: MUTED, fontSize: 13 }}>Leave as All staff so everyone can see this task.</Text>
            <Dropdown
              items={[
                { key: 'all', label: 'All staff' },
                ...staffMembers.map(member => ({ key: member.id, label: member.name ?? 'Staff member' })),
              ]}
              value={assignedToUserId ?? 'all'}
              onChange={value => {
                const member = staffMembers.find(candidate => candidate.id === value);
                setAssignedToUserId(member?.id ?? null);
                setAssignedToName(member?.name ?? null);
              }}
            />
          </FormCard>
          <Button title={task?.id ? 'Save changes' : 'Create task'} loading={saving} onPress={submit} />
        </ScrollView>
      </View>
    </Modal>
  );
}
