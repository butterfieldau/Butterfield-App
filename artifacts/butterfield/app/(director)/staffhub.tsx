import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, FlatList, KeyboardAvoidingView, Platform, SectionList,
  Pressable, RefreshControl, ScrollView, Text, View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import {
  api,
  type StaffIssue,
  type StaffIssueInput,
  type StaffLeaveInput,
  type StaffLeaveRequest,
  type StaffTask,
  type StaffWastageEntry,
  type StaffWastageInput,
  type TaskHistoryEntry,
} from '@/lib/api';
import { useRefreshControl } from '@/hooks/useRefreshControl';
import { DirectorTabScreen } from '@/components/DirectorTabScreen';
import { BG, CARD, BLUE, NAVY, MUTED, BORDER, GREEN, AMBER, RED } from '@/components/director/directorColors';
import {
  Actions as KitActions, Body as KitBody, Button as KitButton, Card as KitCard,
  Dropdown as KitDropdown, Empty as KitEmpty, FormCard as KitFormCard, Loading as KitLoading,
  Notice as KitNotice, Row as KitRow, Section as KitSection, Stats as KitStats, Tabs as KitTabs,
} from '@/components/director/kit';
import { IssueCard, LeaveCard, WastageCard } from '@/components/director/staffhub/HubDataCards';
import LeaveReviewModal, { type LeaveReviewTarget } from '@/components/director/staffhub/LeaveReviewModal';
import TaskEditorModal, {
  type EditableTask, type TaskEditorPayload,
} from '@/components/director/staffhub/TaskEditorModal';
import { ManagerTaskCard, StaffTaskRow } from '@/components/director/staffhub/TaskCards';
import { StaffHubChoices, StaffHubField } from '@/components/director/staffhub/StaffHubFields';

type FeatherIcon = keyof typeof Feather.glyphMap;

type Tab = 'tasks' | 'issues' | 'wastage' | 'leave';
type ManagerTask = StaffTask & {
  completedBy?: string | null;
};

type ManagedIssue = StaffIssue & {
  staffName?: string | null;
};

type ManagedWastageEntry = StaffWastageEntry & {
  productName?: string | null;
  itemName?: string | null;
  staffName?: string | null;
};

type ManagedLeaveRequest = StaffLeaveRequest & {
  staffName?: string | null;
};

type IssueStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

const STAFF_TABS: { key: Tab; label: string; icon: FeatherIcon }[] = [
  { key: 'tasks',   label: 'Tasks',   icon: 'clipboard'      },
  { key: 'issues',  label: 'Issues',  icon: 'alert-triangle' },
  { key: 'wastage', label: 'Wastage', icon: 'trash-2'        },
  { key: 'leave',   label: 'Leave',   icon: 'calendar'       },
];

const MANAGER_TABS: { key: Tab; label: string; icon: FeatherIcon }[] = [
  { key: 'tasks',    label: 'Tasks',    icon: 'clipboard'      },
  { key: 'issues',   label: 'Issues',   icon: 'alert-triangle' },
  { key: 'wastage',  label: 'Wastage',  icon: 'trash-2'        },
  { key: 'leave',    label: 'Leave',    icon: 'calendar'       },
];

const CATEGORIES = ['daily', 'opening', 'closing', 'prep', 'cleaning', 'training'];
const TASK_CATEGORY_LABELS: Record<string, string> = {
  opening: 'Opening', closing: 'Closing', prep: 'Coffee Bar',
  cleaning: 'Cleaning', daily: 'General Shift', training: 'Stock Check / One-Off',
};
const TASK_CADENCE_LABELS: Record<string, string> = {
  daily: 'Daily', weekly: 'Weekly', one_off: 'One-Off',
};

// ── Helpers ───────────────────────────────────────────────────────────────────
function timeAgo(d: string | null | undefined) {
  if (!d) return '';
  const ms = Date.now() - new Date(d).getTime();
  if (isNaN(ms)) return '';
  const s = ms / 1000;
  if (s < 60)    return 'Just now';
  if (s < 3600)  return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
function fmtDate(d: string | null | undefined) {
  if (!d) return '—';
  const date = new Date(d);
  if (isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
}
function fmtAUD(cents: number) { return `$${(cents / 100).toFixed(2)}`; }

function toSydneyDate(input: string | Date | null | undefined): Date {
  if (!input) return new Date();
  const d = typeof input === 'string' ? new Date(input) : input;
  if (isNaN(d.getTime())) return new Date();
  try {
    const parts = new Intl.DateTimeFormat('en-AU', {
      timeZone: 'Australia/Sydney',
      year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric', hour12: false,
    }).formatToParts(d);
    const get = (type: string) => Number(parts.find(p => p.type === type)?.value ?? '0');
    const h = get('hour');
    return new Date(get('year'), get('month') - 1, get('day'), h === 24 ? 0 : h, get('minute'), get('second'));
  } catch { return d; }
}
function startOfSydneyDay(input: string | Date) {
  const d = toSydneyDate(input); d.setHours(0, 0, 0, 0); return d;
}
function startOfSydneyWeek(input: string | Date) {
  const d = startOfSydneyDay(input);
  const day = d.getDay();
  d.setDate(d.getDate() + (day === 0 ? -6 : 1 - day));
  return d;
}
function endOfSydneyWeek(start: Date) {
  const d = new Date(start); d.setDate(d.getDate() + 6); d.setHours(23, 59, 59, 999); return d;
}
function sydneyDayBounds(input: Date) {
  const from = startOfSydneyDay(input);
  const to   = new Date(from); to.setHours(23, 59, 59, 999);
  return { from: from.toISOString(), to: to.toISOString() };
}

// ══════════════════════════════════════════════════════════════════════════════
// TASKS TAB — staff view: categorised checklist (no filter chips)
// ══════════════════════════════════════════════════════════════════════════════
const CAT_SECTIONS = [
  { cat: 'daily', label: 'General Shift' },
  { cat: 'opening', label: 'Opening' },
  { cat: 'closing', label: 'Closing' },
  { cat: 'prep', label: 'Coffee Bar' },
  { cat: 'cleaning', label: 'Cleaning' },
  { cat: 'training', label: 'Stock Check' },
];

const CADENCE_GROUPS = [
  { cadence: 'daily',   label: 'DAILY TASKS'   },
  { cadence: 'weekly',  label: 'WEEKLY TASKS'  },
  { cadence: 'one_off', label: 'ONE-OFF TASKS' },
];

function StaffTasksTab({ userId }: { userId?: string }) {
  const qc = useQueryClient();

  const { data: tasksData, refetch } = useQuery({
    queryKey: ['staff-tasks-all'],
    queryFn: () => api.staff.tasks(),
    retry: 1,
  });
  const { refreshing, onRefresh } = useRefreshControl(refetch);
  const allTasks: StaffTask[] = tasksData?.data ?? [];

  // My Tasks: personally assigned to this user
  const myTasks = allTasks.filter((t) => t.assignedToUserId === userId);
  // General tasks: unassigned (visible to everyone on shift)
  const generalTasks = allTasks.filter((t) => !t.assignedToUserId);

  const totalCount = allTasks.length;
  const completedCount = allTasks.filter((t) => t.isCompleted).length;

  const handleComplete = async (id: string, isCompleted: boolean) => {
    Haptics.selectionAsync();
    try {
      await api.staff.completeTask(id, !isCompleted);
      qc.invalidateQueries({ queryKey: ['staff-tasks-all'] });
      qc.invalidateQueries({ queryKey: ['staff-tasks'] });
    } catch (e: unknown) { Alert.alert('Error', e instanceof Error ? e.message : 'Something went wrong'); }
  };

  const renderTaskRow = (task: StaffTask, index: number) => (
    <StaffTaskRow key={task.id} task={task} first={index === 0}
      onToggle={() => handleComplete(task.id, task.isCompleted)} />
  );

  const renderCategoryBox = (tasks: StaffTask[], cat: string, label: string) => {
    if (tasks.length === 0) return null;
    const done = tasks.filter((t) => t.isCompleted).length;
    return (
      <KitSection key={cat} title={label}>
        <KitCard>
          <KitRow first title="Progress" value={`${done}/${tasks.length}`} />
          {tasks.map(renderTaskRow)}
        </KitCard>
      </KitSection>
    );
  };

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 120, gap: 14 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BLUE} />}
    >
      {totalCount > 0 && (
        <KitStats items={[
          { label: 'Completed', value: completedCount },
          { label: 'Incomplete', value: totalCount - completedCount },
          { label: 'Done', value: `${Math.round((completedCount / totalCount) * 100)}%` },
        ]} />
      )}

      {myTasks.length > 0 && (
        <KitSection title="My tasks">
          <KitCard>
            {myTasks.map(renderTaskRow)}
          </KitCard>
        </KitSection>
      )}

      {CADENCE_GROUPS.map(({ cadence, label }) => {
        const cadenceTasks = generalTasks.filter((t) => t.cadence === cadence);
        if (cadenceTasks.length === 0) return null;
        return (
          <KitSection key={cadence} title={label}>
            {CAT_SECTIONS.map(({ cat, label: catLabel }) =>
              renderCategoryBox(
                cadenceTasks.filter((t) => t.category === cat),
                cat, catLabel,
              )
            )}
          </KitSection>
        );
      })}

      {allTasks.length === 0 && (
        <KitEmpty icon="clipboard" title="No tasks available yet" text="Check back soon." />
      )}
    </ScrollView>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// TASKS TAB — manager view: configure tasks
// ══════════════════════════════════════════════════════════════════════════════
function ManagerTasksTab({ canEdit = true }: { canEdit?: boolean }) {
  const qc = useQueryClient();
  const [editingTask, setEditingTask]             = useState<EditableTask | null>(null);
  const [showEditor, setShowEditor]               = useState(false);
  const [completedExpanded, setCompletedExpanded] = useState(false);
  const [incompleteExpanded, setIncompleteExpanded] = useState(false);
  const [dayOffset, setDayOffset]                 = useState(0);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['director-tasks'],
    queryFn: () => api.director.tasks(),
    staleTime: 0,
  });
  const { refreshing, onRefresh } = useRefreshControl(refetch);
  const tasks: ManagerTask[] = data?.data ?? [];

  // Single-day history range (Sydney-aligned)
  const historyRange = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + dayOffset);
    return sydneyDayBounds(d);
  }, [dayOffset]);

  const { data: historyData } = useQuery({
    queryKey: ['director-tasks-history', historyRange.from, historyRange.to],
    queryFn:  () => api.director.taskHistory(historyRange.from, historyRange.to),
    staleTime: 0,
  });
  // For past-day browsing: per-task keep the most-recent entry overall,
  // then include only if that latest entry is 'completed' (not reopened).
  const completedHistory: TaskHistoryEntry[] = (() => {
    const latestByTask = new Map<string, TaskHistoryEntry>();
    for (const h of (historyData?.data ?? []) as TaskHistoryEntry[]) {
      const prev = latestByTask.get(h.taskId);
      if (!prev || new Date(h.createdAt) > new Date(prev.createdAt)) latestByTask.set(h.taskId, h);
    }
    return Array.from(latestByTask.values()).filter(h => h.completionStatus === 'completed');
  })();

  const saveTask = useMutation({
    mutationFn: async (payload: TaskEditorPayload & { id?: string }) => {
      const body = { ...payload, isRecurring: payload.cadence !== 'one_off' };
      return payload.id ? api.director.updateTask(payload.id, body) : api.director.createTask(body);
    },
    onSuccess: async () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await qc.invalidateQueries({ queryKey: ['director-tasks'] });
    },
    onError: (e: unknown) => Alert.alert('Error', e instanceof Error ? e.message : 'Something went wrong'),
  });

  const deleteTask = useMutation({
    mutationFn: (id: string) => api.director.deleteTask(id),
    onSuccess: async () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await qc.invalidateQueries({ queryKey: ['director-tasks'] });
    },
    onError: (e: unknown) => Alert.alert('Error', e instanceof Error ? e.message : 'Something went wrong'),
  });

  const toggleComplete = useMutation({
    mutationFn: ({ id, isCompleted }: { id: string; isCompleted: boolean }) =>
      api.director.completeTask(id, isCompleted),
    onSuccess: () => {
      Haptics.selectionAsync();
      qc.invalidateQueries({ queryKey: ['director-tasks'] });
      qc.invalidateQueries({ queryKey: ['director-tasks-history'] });
    },
    onError: (e: unknown) => Alert.alert('Error', e instanceof Error ? e.message : 'Something went wrong'),
  });

  const reorder = async (taskId: string, direction: -1 | 1) => {
    const index = tasks.findIndex((t) => t.id === taskId);
    const swapIndex = index + direction;
    if (index < 0 || swapIndex < 0 || swapIndex >= tasks.length) return;
    const reordered = [...tasks];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(swapIndex, 0, moved);
    await api.director.reorderTasks(reordered.map((t) => t.id));
    await qc.invalidateQueries({ queryKey: ['director-tasks'] });
  };

  const completedTasks  = tasks.filter(t => t.isCompleted);
  const incompleteTasks = tasks.filter(t => !t.isCompleted);
  const selectedDayEnd = useMemo(() => new Date(historyRange.to), [historyRange.to]);
  const tasksAvailableOnSelectedDay = useMemo(
    () => tasks.filter((task) => !task.createdAt || new Date(task.createdAt) <= selectedDayEnd),
    [tasks, selectedDayEnd],
  );

  const completedHistoryByCategory = useMemo(() => {
    const groups = new Map<string, TaskHistoryEntry[]>();
    for (const h of completedHistory) {
      const cat = h.taskCategory ?? 'daily';
      groups.set(cat, [...(groups.get(cat) ?? []), h]);
    }
    return groups;
  }, [completedHistory]);

  const dayLabel = dayOffset === 0 ? 'Today'
    : dayOffset === -1 ? 'Yesterday'
    : (() => {
        const d = new Date();
        d.setDate(d.getDate() + dayOffset);
        return d.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
      })();

  const DayNavRow = () => (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <KitButton title="Previous day" kind="secondary" icon="chevron-left" onPress={() => setDayOffset(day => day - 1)} />
      <Text style={{ flex: 1, textAlign: 'center', fontSize: 14, fontWeight: '700', color: NAVY }}>{dayLabel}</Text>
      <KitButton title="Next day" kind="secondary" icon="chevron-right" disabled={dayOffset >= 0}
        onPress={() => setDayOffset(day => Math.min(day + 1, 0))} />
    </View>
  );
  const pastDayIncompleteTasks = useMemo(() => {
    const completedIdsForDay = new Set(completedHistory.map((history) => history.taskId));
    return tasksAvailableOnSelectedDay.filter((task) => !completedIdsForDay.has(task.id));
  }, [completedHistory, tasksAvailableOnSelectedDay]);

  const incompleteCount = dayOffset === 0 ? incompleteTasks.length : pastDayIncompleteTasks.length;

  if (isLoading) return <KitLoading />;

  return (
    <>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BLUE} />}
        showsVerticalScrollIndicator={false}>

        <KitActions>
          <KitButton title="Add task" icon="plus" disabled={!canEdit} onPress={() => {
            if (!canEdit) return;
            setEditingTask(null);
            setShowEditor(true);
          }} />
          <KitButton
            title={`Completed · ${dayOffset === 0 ? completedTasks.length : completedHistory.length}`}
            kind="secondary" icon="check-circle"
            onPress={() => { setCompletedExpanded(value => !value); setIncompleteExpanded(false); }}
          />
          <KitButton title={`Incomplete · ${incompleteCount}`} kind="secondary" icon="clock"
            onPress={() => { setIncompleteExpanded(value => !value); setCompletedExpanded(false); }} />
        </KitActions>

        {/* ── Completed section ── */}
        {completedExpanded && (
          <KitSection title="Completed tasks">
            <KitCard>
              <DayNavRow />
            {dayOffset === 0 ? (
              completedTasks.length === 0 ? (
                <KitEmpty icon="check-circle" title="No completed tasks yet today" />
              ) : (
                CATEGORIES.map(cat => {
                  const items = completedTasks.filter(t => t.category === cat);
                  if (items.length === 0) return null;
                  return (
                    <KitSection key={cat} title={`${TASK_CATEGORY_LABELS[cat] ?? cat} · ${items.length}`}>
                      <KitCard>
                      {items.map(t => (
                        <KitRow key={t.id} title={t.title}
                          subtitle={`${t.completedBy ?? t.completedByName ?? 'Completed'} · ${t.completedAt ? timeAgo(t.completedAt) : ''}`}
                          checked first={false} />
                      ))}
                      </KitCard>
                    </KitSection>
                  );
                })
              )
            ) : (
              completedHistory.length === 0 ? (
                <KitEmpty icon="check-circle" title="No completed tasks this day" />
              ) : (
                CATEGORIES.map(cat => {
                  const items = completedHistoryByCategory.get(cat) ?? [];
                  if (items.length === 0) return null;
                  return (
                    <KitSection key={cat} title={`${TASK_CATEGORY_LABELS[cat] ?? cat} · ${items.length}`}>
                      <KitCard>
                      {items.map(h => (
                        <KitRow key={h.id} title={h.taskTitle}
                          subtitle={`${h.completedByName ?? 'Completed'} · ${timeAgo(h.createdAt)}`}
                          checked first={false} />
                      ))}
                      </KitCard>
                    </KitSection>
                  );
                })
              )
            )}
            </KitCard>
          </KitSection>
        )}

        {/* ── Incomplete section ── */}
        {incompleteExpanded && (() => {
          const displayIncomplete = dayOffset === 0
            ? incompleteTasks
            : pastDayIncompleteTasks;
          return (
            <KitSection title="Incomplete tasks">
              <KitCard>
                <DayNavRow />
              {displayIncomplete.length === 0 ? (
                <KitEmpty icon="check-square" title="All tasks completed that day" />
              ) : (
                CATEGORIES.map(cat => {
                  const items = displayIncomplete.filter(t => t.category === cat);
                  if (items.length === 0) return null;
                  return (
                    <KitSection key={cat} title={`${TASK_CATEGORY_LABELS[cat] ?? cat} · ${items.length}`}>
                      <KitCard>
                      {items.map(t => (
                        <KitRow key={t.id} title={t.title}
                          subtitle={`${TASK_CADENCE_LABELS[t.cadence ?? 'daily'] ?? 'Daily'}${t.assignedToName ? ` · ${t.assignedToName}` : ''}`}
                          checked={false} />
                      ))}
                      </KitCard>
                    </KitSection>
                  );
                })
              )}
              </KitCard>
            </KitSection>
          );
        })()}

        {/* ── All Tasks ── */}
        <KitSection title="All tasks"><View /></KitSection>

        {tasks.length === 0 ? (
          <KitEmpty icon="check-square" title="No tasks configured yet" />
        ) : tasks.map((task, index) => (
          <ManagerTaskCard
            key={task.id}
            task={task}
            subtitle={`${TASK_CATEGORY_LABELS[task.category] ?? task.category} · ${TASK_CADENCE_LABELS[task.cadence ?? 'daily'] ?? 'Daily'} · ${task.assignedToName ?? 'All staff'}`}
            completedNote={task.isCompleted
              ? `${task.completedBy ?? task.completedByName ?? 'Completed'}${task.completedAt ? ` · ${timeAgo(task.completedAt)}` : ''}`
              : undefined}
            onToggle={canEdit
              ? () => toggleComplete.mutate({ id: task.id, isCompleted: !task.isCompleted })
              : undefined}
            actions={canEdit ? (
              <KitActions>
                <KitButton title="Move up" kind="secondary" icon="arrow-up" disabled={index === 0} onPress={() => void reorder(task.id, -1)} />
                <KitButton title="Move down" kind="secondary" icon="arrow-down" disabled={index === tasks.length - 1} onPress={() => void reorder(task.id, 1)} />
                <KitButton title="Edit" kind="secondary" icon="edit-2" onPress={() => { setEditingTask(task); setShowEditor(true); }} />
                <KitButton title="Delete" kind="danger" icon="trash-2" onPress={() => Alert.alert('Delete Task', `Delete "${task.title}"?`, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: () => deleteTask.mutate(task.id) },
                ])} />
              </KitActions>
            ) : null}
          />
        ))}
      </ScrollView>
      <TaskEditorModal
        visible={showEditor}
        task={editingTask}
        onClose={() => setShowEditor(false)}
        onSubmit={async (payload) => {
          await saveTask.mutateAsync(editingTask?.id ? { ...payload, id: editingTask.id } : payload);
        }}
      />
    </>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// ISSUES TAB — staff view: submit form
// ══════════════════════════════════════════════════════════════════════════════
function StaffIssuesTab() {
  const [form, setForm] = useState<Required<Pick<StaffIssueInput, 'title' | 'description' | 'priority'>>>({ title: '', description: '', priority: 'medium' });
  const [submitting, setSubmitting] = useState(false);

  const handle = async () => {
    if (!form.title || !form.description) { Alert.alert('Fill all fields'); return; }
    setSubmitting(true);
    try {
      await api.staff.submitIssue(form);
      setForm({ title: '', description: '', priority: 'medium' });
      Alert.alert('Reported', 'Issue submitted to management.');
    } catch (e: unknown) { Alert.alert('Error', e instanceof Error ? e.message : 'Something went wrong'); }
    finally { setSubmitting(false); }
  };

  return (
    <KitBody contentStyle={{ paddingBottom: 120 }}>
      <KitFormCard title="Report an issue">
        <StaffHubField label="Title" value={form.title} onChangeText={title => setForm(current => ({ ...current, title }))} placeholder="Brief description" />
        <StaffHubField label="Details" value={form.description} onChangeText={description => setForm(current => ({ ...current, description }))} placeholder="What happened? Where? When?" multiline numberOfLines={4} />
        <StaffHubChoices
          label="Priority"
          items={(['low', 'medium', 'high', 'urgent'] as const).map(value => ({ key: value, label: value[0].toUpperCase() + value.slice(1) }))}
          value={form.priority}
          onChange={priority => setForm(current => ({ ...current, priority }))}
        />
        <KitButton title="Report issue" kind="danger" icon="alert-triangle" loading={submitting} onPress={handle} />
      </KitFormCard>
    </KitBody>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// ISSUES TAB — manager view: review all issues
// ══════════════════════════════════════════════════════════════════════════════
function ManagerIssuesTab() {
  const qc = useQueryClient();
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['director-all-issues'],
    queryFn: () => api.director.allIssues(),
    staleTime: 0,
  });
  const { refreshing, onRefresh } = useRefreshControl(refetch);
  const issues: ManagedIssue[] = data?.data ?? [];

  const resolve = useMutation({
    mutationFn: ({ id, status }: { id: string; status: IssueStatus }) => api.director.resolveIssue(id, status),
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      qc.invalidateQueries({ queryKey: ['director-all-issues'] });
      qc.invalidateQueries({ queryKey: ['director-stats'] });
    },
    onError: (e: unknown) => Alert.alert('Error', e instanceof Error ? e.message : 'Something went wrong'),
  });

  const handleAction = (issue: ManagedIssue) => {
    const opts: Array<{ text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }> = [];
    if (issue.status === 'open') {
      opts.push({ text: 'Mark In Progress', onPress: () => resolve.mutate({ id: issue.id, status: 'in_progress' }) });
      opts.push({ text: 'Mark Resolved',    onPress: () => resolve.mutate({ id: issue.id, status: 'resolved' }) });
    } else if (issue.status === 'in_progress') {
      opts.push({ text: 'Mark Resolved',    onPress: () => resolve.mutate({ id: issue.id, status: 'resolved' }) });
    }
    if (issue.status !== 'closed') {
      opts.push({ text: 'Close Issue',      onPress: () => resolve.mutate({ id: issue.id, status: 'closed' }) });
    }
    opts.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert(issue.title ?? 'Issue', `${issue.description}\n\nReported by: ${issue.staffName ?? 'Unknown'}\nPriority: ${issue.priority ?? ''}`, opts);
  };

  const issueSections = [
    { title: 'Open', data: issues.filter(issue => issue.status === 'open' || issue.status === 'in_progress') },
    { title: 'Resolved', data: issues.filter(issue => issue.status !== 'open' && issue.status !== 'in_progress') },
  ].filter(section => section.data.length > 0);
  if (isLoading) return <KitLoading />;

  return (
    <SectionList
      sections={issueSections}
      keyExtractor={item => item.id}
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 14, paddingBottom: 36, gap: 10 }}
      stickySectionHeadersEnabled={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BLUE} />}
      renderSectionHeader={({ section }) => <KitSection title={section.title}><View /></KitSection>}
      renderItem={({ item }) => <IssueCard item={item} time={timeAgo(item.createdAt)} onPress={() => handleAction(item)} />}
      ListEmptyComponent={<KitEmpty icon="check-circle" title="No issues reported" text="Staff issue reports will appear here." />}
    />
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// WASTAGE TAB — staff view: log form
// ══════════════════════════════════════════════════════════════════════════════
function StaffWastageTab() {
  const qc = useQueryClient();
  const [form, setForm] = useState<{ productName: string; quantity: string; unit: string; reason: string; estimatedCost: string; notes: string }>({ productName: '', quantity: '', unit: 'units', reason: '', estimatedCost: '', notes: '' });
  const [submitting, setSubmitting] = useState(false);
  const { data: wastageData } = useQuery({ queryKey: ['staff-wastage'], queryFn: () => api.staff.wastage() });
  const wastageList: StaffWastageEntry[] = wastageData?.data ?? [];

  const handle = async () => {
    if (!form.productName || !form.quantity || !form.reason) { Alert.alert('Fill all required fields'); return; }
    setSubmitting(true);
    try {
      const cost = form.estimatedCost.trim();
      const costNum = cost ? Number(cost) : null;
      if (cost && (costNum === null || !Number.isFinite(costNum!) || costNum! < 0)) {
        Alert.alert('Invalid amount', 'Enter a valid loss amount.'); setSubmitting(false); return;
      }
      const payload: StaffWastageInput = {
        productName: form.productName, quantity: form.quantity, unit: form.unit, reason: form.reason,
        notes: form.notes.trim() || null,
        estimatedCostCents: costNum !== null ? Math.round(costNum! * 100) : null,
      };
      await api.staff.submitWastage(payload);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setForm({ productName: '', quantity: '', unit: 'units', reason: '', estimatedCost: '', notes: '' });
      qc.invalidateQueries({ queryKey: ['staff-wastage'] });
      Alert.alert('Logged', 'Wastage recorded successfully.');
    } catch (e: unknown) { Alert.alert('Error', e instanceof Error ? e.message : 'Something went wrong'); }
    finally { setSubmitting(false); }
  };

  return (
    <KitBody contentStyle={{ paddingBottom: 120 }}>
      <KitFormCard title="Log wastage">
        <StaffHubField label="Product name" value={form.productName} onChangeText={productName => setForm(current => ({ ...current, productName }))} placeholder="e.g. Classic Choc Chip" />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <StaffHubField label="Quantity" value={form.quantity} onChangeText={quantity => setForm(current => ({ ...current, quantity }))} placeholder="e.g. 3" keyboardType="number-pad" />
          </View>
          <View style={{ flex: 1 }}>
            <StaffHubField label="Unit" value={form.unit} onChangeText={unit => setForm(current => ({ ...current, unit }))} placeholder="units, kg, L…" />
          </View>
        </View>
        <StaffHubField label="Reason" value={form.reason} onChangeText={reason => setForm(current => ({ ...current, reason }))} placeholder="Burnt, dropped, overproduced…" />
        <StaffHubField label="Loss amount (AUD)" value={form.estimatedCost} onChangeText={estimatedCost => setForm(current => ({ ...current, estimatedCost }))} placeholder="e.g. 18.50" keyboardType="decimal-pad" />
        <StaffHubField label="Notes" value={form.notes} onChangeText={notes => setForm(current => ({ ...current, notes }))} placeholder="Optional notes for management" multiline />
        <KitButton title="Log wastage" icon="trash-2" loading={submitting} onPress={handle} />
      </KitFormCard>

      {wastageList.length > 0 ? (
        <KitSection title="Recent logs">
          {wastageList.slice(0, 5).map(item => (
            <WastageCard key={item.id} item={item} time={timeAgo(item.createdAt)}
              cost={item.estimatedCostCents ? `Loss ${fmtAUD(item.estimatedCostCents)}` : undefined} />
          ))}
        </KitSection>
      ) : null}
    </KitBody>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// WASTAGE TAB — manager view: analytics
// ══════════════════════════════════════════════════════════════════════════════
function ManagerWastageTab() {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['director-all-wastage'], queryFn: () => api.director.allWastage(), staleTime: 0,
  });
  const { refreshing, onRefresh } = useRefreshControl(refetch);
  const wastage: ManagedWastageEntry[] = data?.data ?? [];
  const currentWeekKey = startOfSydneyWeek(new Date()).toISOString();

  const weekGroups = useMemo(() => {
    const groups = new Map<string, { key: string; start: Date; end: Date; items: ManagedWastageEntry[]; totalCost: number }>();
    wastage.forEach((item) => {
      const start = startOfSydneyWeek(item.createdAt);
      const key = start.toISOString();
      const end = endOfSydneyWeek(start);
      const ex = groups.get(key);
      if (ex) { ex.items.push(item); ex.totalCost += item.estimatedCostCents ?? 0; }
      else groups.set(key, { key, start, end, items: [item], totalCost: item.estimatedCostCents ?? 0 });
    });
    return Array.from(groups.values()).sort((a, b) => b.start.getTime() - a.start.getTime());
  }, [wastage]);

  const [selectedWeekKey, setSelectedWeekKey] = useState<string | null>(null);
  const selectedWeek = useMemo(() => {
    const fb = selectedWeekKey ?? currentWeekKey;
    return weekGroups.find((g) => g.key === fb) ?? weekGroups[0] ?? null;
  }, [currentWeekKey, selectedWeekKey, weekGroups]);

  const todayStart = startOfSydneyDay(new Date());
  const todayEnd = new Date(todayStart); todayEnd.setHours(23, 59, 59, 999);
  const todayItems = useMemo(() => wastage.filter((item) => {
    const c = toSydneyDate(item.createdAt); return c >= todayStart && c <= todayEnd;
  }), [wastage]);
  const todayCost  = todayItems.reduce((s, i) => s + (i.estimatedCostCents ?? 0), 0);
  const thisWeekItems = weekGroups.find((g) => g.key === currentWeekKey)?.items ?? [];
  const thisWeekCost  = thisWeekItems.reduce((s, i) => s + (i.estimatedCostCents ?? 0), 0);

  const deleteMut = useMutation({
    mutationFn: (id: string) => api.director.deleteWastage(id),
    onSuccess: () => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); refetch(); },
    onError: (e: unknown) => Alert.alert('Error', e instanceof Error ? e.message : 'Something went wrong'),
  });

  if (isLoading) return <KitLoading />;

  const openWastage = (item: ManagedWastageEntry) => {
    const cost = item.estimatedCostCents ? fmtAUD(item.estimatedCostCents) : 'Not estimated';
    const itemName = item.productName ?? item.itemName ?? 'Item';
    Alert.alert(`Wastage: ${itemName}`,
      `Staff: ${item.staffName ?? 'Unknown'}\nQty: ${item.quantity} ${item.unit ?? 'units'}\nReason: ${item.reason ?? '—'}\nEst. cost: ${cost}${item.notes ? `\nNotes: ${item.notes}` : ''}`,
      [
        { text: 'Delete', style: 'destructive', onPress: () => deleteMut.mutate(item.id) },
        { text: 'OK' },
      ]);
  };
  const weekFilters = weekGroups.map(group => ({
    key: group.key,
    label: `${group.key === currentWeekKey ? 'This week' : group.start.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })} · ${fmtAUD(group.totalCost)} · ${group.items.length}`,
  }));

  return (
    <FlatList
      data={selectedWeek?.items ?? []}
      keyExtractor={item => item.id}
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 14, paddingBottom: 36, gap: 12 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BLUE} />}
      ListHeaderComponent={
        <View style={{ gap: 14, marginBottom: 4 }}>
          <KitStats items={[
            { label: 'Today', value: fmtAUD(todayCost), note: `${todayItems.length} entries` },
            { label: 'This week', value: fmtAUD(thisWeekCost), note: `${thisWeekItems.length} entries` },
          ]} />
          {weekFilters.length > 0 ? (
            <KitSection title="Week">
              <KitDropdown label="Week" items={weekFilters} value={selectedWeek?.key ?? ''} onChange={setSelectedWeekKey} />
            </KitSection>
          ) : null}
          {selectedWeek ? <KitSection title={`${selectedWeek.start.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })} – ${selectedWeek.end.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}`}><View /></KitSection> : null}
        </View>
      }
      ListEmptyComponent={<KitEmpty icon="trash-2" title="No wastage logged" text="Wastage entries will appear here." />}
      renderItem={({ item }) => (
        <WastageCard
          item={item}
          cost={item.estimatedCostCents ? fmtAUD(item.estimatedCostCents) : undefined}
          time={timeAgo(item.createdAt)}
          onPress={() => openWastage(item)}
        />
      )}
    />
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// LEAVE TAB — staff view: request form
// ══════════════════════════════════════════════════════════════════════════════
function StaffLeaveTab() {
  const qc = useQueryClient();
  const [form, setForm] = useState<{ startDate: string; endDate: string; type: 'annual' | 'sick' | 'personal' | 'other'; reason: string }>({ startDate: '', endDate: '', type: 'annual', reason: '' });
  const [submitting, setSubmitting] = useState(false);

  const { data: leaveData } = useQuery({
    queryKey: ['staff-my-leave'],
    queryFn:  () => api.staff.myLeave(),
    staleTime: 0,
  });
  const myLeave: StaffLeaveRequest[] = leaveData?.data ?? [];

  const leaveTypeColor = (t: string) => {
    if (t === 'annual')   return BLUE;
    if (t === 'sick')     return AMBER;
    if (t === 'personal') return RED;
    return MUTED;
  };
  const leaveStatusColor = (st: string) => {
    if (st === 'approved') return GREEN;
    if (st === 'rejected') return RED;
    return AMBER;
  };

  const handle = async () => {
    if (!form.startDate || !form.endDate || !form.reason) { Alert.alert('Fill all fields'); return; }
    setSubmitting(true);
    try {
      const payload: StaffLeaveInput = form;
      await api.staff.submitLeave(payload);
      setForm({ startDate: '', endDate: '', type: 'annual', reason: '' });
      await qc.invalidateQueries({ queryKey: ['staff-my-leave'] });
      Alert.alert('Submitted', 'Leave request sent to management.');
    } catch (e: unknown) { Alert.alert('Error', e instanceof Error ? e.message : 'Something went wrong'); }
    finally { setSubmitting(false); }
  };

  return (
    <KitBody contentStyle={{ paddingBottom: 120 }}>
      <KitFormCard title="Leave request">
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <StaffHubField label="Start date" value={form.startDate} onChangeText={startDate => setForm(current => ({ ...current, startDate }))} placeholder="DD/MM/YYYY" />
          </View>
          <View style={{ flex: 1 }}>
            <StaffHubField label="End date" value={form.endDate} onChangeText={endDate => setForm(current => ({ ...current, endDate }))} placeholder="DD/MM/YYYY" />
          </View>
        </View>
        <StaffHubField label="Reason" value={form.reason} onChangeText={reason => setForm(current => ({ ...current, reason }))} placeholder="Reason for leave" multiline numberOfLines={4} />
        <StaffHubChoices
          label="Leave type"
          items={(['annual', 'sick', 'personal', 'other'] as const).map(key => ({ key, label: key[0].toUpperCase() + key.slice(1) }))}
          value={form.type}
          onChange={type => setForm(current => ({ ...current, type }))}
        />
        <KitButton title="Submit request" icon="send" loading={submitting} onPress={handle} />
      </KitFormCard>
      {myLeave.length > 0 ? (
        <KitSection title="My requests">
          {myLeave.map(item => (
            <LeaveCard key={item.id} item={item} title={`${item.startDate} → ${item.endDate}`}
              subtitle={item.reason ?? item.type} time={timeAgo(item.createdAt)} />
          ))}
        </KitSection>
      ) : null}
    </KitBody>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// LEAVE TAB — manager view: approve / reject
// ══════════════════════════════════════════════════════════════════════════════
function ManagerLeaveTab() {
  const qc = useQueryClient();
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['director-all-leave'], queryFn: () => api.director.allLeave(), staleTime: 0,
  });
  const { refreshing, onRefresh } = useRefreshControl(refetch);
  const leave: ManagedLeaveRequest[] = data?.data ?? [];
  const [reviewTarget, setReviewTarget] = useState<LeaveReviewTarget | null>(null);
  const [reviewNote, setReviewNote] = useState('');

  const reviewMut = useMutation({
    mutationFn: ({ id, approved, note }: { id: string; approved: boolean; note: string }) =>
      api.director.approveLeave(id, approved, note || undefined),
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setReviewTarget(null); setReviewNote('');
      qc.invalidateQueries({ queryKey: ['director-all-leave'] });
      qc.invalidateQueries({ queryKey: ['director-stats'] });
    },
    onError: (e: unknown) => Alert.alert('Error', e instanceof Error ? e.message : 'Something went wrong'),
  });

  const leaveTypeColor = (t: string) => {
    if (t === 'annual') return BLUE; if (t === 'sick') return AMBER; if (t === 'personal') return RED; return MUTED;
  };
  const leaveStatusColor = (s: string) => {
    if (s === 'approved') return GREEN; if (s === 'rejected') return RED; return AMBER;
  };

  if (isLoading) return <KitLoading />;

  return (
    <>
      <FlatList
        data={leave}
        keyExtractor={item => item.id}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 14, paddingBottom: 32, gap: 10 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BLUE} />}
        ListHeaderComponent={<KitSection title="Leave requests"><View /></KitSection>}
        ListEmptyComponent={<KitEmpty icon="calendar" title="No leave requests" text="Staff leave requests will appear here." />}
        renderItem={({ item }) => (
          <LeaveCard
            item={item}
            title={item.staffName ?? 'Unknown staff'}
            subtitle={`${fmtDate(item.startDate)} → ${fmtDate(item.endDate)}`}
            time={timeAgo(item.createdAt)}
          >
            <KitActions>
              <KitButton title="Reject" kind="danger" icon="x" onPress={() => setReviewTarget({
                id: item.id, staffName: item.staffName ?? 'staff', action: 'reject',
              })} />
              <KitButton title="Approve" icon="check" onPress={() => setReviewTarget({
                id: item.id, staffName: item.staffName ?? 'staff', action: 'approve',
              })} />
            </KitActions>
          </LeaveCard>
        )}
      />

      <LeaveReviewModal
        target={reviewTarget}
        note={reviewNote}
        saving={reviewMut.isPending}
        onClose={() => setReviewTarget(null)}
        onChangeNote={setReviewNote}
        onSubmit={() => {
          if (!reviewTarget) return;
          reviewMut.mutate({
            id: reviewTarget.id,
            approved: reviewTarget.action === 'approve',
            note: reviewNote,
          });
        }}
      />
    </>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// HUB SUMMARY BAR — live at-a-glance stats pinned above the tab bar
// ══════════════════════════════════════════════════════════════════════════════
function HubSummaryBar({ isManagerView }: { isManagerView: boolean }) {
  const { data: tasksData } = useQuery({
    queryKey: isManagerView ? ['director-tasks'] : ['staff-tasks-all'],
    queryFn:  isManagerView ? () => api.director.tasks() : () => api.staff.tasks(),
    staleTime: 30_000,
  });
  // Only managers/directors can list all issues
  const { data: issuesData } = useQuery({
    queryKey: ['director-all-issues'],
    queryFn:  () => api.director.allIssues(),
    enabled:  isManagerView,
    staleTime: 30_000,
  });
  const { data: leaveData } = useQuery({
    queryKey: isManagerView ? ['director-all-leave'] : ['staff-my-leave'],
    queryFn:  isManagerView ? () => api.director.allLeave() : () => api.staff.myLeave(),
    staleTime: 30_000,
  });

  const tasks   = (tasksData?.data as StaffTask[] | undefined) ?? [];
  const issues  = (issuesData?.data as (StaffIssue | ManagedIssue)[] | undefined) ?? [];
  const leaves  = (leaveData?.data as StaffLeaveRequest[] | undefined) ?? [];

  const totalTasks     = tasks.length;
  const completedTasks = tasks.filter(t => t.isCompleted).length;
  const openIssues     = issues.filter(i => i.status === 'open' || i.status === 'in_progress').length;
  const pendingLeave   = isManagerView
    ? leaves.filter(l => (l as StaffLeaveRequest).status === 'pending').length
    : leaves.length;
  const urgentIssues   = isManagerView
    ? issues.filter(i => (i.priority === 'urgent' || i.priority === 'high') && i.status === 'open')
    : [];

  const pct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return (
      <View style={{ paddingHorizontal: 18, paddingTop: 14, gap: 10 }}>
      {/* Urgent issue banner — manager view only, only when critical */}
      {urgentIssues.length > 0 && (
        <KitNotice
          tone="red"
          icon="alert-triangle"
          text={`Urgent issue: ${urgentIssues[0]?.title ?? 'High-priority issue open'}${urgentIssues.length > 1 ? ` · ${urgentIssues.length - 1} more open` : ''}`}
        />
      )}

      {/* Stat summary card */}
      <KitStats items={[
        { label: 'Tasks complete', value: totalTasks > 0 ? `${completedTasks}/${totalTasks}` : '—', note: totalTasks > 0 ? `${pct}% complete` : 'No tasks yet' },
        isManagerView
          ? { label: 'Open issues', value: openIssues, note: openIssues ? 'Needs attention' : 'All clear' }
          : { label: 'My leave', value: pendingLeave },
        ...(isManagerView ? [{ label: 'Leave requests', value: pendingLeave }] : []),
      ]} />
    </View>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// MAIN SCREEN
// ══════════════════════════════════════════════════════════════════════════════
export default function StaffHubScreen() {
  const { user } = useAuth();
  const params = useLocalSearchParams<{ tab?: Tab; initialTab?: Tab; manage?: string }>();
  const isManager = user?.role === 'manager' || user?.role === 'master' || user?.role === 'director';

  const [manageMode, setManageMode] = useState(params.manage === '1');

  const { data: mgrProfileData } = useQuery({
    queryKey: ['manager-profile'],
    queryFn:  () => api.manager.profile(),
    enabled:  user?.role === 'manager',
    staleTime: 60_000,
  });
  const mgrPerms: string[] = (mgrProfileData?.data?.permissions as string[]) ?? [];
  const canEditTasks = user?.role !== 'manager' || mgrPerms.includes('tasks');

  const managerTabs = canEditTasks ? MANAGER_TABS : MANAGER_TABS.filter(t => t.key !== 'tasks');
  const tabs = (isManager && manageMode) ? managerTabs : STAFF_TABS;
  const [activeTab, setActiveTab] = useState<Tab>('tasks');

  useEffect(() => {
    const requested = params.tab ?? params.initialTab;
    if (requested && tabs.some(t => t.key === requested)) {
      setActiveTab(requested);
    }
  }, [params.tab, params.initialTab]);

  useEffect(() => {
    if (!tabs.some(t => t.key === activeTab)) {
      setActiveTab(tabs[0]?.key ?? 'issues');
    }
  }, [manageMode, canEditTasks]);

  const showManagerContent = isManager && manageMode;

  return (
    <DirectorTabScreen
      title="Staff Hub"
      subtitle={showManagerContent ? 'Manage your team' : 'Your shift tools'}
      backgroundColor={BG}
      headerBackgroundColor={BG}
      headerLeft={
        <Pressable
          accessibilityLabel="Go back"
          onPress={() => { Haptics.selectionAsync(); router.back(); }}
          style={{ width: 36, height: 36, borderRadius: 12, borderWidth: 1, borderColor: BORDER, backgroundColor: CARD, alignItems: 'center', justifyContent: 'center' }}
          hitSlop={8}
        >
          <Feather name="arrow-left" size={18} color={NAVY} />
        </Pressable>
      }
      headerBottom={isManager ? (
        <View style={{ paddingHorizontal: 18, paddingBottom: 8 }}>
          <KitTabs
            items={[{ key: 'shift', label: 'My Shift' }, { key: 'manage', label: 'Manage' }]}
            value={manageMode ? 'manage' : 'shift'}
            onChange={value => setManageMode(value === 'manage')}
          />
        </View>
      ) : undefined}
    >
      {/* ── Summary stats + alert banner ── */}
      <HubSummaryBar isManagerView={showManagerContent} />

      <View style={{ paddingHorizontal: 18, paddingBottom: 8 }}>
        <KitTabs
          items={tabs.map(tab => ({ key: tab.key, label: tab.label }))}
          value={activeTab}
          onChange={setActiveTab}
        />
      </View>

      {/* ── Content ── */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {activeTab === 'tasks'    && (showManagerContent ? <ManagerTasksTab canEdit={canEditTasks} />   : <StaffTasksTab userId={user?.id} />)}
        {activeTab === 'issues'   && (showManagerContent ? <ManagerIssuesTab />  : <StaffIssuesTab />)}
        {activeTab === 'wastage'  && (showManagerContent ? <ManagerWastageTab /> : <StaffWastageTab />)}
        {activeTab === 'leave'    && (showManagerContent ? <ManagerLeaveTab />   : <StaffLeaveTab />)}
      </KeyboardAvoidingView>
    </DirectorTabScreen>
  );
}
