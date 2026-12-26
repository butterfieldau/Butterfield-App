import React from 'react';
import { Text, View } from 'react-native';
import type { StaffIssue, StaffLeaveRequest, StaffWastageEntry } from '@/lib/api';
import { Badge, Card, Row } from '@/components/director/kit';
import type { Tone } from '@/components/director/kit/theme';
import { MUTED, TEXT } from '@/components/director/kit/theme';

type ManagedIssue = StaffIssue & { staffName?: string | null };
type ManagedWastage = StaffWastageEntry & {
  productName?: string | null; staffName?: string | null;
};
type ManagedLeave = StaffLeaveRequest & {
  staffName?: string | null;
};

function priorityTone(value?: string | null): Tone {
  if (value === 'urgent' || value === 'high') return 'red';
  if (value === 'medium') return 'amber';
  return 'navy';
}

function statusTone(value: string): Tone {
  if (value === 'resolved' || value === 'approved') return 'green';
  if (value === 'open' || value === 'rejected' || value === 'closed') return 'red';
  return 'amber';
}

export function IssueCard({ item, onPress, time }: { item: ManagedIssue; onPress: () => void; time: string }) {
  const priority = item.priority ?? 'normal';
  return (
    <Card style={{ padding: 4 }}>
      <Row
        title={item.title || 'Untitled issue'}
        subtitle={`${item.staffName ?? item.createdByName ?? 'Unknown staff'} · ${item.category ?? 'General'}`}
        icon="alert-triangle"
        tone={priorityTone(item.priority)}
        badge={{ label: item.status.replace('_', ' '), tone: statusTone(item.status) }}
        onPress={onPress}
      />
      <View style={{ paddingHorizontal: 16, paddingBottom: 14, gap: 10 }}>
        <Text style={{ color: TEXT, fontSize: 13, lineHeight: 19 }}>{item.description}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Badge label={priority} tone={priorityTone(item.priority)} />
          <Text style={{ color: MUTED, fontSize: 12 }}>{time}</Text>
        </View>
      </View>
    </Card>
  );
}

export function WastageCard({
  item, onPress, time, cost,
}: { item: ManagedWastage; onPress?: () => void; time?: string; cost?: string }) {
  return (
    <Card style={{ padding: 4 }}>
      <Row
        title={`${item.productName ?? item.itemName ?? 'Item'} × ${item.quantity} ${item.unit ?? 'units'}`}
        subtitle={`${item.staffName ?? item.createdByName ?? 'Staff member'} · ${item.reason ?? 'Reason not provided'}`}
        icon="trash-2"
        tone="blue"
        value={cost}
        onPress={onPress}
      />
      {time ? <Text style={{ color: MUTED, fontSize: 12, paddingHorizontal: 68, paddingBottom: 12 }}>{time}</Text> : null}
    </Card>
  );
}

export function LeaveCard({
  item, title, subtitle, time, children,
}: {
  item: ManagedLeave; title: string; subtitle: string; time: string; children?: React.ReactNode;
}) {
  const typeTone: Tone = item.type === 'sick' ? 'amber' : item.type === 'personal' ? 'red' : 'blue';
  return (
    <Card style={{ padding: 4 }}>
      <Row
        title={title}
        subtitle={subtitle}
        icon="calendar"
        tone={typeTone}
        badge={{ label: item.status, tone: statusTone(item.status) }}
      />
      <View style={{ paddingHorizontal: 16, paddingBottom: 14, gap: 10 }}>
        {item.reason ? <Text style={{ color: TEXT, fontSize: 13, lineHeight: 19 }}>{item.reason}</Text> : null}
        {item.reviewedByName ? (
          <Text style={{ color: MUTED, fontSize: 12 }}>
            {item.status === 'approved' ? 'Approved' : 'Rejected'} by {item.reviewedByName}
            {item.reviewNote ? ` · ${item.reviewNote}` : ''}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Badge label={item.type} tone={typeTone} />
          <Text style={{ color: MUTED, fontSize: 12 }}>{time}</Text>
        </View>
        {children}
      </View>
    </Card>
  );
}
