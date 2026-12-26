import React from 'react';
import type { TextInputProps } from 'react-native';
import { Dropdown, Section, TextField } from '@/components/director/kit';

export function StaffHubField({
  label, value, onChangeText, ...props
}: { label: string; value: string; onChangeText: (value: string) => void } & Omit<TextInputProps, 'value' | 'onChangeText'>) {
  return <TextField label={label} value={value} onChangeText={onChangeText} {...props} />;
}

export function StaffHubChoices<K extends string>({
  label, items, value, onChange,
}: {
  label: string;
  items: ReadonlyArray<{ key: K; label: string }>;
  value: K;
  onChange: (value: K) => void;
}) {
  return (
    <Section title={label}>
      <Dropdown items={items} value={value} onChange={onChange} />
    </Section>
  );
}
