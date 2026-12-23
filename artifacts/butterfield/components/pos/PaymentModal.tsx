import { Feather } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { PosSurcharge } from '@/lib/api';
import { saveSurchargesCache } from '@/lib/posCache';
import styles from './posStyles';
import { BLUE, CHERRY, DARK, MID, MUTED, WHITE, BORDER, fmtCents, roundCashCents } from './types';
import type { AppliedDiscount, PosPaymentMethod, PosSplitPaymentItem } from './types';
import { LINKLY_ACTIVE_SESSION_KEY, LINKLY_POLL_CONFIG, startLinklyStream } from './linklyStream';
import type { LinklyStreamControl } from './linklyStream';

export type PaymentConfirmParams = {
  method: PosPaymentMethod;
  otherPaymentConfirmed?: boolean;
  amountTenderedCents?: number;
  surchargeCents: number;
  splitPayments?: PosSplitPaymentItem[];
  linklySessionId?: string;
};

type SplitPart = {
  amountCents: number;
  method: 'cash' | 'eftpos' | 'other';
  linklySessionId?: string | null;
  confirmed?: boolean;
};

const AMBER = '#D97706';
const GREEN = '#16A34A';

export default function PaymentModal({
  totalCents, subtotalCents, discount, cashEnabled, onClose, onConfirm, onPrintReceipt, loading, isOnline,
}: {
  totalCents: number;
  subtotalCents: number;
  discount: AppliedDiscount | null;
  cashEnabled: boolean;
  onClose: () => void;
  onConfirm: (params: PaymentConfirmParams) => void;
  onPrintReceipt?: (sessionId: string, receiptText: string) => void;
  loading: boolean;
  isOnline: boolean;
}) {
  const [method, setMethod] = useState<PosPaymentMethod>(
    isOnline ? 'eftpos' : cashEnabled ? 'cash' : 'other',
  );
  const [tendered, setTendered] = useState('');
  const [otherConfirmed, setOtherConfirmed] = useState(false);

  // Split payment state
  const [splitParts, setSplitParts] = useState<SplitPart[]>([]);
  const [splitInput, setSplitInput] = useState('');
  const [pendingSplitOtherCents, setPendingSplitOtherCents] = useState<number | null>(null);

  // Linkly single-EFTPOS state
  const [linklyStep, setLinklyStep] = useState<'idle' | 'initiating' | 'waiting' | 'approved' | 'declined'>('idle');
  const [linklySessionId, setLinklySessionId] = useState<string | null>(null);
  const [linklyText, setLinklyText] = useState('');
  const [linklyConsecErrors, setLinklyConsecErrors] = useState(0);
  const linklyPollRef = useRef<LinklyStreamControl | null>(null);
  const receiptPrintedRef = useRef<Set<string>>(new Set());

  // Linkly split-EFTPOS state
  const [splitCardStep, setSplitCardStep] = useState<'idle' | 'initiating' | 'waiting' | 'declined'>('idle');
  const [splitCardSessionId, setSplitCardSessionId] = useState<string | null>(null);
  const [splitCardText, setSplitCardText] = useState('');
  const [splitCardConsecErrors, setSplitCardConsecErrors] = useState(0);
  const splitCardPollRef = useRef<LinklyStreamControl | null>(null);

  // Duplicate submission guard
  const submitLockRef = useRef(false);
  useEffect(() => {
    if (!loading) submitLockRef.current = false;
  }, [loading]);

  // Terminal status heartbeat
  const [terminalStatus, setTerminalStatus] = useState<'checking' | 'ok' | 'warn' | null>(null);
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const checkTerminalStatus = useCallback(async () => {
    if (!isOnline) {
      setTerminalStatus('warn');
      return;
    }
    setTerminalStatus('checking');
    try {
      const res = await api.pos.linklyTerminalStatus() as any;
      setTerminalStatus(res?.data?.reachable ? 'ok' : 'warn');
    } catch {
      setTerminalStatus('warn');
    }
  }, [isOnline]);

  const linklyStepRef = useRef(linklyStep);
  useEffect(() => { linklyStepRef.current = linklyStep; }, [linklyStep]);
  const splitCardStepRef = useRef(splitCardStep);
  useEffect(() => { splitCardStepRef.current = splitCardStep; }, [splitCardStep]);

  useEffect(() => {
    if ((method !== 'eftpos' && method !== 'split') || !isOnline) return;
    checkTerminalStatus().catch(() => {});
    heartbeatRef.current = setInterval(() => {
      if (linklyStepRef.current === 'idle' && splitCardStepRef.current === 'idle') {
        checkTerminalStatus().catch(() => {});
      }
    }, LINKLY_POLL_CONFIG.IDLE_HEARTBEAT_MS);
    return () => {
      if (heartbeatRef.current) { clearInterval(heartbeatRef.current); heartbeatRef.current = null; }
    };
  }, [method, isOnline, checkTerminalStatus]);

  const { data: surchargesData } = useQuery({
    queryKey: ['pos-surcharges'],
    queryFn: async () => {
      const res = await api.pos.surcharges();
      const rows = (res as any)?.data ?? [];
      saveSurchargesCache(rows);
      return res;
    },
    staleTime: Infinity,
  });
  const surcharges: PosSurcharge[] = (surchargesData as any)?.data ?? [];

  const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;
  const dayOfWeek = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'Australia/Sydney' })
    .format(new Date()).toLowerCase();
  const applicableSurcharges = useMemo(() => surcharges.filter(s => {
    if (!s.isActive) return false;
    const effectiveMethod = method === 'split' ? 'cash' : method;
    if (s.triggerType === 'payment_method') return s.triggerValue === effectiveMethod;
    if (s.triggerType === 'day_of_week') return s.triggerValue === dayOfWeek;
    return false;
  }), [surcharges, method, dayOfWeek]);

  const computedSurchargeCents = useMemo(() =>
    applicableSurcharges.reduce((sum, s) => {
      if (s.amountType === 'pct_basis_points') return sum + Math.round(totalCents * s.amountValue / 10000);
      return sum + s.amountValue;
    }, 0),
  [applicableSurcharges, totalCents]);

  const exactTotalCents = totalCents + computedSurchargeCents;
  // Only the cash-paid part is rounded; card and Other stay exact.
  // In a split, rounding applies once the cash actually settles the balance.
  const splitNonCashCents = splitParts.reduce((s, p) => s + (p.method === 'cash' ? 0 : p.amountCents), 0);
  const splitCashCents = splitParts.reduce((s, p) => s + (p.method === 'cash' ? p.amountCents : 0), 0);
  const cashSettlesSplit = splitCashCents > 0 && splitCashCents >= roundCashCents(exactTotalCents - splitNonCashCents);
  const chargeTotalCents = method === 'cash'
    ? roundCashCents(exactTotalCents)
    : method === 'split' && cashSettlesSplit
    ? splitNonCashCents + splitCashCents
    : exactTotalCents;
  const splitCommittedCents = splitParts.reduce((s, p) => s + p.amountCents, 0);
  const splitCurrentCents = Math.round(parseFloat(splitInput || '0') * 100);
  const splitRemainingCents = Math.max(0, chargeTotalCents - splitCommittedCents);
  const tenderedCents = Math.round(parseFloat(tendered || '0') * 100);
  const cashChangeCents = Math.max(0, tenderedCents - chargeTotalCents);
  const cashOk = method !== 'cash' || (cashEnabled && tenderedCents >= chargeTotalCents);
  const splitOk = method !== 'split' || (splitCommittedCents >= chargeTotalCents && splitParts.length > 0);
  const otherOk = method !== 'other' || otherConfirmed;
  const roundUpPresets = [5, 10, 20, 50, 100].filter(d => d * 100 >= chargeTotalCents).slice(0, 3);

  // Persistent summary header figures (live across all methods)
  const summaryPaidCents = useMemo(() => {
    if (method === 'split') return splitCommittedCents;
    if (method === 'cash') return Math.min(tenderedCents, chargeTotalCents);
    if (method === 'eftpos') return linklyStep === 'approved' ? chargeTotalCents : 0;
    if (method === 'other') return otherConfirmed ? chargeTotalCents : 0;
    return 0;
  }, [method, splitCommittedCents, tenderedCents, chargeTotalCents, linklyStep, otherConfirmed]);

  const summaryRemainingCents = Math.max(0, chargeTotalCents - summaryPaidCents);

  const isSplitCardBusy = splitCardStep === 'initiating' || splitCardStep === 'waiting';
  const isLinklyBusy = linklyStep === 'initiating' || linklyStep === 'waiting';
  const hasApprovedSplitCard = splitParts.some(p => p.method === 'eftpos' && !!p.linklySessionId);
  const methodSwitchLocked = loading || isLinklyBusy || linklyStep === 'approved' || isSplitCardBusy || hasApprovedSplitCard;
  const canClose = !loading && linklyStep === 'idle' && !isSplitCardBusy && !hasApprovedSplitCard;

  useEffect(() => () => {
    linklyPollRef.current?.cancel();
    splitCardPollRef.current?.cancel();
  }, []);

  useEffect(() => {
    if (!cashEnabled && method === 'cash') setMethod(isOnline ? 'eftpos' : 'other');
  }, [cashEnabled, method, isOnline]);

  const handleSelectMethod = (next: PosPaymentMethod) => {
    if (methodSwitchLocked) return;
    if (next === 'eftpos' && !isOnline) return;
    if (next === 'cash' && !cashEnabled) return;
    if (next === method) return;
    setMethod(next);
    setTendered('');
    setOtherConfirmed(false);
    setPendingSplitOtherCents(null);
    if (next !== 'split') {
      setSplitParts([]);
      setSplitInput('');
      setSplitCardStep('idle');
      setSplitCardText('');
    }
    if (next !== 'eftpos') {
      setLinklyStep('idle');
      setLinklyText('');
      setLinklyConsecErrors(0);
    }
  };

  const handleKeypad = (val: string, setter: (s: string) => void, current: string) => {
    if (val === 'backspace') setter(current.slice(0, -1));
    else if (val === '.') { if (!current.includes('.')) setter(current + '.'); }
    else {
      const next = current + val;
      // Limit to 2 decimal places
      const dotIdx = next.indexOf('.');
      if (dotIdx !== -1 && next.length - dotIdx - 1 > 2) return;
      if (!isNaN(parseFloat(next)) || next === '.') setter(next);
    }
  };

  const safeConfirm = useCallback((params: PaymentConfirmParams) => {
    if (loading || submitLockRef.current) return;
    submitLockRef.current = true;
    onConfirm(params);
  }, [loading, onConfirm]);

  const handleLinklyInitiate = async () => {
    if (isLinklyBusy || loading) return;
    setLinklyStep('initiating');
    setLinklyText('Connecting to terminal…');
    setLinklyConsecErrors(0);
    try {
      const res = await api.pos.linklyInitiate(chargeTotalCents) as any;
      const sessionId = res?.data?.sessionId;
      if (!sessionId) throw new Error('No session ID returned');
      setLinklySessionId(sessionId);
      setLinklyStep('waiting');
      setLinklyText('Waiting for card…');
      AsyncStorage.setItem(
        LINKLY_ACTIVE_SESSION_KEY,
        JSON.stringify({ sessionId, amountCents: chargeTotalCents, startedAt: Date.now() }),
      ).catch(() => {});
      let completeFired = false;
      linklyPollRef.current = startLinklyStream(
        sessionId,
        (text) => setLinklyText(text),
        (pd) => {
          if (completeFired) return;
          completeFired = true;
          linklyPollRef.current = null;
          setLinklyConsecErrors(0);
          AsyncStorage.removeItem(LINKLY_ACTIVE_SESSION_KEY).catch(() => {});
          if (pd.approved) {
            setLinklyStep('approved');
            const terminalSurchargeCents = Math.max(0, Math.floor(Number(pd.amountSurchargeCents ?? 0)));
            const totalSurchargeCents = computedSurchargeCents + terminalSurchargeCents;
            onPrintReceipt?.(sessionId, pd.receiptText ?? '');
            safeConfirm({ method: 'eftpos', surchargeCents: totalSurchargeCents, linklySessionId: sessionId });
          } else {
            setLinklyStep('declined');
          }
        },
        (count) => setLinklyConsecErrors(count),
        () => {
          linklyPollRef.current = null;
          AsyncStorage.removeItem(LINKLY_ACTIVE_SESSION_KEY).catch(() => {});
          setLinklyStep('declined');
          setLinklyText('Payment timed out — please retry or use an alternative payment method.');
        },
      );
    } catch (err: any) {
      setLinklyStep('idle');
      setLinklyText('');
      Alert.alert('EFTPOS Error', err?.message ?? 'Could not connect to the Linkly terminal.');
    }
  };

  const handleLinklyCancel = async () => {
    if (linklyPollRef.current) { linklyPollRef.current.cancel(); linklyPollRef.current = null; }
    if (linklySessionId) { try { await api.pos.linklyCancel(linklySessionId); } catch {} }
    AsyncStorage.removeItem(LINKLY_ACTIVE_SESSION_KEY).catch(() => {});
    setLinklyStep('idle');
    setLinklySessionId(null);
    setLinklyText('');
    setLinklyConsecErrors(0);
  };

  const handleSplitCardPayment = async () => {
    if (isSplitCardBusy || !isOnline) return;
    const amountCents = Math.min(splitCurrentCents, splitRemainingCents);
    if (amountCents <= 0) return;
    setPendingSplitOtherCents(null);
    setSplitCardStep('initiating');
    setSplitCardText('Connecting to terminal…');
    setSplitCardConsecErrors(0);
    try {
      const res = await api.pos.linklyInitiate(amountCents) as any;
      const sessionId = res?.data?.sessionId;
      if (!sessionId) throw new Error('No session ID returned');
      setSplitCardSessionId(sessionId);
      setSplitCardStep('waiting');
      setSplitCardText('Waiting for card…');
      splitCardPollRef.current = startLinklyStream(
        sessionId,
        (text) => setSplitCardText(text),
        (pd) => {
          splitCardPollRef.current = null;
          setSplitCardConsecErrors(0);
          if (pd.approved) {
            if (!receiptPrintedRef.current.has(sessionId)) {
              receiptPrintedRef.current.add(sessionId);
              onPrintReceipt?.(sessionId, pd.receiptText ?? '');
              setSplitParts(ps => [...ps, { amountCents, method: 'eftpos', linklySessionId: sessionId }]);
              setSplitInput('');
              setSplitCardStep('idle');
              setSplitCardText('');
              setSplitCardSessionId(null);
            }
          } else {
            setSplitCardStep('declined');
          }
        },
        (count) => setSplitCardConsecErrors(count),
        () => {
          splitCardPollRef.current = null;
          setSplitCardStep('declined');
          setSplitCardText('Payment timed out — please retry.');
        },
      );
    } catch (err: any) {
      setSplitCardStep('idle');
      setSplitCardText('');
      Alert.alert('EFTPOS Error', err?.message ?? 'Could not connect to terminal.');
    }
  };

  const handleSplitCardCancel = async () => {
    if (splitCardPollRef.current) { splitCardPollRef.current.cancel(); splitCardPollRef.current = null; }
    if (splitCardSessionId) { try { await api.pos.linklyCancel(splitCardSessionId); } catch {} }
    setSplitCardStep('idle');
    setSplitCardSessionId(null);
    setSplitCardText('');
    setSplitCardConsecErrors(0);
  };

  const handleHeaderClose = () => {
    if (isLinklyBusy) {
      handleLinklyCancel();
      return;
    }
    if (isSplitCardBusy) {
      handleSplitCardCancel();
      return;
    }
    if (hasApprovedSplitCard) {
      const approvedTotal = splitParts
        .filter(p => p.method === 'eftpos' && !!p.linklySessionId)
        .reduce((s, p) => s + p.amountCents, 0);
      Alert.alert(
        'Card Payment Already Approved',
        `An EFTPOS payment of ${fmtCents(approvedTotal)} has already been approved on the terminal. Please collect the remaining ${fmtCents(splitRemainingCents)} to complete this order.`,
      );
      return;
    }
    if (!loading) onClose();
  };

  const handleConfirm = () => {
    if (loading || submitLockRef.current) return;
    if (method === 'cash') {
      if (!cashOk) return;
      safeConfirm({ method: 'cash', amountTenderedCents: tenderedCents, surchargeCents: computedSurchargeCents });
    } else if (method === 'eftpos') {
      handleLinklyInitiate().catch(() => {});
    } else if (method === 'other') {
      if (!otherConfirmed) return;
      safeConfirm({ method: 'other', otherPaymentConfirmed: true, surchargeCents: computedSurchargeCents });
    } else if (method === 'split') {
      if (!splitOk) return;
      const hasOtherPart = splitParts.some(p => p.method === 'other');
      safeConfirm({
        method: 'split',
        otherPaymentConfirmed: hasOtherPart ? true : undefined,
        amountTenderedCents: splitCommittedCents,
        surchargeCents: computedSurchargeCents,
        splitPayments: splitParts.map(p => ({
          method: p.method,
          amountCents: p.amountCents,
          linklySessionId: p.linklySessionId ?? null,
          ...(p.method === 'other' ? { confirmed: true } : {}),
        })),
      });
    }
  };

  const splitPartLabel = (m: SplitPart['method']) =>
    m === 'eftpos' ? 'EFTPOS' : m === 'cash' ? 'Cash' : 'Other';
  const splitPartColor = (m: SplitPart['method']) =>
    m === 'eftpos' ? BLUE : m === 'cash' ? '#4ADE80' : '#FBBF24';
  const splitPartIcon = (m: SplitPart['method']): 'credit-card' | 'dollar-sign' | 'layers' =>
    m === 'eftpos' ? 'credit-card' : m === 'cash' ? 'dollar-sign' : 'layers';

  void subtotalCents;
  void splitCardConsecErrors;

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={canClose ? onClose : undefined}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.customiseRoot}>
          {/* Header */}
          <View style={styles.sheetHeader}>
            <Pressable
              onPress={handleHeaderClose}
              hitSlop={12}
              disabled={loading && !isLinklyBusy && !isSplitCardBusy}
            >
              <Feather name={isLinklyBusy || isSplitCardBusy ? 'arrow-left' : 'x'} size={22} color={hasApprovedSplitCard ? MUTED : DARK} />
            </Pressable>
            <Text style={styles.sheetTitle}>Payment</Text>
            {(method === 'eftpos' || method === 'split') && linklyStep === 'idle' && !isSplitCardBusy && terminalStatus !== null ? (
              <TouchableOpacity
                onPress={() => checkTerminalStatus().catch(() => {})}
                disabled={terminalStatus === 'checking'}
                hitSlop={8}
                style={{
                  flexDirection: 'row', alignItems: 'center', gap: 5,
                  backgroundColor: terminalStatus === 'ok' ? '#F0FDF4' : terminalStatus === 'checking' ? '#F8FAFC' : '#FFFBEB',
                  borderRadius: 20, paddingHorizontal: 9, paddingVertical: 5,
                  borderWidth: 1,
                  borderColor: terminalStatus === 'ok' ? '#BBF7D0' : terminalStatus === 'checking' ? BORDER : '#FDE68A',
                }}
              >
                {terminalStatus === 'checking' ? (
                  <ActivityIndicator size="small" color={MUTED} style={{ width: 8, height: 8 }} />
                ) : (
                  <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: terminalStatus === 'ok' ? GREEN : '#F59E0B' }} />
                )}
                <Text style={{ fontSize: 11, fontWeight: '600', color: terminalStatus === 'ok' ? '#15803D' : terminalStatus === 'checking' ? MUTED : '#92400E' }}>
                  {terminalStatus === 'checking' ? 'Checking…' : terminalStatus === 'ok' ? 'Ready' : 'Not verified'}
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={{ width: 22 }} />
            )}
          </View>

          {/* Persistent Summary Header: Order Total / Paid / Remaining */}
          <View style={styles.paySummaryHeader}>
            {(discount || applicableSurcharges.length > 0) && (
              <View style={{ marginBottom: 8, gap: 3 }}>
                {discount && (
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Feather name="tag" size={11} color="#4ADE80" />
                      <Text style={{ fontSize: 11, color: '#4ADE80', fontWeight: '600' }}>{discount.label}</Text>
                    </View>
                    <Text style={{ fontSize: 11, color: '#4ADE80', fontWeight: '600' }}>–{fmtCents(discount.amountCents)}</Text>
                  </View>
                )}
                {applicableSurcharges.map(s => {
                  const amt = s.amountType === 'pct_basis_points' ? Math.round(totalCents * s.amountValue / 10000) : s.amountValue;
                  return (
                    <View key={s.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ fontSize: 11, color: '#FCA5A5' }}>{s.name}</Text>
                      <Text style={{ fontSize: 11, color: '#FCA5A5' }}>+{fmtCents(amt)}</Text>
                    </View>
                  );
                })}
              </View>
            )}
            <View style={styles.paySummaryMetrics}>
              <View style={styles.paySummaryCol}>
                <Text style={styles.paySummaryColLabel}>Order Total</Text>
                <Text style={styles.paySummaryColVal} numberOfLines={1} adjustsFontSizeToFit>{fmtCents(chargeTotalCents)}</Text>
              </View>
              <View style={styles.paySummaryCol}>
                <Text style={styles.paySummaryColLabel}>Paid</Text>
                <Text
                  style={[styles.paySummaryColVal, summaryPaidCents > 0 && { color: '#4ADE80' }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {fmtCents(summaryPaidCents)}
                </Text>
              </View>
              <View style={styles.paySummaryCol}>
                <Text style={styles.paySummaryColLabel}>Remaining</Text>
                <Text
                  style={[
                    styles.paySummaryColVal,
                    summaryRemainingCents === 0
                      ? { color: '#4ADE80' }
                      : summaryPaidCents > 0
                      ? { color: '#FBBF24' }
                      : undefined,
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {fmtCents(summaryRemainingCents)}
                </Text>
              </View>
            </View>
          </View>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
            {/* Status notices */}
            {!isOnline && (
              <View style={styles.offlinePayNotice}>
                <Feather name="wifi-off" size={14} color="#92400E" />
                <Text style={styles.offlinePayNoticeText}>
                  Offline — EFTPOS unavailable. Cash, Other, and non-card Split payments can still be recorded and queued.
                </Text>
              </View>
            )}
            {!cashEnabled && (
              <View style={[styles.offlinePayNotice, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}>
                <Feather name="alert-circle" size={14} color={CHERRY} />
                <Text style={[styles.offlinePayNoticeText, { color: '#991B1B' }]}>
                  Enter the opening cash float in Register before taking cash payments.
                </Text>
              </View>
            )}
            {hasApprovedSplitCard && (
              <View style={[styles.offlinePayNotice, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
                <Feather name="lock" size={14} color={BLUE} />
                <Text style={[styles.offlinePayNoticeText, { color: '#1E40AF' }]}>
                  An EFTPOS split payment has been approved. Complete the remaining balance to finish this order.
                </Text>
              </View>
            )}

            {/* Four always-visible payment methods */}
            <View style={styles.methodRow}>
              <Pressable
                onPress={() => handleSelectMethod('eftpos')}
                disabled={!isOnline || methodSwitchLocked}
                style={[
                  styles.methodBtn,
                  method === 'eftpos' && styles.methodBtnActive,
                  (!isOnline || (methodSwitchLocked && method !== 'eftpos')) && styles.methodBtnDisabled,
                ]}
              >
                <Feather name="credit-card" size={18} color={method === 'eftpos' ? WHITE : !isOnline ? MUTED : MID} />
                <Text style={[styles.methodBtnText, method === 'eftpos' && { color: WHITE }, !isOnline && { color: MUTED }]} numberOfLines={1}>
                  EFTPOS
                </Text>
              </Pressable>

              <Pressable
                onPress={() => handleSelectMethod('cash')}
                disabled={!cashEnabled || methodSwitchLocked}
                style={[
                  styles.methodBtn,
                  method === 'cash' && styles.methodBtnActive,
                  (!cashEnabled || (methodSwitchLocked && method !== 'cash')) && styles.methodBtnDisabled,
                ]}
              >
                <Feather name="dollar-sign" size={18} color={method === 'cash' ? WHITE : !cashEnabled ? MUTED : MID} />
                <Text style={[styles.methodBtnText, method === 'cash' && { color: WHITE }, !cashEnabled && { color: MUTED }]} numberOfLines={1}>
                  Cash
                </Text>
              </Pressable>

              <Pressable
                onPress={() => handleSelectMethod('split')}
                disabled={methodSwitchLocked}
                style={[
                  styles.methodBtn,
                  method === 'split' && styles.methodBtnActive,
                  (methodSwitchLocked && method !== 'split') && styles.methodBtnDisabled,
                ]}
              >
                <Feather name="git-branch" size={17} color={method === 'split' ? WHITE : MID} />
                <Text style={[styles.methodBtnText, method === 'split' && { color: WHITE }]} numberOfLines={1} adjustsFontSizeToFit>
                  Split Payment
                </Text>
              </Pressable>

              <Pressable
                onPress={() => handleSelectMethod('other')}
                disabled={methodSwitchLocked}
                style={[
                  styles.methodBtn,
                  method === 'other' && styles.methodBtnActive,
                  (methodSwitchLocked && method !== 'other') && styles.methodBtnDisabled,
                ]}
              >
                <Feather name="layers" size={17} color={method === 'other' ? WHITE : MID} />
                <Text style={[styles.methodBtnText, method === 'other' && { color: WHITE }]} numberOfLines={1}>
                  Other
                </Text>
              </Pressable>
            </View>

            {/* ── EFTPOS panel ── */}
            {method === 'eftpos' && linklyStep === 'idle' && (
              <View style={styles.otherInfoCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center' }}>
                    <Feather name="credit-card" size={22} color={BLUE} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 16, fontWeight: '700', color: DARK }}>Linkly EFTPOS Terminal</Text>
                    <Text style={{ fontSize: 13, color: MID, marginTop: 2 }}>
                      Tap Confirm EFTPOS below to send {fmtCents(chargeTotalCents)} to the terminal.
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {method === 'eftpos' && linklyStep !== 'idle' && (
              <View style={[styles.eftposInstructions, { marginTop: 12 }]}>
                {(linklyStep === 'initiating' || linklyStep === 'waiting') && (
                  <>
                    <ActivityIndicator size="large" color={BLUE} />
                    <Text style={styles.eftposText}>{linklyText || 'Connecting…'}</Text>
                    <Text style={styles.eftposSubText}>Present card or device to the terminal</Text>
                    {linklyConsecErrors >= LINKLY_POLL_CONFIG.BACKOFF_MAX_CONSECUTIVE && (
                      <View style={{ width: '100%', backgroundColor: '#FEF3C7', borderRadius: 10, borderWidth: 1, borderColor: '#FCD34D', padding: 12, marginTop: 10, gap: 8 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Feather name="alert-triangle" size={16} color="#92400E" />
                          <Text style={{ fontSize: 13, fontWeight: '700', color: '#92400E', flex: 1 }}>Terminal not responding — check connection</Text>
                        </View>
                        <TouchableOpacity
                          onPress={() => { linklyPollRef.current?.resetAndRetry(); }}
                          style={{ backgroundColor: '#92400E', borderRadius: 8, paddingVertical: 8, alignItems: 'center' }}
                          activeOpacity={0.8}
                        >
                          <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '700' }}>Retry Now</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                    <TouchableOpacity onPress={handleLinklyCancel} style={[styles.presetBtn, { borderColor: '#FECACA', backgroundColor: '#FFF1F2', marginTop: 8 }]} activeOpacity={0.75}>
                      <Text style={[styles.presetBtnText, { color: CHERRY }]}>Cancel Transaction</Text>
                    </TouchableOpacity>
                  </>
                )}
                {linklyStep === 'approved' && (
                  <>
                    <Feather name="check-circle" size={40} color={GREEN} />
                    <Text style={[styles.eftposText, { color: GREEN }]}>Payment Approved</Text>
                  </>
                )}
                {linklyStep === 'declined' && (
                  <>
                    <Feather name="x-circle" size={40} color={CHERRY} />
                    <Text style={[styles.eftposText, { color: CHERRY }]}>Payment Declined</Text>
                    {!!linklyText && <Text style={styles.eftposSubText}>{linklyText}</Text>}
                    <TouchableOpacity onPress={() => { setLinklyStep('idle'); setLinklyText(''); setLinklyConsecErrors(0); }} style={styles.presetBtn} activeOpacity={0.75}>
                      <Text style={styles.presetBtnText}>Try Again</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            )}

            {/* ── Cash panel ── */}
            {method === 'cash' && (
              <View style={{ marginTop: 8, flexDirection: 'row', gap: 10, alignItems: 'stretch' }}>
                <View style={{ flex: 1 }}>
                  <View style={{ backgroundColor: DARK, borderRadius: 14, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, flex: 1, marginBottom: 10 }}>
                    <Text style={{ fontSize: 10, color: MUTED, fontWeight: '700', letterSpacing: 1.4, marginBottom: 6 }}>CASH RECEIVED</Text>
                    <Text style={{ fontSize: 34, color: WHITE, fontWeight: '800', letterSpacing: -1 }} numberOfLines={1} adjustsFontSizeToFit>
                      {tendered ? `$${tendered}` : '$–'}
                    </Text>
                    {tenderedCents > 0 && tenderedCents >= chargeTotalCents && (
                      <View style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: '#1E293B', paddingTop: 12 }}>
                        <Text style={{ fontSize: 10, color: '#4ADE80', fontWeight: '700', letterSpacing: 1, marginBottom: 4 }}>CHANGE DUE</Text>
                        <Text style={{ fontSize: 26, color: '#4ADE80', fontWeight: '800', letterSpacing: -0.5 }}>{fmtCents(cashChangeCents)}</Text>
                      </View>
                    )}
                    {tenderedCents > 0 && tenderedCents < chargeTotalCents && (
                      <View style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: '#1E293B', paddingTop: 12 }}>
                        <Text style={{ fontSize: 10, color: '#FBBF24', fontWeight: '700', letterSpacing: 1, marginBottom: 4 }}>STILL OWED</Text>
                        <Text style={{ fontSize: 22, color: '#FBBF24', fontWeight: '800', letterSpacing: -0.5 }}>{fmtCents(chargeTotalCents - tenderedCents)}</Text>
                      </View>
                    )}
                  </View>
                  <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                    <Pressable onPress={() => setTendered((chargeTotalCents / 100).toFixed(2))} style={{ paddingVertical: 9, paddingHorizontal: 12, backgroundColor: '#EFF6FF', borderRadius: 10, borderWidth: 1, borderColor: '#BFDBFE' }}>
                      <Text style={{ fontSize: 13, color: BLUE, fontWeight: '700' }}>Exact</Text>
                    </Pressable>
                    {roundUpPresets.map(d => (
                      <Pressable key={d} onPress={() => setTendered(String(d))} style={{ paddingVertical: 9, paddingHorizontal: 12, backgroundColor: '#F8FAFC', borderRadius: 10, borderWidth: 1, borderColor: BORDER }}>
                        <Text style={{ fontSize: 13, color: DARK, fontWeight: '700' }}>${d}</Text>
                      </Pressable>
                    ))}
                    {tendered !== '' && (
                      <Pressable onPress={() => setTendered('')} style={{ paddingVertical: 9, paddingHorizontal: 12, backgroundColor: '#FFF1F2', borderRadius: 10, borderWidth: 1, borderColor: '#FECACA' }}>
                        <Text style={{ fontSize: 13, color: CHERRY, fontWeight: '600' }}>Clear</Text>
                      </Pressable>
                    )}
                  </View>
                </View>
                {/* Numpad */}
                <View style={{ width: 216, gap: 7 }}>
                  {[['7', '8', '9'], ['4', '5', '6'], ['1', '2', '3'], ['.', '0', 'backspace']].map((row, ri) => (
                    <View key={ri} style={{ flexDirection: 'row', gap: 7 }}>
                      {row.map(k => (
                        <Pressable
                          key={k}
                          onPress={() => handleKeypad(k, setTendered, tendered)}
                          style={({ pressed }) => ({
                            flex: 1, height: 62,
                            backgroundColor: pressed ? '#CBD5E1' : k === 'backspace' ? '#FFF1F2' : '#F1F5F9',
                            borderRadius: 12, borderWidth: 1,
                            borderColor: k === 'backspace' ? '#FECACA' : '#E2E8F0',
                            justifyContent: 'center', alignItems: 'center',
                          })}
                        >
                          {k === 'backspace'
                            ? <Feather name="delete" size={20} color={CHERRY} />
                            : <Text style={{ fontSize: 24, fontWeight: '600', color: DARK }}>{k}</Text>
                          }
                        </Pressable>
                      ))}
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* ── Split Payment panel ── */}
            {method === 'split' && (
              <View style={{ marginTop: 8, flexDirection: 'row', gap: 10, alignItems: 'stretch' }}>
                <View style={{ flex: 1 }}>
                  <View style={{ backgroundColor: DARK, borderRadius: 14, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 14, flex: 1, marginBottom: 10 }}>
                    <Text style={{ fontSize: 10, color: MUTED, fontWeight: '700', letterSpacing: 1.4, marginBottom: 10 }}>PAYMENT HISTORY</Text>
                    {splitParts.map((part, i) => {
                      const isLockedCard = part.method === 'eftpos' && !!part.linklySessionId;
                      return (
                        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                            <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: splitPartColor(part.method), alignItems: 'center', justifyContent: 'center' }}>
                              <Feather name={splitPartIcon(part.method)} size={10} color="#0F172A" />
                            </View>
                            <Text style={{ fontSize: 13, color: '#CBD5E1', fontWeight: '600' }}>
                              #{i + 1}{'  '}
                              <Text style={{ fontSize: 12, color: splitPartColor(part.method), fontWeight: '700' }}>
                                {splitPartLabel(part.method)}
                              </Text>
                            </Text>
                          </View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Text style={{ fontSize: 15, color: WHITE, fontWeight: '700' }}>{fmtCents(part.amountCents)}</Text>
                            {isLockedCard ? (
                              <Feather name="check-circle" size={14} color="#4ADE80" />
                            ) : (
                              <Pressable onPress={() => setSplitParts(ps => ps.filter((_, j) => j !== i))} hitSlop={8}>
                                <Feather name="x" size={14} color="#64748B" />
                              </Pressable>
                            )}
                          </View>
                        </View>
                      );
                    })}
                    {splitRemainingCents > 0 && !isSplitCardBusy && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: splitParts.length > 0 ? 8 : 0, borderTopWidth: splitParts.length > 0 ? 1 : 0, borderTopColor: '#1E293B' }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                          <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: '#475569' }} />
                          <Text style={{ fontSize: 13, color: '#94A3B8', fontWeight: '500' }}>Next payment</Text>
                        </View>
                        <Text style={{ fontSize: 16, color: splitCurrentCents > 0 ? WHITE : '#475569', fontWeight: '700' }}>
                          {splitCurrentCents > 0 ? fmtCents(Math.min(splitCurrentCents, splitRemainingCents)) : '—'}
                        </Text>
                      </View>
                    )}
                    {isSplitCardBusy && (
                      <View style={{ paddingTop: splitParts.length > 0 ? 8 : 0, borderTopWidth: splitParts.length > 0 ? 1 : 0, borderTopColor: '#1E293B', alignItems: 'center', gap: 8 }}>
                        <ActivityIndicator size="small" color={BLUE} />
                        <Text style={{ fontSize: 12, color: WHITE, fontWeight: '600', textAlign: 'center' }}>{splitCardText || 'Connecting…'}</Text>
                        <Text style={{ fontSize: 11, color: MUTED, textAlign: 'center' }}>Present card to terminal</Text>
                        <Pressable onPress={handleSplitCardCancel} style={{ paddingVertical: 6, paddingHorizontal: 14, borderRadius: 8, borderWidth: 1, borderColor: '#FECACA', backgroundColor: '#FFF1F2' }}>
                          <Text style={{ fontSize: 12, color: CHERRY, fontWeight: '600' }}>Cancel</Text>
                        </Pressable>
                      </View>
                    )}
                    {splitCardStep === 'declined' && (
                      <View style={{ paddingTop: 8, borderTopWidth: 1, borderTopColor: '#1E293B', alignItems: 'center', gap: 8 }}>
                        <Feather name="x-circle" size={22} color={CHERRY} />
                        <Text style={{ fontSize: 12, color: CHERRY, fontWeight: '600' }}>Card Declined</Text>
                        {!!splitCardText && <Text style={{ fontSize: 11, color: MUTED, textAlign: 'center' }}>{splitCardText}</Text>}
                        <Pressable onPress={() => { setSplitCardStep('idle'); setSplitCardText(''); }} style={{ paddingVertical: 6, paddingHorizontal: 14, borderRadius: 8, borderWidth: 1, borderColor: BORDER, backgroundColor: '#F8FAFC' }}>
                          <Text style={{ fontSize: 12, color: DARK, fontWeight: '600' }}>Try Again</Text>
                        </Pressable>
                      </View>
                    )}
                    <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: '#1E293B', paddingTop: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ fontSize: 11, color: splitRemainingCents === 0 ? '#4ADE80' : MUTED, fontWeight: '700', letterSpacing: 0.5 }}>
                        {splitRemainingCents === 0 ? '✓ FULLY COVERED' : 'REMAINING'}
                      </Text>
                      {splitRemainingCents > 0 && (
                        <Text style={{ fontSize: 18, color: WHITE, fontWeight: '800' }}>{fmtCents(splitRemainingCents)}</Text>
                      )}
                    </View>
                  </View>

                  {/* Quick split presets */}
                  {!isSplitCardBusy && splitRemainingCents > 0 && (
                    <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
                      {[2, 3, 4].map(n => (
                        <Pressable
                          key={n}
                          onPress={() => { setPendingSplitOtherCents(null); setSplitInput((splitRemainingCents / n / 100).toFixed(2)); }}
                          style={{ paddingVertical: 8, paddingHorizontal: 11, backgroundColor: '#F8FAFC', borderRadius: 10, borderWidth: 1, borderColor: BORDER }}
                        >
                          <Text style={{ fontSize: 12, color: MID, fontWeight: '700' }}>÷{n}</Text>
                        </Pressable>
                      ))}
                      <Pressable
                        onPress={() => { setPendingSplitOtherCents(null); setSplitInput((splitRemainingCents / 100).toFixed(2)); }}
                        style={{ paddingVertical: 8, paddingHorizontal: 11, backgroundColor: '#EFF6FF', borderRadius: 10, borderWidth: 1, borderColor: '#BFDBFE' }}
                      >
                        <Text style={{ fontSize: 12, color: BLUE, fontWeight: '700' }}>Remaining</Text>
                      </Pressable>
                    </View>
                  )}

                  {/* Inline confirmation for Other split component */}
                  {pendingSplitOtherCents !== null && splitRemainingCents > 0 && !isSplitCardBusy && (
                    <View style={{ backgroundColor: '#FFFBEB', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#FDE68A', marginBottom: 8, gap: 8 }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#92400E' }}>
                        Confirm external Other payment of {fmtCents(pendingSplitOtherCents)} was received?
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <Pressable
                          onPress={() => setPendingSplitOtherCents(null)}
                          style={{ flex: 1, paddingVertical: 9, borderRadius: 8, backgroundColor: WHITE, borderWidth: 1, borderColor: BORDER, alignItems: 'center' }}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '700', color: MID }}>Cancel</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            const amt = Math.min(pendingSplitOtherCents, splitRemainingCents);
                            if (amt > 0) {
                              setSplitParts(ps => [...ps, { amountCents: amt, method: 'other', confirmed: true }]);
                              setSplitInput('');
                            }
                            setPendingSplitOtherCents(null);
                          }}
                          style={{ flex: 1.5, paddingVertical: 9, borderRadius: 8, backgroundColor: AMBER, alignItems: 'center' }}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '700', color: WHITE }}>Confirm Received</Text>
                        </Pressable>
                      </View>
                    </View>
                  )}

                  {/* Split tender action buttons: EFTPOS / Cash / Other */}
                  {splitCurrentCents > 0 && splitRemainingCents > 0 && !isSplitCardBusy && splitCardStep !== 'declined' && pendingSplitOtherCents === null && (
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <Pressable
                        onPress={handleSplitCardPayment}
                        disabled={!isOnline}
                        style={{ flex: 1, backgroundColor: isOnline ? '#EFF6FF' : '#E2E8F0', borderRadius: 10, paddingVertical: 11, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 4, borderWidth: 1, borderColor: isOnline ? '#BFDBFE' : BORDER }}
                      >
                        <Feather name="credit-card" size={13} color={isOnline ? BLUE : MUTED} />
                        <Text style={{ fontSize: 12, color: isOnline ? BLUE : MUTED, fontWeight: '700' }}>EFTPOS</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          if (!cashEnabled) return;
                          // Paying off the balance in cash rounds it; part payments are 5c steps too.
                          const adding = splitCurrentCents >= splitRemainingCents
                            ? roundCashCents(splitRemainingCents)
                            : roundCashCents(splitCurrentCents);
                          if (adding <= 0) return;
                          setSplitParts(ps => [...ps, { amountCents: adding, method: 'cash' }]);
                          setSplitInput('');
                        }}
                        disabled={!cashEnabled}
                        style={{ flex: 1, backgroundColor: cashEnabled ? '#ECFDF5' : '#E2E8F0', borderRadius: 10, paddingVertical: 11, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 4, borderWidth: 1, borderColor: cashEnabled ? '#BBF7D0' : BORDER }}
                      >
                        <Feather name="dollar-sign" size={13} color={cashEnabled ? GREEN : MUTED} />
                        <Text style={{ fontSize: 12, color: cashEnabled ? GREEN : MUTED, fontWeight: '700' }}>Cash</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          const adding = Math.min(splitCurrentCents, splitRemainingCents);
                          if (adding > 0) setPendingSplitOtherCents(adding);
                        }}
                        style={{ flex: 1, backgroundColor: '#FFFBEB', borderRadius: 10, paddingVertical: 11, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 4, borderWidth: 1, borderColor: '#FDE68A' }}
                      >
                        <Feather name="layers" size={13} color={AMBER} />
                        <Text style={{ fontSize: 12, color: AMBER, fontWeight: '700' }}>Other</Text>
                      </Pressable>
                    </View>
                  )}
                </View>

                {/* Numpad */}
                <View style={{ width: 216, gap: 7 }}>
                  {[['7', '8', '9'], ['4', '5', '6'], ['1', '2', '3'], ['.', '0', 'backspace']].map((row, ri) => (
                    <View key={ri} style={{ flexDirection: 'row', gap: 7 }}>
                      {row.map(k => (
                        <Pressable
                          key={k}
                          onPress={() => {
                            setPendingSplitOtherCents(null);
                            handleKeypad(k, setSplitInput, splitInput);
                          }}
                          disabled={isSplitCardBusy || splitRemainingCents === 0}
                          style={({ pressed }) => ({
                            flex: 1, height: 62,
                            backgroundColor: pressed ? '#CBD5E1' : k === 'backspace' ? '#FFF1F2' : '#F1F5F9',
                            borderRadius: 12, borderWidth: 1,
                            borderColor: k === 'backspace' ? '#FECACA' : '#E2E8F0',
                            justifyContent: 'center', alignItems: 'center',
                            opacity: isSplitCardBusy || splitRemainingCents === 0 ? 0.45 : 1,
                          })}
                        >
                          {k === 'backspace'
                            ? <Feather name="delete" size={20} color={CHERRY} />
                            : <Text style={{ fontSize: 24, fontWeight: '600', color: DARK }}>{k}</Text>
                          }
                        </Pressable>
                      ))}
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* ── Other panel ── */}
            {method === 'other' && (
              <View style={styles.otherInfoCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: '#FFFBEB', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#FDE68A' }}>
                    <Feather name="layers" size={22} color={AMBER} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 16, fontWeight: '700', color: DARK }}>Other / External Payment</Text>
                    <Text style={{ fontSize: 13, color: MID, marginTop: 2, lineHeight: 18 }}>
                      Record a payment processed outside Linkly (e.g. backup terminal, bank transfer, or external voucher). Does not trigger Linkly or open the cash drawer.
                    </Text>
                  </View>
                </View>

                <Pressable
                  onPress={() => setOtherConfirmed(v => !v)}
                  style={[styles.otherConfirmBox, otherConfirmed && styles.otherConfirmBoxActive]}
                >
                  <View style={[styles.otherCheckbox, otherConfirmed && styles.otherCheckboxActive]}>
                    {otherConfirmed && <Feather name="check" size={16} color={WHITE} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: '700', color: otherConfirmed ? '#15803D' : DARK }}>
                      {otherConfirmed
                        ? `Payment of ${fmtCents(chargeTotalCents)} confirmed received`
                        : `Confirm payment of ${fmtCents(chargeTotalCents)} was received`}
                    </Text>
                    <Text style={{ fontSize: 12, color: otherConfirmed ? '#166534' : MUTED, marginTop: 2 }}>
                      {otherConfirmed
                        ? 'Ready to complete and record under Other payments.'
                        : 'Tap to manually confirm before completing this order.'}
                    </Text>
                  </View>
                </Pressable>
              </View>
            )}
          </ScrollView>

          {/* Footer */}
          <View style={styles.sheetFooter}>
            {loading || isLinklyBusy ? (
              <View style={[styles.addToOrderBtn, { justifyContent: 'center' }]}>
                <ActivityIndicator color={WHITE} />
              </View>
            ) : method === 'eftpos' && linklyStep === 'idle' ? (
              <TouchableOpacity
                onPress={handleConfirm}
                style={[styles.addToOrderBtn, !isOnline && { opacity: 0.5 }]}
                disabled={!isOnline || loading}
                activeOpacity={0.85}
              >
                <Feather name="credit-card" size={17} color={WHITE} />
                <Text style={styles.addToOrderBtnText}>Confirm EFTPOS · {fmtCents(chargeTotalCents)}</Text>
              </TouchableOpacity>
            ) : method === 'cash' ? (
              <TouchableOpacity
                onPress={handleConfirm}
                style={[styles.addToOrderBtn, !cashOk && { opacity: 0.5 }]}
                disabled={!cashOk || loading}
                activeOpacity={0.85}
              >
                <Feather name="dollar-sign" size={17} color={WHITE} />
                <Text style={styles.addToOrderBtnText}>Confirm Cash · {fmtCents(chargeTotalCents)}</Text>
              </TouchableOpacity>
            ) : method === 'split' ? (
              <TouchableOpacity
                onPress={handleConfirm}
                style={[styles.addToOrderBtn, (!splitOk || isSplitCardBusy) && { opacity: 0.5 }]}
                disabled={!splitOk || isSplitCardBusy || loading}
                activeOpacity={0.85}
              >
                <Feather name="git-branch" size={17} color={WHITE} />
                <Text style={styles.addToOrderBtnText}>
                  {splitOk
                    ? `Complete Split · ${fmtCents(chargeTotalCents)}`
                    : `Remaining ${fmtCents(splitRemainingCents)}`}
                </Text>
              </TouchableOpacity>
            ) : method === 'other' ? (
              <TouchableOpacity
                onPress={handleConfirm}
                style={[styles.addToOrderBtn, !otherOk && { opacity: 0.5 }]}
                disabled={!otherOk || loading}
                activeOpacity={0.85}
              >
                <Feather name="check-circle" size={17} color={WHITE} />
                <Text style={styles.addToOrderBtnText}>Complete Other · {fmtCents(chargeTotalCents)}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
