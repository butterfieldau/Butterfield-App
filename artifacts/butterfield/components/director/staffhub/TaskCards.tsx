import React from 'react';
import { Text } from 'react-native';
import type { StaffTask } from '@/lib/api';
import { Card, Row } from '@/components/director/kit';
import { GREEN, MUTED } from '@/components/director/kit/theme';

type Task = StaffTask & { completedBy?: string | null };

export function StaffTaskRow({ task, onToggle, first }: { task: StaffTask; onToggle: () => void; first?: boolean }) {
  return (
    <Row
      title={task.title}
      subtitle={task.isCompleted
        ? task.completedBy ?? task.completedByName ?? 'Completed'
        : task.description ?? task.assignedToName ?? 'Tap to mark complete'}
      checked={task.isCompleted}
      onPress={onToggle}
      first={first}
    />
  );
}

export function ManagerTaskCard({
  task, subtitle, completedNote, actions, onToggle,
}: {
  task: Task;
  subtitle: string;
  completedNote?: string;
  actions?: React.ReactNode;
  onToggle?: () => void;
}) {
  return (
    <Card style={{ padding: 4 }}>
      <Row
        first
        title={task.title}
        subtitle={subtitle}
        checked={task.isCompleted}
        onPress={onToggle}
      />
      {task.description ? (
        <Text style={{ color: MUTED, fontSize: 13, lineHeight: 19, paddingHorizontal: 52, paddingBottom: 8 }}>
          {task.description}
        </Text>
      ) : null}
      {completedNote ? (
        <Text style={{ color: GREEN, fontSize: 12, paddingHorizontal: 52, paddingBottom: 8 }}>{completedNote}</Text>
      ) : null}
      {actions}
    </Card>
  );
}
