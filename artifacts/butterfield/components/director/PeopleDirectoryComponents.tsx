import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { BG, BLUE, CARD, FAINT, MUTED, NAVY, TEXT, TRACK } from './kit/theme';
import { Empty, Row } from './kit';

export function PeopleSearchBar({ value, onChangeText, placeholder = 'Search name, email, phone or business…' }: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, marginHorizontal: 18, marginVertical: 9, paddingHorizontal: 16, borderRadius: 16, backgroundColor: CARD }}>
      <Feather name="search" size={17} color={FAINT} />
      <TextInput value={value} onChangeText={onChangeText} testID="people-search" accessibilityLabel={placeholder}
        placeholder={placeholder} placeholderTextColor={FAINT} autoCapitalize="none" returnKeyType="search"
        style={{ flex: 1, fontSize: 14, color: TEXT, paddingVertical: 10 }} />
      {value ? <Pressable onPress={() => onChangeText('')} accessibilityLabel="Clear search"><Feather name="x" size={16} color={FAINT} /></Pressable> : null}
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
    <View style={{ backgroundColor: CARD }}>
      <Row
        title={name}
        subtitle={[detail, meta].filter(Boolean).join(' · ')}
        avatar={imageUrl ? undefined : initials || '?'}
        onPress={onPress}
        first={!showSeparator}
        right={imageUrl ? <Image source={{ uri: imageUrl }} style={{ width: 40, height: 40, borderRadius: 20 }} contentFit="cover" /> : undefined}
        badge={badge ? { label: badge, tone: badgeColor === MUTED ? 'navy' : badgeColor === BLUE ? 'blue' : 'green' } : undefined}
      />
    </View>
  );
}

export function PeopleProfileNav<T extends string>({ sections, active, onSelect }: {
  sections: Array<{ key: T; label: string }>;
  active: T;
  onSelect: (key: T) => void;
}) {
  return (
    <View style={{ paddingHorizontal: 18, paddingVertical: 8, backgroundColor: BG }}>
      <View style={{ flexDirection: 'row', gap: 4, borderRadius: 16, padding: 4, backgroundColor: TRACK }}>
        {sections.map(section => {
          const selected = section.key === active;
          return <Pressable key={section.key} testID={`people-section-${section.key}`} accessibilityRole="tab"
            accessibilityState={{ selected }} onPress={() => onSelect(section.key)}
            style={{ flex: 1, minHeight: 38, justifyContent: 'center', alignItems: 'center', borderRadius: 12, backgroundColor: selected ? CARD : 'transparent' }}>
            <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: selected ? NAVY : MUTED }}>{section.label}</Text>
          </Pressable>;
        })}
      </View>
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
      {onRetry ? (
        <>
          <Feather name="alert-circle" size={32} color={MUTED} />
          <Text style={{ fontSize: 15, fontWeight: '700', color: TEXT, textAlign: 'center' }}>{title}</Text>
          {description ? <Text style={{ fontSize: 13, color: MUTED, textAlign: 'center' }}>{description}</Text> : null}
          <Pressable testID="people-retry" onPress={onRetry} style={{ paddingHorizontal: 16, paddingVertical: 9 }}>
            <Text style={{ color: BLUE, fontSize: 13, fontWeight: '700' }}>Try again</Text>
          </Pressable>
        </>
      ) : <Empty icon="users" title={title} text={description} />}
    </View>
  );
}
