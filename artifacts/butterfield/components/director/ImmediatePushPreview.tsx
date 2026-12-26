import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BORDER, CARD, NAVY, MUTED, TEXT, RAISED } from './kit';
import { Card } from './kit';

export function ImmediatePushPreview({ title, body, destination }: {
  title: string;
  body: string;
  destination: string;
}) {
  return (
    <View accessibilityLabel="Live push notification preview" data-testid="preview-push-notification">
      <Card style={s.wrap}>
      <View style={s.appRow}>
        <View style={s.mark}><Text style={s.markText}>B</Text></View>
        <View>
          <Text style={s.brand}>BUTTERFIELD COOKIES</Text>
          <Text style={s.meta}>now · push notification</Text>
        </View>
      </View>
      <Text style={s.title}>{title.trim() || 'Your notification title'}</Text>
      <Text style={s.body}>{body.trim() || 'Your message will appear here.'}</Text>
      <Text style={s.destination}>TAP OPENS · {destination}</Text>
      </Card>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { borderRadius: 16, borderWidth: 1, borderColor: BORDER, backgroundColor: RAISED, padding: 14, gap: 9 },
  appRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 2 },
  mark: { width: 28, height: 28, borderRadius: 8, backgroundColor: NAVY, alignItems: 'center', justifyContent: 'center' },
  markText: { color: CARD, fontSize: 14, fontWeight: '700' },
  brand: { color: NAVY, fontSize: 10, fontWeight: '700', letterSpacing: 0.45 },
  meta: { color: MUTED, fontSize: 10 },
  title: { color: TEXT, fontSize: 15, fontWeight: '700', lineHeight: 20 },
  body: { color: TEXT, fontSize: 13, lineHeight: 19 },
  destination: { color: MUTED, fontSize: 9, fontWeight: '700', letterSpacing: 0.55, marginTop: 2 },
});
