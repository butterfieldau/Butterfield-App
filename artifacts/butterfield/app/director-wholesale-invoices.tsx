import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable,
  RefreshControl, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useRefreshControl } from '@/hooks/useRefreshControl';
import { DirectorStandaloneScreen } from '@/components/DirectorStandaloneScreen';
import { normalizeOrderItems } from '@/lib/orderItems';
import { Badge, Button, Card, Dropdown, Empty, Hero, Loading, Row } from '@/components/director/kit';
import * as T from '@/components/director/kit/theme';

const { BLUE, BG, CARD, TEXT, MUTED, BORDER, RED, GREEN } = T;

const PAYMENT_TERMS_LABELS: Record<string, string> = {
  net_7:  'NET 7',
  net_14: 'NET 14',
  net_30: 'NET 30',
  net_60: 'NET 60',
};

type FilterTab = 'All' | 'Unpaid' | 'Overdue' | 'Paid';

// ── Helpers ───────────────────────────────────────────────────────────────────

function deriveStatus(order: any): 'paid' | 'overdue' | 'unpaid' {
  if (
    order.isPaid ||
    String(order.stripePaymentStatus ?? '').toLowerCase() === 'paid' ||
    String(order.invoiceStatus ?? '').toLowerCase() === 'paid'
  ) return 'paid';

  const invoiceStatus = String(order.invoiceStatus ?? '').toLowerCase();
  if (invoiceStatus === 'overdue') return 'overdue';

  const dueAt = order.invoiceDueDate ? new Date(order.invoiceDueDate) : null;
  if (dueAt && dueAt < new Date()) return 'overdue';

  return 'unpaid';
}

function formatDate(raw: string | Date | null | undefined): string {
  if (!raw) return '—';
  return new Date(raw).toLocaleDateString('en-AU', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatAUD(cents: number): string {
  return `$${(cents / 100).toLocaleString('en-AU', { minimumFractionDigits: 2 })}`;
}

function invoiceNumber(order: any): string {
  return order.invoiceNumber ?? order.poReference ?? `INV-${String(order.id).slice(0, 8).toUpperCase()}`;
}

function getLines(order: any) {
  const items = normalizeOrderItems(order?.items);
  if (items.length > 0) {
    return items.map((item: any) => ({
      description: item.name,
      qty:         item.quantity,
      unitPrice:   item.unitPriceCents / 100,
    }));
  }
  return [{ description: 'Wholesale Order', qty: 1, unitPrice: (order?.totalCents ?? 0) / 100 }];
}

// ── Status badge ─────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: 'paid' | 'overdue' | 'unpaid' }) {
  return <Badge label={status === 'paid' ? 'Paid' : status === 'overdue' ? 'Overdue' : 'Unpaid'} tone={status === 'paid' ? 'green' : status === 'overdue' ? 'red' : 'amber'} />;
}

// ── Detail Modal ──────────────────────────────────────────────────────────────

function DetailModal({
  order,
  onClose,
  onMarkPaid,
  marking,
  onSendReminder,
  sendingReminder,
}: {
  order: any | null;
  onClose: () => void;
  onMarkPaid: (id: string) => void;
  marking: boolean;
  onSendReminder: (id: string) => void;
  sendingReminder: boolean;
}) {
  const insets = useSafeAreaInsets();
  if (!order) return null;

  const status       = deriveStatus(order);
  const lines        = getLines(order);
  const total        = (order.totalCents ?? 0) / 100;
  const deliveryFee  = (order.deliveryFeeCents ?? 0) / 100;
  const productTotal = total - deliveryFee;
  const gst          = total / 11;
  const excGst       = productTotal / 1.1;

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: BG }}>
        {/* Header */}
        <View style={[mdl.header, { paddingTop: insets.top + 8 }]}>
          <Pressable onPress={onClose} style={mdl.closeBtn}>
            <Feather name="x" size={20} color={TEXT} />
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={mdl.title}>{invoiceNumber(order)}</Text>
            <Text style={mdl.subtitle}>{order.companyName}</Text>
          </View>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
          {/* Overdue banner */}
          {status === 'overdue' && (
            <View style={mdl.overdueBanner}>
              <Feather name="alert-circle" size={15} color={RED} />
              <Text style={{ color: RED, fontWeight: '600', fontSize: 13, flex: 1 }}>
                This invoice is overdue
              </Text>
            </View>
          )}

          {/* Status card */}
          <View style={mdl.card}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View>
                <Text style={mdl.sectionTitle}>Invoice Status</Text>
                <Text style={[mdl.sub, status === 'overdue' && { color: RED }]}>
                  Due {formatDate(order.invoiceDueDate)}
                </Text>
                {!!(order.paymentTerms) && (
                  <Text style={mdl.sub}>
                    Terms: {PAYMENT_TERMS_LABELS[order.paymentTerms] ?? order.paymentTerms}
                  </Text>
                )}
              </View>
              <StatusBadge status={status} />
            </View>
          </View>

          {/* Billing */}
          <View style={mdl.card}>
            <Text style={[mdl.sectionTitle, { marginBottom: 4 }]}>Billing Details</Text>
            <InfoRow label="Company"    value={order.companyName} />
            {!!order.abn             && <InfoRow label="ABN"        value={order.abn} />}
            {!!order.accountsEmail   && <InfoRow label="Accounts"   value={order.accountsEmail} />}
            {!!order.deliveryAddress && <InfoRow label="Address"    value={order.deliveryAddress} last />}
          </View>

          {/* Line items */}
          <View style={mdl.card}>
            <Text style={[mdl.sectionTitle, { marginBottom: 4 }]}>Items ({lines.length})</Text>
            {lines.map((line: any, i: number) => (
              <View key={i} style={{
                flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 10,
                borderBottomWidth: i < lines.length - 1 ? 1 : 0, borderBottomColor: BORDER, gap: 10,
              }}>
                <View style={mdl.qtyBadge}>
                  <Text style={mdl.qtyText}>{line.qty}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: TEXT, fontWeight: '500', fontSize: 13 }}>{line.description}</Text>
                  <Text style={{ color: MUTED, fontSize: 11, marginTop: 2 }}>${line.unitPrice.toFixed(2)} each</Text>
                </View>
                <Text style={{ color: TEXT, fontWeight: '600', fontSize: 13 }}>
                  ${(line.qty * line.unitPrice).toFixed(2)}
                </Text>
              </View>
            ))}
          </View>

          {/* Totals */}
          <View style={mdl.card}>
            <Text style={[mdl.sectionTitle, { marginBottom: 8 }]}>Invoice Total</Text>
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: MUTED, fontSize: 13 }}>Products (ex. GST)</Text>
                <Text style={{ color: TEXT, fontSize: 13 }}>${excGst.toFixed(2)}</Text>
              </View>
              {deliveryFee > 0 && (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: MUTED, fontSize: 13 }}>Delivery charge</Text>
                  <Text style={{ color: TEXT, fontSize: 13 }}>${deliveryFee.toFixed(2)}</Text>
                </View>
              )}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: MUTED, fontSize: 13 }}>GST (10%)</Text>
                <Text style={{ color: MUTED, fontSize: 13 }}>${gst.toFixed(2)}</Text>
              </View>
              <View style={{ height: 1, backgroundColor: BORDER }} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: TEXT, fontWeight: '700', fontSize: 15 }}>Total (AUD)</Text>
                <Text style={{ color: BLUE, fontWeight: '700', fontSize: 15 }}>
                  {formatAUD(order.totalCents ?? 0)}
                </Text>
              </View>
            </View>
          </View>

          {/* Order details */}
          <View style={mdl.card}>
            <Text style={[mdl.sectionTitle, { marginBottom: 4 }]}>Order Details</Text>
            <InfoRow label="Invoice #"  value={invoiceNumber(order)} />
            <InfoRow label="Issued"     value={formatDate(order.createdAt)} />
            {!!order.poReference && <InfoRow label="PO Ref" value={order.poReference} />}
            <InfoRow label="Order #"    value={String(order.id).slice(0, 8).toUpperCase()} last />
          </View>

          {/* Action buttons */}
          {status !== 'paid' && (
            <View style={{ gap: 10 }}>
              {/* Send Reminder */}
              <Pressable
                onPress={() => {
                  const email = order.accountsEmail || order.contactEmail;
                  const emailNote = email ? `\n\nEmail will be sent to: ${email}` : '\n\nNo accounts email on file — add one in account settings first.';
                  Alert.alert(
                    'Send Payment Reminder',
                    `Send a ${status === 'overdue' ? 'overdue notice' : 'payment reminder'} for ${invoiceNumber(order)} (${formatAUD(order.totalCents ?? 0)})?${emailNote}`,
                    [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Send Email', style: 'default', onPress: () => onSendReminder(order.id) },
                    ],
                  );
                }}
                disabled={sendingReminder}
                style={({ pressed }) => [mdl.reminderBtn, { opacity: pressed || sendingReminder ? 0.7 : 1 }]}
              >
                {sendingReminder
                  ? <ActivityIndicator size="small" color={BLUE} />
                  : <Feather name="send" size={15} color={BLUE} />
                }
                <Text style={mdl.reminderText}>{sendingReminder ? 'Sending…' : 'Send Reminder Email'}</Text>
              </Pressable>

              {/* Mark as Paid */}
              <Pressable
                onPress={() => onMarkPaid(order.id)}
                disabled={marking}
                style={({ pressed }) => [mdl.markPaidBtn, { opacity: pressed || marking ? 0.7 : 1 }]}
              >
                {marking
                  ? <ActivityIndicator size="small" color={CARD} />
                  : <Feather name="check-circle" size={16} color={CARD} />
                }
                <Text style={mdl.markPaidText}>{marking ? 'Marking…' : 'Mark as Paid'}</Text>
              </Pressable>
            </View>
          )}

          {status === 'paid' && (
            <View style={mdl.paidConfirm}>
              <Feather name="check-circle" size={16} color={GREEN} />
              <Text style={{ color: GREEN, fontWeight: '600', fontSize: 14 }}>
                Paid {order.paidAt ? formatDate(order.paidAt) : ''}
              </Text>
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

function InfoRow({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={{
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
      paddingVertical: 9, borderBottomWidth: last ? 0 : 1, borderBottomColor: BORDER,
    }}>
      <Text style={{ color: MUTED, fontSize: 13 }}>{label}</Text>
      <Text style={{ color: TEXT, fontWeight: '500', fontSize: 13, maxWidth: '58%', textAlign: 'right' }}>{value}</Text>
    </View>
  );
}

// ── Mark Paid Modal ───────────────────────────────────────────────────────────

function MarkPaidModal({
  order,
  onClose,
  onConfirm,
  confirming,
}: {
  order: any | null;
  onClose: () => void;
  onConfirm: (orderId: string, paymentReference?: string) => void;
  confirming: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [ref, setRef] = useState('');
  React.useEffect(() => { setRef(''); }, [order?.id]);
  if (!order) return null;
  return (
    <Modal visible animationType="fade" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }}
      >
        <View style={[mpd.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={mpd.handle} />
          <Text style={mpd.title}>Mark as Paid</Text>
          <Text style={mpd.subtitle}>
            {invoiceNumber(order)} · {order.companyName}
          </Text>
          <Text style={mpd.amount}>{formatAUD(order.totalCents ?? 0)}</Text>

          <Text style={mpd.label}>Payment Reference (optional)</Text>
          <TextInput
            style={mpd.input}
            placeholder="e.g. EFT receipt 20240610, BSB transfer"
            placeholderTextColor={MUTED}
            value={ref}
            onChangeText={setRef}
            returnKeyType="done"
            autoCapitalize="none"
          />

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [mpd.cancelBtn, { opacity: pressed ? 0.7 : 1 }]}
            >
              <Text style={mpd.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={() => onConfirm(order.id, ref.trim() || undefined)}
              disabled={confirming}
              style={({ pressed }) => [mpd.confirmBtn, { opacity: pressed || confirming ? 0.7 : 1, flex: 2 }]}
            >
              {confirming
                ? <ActivityIndicator size="small" color={CARD} />
                : <Feather name="check-circle" size={16} color={CARD} />
              }
              <Text style={mpd.confirmText}>{confirming ? 'Marking…' : 'Mark as Paid'}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Main Screen ───────────────────────────────────────────────────────────────

const FILTER_TABS: FilterTab[] = ['All', 'Unpaid', 'Overdue', 'Paid'];

export default function DirectorWholesaleInvoices() {
  const queryClient = useQueryClient();
  const { orderId: deepLinkOrderId } = useLocalSearchParams<{ orderId?: string }>();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['director-wholesale-invoices'],
    queryFn:  api.director.wholesaleInvoicesList,
    retry: 1,
  });
  const { refreshing, onRefresh } = useRefreshControl(refetch);

  const markPaidMutation = useMutation({
    mutationFn: ({ orderId, paymentReference }: { orderId: string; paymentReference?: string }) =>
      api.director.markWholesaleInvoicePaid(orderId, paymentReference),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['director-wholesale-invoices'] });
      setSelectedOrder(null);
      setMarkPaidTarget(null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const sentTo = (res as any)?.sentTo;
      if (sentTo) {
        Alert.alert('Invoice Marked as Paid', `Confirmation email sent to ${sentTo}.`);
      } else {
        Alert.alert('Invoice Marked as Paid', 'Invoice updated. No accounts email on file — no confirmation sent.');
      }
    },
    onError: () => Alert.alert('Error', 'Could not mark invoice as paid. Please try again.'),
  });

  const sendReminderMutation = useMutation({
    mutationFn: (orderId: string) => api.director.sendInvoiceReminder(orderId),
    onSuccess: (res) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Reminder Sent', `Payment reminder email sent to ${res.sentTo}`);
    },
    onError: () => Alert.alert('Error', 'Could not send reminder. Check the Resend integration is connected.'),
  });

  const [filter, setFilter]               = useState<FilterTab>('All');
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [markPaidTarget, setMarkPaidTarget] = useState<any | null>(null);

  const rawOrders: any[] = data?.data ?? [];

  // Deep-link: when arriving via a notification tap, auto-open the matching invoice.
  // Use a ref so we only trigger once even if data refreshes later.
  const autoOpenedRef = useRef(false);
  useEffect(() => {
    if (!deepLinkOrderId || autoOpenedRef.current || !rawOrders.length) return;
    const match = rawOrders.find((o) => o.id === deepLinkOrderId);
    if (match) {
      autoOpenedRef.current = true;
      setSelectedOrder(match);
    }
  }, [deepLinkOrderId, rawOrders]);

  const unpaidOrders   = rawOrders.filter((o) => deriveStatus(o) !== 'paid');
  const overdueOrders  = rawOrders.filter((o) => deriveStatus(o) === 'overdue');
  const outstandingCents = unpaidOrders.reduce((s, o) => s + (o.totalCents ?? 0), 0);

  const filtered = rawOrders.filter((o) => {
    const s = deriveStatus(o);
    if (filter === 'All')    return true;
    if (filter === 'Unpaid') return s === 'unpaid';
    if (filter === 'Overdue') return s === 'overdue';
    if (filter === 'Paid')   return s === 'paid';
    return true;
  });

  const countFor = (tab: FilterTab) => {
    if (tab === 'All')    return rawOrders.length;
    if (tab === 'Unpaid') return rawOrders.filter((o) => deriveStatus(o) === 'unpaid').length;
    if (tab === 'Overdue') return overdueOrders.length;
    return rawOrders.filter((o) => deriveStatus(o) === 'paid').length;
  };

  return (
    <DirectorStandaloneScreen title="Invoices" subtitle="Wholesale">
      {/* Mark Paid Modal */}
      <MarkPaidModal
        order={markPaidTarget}
        onClose={() => setMarkPaidTarget(null)}
        onConfirm={(orderId, paymentReference) => markPaidMutation.mutate({ orderId, paymentReference })}
        confirming={markPaidMutation.isPending}
      />

      {/* Detail Modal */}
      <DetailModal
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
        onMarkPaid={(id) => {
          // iOS cannot show two modals simultaneously — dismiss the detail sheet
          // first, then open the confirmation sheet after the animation completes.
          const order = rawOrders.find((o) => o.id === id);
          setSelectedOrder(null);
          setTimeout(() => setMarkPaidTarget(order ?? null), 380);
        }}
        marking={markPaidMutation.isPending}
        onSendReminder={(id) => sendReminderMutation.mutate(id)}
        sendingReminder={sendReminderMutation.isPending}
      />

      <View style={{ paddingHorizontal: 18, paddingTop: 8, gap: 12 }}>
        <Hero label="Outstanding" value={formatAUD(outstandingCents)} pairs={[
          { label: 'Unpaid', value: String(unpaidOrders.length) },
          { label: 'Overdue', value: String(overdueOrders.length) },
        ]} />
        <Dropdown
          items={FILTER_TABS.map((tab) => ({ key: tab, label: `${tab}${countFor(tab) > 0 ? ` · ${countFor(tab)}` : ''}` }))}
          value={filter}
          onChange={(tab) => setFilter(tab)}
        />
      </View>
      {isLoading ? <Loading /> : (
        <FlatList
          data={filtered}
          keyExtractor={(o) => o.id}
          contentContainerStyle={{ padding: 18, gap: 10, paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BLUE} />}
          ListEmptyComponent={
            <Empty
              icon="file-text"
              title={filter === 'All' ? 'No NET-account invoices found' : `No ${filter.toLowerCase()} invoices`}
              text={filter === 'All' ? 'Invoices appear here when wholesale accounts have NET payment terms.' : undefined}
            />
          }
          renderItem={({ item: order }) => {
            const status = deriveStatus(order);
            const isOverdue = status === 'overdue';
            return (
              <Card>
                <Row
                  first
                  title={order.companyName}
                  subtitle={`${invoiceNumber(order)} · Due ${formatDate(order.invoiceDueDate)}${order.paymentTerms ? ` · ${PAYMENT_TERMS_LABELS[order.paymentTerms] ?? order.paymentTerms}` : ''}`}
                  icon="file-text"
                  tone={status === 'paid' ? 'green' : isOverdue ? 'red' : 'amber'}
                  value={formatAUD(order.totalCents ?? 0)}
                  badge={{ label: status === 'paid' ? 'Paid' : isOverdue ? 'Overdue' : 'Unpaid', tone: status === 'paid' ? 'green' : isOverdue ? 'red' : 'amber' }}
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setSelectedOrder(order); }}
                />
                {status !== 'paid' ? (
                  <View style={{ paddingHorizontal: 16, paddingBottom: 12, paddingTop: 4 }}>
                    <Button title="Mark as Paid" icon="check-circle" kind="secondary" onPress={() => setMarkPaidTarget(order)} />
                  </View>
                ) : null}
              </Card>
            );
          }}
        />
      )}
    </DirectorStandaloneScreen>
  );
}

// Modal presentation follows the same shared palette as the rest of Director.
const mdl = StyleSheet.create({
  header:        { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 14, backgroundColor: CARD, borderBottomWidth: 1, borderBottomColor: BORDER },
  closeBtn:      { width: 36, height: 36, borderRadius: 18, backgroundColor: BG, alignItems: 'center', justifyContent: 'center' },
  title:         { fontSize: 16, fontWeight: '700', color: TEXT },
  subtitle:      { fontSize: 12, color: MUTED, marginTop: 2 },
  card:          { backgroundColor: CARD, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: BORDER },
  sectionTitle:  { fontSize: 11, fontWeight: '600', color: MUTED, textTransform: 'uppercase', letterSpacing: 0.5 },
  sub:           { fontSize: 12, color: MUTED, marginTop: 3 },
  overdueBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: T.RED_SOFT, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: T.RED_SOFT },
  qtyBadge:      { width: 30, height: 30, borderRadius: 8, backgroundColor: T.BLUE_SOFT, alignItems: 'center', justifyContent: 'center' },
  qtyText:       { color: BLUE, fontWeight: '700', fontSize: 12 },
  reminderBtn:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: T.BLUE_SOFT, borderRadius: 12, padding: 15, borderWidth: 1, borderColor: T.BLUE_SOFT },
  reminderText:  { color: BLUE, fontWeight: '600', fontSize: 15 },
  markPaidBtn:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: GREEN, borderRadius: 12, padding: 15 },
  markPaidText:  { color: T.CARD, fontWeight: '700', fontSize: 15 },
  paidConfirm:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: T.GREEN_SOFT, borderRadius: 12, padding: 15, borderWidth: 1, borderColor: T.GREEN_SOFT },
});

const mpd = StyleSheet.create({
  sheet:      { backgroundColor: CARD, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 12 },
  handle:     { width: 36, height: 4, borderRadius: 2, backgroundColor: BORDER, alignSelf: 'center', marginBottom: 4 },
  title:      { fontSize: 18, fontWeight: '700', color: TEXT, textAlign: 'center' },
  subtitle:   { fontSize: 13, color: MUTED, textAlign: 'center' },
  amount:     { fontSize: 22, fontWeight: '800', color: GREEN, textAlign: 'center' },
  label:      { fontSize: 12, fontWeight: '600', color: MUTED, textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 4 },
  input:      { backgroundColor: BG, borderWidth: 1, borderColor: BORDER, borderRadius: 10, padding: 12, fontSize: 14, color: TEXT },
  cancelBtn:  { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: BG, borderWidth: 1, borderColor: BORDER, borderRadius: 12, padding: 14 },
  cancelText: { color: TEXT, fontWeight: '600', fontSize: 14 },
  confirmBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: GREEN, borderRadius: 12, padding: 14 },
  confirmText: { color: T.CARD, fontWeight: '700', fontSize: 14 },
});
