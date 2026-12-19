import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { getDashboardTileWidth, qa, QA_GAP } from './dashboardStyles';
import { TEXT } from './directorColors';

export default function QuickBtn({ icon, label, color, onPress }: { icon: string; label: string; color: string; onPress: () => void }) {
  const layout = useAdaptiveLayout();
  const cols = layout.isCompactOuter ? 2 : layout.isExpanded ? 6 : 4;
  const btnWidth = getDashboardTileWidth(layout.width, cols, QA_GAP, layout.contentPaddingHorizontal);
  return (
    <Pressable onPress={() => { Haptics.selectionAsync(); onPress(); }} style={[qa.btn, { width: btnWidth }]}>
      <View style={[qa.icon, { backgroundColor: color + '33', borderColor: color + '55' }]}>
        <Feather name={icon as any} size={18} color={color} />
      </View>
      <Text style={[qa.label, { color: TEXT }]}>{label}</Text>
    </Pressable>
  );
}
