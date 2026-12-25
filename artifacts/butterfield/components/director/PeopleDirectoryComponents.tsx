import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

const TEXT = '#1C1C1E';
const MUTED = '#8E8E93';
const BORDER = '#E5E7EB';
const BLUE = '#1493FF';

export function PeopleSearchBar({ value, onChangeText, placeholder = 'Search name, email, phone or business…' }: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 44, marginHorizontal: 14, marginVertical: 9, paddingHorizontal: 12, borderWidth: 1, borderColor: BORDER, borderRadius: 12, backgroundColor: '#F8FAFC' }}>
      <Feather name="search" size={16} color={MUTED} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        testID="people-search"
        placeholder={placeholder}
        placeholderTextColor={MUTED}
        autoCapitalize="none"
        returnKeyType="search"
        style={{ flex: 1, fontSize: 14, color: TEXT, paddingVertical: 8 }}
      />
      {value.length > 0 && (
        <Pressable onPress={() => onChangeText('')} hitSlop={10} accessibilityLabel="Clear search">
          <Feather name="x-circle" size={16} color={MUTED} />
        </Pressable>
      )}
    </View>
  );
}

export function PeopleDirectoryRow({ name, detail, meta, imageUrl, badge, badgeColor = BLUE, showSeparator = true, onPress }: {
  name: string;
  detail?: string;
  meta?: string;
  imageUrl?: string | null;
  badge?: string;
  badgeColor?: string;
  showSeparator?: boolean;
  onPress: () => void;
}) {
  const initials = name.split(/\s+/).filter(Boolean).map((part) => part[0]).join('').toUpperCase().slice(0, 2);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({
      minHeight: 76, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row',
      alignItems: 'center', gap: 12, backgroundColor: pressed ? '#F8FAFC' : '#FFFFFF',
      borderBottomWidth: showSeparator ? 1 : 0, borderBottomColor: BORDER,
    })}>
      {imageUrl
        ? <Image source={{ uri: imageUrl }} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#EAF3FF' }} contentFit="cover" />
        : <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: `${badgeColor}18`, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: badgeColor }}>{initials || '?'}</Text>
          </View>}
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ fontSize: 15, fontWeight: '700', color: TEXT }} numberOfLines={1}>{name}</Text>
        {detail ? <Text style={{ fontSize: 12, color: MUTED }} numberOfLines={1}>{detail}</Text> : null}
        {meta ? <Text style={{ fontSize: 12, color: MUTED }} numberOfLines={1}>{meta}</Text> : null}
      </View>
      {badge ? (
        <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, backgroundColor: `${badgeColor}18` }}>
          <Text style={{ fontSize: 10, fontWeight: '700', color: badgeColor }}>{badge}</Text>
        </View>
      ) : null}
      <Feather name="chevron-right" size={17} color="#C7C7CC" />
    </Pressable>
  );
}

export function PeopleProfileNav<T extends string>({ sections, active, onSelect }: {
  sections: Array<{ key: T; label: string }>;
  active: T;
  onSelect: (key: T) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: BORDER, paddingHorizontal: 8 }}>
      {sections.map((section) => {
        const selected = section.key === active;
        return (
          <Pressable key={section.key} testID={`people-section-${section.key}`} onPress={() => onSelect(section.key)} style={{
            flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center',
            borderBottomWidth: 2, borderBottomColor: selected ? BLUE : 'transparent',
          }}>
            <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: selected ? BLUE : MUTED }}>
              {section.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PeopleDirectoryState({ title, description, loading = false, onRetry }: {
  title: string;
  description?: string;
  loading?: boolean;
  onRetry?: () => void;
}) {
  if (loading) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={BLUE} size="large" /></View>;
  }
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 }}>
      <Feather name={onRetry ? 'alert-circle' : 'users'} size={32} color={MUTED} />
      <Text style={{ fontSize: 15, fontWeight: '700', color: TEXT, textAlign: 'center' }}>{title}</Text>
      {description ? <Text style={{ fontSize: 13, color: MUTED, textAlign: 'center' }}>{description}</Text> : null}
      {onRetry ? (
        <Pressable testID="people-retry" onPress={onRetry} style={{ paddingHorizontal: 16, paddingVertical: 9 }}>
          <Text style={{ color: BLUE, fontSize: 13, fontWeight: '700' }}>Try again</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
