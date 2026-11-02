import { Redirect } from 'expo-router';
import { router } from '@/lib/directorRouter';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '@/context/AuthContext';
import { BG, BLUE, BORDER, CARD, MUTED, NAVY, RED, TEXT } from '@/constants/directorColors';
import { takeDirectorDestination } from '@/lib/directorReturnTo';

export default function DirectorSignIn() {
  const { user, internalLogin, logout } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [destination] = useState(takeDirectorDestination);
  if (user && ['director', 'master'].includes(user.role)) return <Redirect href={destination as any} />;
  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await internalLogin(email, password);
      if (!result.success) {
        setError(result.error ?? 'Sign in failed.');
        return;
      }
      if (!result.role || !['director', 'master'].includes(result.role)) {
        await logout();
        setError('The browser portal is for directors only.');
        return;
      }
      router.replace(destination as any);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={s.page}>
      <View style={s.card} accessibilityRole={'form' as any}>
        <Text style={s.brand}>Butterfield</Text>
        <Text style={s.kicker}>DIRECTOR PORTAL</Text>
        <Text style={s.title}>Sign in</Text>
        <Text style={s.sub}>Use your director account to manage the business from your laptop.</Text>
        <Text style={s.label} nativeID="dir-email">Email</Text>
        <TextInput style={s.input} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email"
          keyboardType="email-address" aria-labelledby="dir-email" editable={!busy} onSubmitEditing={submit} />
        <Text style={s.label} nativeID="dir-pass">Password</Text>
        <TextInput style={s.input} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password"
          aria-labelledby="dir-pass" editable={!busy} onSubmitEditing={submit} />
        {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
        <Pressable accessibilityRole="button" onPress={submit} disabled={busy} style={[s.btn, busy && { opacity: 0.7 }]}>
          {busy ? <ActivityIndicator color={CARD} /> : <Text style={s.btnText}>Sign in</Text>}
        </Pressable>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, minHeight: '100%' as any, backgroundColor: BG, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 400, backgroundColor: CARD, borderRadius: 20, borderWidth: 1, borderColor: BORDER, padding: 32 },
  brand: { fontSize: 26, fontWeight: '800', color: NAVY, letterSpacing: -0.5 },
  kicker: { fontSize: 11, fontWeight: '700', color: BLUE, letterSpacing: 1.6, marginTop: 2, marginBottom: 24 },
  title: { fontSize: 20, fontWeight: '700', color: TEXT },
  sub: { fontSize: 13, color: MUTED, marginTop: 4, marginBottom: 20, lineHeight: 18 },
  label: { fontSize: 12, fontWeight: '600', color: TEXT, marginBottom: 6, marginTop: 10 },
  input: { borderWidth: 1, borderColor: BORDER, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: TEXT, backgroundColor: BG },
  error: { color: RED, fontSize: 13, marginTop: 12 },
  btn: { marginTop: 20, backgroundColor: BLUE, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  btnText: { color: CARD, fontSize: 15, fontWeight: '700' },
});
