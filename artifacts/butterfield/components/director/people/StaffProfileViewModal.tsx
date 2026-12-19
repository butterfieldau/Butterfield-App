import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { router } from '@/lib/directorRouter';
import { useAuth } from '@/context/AuthContext';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SPACING,
  BLUE,
  GREEN,
  RED,
} from '../directorColors';
import { AdminStatusBadge } from '../primitives/AdminStatusBadge';
import { AdminButton } from '../primitives/AdminButton';
import { PeopleProfileShell } from './PeopleProfileShell';
import {
  ProfileIdentityBanner,
  ProfileKeyValueRow,
  ProfileMetricStrip,
  ProfilePrivacyNotice,
  ProfileSectionCard,
} from './PeopleProfileComponents';
import { fmtAUD, fmtDate, fmtDateTime } from './peopleFormatters';

type StaffTab = 'overview' | 'employment' | 'schedule' | 'payroll';

export interface StaffProfileViewModalProps {
  userId: string | null;
  visible: boolean;
  onClose: () => void;
  onRefreshList?: () => void;
  onOpenCustomer?: (userId: string) => void;
  onOpenWholesale?: (accountId: string) => void;
}

export function StaffProfileViewModal({
  userId,
  visible,
  onClose,
  onRefreshList,
  onOpenCustomer,
  onOpenWholesale,
}: StaffProfileViewModalProps) {
  const qc = useQueryClient();
  const { user: viewer } = useAuth();
  const isDirectorOrMaster = viewer?.role === 'director' || viewer?.role === 'master';

  const [activeTab, setActiveTab] = useState<StaffTab>('overview');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [eName, setEName] = useState('');
  const [eEmail, setEEmail] = useState('');
  const [ePhone, setEPhone] = useState('');
  const [eAddress, setEAddress] = useState('');
  const [ePosition, setEPosition] = useState('');
  const [eDepartment, setEDepartment] = useState('');
  const [eEmploymentStatus, setEEmploymentStatus] = useState('casual');
  const [eHourlyAud, setEHourlyAud] = useState('');
  const [eDob, setEDob] = useState('');
  const [eTfn, setETfn] = useState('');

  const { data, isLoading, error, refetch, isRefetching } = useQuery({
    queryKey: ['people-staff-detail', userId],
    queryFn: () => api.director.people.staffDetail(userId!),
    enabled: visible && Boolean(userId),
  });

  const staff = data?.data;
  const sp = staff?.staffProfile;

  useEffect(() => {
    if (!visible) {
      setActiveTab('overview');
      setEditing(false);
    }
  }, [visible]);

  const startEdit = () => {
    if (!staff) return;
    setEName(staff.name ?? '');
    setEEmail(staff.email ?? '');
    setEPhone(staff.phone ?? '');
    setEAddress(sp?.address ?? '');
    setEPosition(sp?.position ?? '');
    setEDepartment(sp?.department ?? '');
    setEEmploymentStatus(sp?.employmentStatus ?? 'casual');
    setEHourlyAud(sp?.hourlyRateCents != null ? String((sp.hourlyRateCents / 100).toFixed(2)) : '');
    setEDob(sp?.dateOfBirth ?? '');
    setETfn(sp?.taxFileNumber ?? '');
    setEditing(true);
  };

  const handleSave = async () => {
    if (!userId) return;
    setSaving(true);
    try {
      const payload: Record<string, any> = {
        name: eName.trim(),
        email: eEmail.trim(),
        phone: ePhone.trim() || null,
        address: eAddress.trim() || null,
        position: ePosition.trim(),
        department: eDepartment.trim(),
        employmentStatus: eEmploymentStatus.trim() || 'casual',
      };
      if (isDirectorOrMaster) {
        if (eHourlyAud.trim() !== '') {
          payload.hourlyRateCents = Math.max(0, Math.round((parseFloat(eHourlyAud) || 0) * 100));
        }
        payload.dateOfBirth = eDob.trim() || null;
        payload.taxFileNumber = eTfn.trim() || null;
      }
      await api.director.updateStaff(userId, payload);
      setEditing(false);
      await refetch();
      qc.invalidateQueries({ queryKey: ['people-staff-list'] });
      qc.invalidateQueries({ queryKey: ['director-users'] });
      onRefreshList?.();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to update staff profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleOrdersPerm = async (value: boolean) => {
    if (!userId) return;
    try {
      await api.director.setStaffOrdersPermission(userId, value);
      await refetch();
      qc.invalidateQueries({ queryKey: ['people-staff-list'] });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to update orders permission.');
    }
  };

  const handleApprove = async (approved: boolean) => {
    if (!userId) return;
    try {
      await api.director.approveStaff(userId, approved);
      await refetch();
      qc.invalidateQueries({ queryKey: ['people-staff-list'] });
      qc.invalidateQueries({ queryKey: ['people-summary'] });
      onRefreshList?.();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to update approval.');
    }
  };

  const handleReviewLeave = async (leaveId: string, approved: boolean) => {
    try {
      await api.director.approveLeave(leaveId, approved);
      await refetch();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to update leave request.');
    }
  };

  const handleOverflow = () => {
    if (!staff || !userId) return;
    const options: Array<{ text: string; style?: 'cancel' | 'destructive' | 'default'; onPress?: () => void }> = [
      { text: 'Edit details', onPress: startEdit },
    ];
    if (staff.status === 'inactive' && isDirectorOrMaster && (staff.role === 'staff' || staff.role === 'manager')) {
      options.push({
        text: 'Reinstate staff member',
        onPress: async () => {
          try {
            await api.director.reinstateStaff(userId);
            await refetch();
            qc.invalidateQueries({ queryKey: ['people-staff-list'] });
            qc.invalidateQueries({ queryKey: ['people-summary'] });
            onRefreshList?.();
          } catch (err) {
            Alert.alert('Error', err instanceof Error ? err.message : 'Failed to reinstate staff member.');
          }
        },
      });
    } else if (staff.status !== 'inactive' && (staff.role === 'staff' || staff.role === 'manager')) {
      options.push({
        text: 'Terminate account',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Terminate Staff', `Deactivate ${staff.name}'s account?`, [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Terminate',
              style: 'destructive',
              onPress: async () => {
                try {
                  await api.director.terminateStaff(userId);
                  await refetch();
                  qc.invalidateQueries({ queryKey: ['people-staff-list'] });
                  qc.invalidateQueries({ queryKey: ['people-summary'] });
                  onRefreshList?.();
                } catch (err) {
                  Alert.alert('Error', err instanceof Error ? err.message : 'Failed to terminate staff member.');
                }
              },
            },
          ]),
      });
    }
    options.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert(staff.name, 'Staff actions', options);
  };

  const tabs = [
    { key: 'overview' as const, label: 'Personal & Role' },
    { key: 'employment' as const, label: 'Employment & Pay' },
    { key: 'schedule' as const, label: 'Schedule & Leave', count: staff?.availability?.pendingLeaveCount || undefined },
    { key: 'payroll' as const, label: 'Timesheets & Payroll', count: staff?.timesheets?.length },
  ];

  const isClockedIn = Boolean(staff?.timesheets?.some((t) => !t.clockOut));
  const statusLabel = staff?.status === 'inactive'
    ? 'Terminated'
    : sp && !sp.approvedByAdmin
      ? 'Pending approval'
      : 'Active';
  const statusTone = staff?.status === 'inactive'
    ? ('danger' as const)
    : sp && !sp.approvedByAdmin
      ? ('warning' as const)
      : ('success' as const);

  return (
    <PeopleProfileShell
      visible={visible}
      onClose={onClose}
      headerTitle="Staff Profile"
      name={staff?.name ?? 'Staff Member'}
      subtitle={
        staff
          ? `${staff.role.toUpperCase()}${sp?.position ? ` · ${sp.position}` : ''}${sp?.employeeId ? ` · ${sp.employeeId}` : ''}`
          : undefined
      }
      avatarUri={staff?.profileImage}
      avatarBg="#EDE9FE"
      avatarColor="#5B21B6"
      badges={
        staff
          ? [
              { label: statusLabel, tone: statusTone },
              ...(isClockedIn ? [{ label: 'Clocked in', tone: 'info' as const }] : []),
            ]
          : []
      }
      headerRight={
        staff ? (
          <Pressable onPress={handleOverflow} hitSlop={10} style={{ padding: 6 }}>
            <Feather name="more-horizontal" size={20} color={ADMIN_COLORS.navy} />
          </Pressable>
        ) : undefined
      }
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      isLoading={isLoading}
      error={error instanceof Error ? error.message : null}
      onRetry={() => refetch()}
      refreshing={isRefetching}
      onRefresh={() => refetch()}
    >
      {staff ? (
        <>
          <ProfileIdentityBanner
            linked={staff.linkedAccounts}
            currentContext="staff"
            onOpenCustomer={(uid) => {
              onClose();
              onOpenCustomer?.(uid);
            }}
            onOpenWholesale={(accId) => {
              onClose();
              onOpenWholesale?.(accId);
            }}
          />

          {activeTab === 'overview' && (
            <>
              <ProfileMetricStrip
                metrics={[
                  { label: 'Role', value: staff.role.toUpperCase() },
                  { label: 'Stores', value: String(staff.storeAssignments.length) },
                  { label: 'Rostered', value: String(staff.rosteredShifts.length) },
                  { label: 'Shifts', value: String(staff.timesheets.length) },
                ]}
              />

              {sp && !sp.approvedByAdmin && staff.status !== 'inactive' && (
                <AdminButton label="Approve Staff Account" onPress={() => handleApprove(true)} />
              )}

              {staff.sensitiveFieldsRedacted && (
                <ProfilePrivacyNotice text="Date of birth, tax file number, hourly pay rate, and payroll totals are restricted to Directors and Masters." />
              )}

              <ProfileSectionCard
                title="Personal information"
                action={
                  !editing ? (
                    <Pressable onPress={startEdit} hitSlop={8}>
                      <Text style={s.linkBtn}>Edit</Text>
                    </Pressable>
                  ) : null
                }
              >
                {editing ? (
                  <View style={{ gap: 10 }}>
                    <Text style={s.inputLabel}>Full name</Text>
                    <TextInput style={s.input} value={eName} onChangeText={setEName} />
                    <Text style={s.inputLabel}>Email</Text>
                    <TextInput style={s.input} value={eEmail} onChangeText={setEEmail} autoCapitalize="none" keyboardType="email-address" />
                    <Text style={s.inputLabel}>Phone</Text>
                    <TextInput style={s.input} value={ePhone} onChangeText={setEPhone} keyboardType="phone-pad" />
                    <Text style={s.inputLabel}>Address</Text>
                    <TextInput style={s.input} value={eAddress} onChangeText={setEAddress} />
                    <Text style={s.inputLabel}>Position</Text>
                    <TextInput style={s.input} value={ePosition} onChangeText={setEPosition} />
                    <Text style={s.inputLabel}>Department</Text>
                    <TextInput style={s.input} value={eDepartment} onChangeText={setEDepartment} />
                    <Text style={s.inputLabel}>Employment type (casual / part-time / full-time)</Text>
                    <TextInput style={s.input} value={eEmploymentStatus} onChangeText={setEEmploymentStatus} autoCapitalize="none" />
                    {isDirectorOrMaster && (
                      <>
                        <Text style={s.inputLabel}>Hourly rate ($ AUD)</Text>
                        <TextInput style={s.input} value={eHourlyAud} onChangeText={setEHourlyAud} keyboardType="decimal-pad" />
                        <Text style={s.inputLabel}>Date of birth (YYYY-MM-DD)</Text>
                        <TextInput style={s.input} value={eDob} onChangeText={setEDob} />
                        <Text style={s.inputLabel}>Tax file number (TFN)</Text>
                        <TextInput style={s.input} value={eTfn} onChangeText={setETfn} />
                      </>
                    )}
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                      <AdminButton label="Cancel" variant="secondary" onPress={() => setEditing(false)} style={{ flex: 1 }} />
                      <AdminButton label={saving ? 'Saving…' : 'Save'} onPress={handleSave} disabled={saving} style={{ flex: 1 }} />
                    </View>
                  </View>
                ) : (
                  <>
                    <ProfileKeyValueRow label="Email" value={staff.email} />
                    <ProfileKeyValueRow label="Phone" value={staff.phone || '—'} />
                    <ProfileKeyValueRow label="Address" value={sp?.address || '—'} />
                    {!staff.sensitiveFieldsRedacted && (
                      <>
                        <ProfileKeyValueRow label="Date of birth" value={sp?.dateOfBirth || '—'} />
                        <ProfileKeyValueRow label="Tax file number" value={sp?.taxFileNumber || '—'} />
                      </>
                    )}
                    <ProfileKeyValueRow
                      label="Emergency contact"
                      value={
                        sp?.emergencyContact?.name
                          ? `${sp.emergencyContact.name}${sp.emergencyContact.relationship ? ` (${sp.emergencyContact.relationship})` : ''}${sp.emergencyContact.phone ? ` · ${sp.emergencyContact.phone}` : ''}`
                          : '—'
                      }
                    />
                    <ProfileKeyValueRow label="Last login" value={fmtDateTime(staff.lastLogin)} isLast />
                  </>
                )}
              </ProfileSectionCard>

              <ProfileSectionCard title="Role & permissions">
                <ProfileKeyValueRow label="Account role" value={staff.permissions.role.toUpperCase()} />
                <ProfileKeyValueRow label="Manager flag" value={staff.permissions.isManager ? 'Yes' : 'No'} />
                <ProfileKeyValueRow
                  label="Assigned stores"
                  value={
                    staff.storeAssignments.length > 0
                      ? staff.storeAssignments.map((st) => `${st.storeName ?? st.storeId}${st.isPrimary ? ' (Primary)' : ''}`).join(', ')
                      : 'None assigned'
                  }
                />
                {staff.permissions.managerPermissions.length > 0 && (
                  <ProfileKeyValueRow
                    label="Manager permissions"
                    value={staff.permissions.managerPermissions.join(', ')}
                  />
                )}
                {sp && (
                  <View style={s.switchRow}>
                    <Text style={s.switchLabel}>Can view & process orders</Text>
                    <Switch
                      value={Boolean(staff.permissions.canViewOrders)}
                      onValueChange={handleToggleOrdersPerm}
                    />
                  </View>
                )}
              </ProfileSectionCard>
            </>
          )}

          {activeTab === 'employment' && (
            <>
              {staff.sensitiveFieldsRedacted && (
                <ProfilePrivacyNotice text="Pay rates are restricted to Directors and Masters." />
              )}
              <ProfileSectionCard title="Employment details">
                <ProfileKeyValueRow label="Employee ID" value={sp?.employeeId || '—'} />
                <ProfileKeyValueRow label="Position" value={sp?.position || '—'} />
                <ProfileKeyValueRow label="Department" value={sp?.department || '—'} />
                <ProfileKeyValueRow label="Employment status" value={sp?.employmentStatus || '—'} />
                <ProfileKeyValueRow label="Start date" value={sp?.startDate ? fmtDate(sp.startDate) : fmtDate(staff.createdAt)} />
                <ProfileKeyValueRow label="POS clock PIN" value={sp?.hasClockPin ? 'Configured' : 'Not set'} />
                <ProfileKeyValueRow
                  label="Training completed"
                  value={sp?.trainingCompletedList?.length ? sp.trainingCompletedList.join(', ') : 'None recorded'}
                  isLast
                />
              </ProfileSectionCard>

              <ProfileSectionCard title="Pay rate">
                <ProfileKeyValueRow
                  label="Base hourly rate"
                  value={
                    staff.sensitiveFieldsRedacted
                      ? 'Restricted (Directors only)'
                      : sp?.hourlyRateCents != null
                        ? `${fmtAUD(sp.hourlyRateCents)} / hr`
                        : 'Not set'
                  }
                  valueColor={staff.sensitiveFieldsRedacted ? ADMIN_COLORS.inkMuted : GREEN}
                  isLast
                />
              </ProfileSectionCard>
            </>
          )}

          {activeTab === 'schedule' && (
            <>
              <ProfileSectionCard
                title={`Availability & leave requests (${staff.availability.leaveRequests.length})`}
                subtitle={`${staff.availability.pendingLeaveCount} pending · ${staff.availability.approvedLeaveCount} approved`}
              >
                {staff.availability.leaveRequests.length === 0 ? (
                  <Text style={s.emptyText}>No leave or unavailability requests recorded.</Text>
                ) : (
                  staff.availability.leaveRequests.map((l, idx) => (
                    <View key={l.id} style={[s.listBlock, idx < staff.availability.leaveRequests.length - 1 && s.listBorder]}>
                      <View style={s.listRow}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={s.itemTitle}>
                            {l.type.toUpperCase()} · {l.startDate} → {l.endDate}
                          </Text>
                          <Text style={s.itemSub}>{l.reason}</Text>
                        </View>
                        <AdminStatusBadge
                          label={l.status}
                          tone={l.status === 'approved' ? 'success' : l.status === 'rejected' ? 'danger' : 'warning'}
                          size="sm"
                        />
                      </View>
                      {l.status === 'pending' && (
                        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                          <AdminButton label="Approve" size="sm" onPress={() => handleReviewLeave(l.id, true)} style={{ flex: 1 }} />
                          <AdminButton label="Reject" size="sm" variant="danger" onPress={() => handleReviewLeave(l.id, false)} style={{ flex: 1 }} />
                        </View>
                      )}
                    </View>
                  ))
                )}
              </ProfileSectionCard>

              <ProfileSectionCard
                title={`Rostered shifts (${staff.rosteredShifts.length})`}
                action={
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      onClose();
                      router.push({ pathname: '/(director)/timesheets', params: { tab: 'roster', userId: staff.id } } as any);
                    }}
                  >
                    <Text style={s.linkBtn}>Open Workforce →</Text>
                  </Pressable>
                }
              >
                {staff.rosteredShifts.length === 0 ? (
                  <Text style={s.emptyText}>No rostered shifts found.</Text>
                ) : (
                  staff.rosteredShifts.map((r, idx) => (
                    <View key={r.id} style={[s.listRow, { paddingVertical: 10 }, idx < staff.rosteredShifts.length - 1 && s.listBorder]}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={s.itemTitle}>{r.date} · {r.startTime} – {r.endTime}</Text>
                        <Text style={s.itemSub}>{r.role}{r.notes ? ` · ${r.notes}` : ''}</Text>
                      </View>
                      <AdminStatusBadge
                        label={r.isConfirmed ? 'Confirmed' : 'Unconfirmed'}
                        tone={r.isConfirmed ? 'success' : 'warning'}
                        size="sm"
                      />
                    </View>
                  ))
                )}
              </ProfileSectionCard>
            </>
          )}

          {activeTab === 'payroll' && (
            <>
              {staff.sensitiveFieldsRedacted && (
                <ProfilePrivacyNotice text="Payroll dollar figures are restricted to Directors and Masters. Hours worked remain visible." />
              )}

              <ProfileSectionCard title="Payroll history (weekly)">
                {staff.payrollHistory.length === 0 ? (
                  <Text style={s.emptyText}>No completed shifts for payroll yet.</Text>
                ) : (
                  staff.payrollHistory.map((wk, idx) => (
                    <View key={wk.weekStart} style={[s.listRow, { paddingVertical: 10 }, idx < staff.payrollHistory.length - 1 && s.listBorder]}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={s.itemTitle}>Week of {fmtDate(wk.weekStart)}</Text>
                        <Text style={s.itemSub}>
                          {wk.totalHours}h total ({wk.approvedHours}h approved) · {wk.shiftCount} shift{wk.shiftCount !== 1 ? 's' : ''}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={s.itemAmount}>
                          {wk.payRedacted ? 'Restricted' : fmtAUD(wk.grossPayCents ?? 0)}
                        </Text>
                        {!wk.payRedacted && (
                          <Text style={s.itemSub}>Approved: {fmtAUD(wk.approvedPayCents ?? 0)}</Text>
                        )}
                      </View>
                    </View>
                  ))
                )}
              </ProfileSectionCard>

              <ProfileSectionCard
                title={`Timesheets (${staff.timesheets.length})`}
                action={
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      onClose();
                      router.push({ pathname: '/(director)/timesheets', params: { tab: 'timesheets', userId: staff.id } } as any);
                    }}
                  >
                    <Text style={s.linkBtn}>Open Workforce →</Text>
                  </Pressable>
                }
              >
                {staff.timesheets.length === 0 ? (
                  <Text style={s.emptyText}>No timesheet entries recorded.</Text>
                ) : (
                  staff.timesheets.map((ts, idx) => (
                    <View key={ts.id} style={[s.listRow, { paddingVertical: 10 }, idx < staff.timesheets.length - 1 && s.listBorder]}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={s.itemTitle}>
                          {fmtDateTime(ts.clockIn)}{ts.clockOut ? ` → ${new Date(ts.clockOut).toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' })}` : ' (Active)'}
                        </Text>
                        <Text style={s.itemSub}>
                          {ts.storeName ? `${ts.storeName} · ` : ''}
                          {ts.paidMins != null ? `${(ts.paidMins / 60).toFixed(2)}h paid` : 'In progress'}
                          {ts.unpaidBreakMins > 0 ? ` (${ts.unpaidBreakMins}m break)` : ''}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 3 }}>
                        {ts.estimatedPayCents != null && (
                          <Text style={s.itemAmount}>{fmtAUD(ts.estimatedPayCents)}</Text>
                        )}
                        <AdminStatusBadge
                          label={ts.approvedAt ? 'Approved' : ts.clockOut ? 'Pending' : 'Active'}
                          tone={ts.approvedAt ? 'success' : ts.clockOut ? 'warning' : 'info'}
                          size="sm"
                        />
                      </View>
                    </View>
                  ))
                )}
              </ProfileSectionCard>
            </>
          )}
        </>
      ) : null}
    </PeopleProfileShell>
  );
}

const s = StyleSheet.create({
  linkBtn: { fontSize: 13, fontWeight: '600', color: BLUE },
  inputLabel: { fontSize: 12, fontWeight: '600', color: ADMIN_COLORS.inkMuted, marginBottom: -4 },
  input: {
    borderWidth: 1,
    borderColor: ADMIN_COLORS.border,
    borderRadius: ADMIN_RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: ADMIN_COLORS.ink,
    backgroundColor: ADMIN_COLORS.surfaceSubtle,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
  },
  switchLabel: { fontSize: 13, fontWeight: '500', color: ADMIN_COLORS.ink },
  listBlock: { paddingVertical: 10 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ADMIN_SPACING.md,
  },
  listBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: ADMIN_COLORS.borderSubtle,
  },
  itemTitle: { fontSize: 13, fontWeight: '600', color: ADMIN_COLORS.ink },
  itemSub: { fontSize: 11, color: ADMIN_COLORS.inkMuted },
  itemAmount: { fontSize: 13, fontWeight: '700', color: ADMIN_COLORS.navy },
  emptyText: { fontSize: 13, color: ADMIN_COLORS.inkMuted, paddingVertical: 8 },
});

export default StaffProfileViewModal;
