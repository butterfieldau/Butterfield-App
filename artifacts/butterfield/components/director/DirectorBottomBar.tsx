import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isDirectorBrowserMode } from '@/lib/directorBrowserMode';

// The director tab bar for screens that slide in over the tabs.
// Keep items and colours in step with app/(director)/_layout.tsx.
const ITEMS = [
  { label: 'Home',     icon: 'home',   href: '/(director)' },
  { label: 'Orders',   icon: 'bag',    href: '/(director)/orders' },
  { label: 'People',   icon: 'people', href: '/(director)/users' },
  { label: 'Products', icon: 'cube',   href: '/(director)/products' },
  { label: 'More',     icon: 'grid',   href: '/(director)/more' },
] as const;

export function DirectorBottomBar() {
  const insets = useSafeAreaInsets();
  // The browser portal navigates from its sidebar.
  if (isDirectorBrowserMode()) return null;
  return (
    <View style={[s.bar, { height: 49 + insets.bottom, paddingBottom: insets.bottom }]}>
      {ITEMS.map(item => (
        <Pressable key={item.label} accessibilityRole="tab" accessibilityLabel={item.label} style={s.item}
          onPress={() => router.dismissTo(item.href as Href)}>
          <Ionicons name={item.icon} size={25} color="#111111" />
          <Text style={s.label}>{item.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  bar:   { flexDirection: 'row', backgroundColor: '#FFFFFF', borderTopColor: '#E5E7EB', borderTopWidth: StyleSheet.hairlineWidth },
  item:  { flex: 1, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 10, fontWeight: '500', color: '#111111', marginBottom: 2 },
});
