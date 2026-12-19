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
import { useAuth } from '@/context/AuthContext';
import {
  ADMIN_COLORS,
  ADMIN_RADII,
  ADMIN_SPACING,
  AMBER,
  BLUE,
  GREEN,
  RED,
} from '../directorColors';
import { AdminStatusBadge } from '../primitives/AdminStatusBadge';
import { AdminButton } from '../primitives/AdminButton';
import { WholesaleStatementModal } from '../WholesaleStatementModal';
import { PeopleProfileShell } from './PeopleProfileShell';
import {
  ProfileIdentityBanner,
  ProfileKeyValueRow,
  ProfileMetricStrip,
  ProfilePrivacyNotice,
  ProfileSectionCard,
} from './PeopleProfileComponents';
import { fmtAUD, fmtDate, fmtDateTime, formatPaymentTerms } from './peopleFormatters';

type WholesaleTab = 'overview' | 'orders' | 'payments' | 'pricing';

export interface WholesaleProfileModalProps {
  accountId: string | null;
  visible: boolean;
  onClose: () => void;
  onRefreshList?: () => void;
  onOpenCustomer?: (userId: string) => void;
  onOpenStaff?: (userId: string) => void;
}

export function WholesaleProfileModal({
  accountId,
  visible,
  onClose,
  onRefreshList,
  onOpenCustomer,
  onOpenStaff,
}: WholesaleProfileModalProps) {
  const qc = useQueryClient();
  const { user: viewer } = useAuth();
  const isDirectorOrMaster = viewer?.role === 'director' || viewer?.role === 'master';

  const [activeTab, setActiveTab] = useState<WholesaleTab>('overview');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showStatement, setShowStatement] = useState(false);

  // Editable fields
  const [companyName, setCompanyName] = useState('');
  const [abn, setAbn] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [accountsEmail, setAccountsEmail] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [businessHours, setBusinessHours] = useState('');
  const [deliveryFeeAud, setDeliveryFeeAud] = useState('');
  const [minOrderAud, setMinOrderAud] = useState('');
  const [creditEnabled, setCreditEnabled] = useState(false);
  const [creditLimitAud, setCreditLimitAud] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('pay_on_order');
  const [notes, setNotes] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [creditNotes, setCreditNotes] = useState('');

  const { data, isLoading, error, refetch, isRefetching } = useQuery({
    queryKey: ['people-wholesale-detail', accountId],
    queryFn: () => api.director.people.wholesaleDetail(accountId!),
    enabled: visible && Boolean(accountId),
  });

  const profile = data?.data;
  const account = profile?.account;
  const fin = profile?.financialSummary;

  useEffect(() => {
    if (!visible) {
      setActiveTab('overview');
      setEditing(false);
      setShowStatement(false);
    }
  }, [visible]);

  const startEdit = () => {
    if (!account) return;
    setCompanyName(account.companyName ?? '');
    setAbn(account.abn ?? '');
    setContactName(account.contactName ?? '');
    setPhone(account.phone ?? '');
    setEmail(account.email ?? '');
    setAccountsEmail(account.accountsEmail ?? '');
    setDeliveryAddress(account.deliveryAddress ?? '');
    setBusinessHours(account.businessHours ?? '');
    setDeliveryFeeAud(account.deliveryFeeCents ? String(account.deliveryFeeCents / 100) : '0');
    setMinOrderAud(account.minimumOrderCents ? String(account.minimumOrderCents / 100) : '0');
    setCreditEnabled(Boolean(account.creditEnabled));
    setCreditLimitAud(account.creditLimitCents ? String(account.creditLimitCents / 100) : '0');
    setPaymentTerms(account.paymentTerms ?? 'pay_on_order');
    setNotes(account.notes ?? '');
    setInternalNotes(account.internalNotes ?? '');
    setCreditNotes(account.creditNotes ?? '');
    setEditing(true);
  };

  const handleSave = async () => {
    if (!accountId) return;
    setSaving(true);
    try {
      const payload: Record<string, any> = {
        companyName: companyName.trim(),
        abn: abn.trim() || null,
        contactName: contactName.trim(),
        phone: phone.trim() || null,
        email: email.trim() || null,
        accountsEmail: accountsEmail.trim() || null,
        deliveryAddress: deliveryAddress.trim(),
        businessHours: businessHours.trim() || null,
        deliveryFeeCents: Math.max(0, Math.round((parseFloat(deliveryFeeAud) || 0) * 100)),
        minimumOrderCents: Math.max(0, Math.round((parseFloat(minOrderAud) || 0) * 100)),
        notes: notes.trim() || null,
      };
      if (isDirectorOrMaster) {
        payload.creditEnabled = creditEnabled;
        payload.creditLimitCents = Math.max(0, Math.round((parseFloat(creditLimitAud) || 0) * 100));
        payload.paymentTerms = paymentTerms.trim() || 'pay_on_order';
        payload.internalNotes = internalNotes.trim() || null;
        payload.creditNotes = creditNotes.trim() || null;
      }
      await api.director.updateWholesale(accountId, payload);
      setEditing(false);
      await refetch();
      qc.invalidateQueries({ queryKey: ['people-wholesale-list'] });
      qc.invalidateQueries({ queryKey: ['director-users'] });
      onRefreshList?.();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to update wholesale account.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (status: 'approved' | 'pending' | 'rejected') => {
    if (!accountId) return;
    try {
      await api.director.setWholesaleStatus(accountId, status);
      await refetch();
      qc.invalidateQueries({ queryKey: ['people-wholesale-list'] });
      qc.invalidateQueries({ queryKey: ['people-summary'] });
      onRefreshList?.();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleOverflow = () => {
    if (!account || !accountId) return;
    const options: Array<{ text: string; style?: 'cancel' | 'destructive' | 'default'; onPress?: () => void }> = [
      { text: 'Edit account details', onPress: startEdit },
      {
        text: 'Change approval status',
        onPress: () =>
          Alert.alert('Approval Status', undefined, [
            { text: 'Approve', onPress: () => handleStatusChange('approved') },
            { text: 'Mark Pending', onPress: () => handleStatusChange('pending') },
            { text: 'Reject', style: 'destructive', onPress: () => handleStatusChange('rejected') },
            { text: 'Cancel', style: 'cancel' },
          ]),
      },
    ];
    if (isDirectorOrMaster) {
      options.push({
        text: 'View Account Statement',
        onPress: () => setShowStatement(true),
      });
    }
    options.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert(account.companyName, 'Wholesale account actions', options);
  };

  const tabs = [
    { key: 'overview' as const, label: 'Overview' },
    { key: 'orders' as const, label: 'Orders & Invoices', count: profile?.orders?.length },
    { key: 'payments' as const, label: 'Payments', count: profile?.payments?.length },
    { key: 'pricing' as const, label: 'Pricing & Notes' },
  ];

  const statusTone = account?.isSuspended
    ? ('danger' as const)
    : account?.status === 'approved'
      ? ('success' as const)
      : account?.status === 'rejected'
        ? ('danger' as const)
        : ('warning' as const);

  const statusLabel = account?.isSuspended
    ? 'Suspended'
    : account?.status === 'approved'
      ? 'Approved'
      : account?.status === 'rejected'
        ? 'Rejected'
        : 'Pending';

  return (
    <>
      <PeopleProfileShell
        visible={visible}
        onClose={onClose}
        headerTitle="Wholesale Account"
        name={account?.companyName ?? 'Wholesale Account'}
        subtitle={
          account
            ? `${account.contactName || profile?.user?.name || '—'}${account.abn ? ` · ABN ${account.abn}` : ''}`
            : undefined
        }
        avatarBg="#DCFCE7"
        avatarColor="#166534"
        badges={
          account
            ? [
                { label: statusLabel, tone: statusTone },
                ...(profile?.pricing?.tier
                  ? [{ label: profile.pricing.tier.name, tone: 'info' as const }]
                  : []),
              ]
            : []
        }
        headerRight={
          account ? (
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
        {profile && account && fin ? (
          <>
            <ProfileIdentityBanner
              linked={profile.linkedAccounts}
              currentContext="wholesale"
              onOpenCustomer={(uid) => {
                onClose();
                onOpenCustomer?.(uid);
              }}
              onOpenStaff={(uid) => {
                onClose();
                onOpenStaff?.(uid);
              }}
            />

            {activeTab === 'overview' && (
              <>
                <ProfileMetricStrip
                  metrics={[
                    {
                      label: 'Outstanding',
                      value: fmtAUD(fin.outstandingBalanceCents),
                      accent: fin.outstandingBalanceCents > 0 ? AMBER : GREEN,
                    },
                    {
                      label: 'Overdue',
                      value: fmtAUD(fin.overdueCents),
                      accent: fin.overdueCents > 0 ? RED : ADMIN_COLORS.inkMuted,
                    },
                    { label: 'Total ordered', value: fmtAUD(fin.totalOrderedCents) },
                    { label: 'Orders', value: String(fin.orderCount) },
                  ]}
                />

                {account.status === 'pending' && (
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <AdminButton label="Approve Account" onPress={() => handleStatusChange('approved')} style={{ flex: 1 }} />
                    <AdminButton label="Reject" variant="danger" onPress={() => handleStatusChange('rejected')} style={{ flex: 1 }} />
                  </View>
                )}

                {isDirectorOrMaster && (
                  <AdminButton
                    label="View Account Statement"
                    variant="secondary"
                    icon="file-text"
                    onPress={() => setShowStatement(true)}
                  />
                )}

                <ProfileSectionCard
                  title="Business details"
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
                      <Text style={s.inputLabel}>Company name</Text>
                      <TextInput style={s.input} value={companyName} onChangeText={setCompanyName} />
                      <Text style={s.inputLabel}>ABN</Text>
                      <TextInput style={s.input} value={abn} onChangeText={setAbn} />
                      <Text style={s.inputLabel}>Primary contact</Text>
                      <TextInput style={s.input} value={contactName} onChangeText={setContactName} />
                      <Text style={s.inputLabel}>Phone</Text>
                      <TextInput style={s.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
                      <Text style={s.inputLabel}>Email</Text>
                      <TextInput style={s.input} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
                      <Text style={s.inputLabel}>Accounts / Invoicing email</Text>
                      <TextInput style={s.input} value={accountsEmail} onChangeText={setAccountsEmail} autoCapitalize="none" keyboardType="email-address" />
                      <Text style={s.inputLabel}>Delivery address</Text>
                      <TextInput style={s.input} value={deliveryAddress} onChangeText={setDeliveryAddress} />
                      <Text style={s.inputLabel}>Business hours</Text>
                      <TextInput style={s.input} value={businessHours} onChangeText={setBusinessHours} />
                      <Text style={s.inputLabel}>Delivery fee ($ AUD)</Text>
                      <TextInput style={s.input} value={deliveryFeeAud} onChangeText={setDeliveryFeeAud} keyboardType="decimal-pad" />
                      <Text style={s.inputLabel}>Minimum order ($ AUD)</Text>
                      <TextInput style={s.input} value={minOrderAud} onChangeText={setMinOrderAud} keyboardType="decimal-pad" />
                      <Text style={s.inputLabel}>Account notes</Text>
                      <TextInput style={s.input} value={notes} onChangeText={setNotes} multiline />
                      {isDirectorOrMaster && (
                        <>
                          <View style={s.switchRow}>
                            <Text style={s.switchLabel}>Credit account enabled</Text>
                            <Switch value={creditEnabled} onValueChange={setCreditEnabled} />
                          </View>
                          <Text style={s.inputLabel}>Credit limit ($ AUD)</Text>
                          <TextInput style={s.input} value={creditLimitAud} onChangeText={setCreditLimitAud} keyboardType="decimal-pad" />
                          <Text style={s.inputLabel}>Payment terms (pay_on_order, net_7, net_14, net_30)</Text>
                          <TextInput style={s.input} value={paymentTerms} onChangeText={setPaymentTerms} autoCapitalize="none" />
                          <Text style={s.inputLabel}>Internal notes (directors only)</Text>
                          <TextInput style={s.input} value={internalNotes} onChangeText={setInternalNotes} multiline />
                          <Text style={s.inputLabel}>Credit notes (directors only)</Text>
                          <TextInput style={s.input} value={creditNotes} onChangeText={setCreditNotes} multiline />
                        </>
                      )}
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                        <AdminButton label="Cancel" variant="secondary" onPress={() => setEditing(false)} style={{ flex: 1 }} />
                        <AdminButton label={saving ? 'Saving…' : 'Save'} onPress={handleSave} disabled={saving} style={{ flex: 1 }} />
                      </View>
                    </View>
                  ) : (
                    <>
                      <ProfileKeyValueRow label="Company" value={account.companyName} />
                      <ProfileKeyValueRow label="ABN" value={account.abn || '—'} />
                      <ProfileKeyValueRow label="Delivery address" value={account.deliveryAddress || '—'} />
                      <ProfileKeyValueRow label="Business hours" value={account.businessHours || '—'} />
                      <ProfileKeyValueRow label="Delivery fee" value={fmtAUD(account.deliveryFeeCents ?? 0)} />
                      <ProfileKeyValueRow label="Minimum order" value={fmtAUD(account.minimumOrderCents ?? 0)} />
                      <ProfileKeyValueRow label="Created" value={fmtDate(account.createdAt)} isLast />
                    </>
                  )}
                </ProfileSectionCard>

                <ProfileSectionCard title="Associated contacts">
                  {profile.contacts.map((c, idx) => (
                    <View key={`${c.role}-${idx}`} style={[s.listItem, idx < profile.contacts.length - 1 && s.listBorder]}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={s.itemTitle}>{c.name}</Text>
                        <Text style={s.itemSub}>{c.role}</Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 2 }}>
                        {c.email ? <Text style={s.itemSub}>{c.email}</Text> : null}
                        {c.phone ? <Text style={s.itemSub}>{c.phone}</Text> : null}
                      </View>
                    </View>
                  ))}
                </ProfileSectionCard>
              </>
            )}

            {activeTab === 'orders' && (
              <>
                <ProfileSectionCard title="Receivables summary">
                  <ProfileKeyValueRow label="Outstanding balance" value={fmtAUD(fin.outstandingBalanceCents)} valueColor={fin.outstandingBalanceCents > 0 ? AMBER : GREEN} />
                  <ProfileKeyValueRow label="Current (not overdue)" value={fmtAUD(fin.currentCents)} />
                  <ProfileKeyValueRow label="Overdue" value={fmtAUD(fin.overdueCents)} valueColor={fin.overdueCents > 0 ? RED : undefined} />
                  <ProfileKeyValueRow label="Unpaid invoices" value={String(fin.unpaidInvoiceCount)} isLast />
                </ProfileSectionCard>

                <ProfileSectionCard title={`Orders & invoices (${profile.invoices.length})`}>
                  {profile.invoices.length === 0 ? (
                    <Text style={s.emptyText}>No wholesale orders yet.</Text>
                  ) : (
                    profile.invoices.map((inv, idx) => (
                      <View key={inv.id} style={[s.listItem, idx < profile.invoices.length - 1 && s.listBorder]}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={s.itemTitle}>
                            {inv.invoiceNumber}{inv.poReference ? ` · PO ${inv.poReference}` : ''}
                          </Text>
                          <Text style={s.itemSub}>
                            {fmtDate(inv.createdAt)}{inv.invoiceDueDate ? ` · Due ${fmtDate(inv.invoiceDueDate)}` : ''}
                          </Text>
                        </View>
                        <View style={{ alignItems: 'flex-end', gap: 3 }}>
                          <Text style={s.itemAmount}>{fmtAUD(inv.totalCents)}</Text>
                          <AdminStatusBadge
                            label={inv.isPaid ? 'Paid' : inv.status.replace(/_/g, ' ')}
                            tone={inv.isPaid ? 'success' : inv.status === 'cancelled' ? 'danger' : 'warning'}
                            size="sm"
                          />
                        </View>
                      </View>
                    ))
                  )}
                </ProfileSectionCard>
              </>
            )}

            {activeTab === 'payments' && (
              <>
                <ProfileSectionCard title="Payment totals">
                  <ProfileKeyValueRow label="Total paid" value={fmtAUD(fin.totalPaidCents)} valueColor={GREEN} />
                  <ProfileKeyValueRow label="Settled invoices" value={String(profile.payments.length)} isLast />
                </ProfileSectionCard>

                <ProfileSectionCard title="Payment history">
                  {profile.payments.length === 0 ? (
                    <Text style={s.emptyText}>No recorded payments yet.</Text>
                  ) : (
                    profile.payments.map((p, idx) => (
                      <View key={p.id} style={[s.listItem, idx < profile.payments.length - 1 && s.listBorder]}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={s.itemTitle}>{p.invoiceNumber}</Text>
                          <Text style={s.itemSub}>
                            Paid {fmtDateTime(p.paidAt)} · {(p.paymentMethodType ?? 'payment').replace(/_/g, ' ')}
                          </Text>
                        </View>
                        <Text style={[s.itemAmount, { color: GREEN }]}>{fmtAUD(p.amountCents)}</Text>
                      </View>
                    ))
                  )}
                </ProfileSectionCard>

                {fin.financialTermsRedacted ? (
                  <ProfilePrivacyNotice text="Saved wholesale payment cards are restricted to Directors and Masters." />
                ) : profile.savedCards.length > 0 ? (
                  <ProfileSectionCard title="Saved payment cards">
                    {profile.savedCards.map((c, idx) => (
                      <ProfileKeyValueRow
                        key={c.id}
                        label={`${c.brand} •••• ${c.last4}`}
                        value={`Exp ${c.expMonth}/${c.expYear}`}
                        isLast={idx === profile.savedCards.length - 1}
                      />
                    ))}
                  </ProfileSectionCard>
                ) : null}
              </>
            )}

            {activeTab === 'pricing' && (
              <>
                {profile.pricing.redacted ? (
                  <ProfilePrivacyNotice text="Wholesale credit limits, payment terms, pricing tiers, and internal notes are restricted to Directors and Masters." />
                ) : (
                  <>
                    <ProfileSectionCard title="Credit & payment terms">
                      <ProfileKeyValueRow label="Payment terms" value={formatPaymentTerms(account.paymentTerms)} />
                      <ProfileKeyValueRow label="Credit account" value={account.creditEnabled ? 'Enabled' : 'Pay on order'} />
                      <ProfileKeyValueRow label="Credit limit" value={fin.creditLimitCents != null ? fmtAUD(fin.creditLimitCents) : '—'} />
                      <ProfileKeyValueRow label="Available credit" value={fin.availableCreditCents != null ? fmtAUD(fin.availableCreditCents) : '—'} isLast />
                    </ProfileSectionCard>

                    <ProfileSectionCard title="Pricing arrangements">
                      <ProfileKeyValueRow label="Pricing tier" value={profile.pricing.tier?.name ?? profile.pricing.pricingTierLabel ?? 'Standard'} />
                      <ProfileKeyValueRow
                        label="Tier default discount"
                        value={profile.pricing.tier ? `${profile.pricing.tier.defaultDiscountPct}%` : '—'}
                      />
                      <ProfileKeyValueRow
                        label="Custom pricing"
                        value={profile.pricing.customPricingEnabled ? 'Enabled' : 'Standard'}
                        isLast={profile.pricing.customOverrides.length === 0}
                      />
                      {profile.pricing.customOverrides.map((ov, idx) => (
                        <ProfileKeyValueRow
                          key={ov.id}
                          label={ov.productName || ov.category || 'Custom override'}
                          value={
                            ov.unitPriceCents != null
                              ? fmtAUD(ov.unitPriceCents)
                              : ov.discountPct != null
                                ? `${ov.discountPct}% off`
                                : 'Active'
                          }
                          isLast={idx === profile.pricing.customOverrides.length - 1}
                        />
                      ))}
                    </ProfileSectionCard>
                  </>
                )}

                <ProfileSectionCard title="Account notes">
                  <ProfileKeyValueRow label="Customer notes" value={profile.notes.customerNotes || '—'} isLast={profile.notes.redacted} />
                  {!profile.notes.redacted && (
                    <>
                      <ProfileKeyValueRow label="Internal notes" value={profile.notes.internalNotes || '—'} />
                      <ProfileKeyValueRow label="Credit notes" value={profile.notes.creditNotes || '—'} isLast />
                    </>
                  )}
                </ProfileSectionCard>
              </>
            )}
          </>
        ) : null}
      </PeopleProfileShell>

      {showStatement && (
        <WholesaleStatementModal
          visible={showStatement}
          onClose={() => setShowStatement(false)}
        />
      )}
    </>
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
    paddingVertical: 6,
  },
  switchLabel: { fontSize: 13, fontWeight: '500', color: ADMIN_COLORS.ink },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ADMIN_SPACING.md,
    paddingVertical: 10,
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

export default WholesaleProfileModal;
