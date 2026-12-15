import { Redirect } from 'expo-router';
import { router } from '@/lib/directorRouter';
import React, { useState } from 'react';
import { ActivityIndicator, Image } from 'react-native';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { takeDirectorDestination } from '@/lib/directorReturnTo';

export default function DirectorSignIn() {
  const { user, internalLogin, logout } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [destination] = useState(takeDirectorDestination);
  if (user && ['director', 'master'].includes(user.role)) return <Redirect href={destination as any} />;
  if (user && user.role === 'manager') {
    const managerDest = destination === '/director-dashboard' || destination === '/(director)' ? '/director-products' : destination;
    return <Redirect href={managerDest as any} />;
  }
  const submit = async (event?: React.FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await internalLogin(email, password);
      if (!result.success) {
        setError(result.error ?? 'Sign in failed.');
        return;
      }
      if (!result.role || !['director', 'master', 'manager'].includes(result.role)) {
        await logout();
        setError('The web portal is for directors and authorised managers only.');
        return;
      }
      if (result.role === 'manager') {
        const profile = await api.manager.profile();
        const perms = profile?.data?.permissions ?? [];
        if (!perms.includes('web_products')) {
          await logout();
          setError('Your account does not have Web Portal permission. Ask a director to enable Web Portal (Products & Wholesale) in Managers & permissions.');
          return;
        }
        const managerDest = destination === '/director-dashboard' || destination === '/(director)' ? '/director-products' : destination;
        router.replace(managerDest as any);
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
    <main className="bf-signin-page">
      <form className="bf-signin-card" aria-label="Director portal sign in" onSubmit={submit}>
        <Image
          source={require('@/assets/images/logo-blue.png')}
          style={{ width: 152, height: 37, alignSelf: 'flex-start' }}
          resizeMode="contain"
          accessibilityLabel="Butterfield"
        />
        <p className="bf-signin-kicker">DIRECTOR PORTAL</p>
        <h1>Sign in</h1>
        <p className="bf-signin-subtitle">Use your director or authorised manager account to manage the business from your laptop.</p>
        <label className="bf-signin-field" htmlFor="dir-email">
          Email
          <input
            id="dir-email"
            type="text"
            name="email"
            value={email}
            onChange={event => setEmail(event.currentTarget.value)}
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect="off"
            inputMode="email"
            spellCheck={false}
            disabled={busy}
            aria-describedby={error ? 'dir-signin-error' : undefined}
          />
        </label>
        <label className="bf-signin-field" htmlFor="dir-pass">
          Password
          <input
            id="dir-pass"
            type="password"
            name="password"
            value={password}
            onChange={event => setPassword(event.currentTarget.value)}
            autoComplete="current-password"
            disabled={busy}
            aria-describedby={error ? 'dir-signin-error' : undefined}
          />
        </label>
        {error ? <p id="dir-signin-error" className="bf-signin-error" role="alert">{error}</p> : null}
        <button className="bf-signin-submit" type="submit" disabled={busy}>
          {busy ? <><ActivityIndicator size="small" color="#fff" /><span>Signing in</span></> : <span>Sign in</span>}
        </button>
        <p className="bf-signin-footnote">Secure access for Butterfield directors, masters, and authorised web managers.</p>
      </form>
    </main>
  );
}
