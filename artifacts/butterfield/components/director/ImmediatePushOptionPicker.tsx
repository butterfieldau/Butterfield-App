import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { BLUE, BLUE_SOFT, BORDER, CARD, FAINT, MUTED, NAVY, RED, RAISED, TEXT, AMBER } from './kit';
import { Card } from './kit';
import { styles } from './settingsStyles';

export interface PushPickerOption {
  id: string;
  title: string;
  detail?: string;
}

export function ImmediatePushOptionPicker({
  title, options, selectedId, search, onSearch, onSelect, loading, error, emptyText,
  errorText, retry, testPrefix, disabled,
}: {
  title: string;
  options: PushPickerOption[];
  selectedId: string;
  search: string;
  onSearch: (value: string) => void;
  onSelect: (id: string) => void;
  loading: boolean;
  error: boolean;
  emptyText: string;
  errorText: string;
  retry: () => void;
  testPrefix: string;
  disabled: boolean;
}) {
  const visible = options.filter(item => item.title.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <Card style={s.picker}>
      <Text style={s.pickerTitle}>{title}</Text>
      <TextInput accessibilityLabel={`Search ${title.toLowerCase()}`} data-testid={`input-search-${testPrefix}`}
        placeholder={`Search ${testPrefix}`} placeholderTextColor={MUTED} value={search}
        onChangeText={onSearch} editable={!disabled} style={[styles.input, s.input, s.searchInput]} />
      {loading ? <View style={s.status}><ActivityIndicator color={BLUE} /><Text style={s.pickerHint}>Loading current options…</Text></View> : null}
      {!loading && error ? (
        <View style={s.status}>
          <Text style={s.error}>{errorText}</Text>
          <Pressable accessibilityRole="button" data-testid={`button-retry-${testPrefix}`}
            onPress={retry} style={s.retryButton}><Text style={s.retryText}>Retry</Text></Pressable>
        </View>
      ) : null}
      {!loading && !error && options.length === 0 ? <Text style={s.pickerHint}>{emptyText}</Text> : null}
      {!loading && !error && visible.map(item => (
        <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{ checked: item.id === selectedId }}
          data-testid={`option-${testPrefix}-${item.id}`} disabled={disabled} onPress={() => onSelect(item.id)}
          style={[s.option, item.id === selectedId && s.optionSelected, disabled && s.disabled]}>
          <View style={s.optionCopy}>
            <Text style={[s.optionTitle, item.id === selectedId && s.optionTitleSelected]}>{item.title}</Text>
            {item.detail ? <Text style={s.optionDetail}>{item.detail}</Text> : null}
          </View>
          <View style={[s.radio, item.id === selectedId && s.radioSelected]}>
            {item.id === selectedId ? <View style={s.radioDot} /> : null}
          </View>
        </Pressable>
      ))}
      {!loading && !error && options.length > 0 && visible.length === 0
        ? <Text style={s.pickerHint}>No options match that search.</Text> : null}
      {selectedId && !loading && !error && !options.some(item => item.id === selectedId)
        ? <Text style={s.warning}>The selected destination is no longer available. Select another option.</Text> : null}
    </Card>
  );
}

const s = StyleSheet.create({
  picker: { gap: 8, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: BORDER, backgroundColor: RAISED },
  pickerTitle: { color: NAVY, fontSize: 13, fontWeight: '600' },
  input: { color: TEXT, borderColor: BORDER, backgroundColor: RAISED },
  searchInput: { paddingVertical: 9 },
  pickerHint: { color: MUTED, fontSize: 12, lineHeight: 17 },
  warning: { color: AMBER, fontSize: 12, lineHeight: 18 },
  status: { gap: 8, alignItems: 'flex-start', paddingVertical: 4 },
  retryButton: { borderWidth: 1, borderColor: BORDER, borderRadius: 8, paddingHorizontal: 11, paddingVertical: 6 },
  retryText: { color: NAVY, fontSize: 12, fontWeight: '600' },
  error: { color: RED, fontSize: 13, lineHeight: 19 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: BORDER, backgroundColor: CARD, borderRadius: 9, padding: 10 },
  optionSelected: { borderColor: BLUE, backgroundColor: BLUE_SOFT },
  optionCopy: { flex: 1, gap: 2 },
  optionTitle: { color: TEXT, fontSize: 13, fontWeight: '500' },
  optionTitleSelected: { color: NAVY, fontWeight: '700' },
  optionDetail: { color: MUTED, fontSize: 11 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: FAINT, alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: BLUE },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: BLUE },
  disabled: { opacity: 0.52 },
});
