import { Feather } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { api, type WholesaleAccount } from '@/lib/api';
import { assertBrowserBoundary, captureBrowserBoundary, type BrowserRequestBoundary } from '@/lib/browserRequestBoundary';
import { buildStatementHtml, formatStatementCents, formatStatementDate, statementFileName, type StatementData } from '@/lib/wholesaleStatementTemplate';
import { StatementPreviewFrame } from './StatementPreviewFrame';
import { downloadStatementHtml, printStatementHtml } from './statementPrint';
import * as T from './kit/theme';
const BG = T.BG, SURFACE = T.CARD, SURFACE_RAISED = T.RAISED, BORDER = T.BORDER;
const TEXT = T.TEXT, TEXT_MUTED = T.MUTED, TEXT_FAINT = T.FAINT;
const BRAND = T.BLUE, BRAND_TEXT_ON = T.CARD, RED = T.RED, RED_DIM = T.RED_SOFT, AMBER = T.AMBER;

function errMsg(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

function Btn({ label, icon, onPress, disabled, primary, testID }: {
  label: string; icon: React.ComponentProps<typeof Feather>['name']; onPress: () => void; disabled?: boolean; primary?: boolean; testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress} disabled={disabled} testID={testID}
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 8,
        backgroundColor: primary ? BRAND : SURFACE, borderWidth: 1, borderColor: primary ? BRAND : BORDER,
        opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
      })}
    >
      <Feather name={icon} size={14} color={primary ? BRAND_TEXT_ON : TEXT} />
      <Text style={{ fontSize: 13, fontWeight: '700', color: primary ? BRAND_TEXT_ON : TEXT }}>{label}</Text>
    </Pressable>
  );
}

export function WholesaleStatementModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [accounts, setAccounts] = useState<WholesaleAccount[] | null>(null);
  const [accountsError, setAccountsError] = useState<string | null>(null);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statement, setStatement] = useState<StatementData | null>(null);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState<string | null>(null);

  // Each open/selection change bumps the epoch; stale responses are discarded.
  const epoch = useRef(0);
  const boundaryRef = useRef<BrowserRequestBoundary | null>(null);

  const loadAccounts = useCallback(async () => {
    const my = epoch.current;
    const boundary = boundaryRef.current;
    setLoadingAccounts(true); setAccountsError(null);
    try {
      const res = await api.director.wholesale();
      assertBrowserBoundary(boundary);
      if (my !== epoch.current) return;
      const list = [...(res.data ?? [])].sort((a, b) => a.companyName.localeCompare(b.companyName));
      setAccounts(list);
    } catch (e) {
      if (my !== epoch.current) return;
      setAccountsError(errMsg(e, 'Could not load wholesale accounts.'));
    } finally {
      if (my === epoch.current) setLoadingAccounts(false);
    }
  }, []);

  useEffect(() => {
    epoch.current++;
    boundaryRef.current = captureBrowserBoundary();
    setAccounts(null); setAccountsError(null); setSearch(''); setSelectedId(null);
    setStatement(null); setGenerating(false); setGenError(null); setPrinting(false); setPrintError(null);
    if (visible) loadAccounts();
    return () => { epoch.current++; };
  }, [visible, loadAccounts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = accounts ?? [];
    if (!q) return list;
    return list.filter((a) => [a.companyName, a.email, a.abn].some((v) => v && String(v).toLowerCase().includes(q)));
  }, [accounts, search]);

  const selectAccount = (id: string) => {
    if (id === selectedId) return;
    epoch.current++;
    setSelectedId(id); setStatement(null); setGenError(null); setPrintError(null); setGenerating(false);
  };

  const generate = async () => {
    if (!selectedId || generating) return;
    const my = ++epoch.current;
    const boundary = boundaryRef.current;
    const accountId = selectedId;
    setGenerating(true); setGenError(null); setPrintError(null); setStatement(null);
    try {
      const res = await api.director.wholesaleStatement(accountId);
      assertBrowserBoundary(boundary);
      if (my !== epoch.current) return;
      if (!res || res.account?.id !== accountId) throw new Error('The statement returned did not match the selected account.');
      setStatement(res);
    } catch (e) {
      if (my !== epoch.current) return;
      setGenError(errMsg(e, 'Could not generate the statement.'));
    } finally {
      if (my === epoch.current) setGenerating(false);
    }
  };

  const html = useMemo(() => (statement ? buildStatementHtml(statement) : ''), [statement]);

  const print = async () => {
    if (!statement || printing) return;
    const boundary = boundaryRef.current;
    const my = epoch.current;
    setPrinting(true); setPrintError(null);
    try {
      assertBrowserBoundary(boundary);
      await printStatementHtml(html, () => {
        assertBrowserBoundary(boundary);
        if (my !== epoch.current) throw new Error('The selected account changed. Generate the statement again.');
      });
    } catch (e) {
      if (my === epoch.current) setPrintError(errMsg(e, 'Could not open the print dialog.'));
    } finally {
      if (my === epoch.current) setPrinting(false);
    }
  };

  const download = () => {
    if (!statement) return;
    try {
      assertBrowserBoundary(boundaryRef.current);
      downloadStatementHtml(html, statementFileName(statement));
    } catch (e) { setPrintError(errMsg(e, 'Could not download the statement.')); }
  };

  const selected = accounts?.find((a) => a.id === selectedId) ?? null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: `${T.NAVY}80`, alignItems: 'center', justifyContent: 'center', padding: 16 }}>
        <View
          accessibilityRole="none" accessibilityLabel="Account statement"
          style={{ width: '100%', maxWidth: 1180, height: '100%', maxHeight: 820, backgroundColor: BG, borderRadius: 14, borderWidth: 1, borderColor: BORDER, overflow: 'hidden' }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: BORDER, backgroundColor: SURFACE }}>
            <View>
              <Text style={{ fontSize: 17, fontWeight: '800', color: TEXT }}>Account statement</Text>
              <Text style={{ fontSize: 12, color: TEXT_MUTED }}>Current outstanding invoices for a wholesale account</Text>
            </View>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close account statement" testID="button-close-statement" style={{ padding: 8 }}>
              <Feather name="x" size={20} color={TEXT_MUTED} />
            </Pressable>
          </View>

          <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap' }}>
            {/* Account picker */}
            <View style={{ width: 320, maxWidth: '100%', flexGrow: 1, flexShrink: 1, borderRightWidth: 1, borderRightColor: BORDER, padding: 14, gap: 10, minHeight: 240 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: BORDER, borderRadius: 8, paddingHorizontal: 10, backgroundColor: SURFACE }}>
                <Feather name="search" size={14} color={TEXT_FAINT} />
                <TextInput
                  value={search} onChangeText={setSearch} placeholder="Search accounts" placeholderTextColor={TEXT_FAINT}
                  accessibilityLabel="Search wholesale accounts" testID="input-statement-search"
                  style={{ flex: 1, paddingVertical: 9, fontSize: 13, color: TEXT }}
                />
              </View>
              {loadingAccounts && !accounts ? (
                <View style={{ gap: 8 }}>
                  {[0, 1, 2, 3, 4].map((i) => <View key={i} style={{ height: 44, borderRadius: 8, backgroundColor: SURFACE_RAISED }} />)}
                </View>
              ) : accountsError ? (
                <View style={{ backgroundColor: RED_DIM, borderRadius: 8, padding: 12, gap: 8 }}>
                  <Text style={{ color: RED, fontWeight: '600', fontSize: 13 }}>{accountsError}</Text>
                  <Btn label="Retry" icon="refresh-cw" onPress={loadAccounts} testID="button-retry-accounts" />
                </View>
              ) : filtered.length === 0 ? (
                <Text style={{ color: TEXT_MUTED, fontSize: 13, paddingVertical: 12 }}>
                  {accounts?.length ? 'No accounts match your search.' : 'No wholesale accounts yet.'}
                </Text>
              ) : (
                <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 6 }}>
                  {filtered.map((a) => {
                    const active = a.id === selectedId;
                    return (
                      <Pressable
                        key={a.id} onPress={() => selectAccount(a.id)} testID={`row-statement-account-${a.id}`}
                        accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={`Select ${a.companyName}`}
                        style={{ padding: 10, borderRadius: 8, borderWidth: 1, borderColor: active ? BRAND : BORDER, backgroundColor: active ? SURFACE_RAISED : SURFACE }}
                      >
                        <Text style={{ fontSize: 13, fontWeight: '700', color: TEXT }} numberOfLines={1}>{a.companyName}</Text>
                        <Text style={{ fontSize: 11, color: TEXT_MUTED }} numberOfLines={1}>{a.email ?? a.status}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}
              <Btn
                label={generating ? 'Generating...' : 'Generate statement'} icon="file-text" primary
                onPress={generate} disabled={!selectedId || generating} testID="button-generate-statement"
              />
            </View>

            {/* Result */}
            <View style={{ flex: 1, minWidth: 300, padding: 14, gap: 12 }}>
              {!selectedId ? (
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <Feather name="file-text" size={36} color={BORDER} />
                  <Text style={{ color: TEXT_MUTED, fontSize: 13 }}>Select an account, then generate its statement.</Text>
                </View>
              ) : generating ? (
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                  <ActivityIndicator color={BRAND} />
                  <Text style={{ color: TEXT_MUTED, fontSize: 13 }}>Preparing statement for {selected?.companyName}</Text>
                </View>
              ) : genError ? (
                <View style={{ backgroundColor: RED_DIM, borderRadius: 8, padding: 14, gap: 10, alignSelf: 'flex-start' }}>
                  <Text style={{ color: RED, fontWeight: '600', fontSize: 13 }}>{genError}</Text>
                  <Btn label="Try again" icon="refresh-cw" onPress={generate} testID="button-retry-statement" />
                </View>
              ) : !statement ? (
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <Text style={{ color: TEXT, fontSize: 14, fontWeight: '700' }}>{selected?.companyName}</Text>
                  <Text style={{ color: TEXT_MUTED, fontSize: 13 }}>Press Generate statement to build it from current invoices.</Text>
                </View>
              ) : (
                <>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                    <View style={{ backgroundColor: SURFACE, borderWidth: 1, borderColor: BORDER, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 }}>
                      <Text style={{ fontSize: 11, color: TEXT_FAINT, fontWeight: '600' }}>Outstanding</Text>
                      <Text testID="text-statement-outstanding" style={{ fontSize: 18, fontWeight: '800', color: TEXT }}>{formatStatementCents(statement.totals.outstandingCents)}</Text>
                    </View>
                    <View style={{ backgroundColor: SURFACE, borderWidth: 1, borderColor: statement.totals.overdueCents > 0 ? RED : BORDER, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 }}>
                      <Text style={{ fontSize: 11, color: TEXT_FAINT, fontWeight: '600' }}>Overdue</Text>
                      <Text testID="text-statement-overdue" style={{ fontSize: 18, fontWeight: '800', color: statement.totals.overdueCents > 0 ? RED : TEXT }}>{formatStatementCents(statement.totals.overdueCents)}</Text>
                    </View>
                    <View style={{ paddingHorizontal: 4 }}>
                      <Text style={{ fontSize: 12, color: TEXT_MUTED }}>{statement.invoices.length} open invoice{statement.invoices.length === 1 ? '' : 's'}</Text>
                      <Text style={{ fontSize: 12, color: TEXT_MUTED }}>As at {formatStatementDate(statement.statementDate)}</Text>
                    </View>
                    <View style={{ flex: 1 }} />
                    <Btn label="Download HTML" icon="download" onPress={download} testID="button-download-statement" />
                    <Btn label={printing ? 'Opening...' : 'Print / Save PDF'} icon="printer" primary onPress={print} disabled={printing} testID="button-print-statement" />
                  </View>
                  {statement.invoices.length === 0 && (
                    <Text style={{ fontSize: 12, color: AMBER, fontWeight: '600' }}>This account has no outstanding invoices. The statement will show a nil balance.</Text>
                  )}
                  {!!(printError) && <Text style={{ fontSize: 12, color: RED, fontWeight: '600' }}>{printError}</Text>}
                  <View style={{ flex: 1, minHeight: 420 }}>
                    <StatementPreviewFrame html={html} title={`Statement preview for ${statement.account.companyName}`} />
                  </View>
                </>
              )}
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export default WholesaleStatementModal;
