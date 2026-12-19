import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { AdminEmptyState } from '@/components/director/primitives/AdminStateViews';

interface Action {
  label: string;
  onPress: () => void;
}

interface Props {
  icon: React.ComponentProps<typeof Feather>['name'];
  title: string;
  description?: string;
  action?: Action;
  style?: object;
}

export function DirectorEmptyState({ icon, title, description, action, style }: Props) {
  return (
    <AdminEmptyState
      icon={icon}
      title={title}
      description={description}
      action={action ? {
        label: action.label,
        onPress: () => {
          Haptics.selectionAsync();
          action.onPress();
        },
      } : undefined}
      style={style}
    />
  );
}
