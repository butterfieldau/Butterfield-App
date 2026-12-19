import * as Haptics from 'expo-haptics';
import React from 'react';
import { AdminSearchFilterBar } from '@/components/director/primitives/AdminSearchFilterBar';

interface Props {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  onClear?: () => void;
  autoFocus?: boolean;
}

export function DirectorSearchBar({
  value,
  onChangeText,
  placeholder = 'Search…',
  onClear,
  autoFocus = false,
}: Props) {
  return (
    <AdminSearchFilterBar
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onClear={() => {
        Haptics.selectionAsync();
        onClear?.();
      }}
    />
  );
}
