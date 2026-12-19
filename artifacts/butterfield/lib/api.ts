import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { WholesaleAccountStatement } from '@workspace/api-client-react';
export type { WholesaleAccountStatement } from '@workspace/api-client-react';
import { isDirectorBrowserMode } from './directorBrowserMode';
import {
  assertBrowserBoundary, BrowserBoundaryError, captureBrowserBoundary,
  endBrowserSession, registerBrowserCredentials, type BrowserRequestBoundary,
} from './browserRequestBoundary';

const TOKEN_KEY = '@butterfield_token';
const REFRESH_TOKEN_KEY = 'butterfield_refresh_token';
const BIOMETRIC_REFRESH_TOKEN_KEY = 'butterfield_biometric_refresh_token';
const BIOMETRIC_ACCOUNT_KEY = '@butterfield_biometric_account';

let browserAccessToken: string | null = null;
const BASE = Platform.OS === 'web' && typeof window !== 'undefined'
  ? `${window.location.origin}/api`
  : process.env.EXPO_PUBLIC_DOMAIN
  ? `https://${process.env.EXPO_PUBLIC_DOMAIN}/api`
  : '/api';

function normalizeServingUrl(url: string): string {
  if (!url) return url;
  if (/^https?:\/\//i.test(url)) return url;
  if (BASE.startsWith('http')) {
    try {
      return new URL(url, BASE).toString();
    } catch {
      return url;
    }
  }
  return url;
}

export function getWholesaleInvoiceUrl(orderId: string): string {
  return `${BASE}/invoices/w/${orderId}`;
}

export function getProductShareUrl(productId: string, slug?: string): string {
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  const base = isDirectorBrowserMode() && typeof window !== 'undefined' ? window.location.origin : domain ? `https://${domain}` : '';
  return `${base}/s/${slug ?? productId}`;
}

export function getTableQrUrl(storeId: string, tableNumber: string): string {
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  const base = isDirectorBrowserMode() && typeof window !== 'undefined' ? window.location.origin : domain ? `https://${domain}` : '';
  return `${base}/api/table/${encodeURIComponent(storeId)}/${encodeURIComponent(tableNumber)}`;
}

export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(message: string, status: number, body: unknown = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

export interface AuthSessionResponse {
  token: string;
  refreshToken: string;
  user: ApiUser;
}

export interface ProfileUpdateResponse {
  user: ApiUser;
  profile: AuthProfile | null;
  token?: string;
  refreshToken?: string;
}

type SessionInvalidHandler = ((boundary?: BrowserRequestBoundary | null | void) => void | Promise<void>) | null;
let sessionInvalidHandler: SessionInvalidHandler = null;
let refreshInFlight: Promise<AuthSessionResponse> | null = null;
let logoutInFlight: Promise<void> | null = null;

async function getDeviceCredential(
  key: string,
  options?: SecureStore.SecureStoreOptions,
): Promise<string | null> {
  if (Platform.OS === 'web') return AsyncStorage.getItem(key);
  return SecureStore.getItemAsync(key, options);
}

async function setDeviceCredential(
  key: string,
  value: string,
  options?: SecureStore.SecureStoreOptions,
): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value, options);
}

async function deleteDeviceCredential(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export function setSessionInvalidHandler(handler: SessionInvalidHandler): () => void {
  sessionInvalidHandler = handler;
  return () => {
    if (sessionInvalidHandler === handler) sessionInvalidHandler = null;
  };
}

export async function getToken(): Promise<string | null> {
  if (isDirectorBrowserMode()) return browserAccessToken;
  return AsyncStorage.getItem(TOKEN_KEY);
}
/** Generated endpoint hooks use the same single-flight session renewal as the existing API. */
export async function getFreshAccessToken(): Promise<string | null> {
  const token = await getToken();
  if (!token) return null;
  let exp = 0;
  try { exp = Number(JSON.parse(atob(token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/'))).exp ?? 0); }
  catch { return token; } // The server, not this decoder, authenticates the token.
  if (exp * 1000 <= Date.now() + 60_000) {
    await refreshAccessToken();
    return getToken();
  }
  return token;
}
export async function clearAccessToken(): Promise<void> {
  if (isDirectorBrowserMode()) { browserAccessToken = null; return; }
  return AsyncStorage.removeItem(TOKEN_KEY);
}
export async function getRefreshToken(): Promise<string | null> {
  // Sentinel only: the actual credential is an HttpOnly cookie.
  if (isDirectorBrowserMode()) return 'browser-cookie';
  const persistedToken = await AsyncStorage.getItem(REFRESH_TOKEN_KEY);
  if (persistedToken) return persistedToken;

  // One-time migration for sessions created by builds that stored the normal
  // refresh credential in SecureStore. New sessions use AsyncStorage so a
  // standard sign-in survives a fully terminated app without keychain gating.
  try {
    const legacyToken = await getDeviceCredential(REFRESH_TOKEN_KEY);
    if (legacyToken) await AsyncStorage.setItem(REFRESH_TOKEN_KEY, legacyToken);
    return legacyToken;
  } catch {
    return null;
  }
}

async function getBiometricAccountId(): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem(BIOMETRIC_ACCOUNT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { userId?: unknown };
    return typeof parsed.userId === 'string' ? parsed.userId : null;
  } catch {
    return null;
  }
}

export async function isBiometricSignInEnabled(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  return (await getBiometricAccountId()) !== null;
}

export async function disableBiometricSignIn(): Promise<void> {
  await Promise.all([
    AsyncStorage.removeItem(BIOMETRIC_ACCOUNT_KEY),
    deleteDeviceCredential(BIOMETRIC_REFRESH_TOKEN_KEY).catch(() => {}),
  ]);
}

export async function enableBiometricSignIn(refreshToken: string, userId: string): Promise<void> {
  if (Platform.OS === 'web') throw new Error('Biometric sign-in is only available in the installed Butterfield app.');
  await setDeviceCredential(BIOMETRIC_REFRESH_TOKEN_KEY, refreshToken, {
    requireAuthentication: true,
    authenticationPrompt: 'Enable biometric sign-in for Butterfield',
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  await AsyncStorage.setItem(BIOMETRIC_ACCOUNT_KEY, JSON.stringify({ userId }));
}

export async function getBiometricRefreshToken(): Promise<string | null> {
  try {
    return await getDeviceCredential(BIOMETRIC_REFRESH_TOKEN_KEY, {
      requireAuthentication: true,
      authenticationPrompt: 'Sign in to Butterfield',
    });
  } catch {
    return null;
  }
}

export async function saveSessionCredentials(
  token: string,
  refreshToken: string,
  userId?: string,
  newSession = false,
): Promise<BrowserRequestBoundary | null | void> {
  if (isDirectorBrowserMode()) {
    const boundary = registerBrowserCredentials(token, userId, newSession);
    browserAccessToken = token;
    await clearLegacyDirectorBrowserCredentials();
    assertBrowserBoundary(boundary);
    return boundary;
  }
  // Persist the renewable credential first. If its write fails, the old access
  // and refresh pair remains retryable. If the later access-token write fails,
  // the successor refresh credential is already safe for the next retry.
  await AsyncStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  await AsyncStorage.setItem(TOKEN_KEY, token);

  const biometricAccountId = await getBiometricAccountId();
  if (!biometricAccountId) return;
  if (userId && biometricAccountId !== userId) {
    await disableBiometricSignIn();
    return;
  }
  try {
    await setDeviceCredential(BIOMETRIC_REFRESH_TOKEN_KEY, refreshToken, {
      requireAuthentication: true,
      authenticationPrompt: 'Update biometric sign-in for Butterfield',
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  } catch {
    // Never leave a visible biometric action backed by a stale rotated token.
    await disableBiometricSignIn();
  }
}

export async function clearToken(): Promise<BrowserRequestBoundary | null | void> {
  browserAccessToken = null;
  if (isDirectorBrowserMode()) {
    const boundary = endBrowserSession();
    await clearLegacyDirectorBrowserCredentials();
    assertBrowserBoundary(boundary);
    return boundary;
  }
  await Promise.all([
    AsyncStorage.removeItem(TOKEN_KEY),
    AsyncStorage.removeItem(REFRESH_TOKEN_KEY),
    disableBiometricSignIn(),
  ]);
}

/** Remove old Director credentials without signing a sibling customer/POS web app out. */
export async function clearLegacyDirectorBrowserCredentials(): Promise<void> {
  const stored = await AsyncStorage.getItem('@butterfield_user');
  if (stored) {
    try {
      const role = JSON.parse(stored)?.role;
      if (role && role !== 'director' && role !== 'master') return;
    } catch { /* Malformed orphan credentials cannot be safely reused. */ }
  }
  await Promise.all([TOKEN_KEY, REFRESH_TOKEN_KEY, BIOMETRIC_ACCOUNT_KEY,
    BIOMETRIC_REFRESH_TOKEN_KEY, '@butterfield_user'].map(key => AsyncStorage.removeItem(key)));
}

async function _vaultReq<T>(path: string, vaultToken: string, options: RequestInit = {}): Promise<T> {
  const boundary = captureBrowserBoundary();
  return request<T>(path, {
    ...options,
    headers: {
      ...(options.headers as Record<string, string>),
      'X-Vault-Token': vaultToken,
    },
  }, true, () => assertBrowserBoundary(boundary, true));
}

async function parseResponseBody(res: Response): Promise<any> {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

function isTerminalSessionRejection(status: number, body: any): boolean {
  const code = body?.code;
  return (
    (status === 401 && code === 'SESSION_INVALID') ||
    (status === 403 && ['SESSION_INVALID', 'ACCOUNT_INACTIVE', 'ACCOUNT_SUSPENDED', 'PENDING_SETUP', 'PROFILE_MISSING'].includes(code))
  );
}

async function invalidateLocalSession(): Promise<void> {
  const boundary = await clearToken();
  assertBrowserBoundary(boundary);
  await sessionInvalidHandler?.(boundary);
}

async function performRefresh(refreshToken: string): Promise<AuthSessionResponse> {
  const boundary = captureBrowserBoundary();
  const web = isDirectorBrowserMode();
  const res = await fetch(`${BASE}/auth/${web ? 'browser/' : ''}refresh`, {
    method: 'POST',
    credentials: web ? 'same-origin' : 'omit',
    headers: { 'Content-Type': 'application/json', ...(web ? { 'X-Browser-Session': '1' } : {}) },
    body: JSON.stringify(web ? {} : { refreshToken }),
  });
  const body = await parseResponseBody(res);
  assertBrowserBoundary(boundary);
  if (!res.ok) {
    if (isTerminalSessionRejection(res.status, body)) await invalidateLocalSession();
    throw new ApiError(body.error ?? `HTTP ${res.status}`, res.status, body);
  }
  const session = body as AuthSessionResponse;
  if (boundary?.accountId && session.user.id !== boundary.accountId) {
    // A shared browser cookie changed in another tab. Never renew an existing
    // account's action into the other account's identity.
    await invalidateLocalSession();
    throw new BrowserBoundaryError();
  }
  await saveSessionCredentials(session.token, session.refreshToken, session.user.id);
  return session;
}

export async function refreshAccessToken(refreshTokenOverride?: string): Promise<AuthSessionResponse> {
  if (refreshInFlight) return refreshInFlight;
  if (logoutInFlight) {
    await logoutInFlight;
    throw new ApiError('Your session has ended. Please sign in again.', 401, { code: 'SESSION_INVALID' });
  }

  const boundary = captureBrowserBoundary();
  refreshInFlight = (async () => {
    const refreshToken = refreshTokenOverride ?? await getRefreshToken();
    assertBrowserBoundary(boundary);
    if (!refreshToken) {
      await invalidateLocalSession();
      throw new ApiError('Your session has expired. Please sign in again.', 401, { code: 'SESSION_INVALID' });
    }
    return performRefresh(refreshToken);
  })();

  try {
    return await refreshInFlight;
  } finally {
    refreshInFlight = null;
  }
}

export function logoutCurrentSession(): Promise<void> {
  if (logoutInFlight) return logoutInFlight;
  const boundary = captureBrowserBoundary();
  logoutInFlight = (async () => {
    try {
      if (refreshInFlight) {
        try {
          await refreshInFlight;
        } catch {
          // A failed refresh cannot produce a successor credential to revoke.
        }
      }
      const refreshToken = await getRefreshToken();
      assertBrowserBoundary(boundary);
      await api.auth.logout(refreshToken);
    } finally {
      logoutInFlight = null;
    }
  })();
  return logoutInFlight;
}

async function request<T>(path: string, options: RequestInit = {}, mayRefresh = true, guard?: () => void): Promise<T> {
  const boundary = captureBrowserBoundary();
  const check = () => { assertBrowserBoundary(boundary); guard?.(); };
  const token = await getToken();
  check();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Session-Renewal': '1',
    ...(options.headers as Record<string, string>),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (isDirectorBrowserMode() && path === '/auth/staff-login') {
    path = '/auth/browser/staff-login';
    headers['X-Browser-Session'] = '1';
  }
  const res = await fetch(`${BASE}${path}`, { ...options, headers, credentials: isDirectorBrowserMode() ? 'same-origin' : 'omit' });
  const body = await parseResponseBody(res);
  check();
  if (!res.ok) {
    const tokenRejected =
      res.status === 401 &&
      ['TOKEN_EXPIRED', 'TOKEN_INVALID'].includes(body?.code);
    if (mayRefresh && token && tokenRejected) {
      await refreshAccessToken();
      check();
      return request<T>(path, options, false, guard);
    }
    if (isTerminalSessionRejection(res.status, body)) await invalidateLocalSession();
    throw new ApiError(body.error ?? `HTTP ${res.status}`, res.status, body);
  }
  return body as T;
}

export const api = {
  auth: {
    register: (data: { email: string; password: string; name: string; phone?: string; birthday?: string }) =>
      request<AuthSessionResponse>('/auth/register', { method: 'POST', body: JSON.stringify(data) }),
    login: (data: { email: string; password: string }) =>
      request<AuthSessionResponse>('/auth/login', { method: 'POST', body: JSON.stringify(data) }),
    staffLogin: (data: { email: string; password: string; latitude?: number; longitude?: number; accuracyMeters?: number }) =>
      request<AuthSessionResponse>('/auth/staff-login', { method: 'POST', body: JSON.stringify(data) }),
    wholesaleApply: (data: {
      email: string; password: string; name: string; phone: string;
      companyName: string; abn?: string; deliveryAddress: string; howDidYouHear?: string;
    }) => request<{ message: string }>('/auth/wholesale-apply', { method: 'POST', body: JSON.stringify(data) }),
    socialLogin: (data: { provider: 'google'; idToken: string } | { provider: 'apple'; idToken: string }) =>
      request<AuthSessionResponse>('/auth/social', { method: 'POST', body: JSON.stringify(data) }),
    refresh: (refreshToken?: string) => refreshAccessToken(refreshToken),
    logout: async (refreshToken: string | null) => {
      const boundary = captureBrowserBoundary();
      const web = isDirectorBrowserMode();
      const res = await fetch(`${BASE}/auth/${web ? 'browser/' : ''}logout`, {
        method: 'POST',
        credentials: web ? 'same-origin' : 'omit',
        headers: { 'Content-Type': 'application/json', ...(web ? { 'X-Browser-Session': '1' } : {}) },
        body: JSON.stringify(web ? {} : { refreshToken }),
      });
      const body = await parseResponseBody(res);
      assertBrowserBoundary(boundary);
      if (!res.ok) throw new ApiError(body.error ?? `HTTP ${res.status}`, res.status, body);
      return body as { success: boolean };
    },
    forgotPassword: (data: { email?: string; phone?: string; method: 'email' | 'sms' }) =>
      request<{ success: boolean; message: string; destination?: string; method?: string; devOtp?: string }>('/auth/forgot-password', { method: 'POST', body: JSON.stringify(data) }),
    verifyResetOtp: (data: { email?: string; phone?: string; otp: string }) =>
      request<{ resetToken: string }>('/auth/verify-reset-otp', { method: 'POST', body: JSON.stringify(data) }),
    resetPassword: (data: { resetToken: string; newPassword: string }) =>
      request<{ success: boolean; message: string }>('/auth/reset-password', { method: 'POST', body: JSON.stringify(data) }),
    me: () => request<{ user: ApiUser; profile: AuthProfile | null }>('/auth/me'),
    validateStaffInvite: (token: string) =>
      request<{ valid: boolean; note: string | null }>(`/auth/validate-staff-invite?token=${encodeURIComponent(token)}`),
    staffRegister: (data: {
      token: string;
      name: string;
      email: string;
      password: string;
      phone: string;
      address: string;
      dateOfBirth: string;
      storeId: string;
      position?: string;
      department?: string;
      taxFileNumber?: string;
      emergencyContact?: { name: string; phone: string; relationship: string };
    }) => request<{ success: boolean; message: string; employeeId: string }>('/auth/staff-register', { method: 'POST', body: JSON.stringify(data) }),
    updateMe: (data: { name?: string; email?: string; phone?: string; deliveryAddress?: string; notificationPreferences?: Record<string, boolean>; profileImage?: string | null; preferredStoreId?: string | null }) =>
      request<ProfileUpdateResponse>('/auth/me', { method: 'PATCH', body: JSON.stringify(data) }),
    deleteAccount: () =>
      request<{ success: boolean; message: string }>('/auth/account', { method: 'DELETE' }),
  },
  products: {
    list: (params?: {
      category?: string;
      search?: string;
      dietaryTags?: string[];
      ids?: string[];
      featured?: boolean;
      limit?: number;
      offset?: number;
    }) => {
      if (!params) return request<ProductListResponse>('/products');
      const qs = new URLSearchParams();
      if (params.category) qs.set('category', params.category);
      if (params.search) qs.set('search', params.search);
      if (params.dietaryTags?.length) qs.set('dietaryTags', params.dietaryTags.join(','));
      if (params.ids?.length) qs.set('ids', params.ids.join(','));
      if (params.featured) qs.set('featured', 'true');
      if (params.limit != null) qs.set('limit', String(params.limit));
      if (params.offset != null) qs.set('offset', String(params.offset));
      const s = qs.toString();
      return request<ProductListResponse>(`/products${s ? `?${s}` : ''}`);
    },
    get:        (id: string) => request<{ data: ApiProduct }>(`/products/${id}`),
    categories: ()         => request<{ data: ProductCategory[] }>('/products/categories'),
    topSellers: ()         => request<{ data: ApiProduct[] }>('/products/top-sellers'),
    buildABoxSizes: () => request<{ data: { size: number; label: string; priceCents: number; imageUrl?: string }[] }>('/products/build-a-box/sizes'),
  },
  orders: {
    list: () => request<{ data: ApiOrder[] }>('/orders'),
    get: (id: string) => request<{ data: ApiOrder }>(`/orders/${id}`),
    approveModification: (id: string) => request<{ data: ApiOrder }>(`/orders/${id}/approve-modification`, { method: 'POST' }),
    declineModification: (id: string) => request<{ data: ApiOrder }>(`/orders/${id}/decline-modification`, { method: 'POST' }),
    create: (data: {
      priceAgreementId?: string;
      items: ApiOrderItem[]; type: string; scheduledFor?: string; notes?: string;
      contactName?: string; contactPhone?: string; contactEmail?: string;
      totalCents: number; stripePaymentIntentId?: string;
      loyaltyPointsUsed?: number; discountCents?: number; deliveryAddress?: string;
      deliveryPostcode?: string; deliveryState?: string;
      paymentMethod?: 'card' | 'pay_at_pickup';
      discountCode?: string; discountCodeId?: string; paymentMethodType?: string;
      claimedRewardId?: string;
      storeId?: string;
      tableNumber?: string;
      useFreeCoffeeReward?: boolean;
    }) => request<{ data: ApiOrder; rewardSavingsCents?: number; freeCoffeeDiscountCents?: number; rewardName?: string }>('/orders', { method: 'POST', body: JSON.stringify(data) }),
    updateStatus: (id: string, status: string) =>
      request<{ data: ApiOrder }>(`/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  },
  discounts: {
    validate: (data: { code: string; items: ApiOrderItem[]; orderType?: string; customerId?: string }) =>
      request<{ valid: boolean; id: string; code: string; discountAmountCents: number; discountType: string; description: string | null }>(
        '/discounts/validate',
        { method: 'POST', body: JSON.stringify(data) },
      ),
  },
  loyalty: {
    profile: () => request<{ data: LoyaltyProfile }>('/loyalty/profile'),
    ensureQr: () => request<{ data: { loyaltyQrToken: string; qrPayload: string } }>('/loyalty/ensure-qr'),
    transactions: () => request<{ data: LoyaltyTransaction[] }>('/loyalty/transactions'),
    rewards: () => request<{ data: LoyaltyReward[] }>('/loyalty/rewards'),
    lookupCustomer: (payload: string) =>
      request<{ data: LoyaltyLookupResult }>('/loyalty/lookup', { method: 'POST', body: JSON.stringify({ qrPayload: payload }) }),
    addCoffeeStamp: (payload: string, quantity = 1, force = false) =>
      request<{ data: LoyaltyLookupResult }>('/loyalty/scan-stamp', { method: 'POST', body: JSON.stringify({ qrPayload: payload, quantity, force }) }),
    useFreeCoffee: (payload: string) =>
      request<{ data: LoyaltyLookupResult & { redeemedAt?: string } }>('/loyalty/use-free-coffee', { method: 'POST', body: JSON.stringify({ qrPayload: payload }) }),
    redeem: (rewardId: string) =>
      request<{ data: ClaimedReward & { rewardName: string; rewardDescription: string; rewardType: string; linkedProductId: string | null }; reward: LoyaltyReward }>('/loyalty/redeem', { method: 'POST', body: JSON.stringify({ rewardId }) }),
    claimedRewards: () =>
      request<{ data: ClaimedReward[] }>('/loyalty/claimed-rewards'),
    cancelClaim: (claimId: string) =>
      request<{ success: boolean; pointsRestored: number }>(`/loyalty/claimed-rewards/${claimId}`, { method: 'DELETE' }),
    applyClaim: (claimId: string) =>
      request<{ success: boolean }>(`/loyalty/claimed-rewards/${claimId}/apply`, { method: 'POST' }),
    unapplyClaim: (claimId: string) =>
      request<{ success: boolean }>(`/loyalty/claimed-rewards/${claimId}/unapply`, { method: 'POST' }),
    claimedRewardsHistory: () =>
      request<{ data: ClaimedReward[] }>('/loyalty/claimed-rewards/history'),
    updateBirthday: (birthday: string) =>
      request<{ data: LoyaltyProfile }>('/loyalty/birthday', { method: 'PATCH', body: JSON.stringify({ birthday }) }),
  },
  staff: {
    profile:      () => request<{ data: StaffProfile }>('/staff/profile'),
    currentShift: () => request<{ data: StaffShift | null }>('/staff/shifts/current'),
    shiftStats:   () => request<{ data: StaffShiftStats }>('/staff/shifts/stats'),
    clockIn:      (data?: { storeId?: string; latitude?: number; longitude?: number; accuracyMeters?: number }) =>
      request<{ data: StaffShift }>('/staff/shifts/clock-in', { method: 'POST', body: JSON.stringify(data ?? {}) }),
    clockOut:     (unpaidBreakMins = 0, coords?: { latitude: number; longitude: number }) =>
      request<{ data: StaffShift }>('/staff/shifts/clock-out', { method: 'POST', body: JSON.stringify({ unpaidBreakMins, ...coords }) }),
    myStoreAssignments: () => request<{ data: StaffStoreAssignment[] }>('/staff/my-store-assignments'),
    tasks:        (category?: string) =>
      request<{ data: StaffTask[] }>(`/staff/tasks${category ? `?category=${encodeURIComponent(category)}` : ''}`),
    completeTask: (taskId: string, isCompleted: boolean) =>
      request<{ data: StaffTask }>(`/staff/tasks/${taskId}/complete`, { method: 'PATCH', body: JSON.stringify({ isCompleted }) }),
    allOrders:    () => request<{ data: ApiOrder[] }>('/staff/orders'),
    updateOrderStatus: (orderId: string, status: string) =>
      request<{ data: ApiOrder }>(`/staff/orders/${orderId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    stores:       () => request<{ data: StoreSummary[] }>('/staff/stores'),
    wastage:      () => request<{ data: StaffWastageEntry[] }>('/staff/wastage'),
    submitWastage:(data: StaffWastageInput) =>
      request<{ data: StaffWastageEntry }>('/staff/wastage', { method: 'POST', body: JSON.stringify(data) }),
    submitIssue:  (data: StaffIssueInput) =>
      request<{ data: StaffIssue }>('/staff/issues', { method: 'POST', body: JSON.stringify(data) }),
    submitLeave:  (data: StaffLeaveInput) =>
      request<{ data: StaffLeaveRequest }>('/staff/leave', { method: 'POST', body: JSON.stringify(data) }),
    myLeave:      () => request<{ data: StaffLeaveRequest[] }>('/staff/leave'),
    members:      () => request<{ data: StaffMember[] }>('/staff/members'),
    timesheet:    (from?: string, to?: string, userId?: string) => {
      const params = new URLSearchParams();
      if (from)   params.set('from', from);
      if (to)     params.set('to', to);
      if (userId) params.set('userId', userId);
      const qs = params.toString();
      return request<{ data: StaffShift[]; staff?: StaffMember[]; isManager: boolean; profile?: StaffProfile | null }>(
        `/staff/timesheet${qs ? `?${qs}` : ''}`,
      );
    },
    geoSettings: {
      get:    () => request<{ data: GeoSettings }>('/staff/settings/geo'),
      update: (radiusMeters: number) =>
        request<{ data: GeoSettings }>('/staff/settings/geo', { method: 'PATCH', body: JSON.stringify({ radiusMeters }) }),
    },
    rosterMine: (params?: { weekStart?: string; from?: string; to?: string }) => {
      const p = params ?? {};
      const qs = p.from && p.to
        ? `?from=${encodeURIComponent(p.from)}&to=${encodeURIComponent(p.to)}`
        : p.weekStart
          ? `?weekStart=${encodeURIComponent(p.weekStart)}`
          : '';
      return request<{ data: RosterShift[] }>(`/staff/roster/mine${qs}`);
    },
    rosterConfirm: (id: string) =>
      request<{ data: RosterShift }>(`/staff/roster/${id}/confirm`, { method: 'PATCH' }),
  },
  shopDisplay: {
    me: () => request<{ data: ShopDisplayMe }>('/shop-display/me'),
    orders: () => request<{ data: ShopDisplayOrder[] }>('/shop-display/orders'),
    updateOrderStatus: (id: string, status: string, cancelReason?: string) =>
      request<{ data: ShopDisplayOrder }>(`/shop-display/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, ...(cancelReason ? { cancelReason } : {}) }) }),
    tasks: (category?: string) =>
      request<{ data: StaffTask[] }>(`/shop-display/tasks${category ? `?category=${encodeURIComponent(category)}` : ''}`),
    completeTask: (taskId: string, isCompleted: boolean, notes?: string) =>
      request<{ data: StaffTask }>(`/shop-display/tasks/${taskId}/complete`, { method: 'PATCH', body: JSON.stringify({ isCompleted, notes }) }),
    taskHistory: (from?: string, to?: string) => {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      const qs = params.toString();
      return request<{ data: ShopDisplayTaskHistory[] }>(`/shop-display/tasks/history${qs ? `?${qs}` : ''}`);
    },
    store:         () => request<{ data: ShopDisplayStore[] }>('/shop-display/store'),
    categories:    () => request<{ data: ProductCategory[] }>('/shop-display/categories'),
    products:      (params?: { manage?: boolean }) => request<{ data: ApiProduct[] }>(`/shop-display/products${params?.manage ? '?manage=true' : ''}`),
    getProduct:    (id: string) => request<{ data: ApiProduct & { variants: any[]; hasVariants: boolean; optionGroups: any[] } }>(`/shop-display/products/${id}`),
    toggleStock:   (productId: string, isSoldOut: boolean) =>
      request<{ data: ApiProduct }>(`/shop-display/products/${productId}/stock`, { method: 'PATCH', body: JSON.stringify({ isSoldOut }) }),
    idleProducts:  () => request<{ data: ApiProduct[] }>('/shop-display/idle-products'),
    customers:     (search: string) =>
      request<{ data: ShopDisplayCustomer[] }>(`/shop-display/customers?search=${encodeURIComponent(search)}`),
    staffAssigned: () => request<{ data: ShopDisplayStaffMember[] }>('/shop-display/staff-assigned'),
    shiftsToday:   () => request<{ data: ShopDisplayShiftToday[] }>('/shop-display/shifts/today'),
    staffClock:    (staffId: string, pin: string) =>
      request<{ data: { clocked: 'in' | 'out'; name: string; shiftId: string; hoursWorked?: string } }>(
        '/shop-display/staff-clock', { method: 'POST', body: JSON.stringify({ staffId, pin }) },
      ),
    verifySettingsPin: (pin: string) =>
      request<{ granted: boolean }>('/shop-display/verify-settings-pin', { method: 'POST', body: JSON.stringify({ pin }) }),
    getLinklyConfig: () =>
      request<{ data: LinklyConfig }>('/shop-display/linkly'),
    saveLinklyConfig: (data: {
      linklyEnabled?: boolean;
      environment?: 'sandbox' | 'production';
      linklyUsername?: string;
      linklyPassword?: string;
      linklyPairingCode?: string;
      linklyPosName?: string;
      linklyPosVersion?: string;
      linklyPosId?: string;
      linklyPosVendorId?: string;
    }) =>
      request<{ success: boolean }>('/shop-display/linkly', { method: 'PATCH', body: JSON.stringify(data) }),
    testLinkly: () =>
      request<{ success: boolean; terminalId?: string | null }>('/shop-display/linkly/test', { method: 'POST', body: '{}' }),
    startLinklyTransaction: (orderId: string) =>
      request<{ data: { sessionId: string; amountCents: number; txnRef?: string } }>('/shop-display/linkly/transaction', { method: 'POST', body: JSON.stringify({ orderId }) }),
    pollLinklyTransaction: (sessionId: string) =>
      request<{ data: LinklyTransactionStatus }>(`/shop-display/linkly/transaction/${sessionId}`),
    cancelLinklyTransaction: (sessionId: string) =>
      request<{ success: boolean }>(`/shop-display/linkly/transaction/${sessionId}`, { method: 'DELETE' }),
    printerBytes: (job?: PrinterJob) =>
      request<{ data: { bytes: string } }>('/shop-display/printer/bytes', { method: 'POST', body: JSON.stringify(job ? { job } : {}) }),
    getPrinterConfig: () =>
      request<{ data: ShopDisplayPrinterConfig }>('/shop-display/printer-config'),
    savePrinterConfig: (data: Partial<ShopDisplayPrinterConfig>) =>
      request<{ success: boolean }>('/shop-display/printer-config', { method: 'PATCH', body: JSON.stringify(data) }),
    getStorePrinterConfig: () =>
      request<{ data: ShopDisplayPrinterConfig | null }>('/shop-display/store-printer-config'),
    testPrint: (data: { ip: string; port?: number; brand?: string }) =>
      request<{ ok: boolean }>('/shop-display/test-print', { method: 'POST', body: JSON.stringify(data) }),
    openDrawer: (data: { ip: string; port?: number; brand?: string; drawerPin?: 0 | 1 }) =>
      request<{ ok: boolean }>('/shop-display/open-drawer', { method: 'POST', body: JSON.stringify(data) }),
    analytics: (range: 'day' | 'week' | 'month', date?: string, storeId?: string | null) => {
      const p = new URLSearchParams({ range });
      if (date) p.set('date', date);
      if (storeId) p.set('storeId', storeId);
      return request<{ data: ShopDisplayAnalytics }>(`/shop-display/analytics?${p}`);
    },
    getInvoiceSettings: () =>
      request<{ data: Record<string, string> }>('/pos/invoice-settings'),
    patchInvoiceSetting: (key: string, value: string) =>
      request<{ data: Record<string, string> }>('/pos/invoice-settings', { method: 'PATCH', body: JSON.stringify({ [key]: value }) }),
    // Table ordering — reads/writes via director routes (shop display user must have director/manager/master role)
    tableOrderingSettings: (storeId: string) =>
      request<{ data: { enabled: boolean; activeTableCount: number; totalTableCount: number } }>(`/director/stores/${storeId}/table-ordering`),
    patchTableOrderingSettings: (storeId: string, enabled: boolean) =>
      request<{ data: { enabled: boolean } }>(`/director/stores/${storeId}/table-ordering`, { method: 'PATCH', body: JSON.stringify({ enabled }) }),
  },
  wholesale: {
    profile:     () => request<{ data: WholesaleProfile }>('/wholesale/profile'),
    account:     () => request<{ data: WholesaleAccount }>('/wholesale/account'),
    orders:      () => request<{ data: WholesaleOrderRecord[] }>('/wholesale/orders'),
    order:       (id: string) => request<{ data: WholesaleOrderRecord }>(`/wholesale/orders/${id}`),
    createOrder: (data: {
      items: { productId: string; qty: number }[];
      poReference?: string;
      notes?: string;
      deliveryType?: string;
      scheduledDate?: string;
      deliveryAddress?: string;
      stripePaymentIntentId?: string;
      paymentMethodType?: string;
    }) =>
      request<{ data: WholesaleOrderRecord }>('/wholesale/orders', { method: 'POST', body: JSON.stringify(data) }),
    invoices:    () => request<{ data: WholesaleInvoice[] }>('/wholesale/invoices'),
    catalog:     () => request<{ data: ApiProduct[] }>('/wholesale/catalog'),
    pricingContext: () => request<{ data: WholesalePricingContext }>('/wholesale/pricing-context'),
    // Cards on file
    cards:       () => request<{ data: WholesaleCard[] }>('/wholesale/cards'),
    addCard:     (data: { paymentMethodId?: string; nameOnCard?: string; cardBrand?: string; last4?: string; expiry?: string; isDefault?: boolean }) =>
      request<{ data: WholesaleCard }>('/wholesale/cards', { method: 'POST', body: JSON.stringify(data) }),
    updateCard:  (id: string, data: { nameOnCard?: string; isDefault?: boolean }) =>
      request<{ data: WholesaleCard }>(`/wholesale/cards/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    deleteCard:  (id: string) => request<{ success: boolean }>(`/wholesale/cards/${id}`, { method: 'DELETE' }),
    createPaymentIntent: (data: { items: { productId: string; qty: number }[]; deliveryType?: 'pickup' | 'delivery'; savePaymentMethod?: boolean; requestId: string }) =>
      request<{ paymentRequired?: boolean; clientSecret: string | null; paymentIntentId: string | null; baseAmountCents?: number; stripeFeeCents?: number; amountCents: number }>(
        '/wholesale/payment-intent',
        { method: 'POST', body: JSON.stringify(data) },
      ),
    confirmSavedMethod: (data: { items: { productId: string; qty: number }[]; deliveryType?: 'pickup' | 'delivery'; paymentMethodId: string; requestId: string }) =>
      request<{ paymentRequired?: boolean; paymentIntentId: string | null; clientSecret: string | null; baseAmountCents?: number; stripeFeeCents?: number; amountCents: number; requiresAction?: boolean; success?: boolean }>(
        '/wholesale/confirm-saved-method',
        { method: 'POST', body: JSON.stringify(data) },
      ),
    confirmIntent: (paymentIntentId: string) =>
      request<{ success?: boolean; requiresAction?: boolean; status: string; paymentIntentId: string; clientSecret: string | null }>(
        '/wholesale/confirm-intent',
        { method: 'POST', body: JSON.stringify({ paymentIntentId }) },
      ),
    updateAccountsEmail: (accountsEmail: string | null) =>
      request<{ data: WholesaleAccount }>('/wholesale/account/accounts-email', { method: 'PATCH', body: JSON.stringify({ accountsEmail }) }),
    updateBusinessHours: (businessHours: string | null) =>
      request<{ data: WholesaleAccount }>('/wholesale/account/business-hours', { method: 'PATCH', body: JSON.stringify({ businessHours }) }),
    deliverySchedule: () =>
      request<{ data: { slots: WholesaleDeliverySlot[] } }>('/wholesale/delivery-schedule'),
    termsStatus: () =>
      request<{ accepted: boolean; currentVersion: string; acceptedVersion: string | null }>('/wholesale/terms/status'),
    acceptTerms: (data: { devicePlatform?: string; appVersion?: string }) =>
      request<{ success: boolean; termsVersion: string }>('/wholesale/terms/accept', { method: 'POST', body: JSON.stringify(data) }),
    logSecurityEvent: (data: { eventType: string; screenName: string; termsVersion?: string; pricingVersion?: string; devicePlatform?: string; appVersion?: string; metadata?: Record<string, unknown> }) =>
      request<{ success: boolean }>('/wholesale/security/event', { method: 'POST', body: JSON.stringify(data) }),
    invoicePaymentIntent: (orderId: string, paymentMethodId?: string) =>
      request<{ clientSecret: string | null; paymentIntentId: string; invoiceAmountCents: number; processingFeeCents: number; totalWithFeeCents: number; requiresAction?: boolean; success?: boolean; status: string }>(
        `/wholesale/invoices/${orderId}/payment-intent`,
        { method: 'POST', body: JSON.stringify({ paymentMethodId }) },
      ),
    invoiceConfirmPayment: (orderId: string, paymentIntentId: string) =>
      request<{ success: boolean }>(`/wholesale/invoices/${orderId}/confirm-payment`, {
        method: 'POST', body: JSON.stringify({ paymentIntentId }),
      }),
  },
  delivery: {
    config: () => request<{ data: RetailDeliveryConfig }>('/delivery-config'),
  },
  addresses: {
    list: () => request<{ data: SavedAddress[] }>('/addresses'),
    create: (data: { label?: string; street: string; apt?: string; suburb: string; postcode: string; state?: string; isDefault?: boolean }) =>
      request<{ data: SavedAddress }>('/addresses', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: { label?: string; street?: string; apt?: string; suburb?: string; postcode?: string; state?: string; isDefault?: boolean }) =>
      request<{ data: SavedAddress }>(`/addresses/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    delete: (id: string) =>
      request<{ success: boolean }>(`/addresses/${id}`, { method: 'DELETE' }),
  },
  stores: {
    list: () => request<{ data: StoreSummary[] }>('/stores'),
    get:  (id: string) => request<{ data: StoreDetail }>(`/stores/${id}`),
  },
  misc: {
    storeStatus: () => request<{ data: { isOpen: boolean; openUntil: string | null; opensAt: string | null; manualOverride: boolean } }>('/store-status'),
    announcements: () => request<{ data: DirectorAnnouncement[] }>('/announcements'),
    feedback: (data: { category?: string; message: string; rating?: number; orderId?: string }) =>
      request<{ data: DirectorFeedback }>('/feedback', { method: 'POST', body: JSON.stringify(data) }),
    homeBanner: () => request<{ data: HomeBannerSlide[] }>('/home-banner'),
    context: () => request<{ data: LiveContext }>('/context'),
  },
  notifications: {
    registerToken: (data: { token: string; platform?: string; deviceName?: string }) =>
      request<{ ok: true }>('/notifications/register-token', { method: 'POST', body: JSON.stringify(data) }),
    unregisterToken: (data: { token: string }) =>
      request<{ ok: true }>('/notifications/register-token', { method: 'DELETE', body: JSON.stringify(data) }),
    getPreferences: () => request<{ data: Record<string, boolean> }>('/notifications/preferences'),
    updatePreferences: (prefs: Record<string, boolean>) =>
      request<{ ok: boolean; data: Record<string, boolean> }>('/notifications/preferences', { method: 'PATCH', body: JSON.stringify(prefs) }),
    logs: () => request<{ data: NotificationLogRecord[] }>('/notifications/logs'),
    send: (data: { type: string; title: string; body: string; targetRole?: string; targetUserId?: string; data?: Record<string, unknown> }) =>
      request<{ ok: true; logId: string; successCount: number; failureCount: number }>('/notifications/send', { method: 'POST', body: JSON.stringify(data) }),
    scheduled: () => request<{ data: ScheduledNotificationRecord[] }>('/notifications/scheduled'),
    createScheduled: (data: {
      title: string;
      message: string;
      imageUrl?: string | null;
      imageObjectPath?: string | null;
      actionType?: string | null;
      actionValue?: string | null;
      audienceType: ScheduledNotificationAudienceType;
      audienceFilters?: ScheduledNotificationFilters | null;
      scheduledAt: string;
      status?: 'draft' | 'scheduled';
    }) =>
      request<{ data: ScheduledNotificationRecord }>('/notifications/scheduled', { method: 'POST', body: JSON.stringify(data) }),
    updateScheduled: (id: string, data: Partial<{
      title: string;
      message: string;
      imageUrl: string | null;
      imageObjectPath: string | null;
      actionType: string | null;
      actionValue: string | null;
      audienceType: ScheduledNotificationAudienceType;
      audienceFilters: ScheduledNotificationFilters | null;
      scheduledAt: string;
      status: ScheduledNotificationStatus;
    }>) =>
      request<{ data: ScheduledNotificationRecord }>(`/notifications/scheduled/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    cancelScheduled: (id: string) =>
      request<{ data: ScheduledNotificationRecord }>(`/notifications/scheduled/${id}/cancel`, { method: 'POST' }),
  },
  welcomeConfig: () => request<{ data: { welcomeBackground: string | null } }>('/welcome-config'),
  payment: {
    config: () => request<{ data: { publishableKey: string | null; merchantDisplayName: string } }>('/payment/config'),
    methods: () => request<{ data: Array<{ id: string; brand: string; last4: string; expMonth: number | null; expYear: number | null; isDefault: boolean }> }>('/payment/methods'),
    saveMethod: (data: { paymentMethodId: string; setAsDefault?: boolean }) =>
      request<{ data: { id: string; brand: string; last4: string; expMonth: number | null; expYear: number | null; isDefault: boolean } }>('/payment/methods', { method: 'POST', body: JSON.stringify(data) }),
    setDefaultMethod: (paymentMethodId: string) =>
      request<{ success: boolean }>(`/payment/methods/${paymentMethodId}/default`, { method: 'PATCH' }),
    deleteMethod: (paymentMethodId: string) =>
      request<{ success: boolean }>(`/payment/methods/${paymentMethodId}`, { method: 'DELETE' }),
    createIntent: (data: {
      paymentMethodId?: string;
      priceAgreementId?: string;
      storeId?: string;
      scheduledFor?: string;
      deliveryAddress?: string;
      deliveryPostcode?: string;
      deliveryState?: string;
      items: Array<{
        productId: string;
        variantId?: string | null;
        quantity: number;
        selectedOptions?: Array<{ optionId?: string; groupId?: string; priceAdjustmentCents?: number }>;
      }>;
      orderType: 'pickup' | 'delivery' | 'table';
      discountCode?: string;
      paymentMethod?: 'card' | 'pay_at_pickup';
      claimedRewardId?: string;
      loyaltyPointsUsed?: number;
      savePaymentMethod?: boolean;
      useFreeCoffeeReward?: boolean;
    }) =>
      request<{
        paymentRequired?: boolean;
        clientSecret: string | null;
        paymentIntentId: string | null;
        customerId?: string | null;
        requiresServerConfirmation?: boolean;
        paymentAlreadySucceeded?: boolean;
        customerEphemeralKeySecret?: string | null;
        amountCents: number;
        discountAmountCents?: number;
        rewardDiscountCents?: number;
      }>('/payment/payment-intent', { method: 'POST', body: JSON.stringify(data) }),
    confirmSavedMethod: (data: {
      priceAgreementId?: string;
      storeId?: string;
      scheduledFor?: string;
      deliveryAddress?: string;
      deliveryPostcode?: string;
      deliveryState?: string;
      items: Array<{
        productId: string;
        variantId?: string | null;
        quantity: number;
        selectedOptions?: Array<{ optionId?: string; groupId?: string; priceAdjustmentCents?: number }>;
      }>;
      orderType: 'pickup' | 'delivery' | 'table';
      discountCode?: string;
      claimedRewardId?: string;
      loyaltyPointsUsed?: number;
      paymentMethodId: string;
      useFreeCoffeeReward?: boolean;
    }) =>
      request<{
        paymentRequired?: boolean;
        paymentIntentId: string | null;
        clientSecret: string | null;
        amountCents: number;
        discountAmountCents?: number;
        requiresAction?: boolean;
        success?: boolean;
      }>('/payment/confirm-saved-method', { method: 'POST', body: JSON.stringify(data) }),
    confirmIntent: (paymentIntentId: string, paymentMethodId?: string) =>
      request<{ success?: boolean; requiresAction?: boolean; paymentIntentId: string; clientSecret: string | null }>(
        '/payment/confirm-intent',
        { method: 'POST', body: JSON.stringify({ paymentIntentId, paymentMethodId }) },
      ),
    cancelIntent: (paymentIntentId: string) =>
      request<{ cancelled: boolean; paymentIntentId: string }>(
        '/payment/cancel-intent',
        { method: 'POST', body: JSON.stringify({ paymentIntentId }) },
      ),
  },
  table: {
    createPaymentIntent: (body: {
      items: Array<{
        productId: string;
        quantity: number;
        variantId?: string | null;
        selectedOptions?: Array<{ optionId?: string; groupId?: string; priceAdjustmentCents?: number }>;
      }>;
      tableNumber: string;
      storeId: string;
    }) =>
      request<{
        clientSecret: string | null;
        paymentIntentId: string;
        amountCents: number;
        paymentRequired?: boolean;
      }>('/table/payment-intent', { method: 'POST', body: JSON.stringify(body) }),
    placeOrder: (body: {
      stripePaymentIntentId: string;
      items: Array<{
        productId: string;
        quantity: number;
        variantId?: string | null;
        variantName?: string;
        name?: string;
        unitCents?: number;
        selectedOptions?: Array<{
          optionId?: string;
          groupId?: string;
          optionName?: string;
          groupName?: string;
          priceAdjustmentCents?: number;
        }>;
        notes?: string;
      }>;
      tableNumber: string;
      storeId: string;
      contactName: string;
      contactPhone: string;
      contactEmail?: string;
      notes?: string;
    }) =>
      request<{
        order: { id: string; orderNumber: string; totalCents: number };
        stamps?: { count: number; total: number; goal: number };
        rewardsEarned?: boolean;
      }>('/table/orders', { method: 'POST', body: JSON.stringify(body) }),
  },
  director: {
    verifySettingsPin:   (pin: string) => request<{ granted: boolean }>('/director/verify-settings-pin', { method: 'POST', body: JSON.stringify({ pin }) }),
    stats:               () => request<{ data: DirectorStats }>('/director/stats'),
    hourlyRevenue:       () => request<{ data: DirectorHourlyRevenue[] }>('/director/stats/hourly-revenue'),
    topProducts:         () => request<{ data: DirectorTopProduct[] }>('/director/stats/top-products'),
    activity:            () => request<{ data: DirectorActivityItem[] }>('/director/activity'),
    sessions:            () => request<{ data: { today: {hour:number;count:number}[]; lastWeek: {hour:number;count:number}[]; totalToday: number; totalLastWeek: number; pctChange: number|null; liveCount: number } }>('/director/sessions'),
    insights:            () => request<{ data: { hourly: {hour:number;revenueCents:number}[]; lastWeekHourly: {hour:number;revenueCents:number}[]; sessions: {hour:number;count:number}[]; totalRevenueCents: number; totalSessions: number; liveCount: number } }>('/director/stats/insights'),
    sparklines:          () => request<{ data: { aov: number[]; sessions: number[] } }>('/director/sparklines'),
    revenue:             (from: string, to: string) => request<{ data: { total: number; from: string; to: string } }>(`/director/stats/revenue?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
    deletedAccounts:     () => request<{ data: DeletedAccount[] }>('/director/deleted-accounts'),
    restoreAccount:      (id: string) => request<{ success: boolean; data: DeletedAccount }>(`/director/deleted-accounts/${id}/restore`, { method: 'POST' }),
    orders:              () => request<{ data: ApiOrder[]; summary?: UnifiedOrdersSummary }>('/director/orders'),
    unifiedOrders: (opts?: {
      channel?: 'all' | 'app' | 'pos' | 'wholesale';
      status?: string;
      paymentStatus?: string;
      date?: string;
      from?: string;
      to?: string;
      search?: string;
      limit?: number;
    }) => {
      const params = new URLSearchParams();
      if (opts?.channel)       params.set('channel',       opts.channel);
      if (opts?.status)        params.set('status',        opts.status);
      if (opts?.paymentStatus) params.set('paymentStatus', opts.paymentStatus);
      if (opts?.date)          params.set('date',          opts.date);
      if (opts?.from)          params.set('from',          opts.from);
      if (opts?.to)            params.set('to',            opts.to);
      if (opts?.search)        params.set('search',        opts.search);
      if (opts?.limit)         params.set('limit',         String(opts.limit));
      const qs = params.toString();
      return request<{ data: ApiOrder[]; summary: UnifiedOrdersSummary }>(`/director/orders/unified${qs ? `?${qs}` : ''}`);
    },
    posOrders: (opts?: { date?: string; status?: string; paymentMethod?: string }) => {
      const params = new URLSearchParams();
      if (opts?.date)          params.set('date',          opts.date);
      if (opts?.status)        params.set('status',        opts.status);
      if (opts?.paymentMethod) params.set('paymentMethod', opts.paymentMethod);
      const qs = params.toString();
      return request<{ data: PosTransaction[] }>(`/director/pos-orders${qs ? `?${qs}` : ''}`);
    },
    posSummary: (date?: string) => {
      const qs = date ? `?date=${encodeURIComponent(date)}` : '';
      return request<{ data: PosSummary }>(`/director/pos/summary${qs}`);
    },
    posTransactions: (opts?: { date?: string; status?: string; paymentMethod?: string }) => {
      const params = new URLSearchParams();
      if (opts?.date)          params.set('date',          opts.date);
      if (opts?.status)        params.set('status',        opts.status);
      if (opts?.paymentMethod) params.set('paymentMethod', opts.paymentMethod);
      const qs = params.toString();
      return request<{ data: PosTransaction[] }>(`/director/pos/transactions${qs ? `?${qs}` : ''}`);
    },
    voidPosTransaction:  (id: string) =>
      request<{ data: { id: string; status: string; orderNumber: string | null } }>(`/director/pos/transactions/${id}/void`, { method: 'POST' }),
    unvoidPosTransaction: (id: string) =>
      request<{ data: { id: string; status: string; orderNumber: string | null } }>(`/director/pos/transactions/${id}/unvoid`, { method: 'POST' }),
    refundPosTransaction: (id: string, reason?: string) =>
      request<{ data: { id: string; status: string; orderNumber: string | null; refundType: 'stripe' | 'cash' } }>(`/director/pos/transactions/${id}/refund`, { method: 'POST', body: JSON.stringify(reason ? { reason } : {}) }),
    acceptOrder:         (id: string) => request<{ data: ApiOrder }>(`/director/orders/${id}/accept`, { method: 'POST' }),
    updateOrderStatus:   (id: string, status: string, cancelReason?: string) => request<{ data: ApiOrder }>(`/director/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, ...(cancelReason ? { cancelReason } : {}) }) }),
    modifyOrderItems:    (id: string, modifiedItems: any[], reason: string) => request<{ data: ApiOrder }>(`/director/orders/${id}/modify-items`, { method: 'PATCH', body: JSON.stringify({ modifiedItems, reason }) }),
    availableProductsForOrder: (id: string) => request<{ data: Array<{ id: string; name: string; priceCents: number; salePriceCents?: number | null; category?: string | null; variants: Array<{ id: string; name: string; priceCents: number }> }> }>(`/director/orders/${id}/available-products`),
    users:               (opts?: { includeTerminated?: boolean }) => request<{ data: DirectorUserSummary[] }>(`/director/users${opts?.includeTerminated ? '?includeTerminated=true' : ''}`),
    staffMember:         (userId: string) => request<{ data: DirectorStaffMember }>(`/director/staff/${userId}`),
    updateStaff:         (userId: string, data: { name?: string; email?: string; phone?: string; address?: string; taxFileNumber?: string; position?: string; department?: string; hourlyRateCents?: number; employmentStatus?: string }) =>
      request<{ data: DirectorStaffMember }>(`/director/staff/${userId}`, { method: 'PATCH', body: JSON.stringify(data) }),
    staffClockIn:        (userId: string) => request<{ data: StaffShift }>(`/director/staff/${userId}/clock-in`, { method: 'POST' }),
    staffClockOut:       (userId: string) => request<{ data: StaffShift }>(`/director/staff/${userId}/clock-out`, { method: 'POST' }),
    staffLeave:          (userId: string) => request<{ data: StaffLeaveRequest[] }>(`/director/staff/${userId}/leave`),
    approveLeave:        (leaveId: string, approved: boolean, note?: string) => request<{ data: StaffLeaveRequest }>(`/director/staff/leave/${leaveId}/review`, { method: 'PATCH', body: JSON.stringify({ approved, note }) }),
    approveStaff:        (userId: string, approved: boolean) => request<{ data: DirectorStaffMember }>(`/director/staff/${userId}/approve`, { method: 'PATCH', body: JSON.stringify({ approved }) }),
    terminateStaff:      (userId: string) => request<{ data: { status: string } }>(`/director/staff/${userId}/terminate`, { method: 'PATCH' }),
    reinstateStaff:      (userId: string) => request<{ data: { status: string } }>(`/director/staff/${userId}/reinstate`, { method: 'PATCH' }),
    promoteToDirector:   (userId: string) => request<{ data: DirectorStaffMember }>(`/director/staff/${userId}/promote-director`, { method: 'PATCH' }),
    setStaffOrdersPermission: (userId: string, canViewOrders: boolean) =>
      request<{ data: DirectorStaffMember }>(`/director/staff/${userId}/orders-permission`, { method: 'PATCH', body: JSON.stringify({ canViewOrders }) }),
    // Product catalog management
    categories:       ()                      => request<{ data: DirectorCategory[] }>('/director/categories'),
    createCategory:   (d: DirectorCategoryInput)                => request<{ data: DirectorCategory }>('/director/categories', { method: 'POST', body: JSON.stringify(d) }),
    updateCategory:   (id: string, d: DirectorCategoryInput)    => request<{ data: DirectorCategory }>(`/director/categories/${id}`, { method: 'PATCH', body: JSON.stringify(d) }),
    deleteCategory:   (id: string)            => request<{ success: boolean }>(`/director/categories/${id}`, { method: 'DELETE' }),
    optionGroups:     ()                      => request<{ data: DirectorOptionGroup[] }>('/director/option-groups'),
    createOptionGroup:(d: DirectorOptionGroupInput)                => request<{ data: DirectorOptionGroup }>('/director/option-groups', { method: 'POST', body: JSON.stringify(d) }),
    updateOptionGroup:(id: string, d: DirectorOptionGroupInput)    => request<{ data: DirectorOptionGroup }>(`/director/option-groups/${id}`, { method: 'PATCH', body: JSON.stringify(d) }),
    deleteOptionGroup:(id: string)            => request<{ success: boolean }>(`/director/option-groups/${id}`, { method: 'DELETE' }),
    createOption:     (groupId: string, d: DirectorOptionInput) => request<{ data: DirectorOption }>(`/director/option-groups/${groupId}/options`, { method: 'POST', body: JSON.stringify(d) }),
    updateOption:     (groupId: string, id: string, d: DirectorOptionInput) => request<{ data: DirectorOption }>(`/director/option-groups/${groupId}/options/${id}`, { method: 'PATCH', body: JSON.stringify(d) }),
    deleteOption:     (groupId: string, id: string) => request<{ success: boolean }>(`/director/option-groups/${groupId}/options/${id}`, { method: 'DELETE' }),
    productVariants:  (productId: string)     => request<{ data: DirectorProductVariant[] }>(`/director/products/${productId}/variants`),
    createVariant:    (productId: string, d: DirectorProductVariantInput) => request<{ data: DirectorProductVariant }>(`/director/products/${productId}/variants`, { method: 'POST', body: JSON.stringify(d) }),
    updateVariant:    (productId: string, id: string, d: DirectorProductVariantInput) => request<{ data: DirectorProductVariant }>(`/director/products/${productId}/variants/${id}`, { method: 'PATCH', body: JSON.stringify(d) }),
    deleteVariant:    (productId: string, id: string) => request<{ success: boolean }>(`/director/products/${productId}/variants/${id}`, { method: 'DELETE' }),
    // Store management
    storesList:      () => request<{ data: StoreSummary[] }>('/director/stores'),
    storeDetail:     (id: string) => request<{ data: StoreDetail }>(`/director/stores/${id}`),
    createStore:     (data: StoreInput) => request<{ data: StoreDetail }>('/director/stores', { method: 'POST', body: JSON.stringify(data) }),
    updateStore:     (id: string, data: Partial<StoreInput>) => request<{ data: StoreDetail }>(`/director/stores/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    deleteStore:     (id: string) => request<{ success: boolean }>(`/director/stores/${id}`, { method: 'DELETE' }),
    restoreStore:    (id: string) => request<{ success: boolean; data: StoreDetail }>(`/director/stores/${id}/restore`, { method: 'POST' }),
    storeHours:      (id: string) => request<{ data: StoreHour[] }>(`/director/stores/${id}/hours`),
    setStoreHours:   (id: string, hours: StoreHour[] ) => request<{ data: StoreHour[] }>(`/director/stores/${id}/hours`, { method: 'PUT', body: JSON.stringify({ hours }) }),
    // Store tables
    storeTables:     (storeId: string) => request<{ data: StoreTable[] }>(`/director/stores/${storeId}/tables`),
    createTable:     (storeId: string, data: { tableNumber: string; label?: string; isActive?: boolean; sortOrder?: number }) =>
      request<{ data: StoreTable }>(`/director/stores/${storeId}/tables`, { method: 'POST', body: JSON.stringify(data) }),
    updateTable:     (storeId: string, tableId: string, data: { tableNumber?: string; label?: string; isActive?: boolean; sortOrder?: number }) =>
      request<{ data: StoreTable }>(`/director/stores/${storeId}/tables/${tableId}`, { method: 'PATCH', body: JSON.stringify(data) }),
    deleteTable:     (storeId: string, tableId: string) =>
      request<{ success: boolean }>(`/director/stores/${storeId}/tables/${tableId}`, { method: 'DELETE' }),
    tableOrderingSettings: (storeId: string) =>
      request<{ data: { enabled: boolean; activeTableCount: number; totalTableCount: number } }>(`/director/stores/${storeId}/table-ordering`),
    patchTableOrderingSettings: (storeId: string, enabled: boolean) =>
      request<{ data: { enabled: boolean } }>(`/director/stores/${storeId}/table-ordering`, { method: 'PATCH', body: JSON.stringify({ enabled }) }),
    // Staff-store assignments
    staffAssignments:(userId: string) => request<{ data: StaffStoreAssignment[] }>(`/director/staff/${userId}/store-assignments`),
    createAssignment:(data: { staffId: string; storeId: string; isPrimary?: boolean }) =>
      request<{ data: StaffStoreAssignment }>('/director/store-assignments', { method: 'POST', body: JSON.stringify(data) }),
    updateAssignment:(id: string, data: { isPrimary?: boolean; isActive?: boolean }) =>
      request<{ data: StaffStoreAssignment }>(`/director/store-assignments/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    deleteAssignment:(id: string) => request<{ success: boolean }>(`/director/store-assignments/${id}`, { method: 'DELETE' }),
    // Clock override
    clockOverride:   (data: { userId: string; action: 'clock-in' | 'clock-out'; storeId?: string; reason: string; latitude?: number; longitude?: number }) =>
      request<{ data: StaffShift }>('/director/clock-override', { method: 'POST', body: JSON.stringify(data) }),
    clockEvents:     () => request<{ data: StaffShift[] }>('/director/clock-events'),
    deleteUser:          (userId: string) => request<{ success: boolean }>(`/director/users/${userId}`, { method: 'DELETE' }),
    setWholesaleStatus:  (accountId: string, status: string) => request<{ data: WholesaleAccount }>(`/director/wholesale/${accountId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    wholesaleDeliverySettings: () =>
      request<{ data: { slots: WholesaleDeliverySlot[]; cutoffReminderEnabled: boolean } }>('/director/wholesale-delivery-settings'),
    updateWholesaleDeliverySettings: (data: { slots: WholesaleDeliverySlot[]; cutoffReminderEnabled: boolean }) =>
      request<{ success: boolean }>('/director/wholesale-delivery-settings', { method: 'PATCH', body: JSON.stringify(data) }),
    buildABoxConfig:     () => request<{ data: { sizes: BuildABoxSize[]; products: BuildABoxProductConfig[] } }>('/director/build-a-box/config'),
    updateBuildABoxConfig: (data: { sizes?: BuildABoxSize[]; products?: BuildABoxProductConfig[] }) =>
      request<{ success: boolean }>('/director/build-a-box/config', { method: 'PATCH', body: JSON.stringify(data) }),
    products:            () => request<{ data: DirectorCatalogProduct[] }>('/director/products'),
    wholesaleProducts:   () => request<{ data: DirectorProduct[] }>('/director/products?wholesale=true'),
    createProduct:       (data: DirectorProductInput) => request<{ data: DirectorCatalogProduct }>('/director/products', { method: 'POST', body: JSON.stringify(data) }),
    updateProduct:       (id: string, updates: Partial<DirectorProductInput>) => request<{ data: DirectorCatalogProduct }>(`/director/products/${id}`, { method: 'PATCH', body: JSON.stringify(updates) }),
    archiveProduct:      (id: string) => request<{ success: boolean }>(`/director/products/${id}`, { method: 'DELETE' }),
    deleteProductPermanent: (id: string) => request<{ success: boolean }>(`/director/products/${id}/permanent`, { method: 'DELETE' }),
    settings:            () => request<{ data: Record<string, string> }>('/director/settings'),
    updateSettings:      (settings: Record<string, string>) => request<{ data: Record<string, string> }>('/director/settings', { method: 'PATCH', body: JSON.stringify(settings) }),
    loyaltyTierSettings: async () => {
      const res = await request<{ data: Record<string, string> }>('/director/settings');
      return {
        data: parseLoyaltyTierSettingsValue(res.data.loyalty_tier_settings),
      };
    },
    updateLoyaltyTierSettings: async (settings: LoyaltyTierSettings) => {
      const res = await request<{ data: Record<string, string> }>('/director/settings', {
        method: 'PATCH',
        body: JSON.stringify({ loyalty_tier_settings: JSON.stringify(settings) }),
      });
      return {
        data: parseLoyaltyTierSettingsValue(res.data.loyalty_tier_settings),
      };
    },
    printerBytes:        (job?: PrinterJob) =>
      request<{ data: { bytes: string } }>('/director/printer/bytes', { method: 'POST', body: JSON.stringify(job ? { job } : {}) }),
    homeBanner:          () => request<{ data: HomeBannerCarouselConfig }>('/director/home-banner'),
    updateHomeBanner:    (config: HomeBannerCarouselConfig) => request<{ data: HomeBannerCarouselConfig }>('/director/home-banner', { method: 'PATCH', body: JSON.stringify(config) }),
    wholesale:                 () => request<{ data: WholesaleAccount[] }>('/director/wholesale'),
    wholesaleSecurityEvents:   (params?: { eventType?: string; businessName?: string }) => {
      const qs = new URLSearchParams();
      if (params?.eventType)    qs.set('eventType', params.eventType);
      if (params?.businessName) qs.set('businessName', params.businessName);
      const q = qs.toString();
      return request<{ data: any[] }>(`/director/wholesale-security/events${q ? `?${q}` : ''}`);
    },
    wholesaleTermsAcceptances: () =>
      request<{ data: any[] }>('/director/wholesale-security/acceptances'),
    wholesaleInvoicesList: () => request<{ data: any[] }>('/director/wholesale/invoices'),
    wholesaleStatement: (accountId: string) =>
      request<WholesaleAccountStatement>(`/director/wholesale/${encodeURIComponent(accountId)}/statement`),
    markWholesaleInvoicePaid: (orderId: string, paymentReference?: string) =>
      request<{ data: any }>(`/director/wholesale/invoices/${orderId}/mark-paid`, {
        method: 'PATCH',
        body: JSON.stringify({ paymentReference: paymentReference ?? null }),
      }),
    sendInvoiceReminder: (orderId: string) =>
      request<{ success: boolean; sentTo: string }>(`/director/wholesale/invoices/${orderId}/send-reminder`, { method: 'POST' }),
    createStaff:         (data: { name: string; email: string; password: string; position?: string; department?: string; isManager?: boolean; hourlyRateCents?: number; phone?: string; address?: string; taxFileNumber?: string; employmentStatus?: string }) =>
      request<{ data: DirectorStaffMember }>('/director/create-staff', { method: 'POST', body: JSON.stringify(data) }),
    generateStaffInvite: (data: { note?: string; expiryDays?: number }) =>
      request<{ data: StaffInviteToken }>('/director/staff-invites', { method: 'POST', body: JSON.stringify(data) }),
    listStaffInvites:    () => request<{ data: StaffInviteToken[] }>('/director/staff-invites'),
    revokeStaffInvite:   (id: string) => request<{ success: boolean }>(`/director/staff-invites/${id}`, { method: 'DELETE' }),
    createWholesale:     (data: { name: string; email: string; password: string; companyName: string; abn?: string; phone?: string }) =>
      request<{ data: WholesaleAccount }>('/director/create-wholesale', { method: 'POST', body: JSON.stringify(data) }),
    shopDisplays:        () => request<{ data: ShopDisplayUser[] }>('/director/shop-displays'),
    createShopDisplay:   (data: { name: string; email: string; password: string; phone?: string }) =>
      request<{ data: ShopDisplayUser }>('/director/shop-displays', { method: 'POST', body: JSON.stringify(data) }),
    updateShopDisplay:   (id: string, data: { name?: string; email?: string; phone?: string; status?: 'active' | 'inactive' | 'suspended'; permissions?: string[] }) =>
      request<{ data: ShopDisplayUser }>(`/director/shop-displays/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    resetShopDisplayPassword: (id: string, password: string) =>
      request<{ success: boolean }>(`/director/shop-displays/${id}/password`, { method: 'PATCH', body: JSON.stringify({ password }) }),
    deleteShopDisplay:   (id: string) => request<{ success: boolean }>(`/director/shop-displays/${id}`, { method: 'DELETE' }),
    setStaffClockPin:    (staffId: string, pin: string | null) =>
      request<{ success: boolean }>(`/director/staff/${staffId}/clock-pin`, { method: 'PATCH', body: JSON.stringify({ pin }) }),
    setStaffSettingsPin: (staffId: string, pin: string | null) =>
      request<{ success: boolean }>(`/director/staff/${staffId}/settings-pin`, { method: 'PATCH', body: JSON.stringify({ pin }) }),

    // Pricing tiers
    tiers:               () => request<{ data: PricingTier[] }>('/director/tiers'),
    tier:                (id: string) => request<{ data: PricingTier }>(`/director/tiers/${id}`),
    createTier:          (data: PricingTierInput) => request<{ data: PricingTier }>('/director/tiers', { method: 'POST', body: JSON.stringify(data) }),
    updateTier:          (id: string, data: PricingTierInput) => request<{ data: PricingTier }>(`/director/tiers/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    archiveTier:         (id: string) => request<{ success: boolean; data: PricingTier }>(`/director/tiers/${id}`, { method: 'DELETE' }),
    deleteTier:          (id: string, force?: boolean) =>
      request<{ success: boolean; assignedCount?: number; unassignedCount?: number }>(
        `/director/tiers/${id}`, { method: 'DELETE', body: force ? JSON.stringify({ force: true }) : undefined },
      ),

    // Quantity price breaks
    tierProductRules:    (tierId: string) => request<{ data: TierProductRule[] }>(`/director/tiers/${tierId}/product-rules`),
    qtyBreaks:           (params?: { productId?: string; tierId?: string; customerId?: string }) => {
      const q = new URLSearchParams(
        Object.entries(params ?? {}).reduce<Record<string, string>>((acc, [key, value]) => {
          if (value) acc[key] = value;
          return acc;
        }, {}),
      ).toString();
      return request<{ data: QuantityPriceBreak[] }>(`/director/quantity-breaks${q ? `?${q}` : ''}`);
    },
    createQtyBreak:      (data: QuantityPriceBreakInput) => request<{ data: QuantityPriceBreak }>('/director/quantity-breaks', { method: 'POST', body: JSON.stringify(data) }),
    updateQtyBreak:      (id: string, data: QuantityPriceBreakInput) => request<{ data: QuantityPriceBreak }>(`/director/quantity-breaks/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    deleteQtyBreak:      (id: string) => request<{ success: boolean }>(`/director/quantity-breaks/${id}`, { method: 'DELETE' }),

    // Customer custom pricing
    customerPricing:     (customerId?: string) => request<{ data: CustomerPricingRule[] }>(`/director/customer-pricing${customerId ? `?customerId=${customerId}` : ''}`),
    createCustomerPricing:(data: CustomerPricingRuleInput) => request<{ data: CustomerPricingRule }>('/director/customer-pricing', { method: 'POST', body: JSON.stringify(data) }),
    updateCustomerPricing:(id: string, data: CustomerPricingRuleInput) => request<{ data: CustomerPricingRule }>(`/director/customer-pricing/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    deleteCustomerPricing:(id: string) => request<{ success: boolean }>(`/director/customer-pricing/${id}`, { method: 'DELETE' }),

    // Wholesale account ops
    assignTier:          (accountId: string, data: { tierId?: string | null; customPricingEnabled?: boolean }) =>
      request<{ data: WholesaleAccount }>(`/director/wholesale/${accountId}/tier`, { method: 'PATCH', body: JSON.stringify(data) }),
    suspendWholesale:    (accountId: string, data: { isSuspended: boolean; suspendedReason?: string }) =>
      request<{ data: WholesaleAccount }>(`/director/wholesale/${accountId}/suspend`, { method: 'PATCH', body: JSON.stringify(data) }),
    updateWholesale:     (accountId: string, data: {
      companyName?: string | null;
      abn?: string | null;
      contactName?: string | null;
      phone?: string | null;
      email?: string | null;
      pricingTier?: string | null;
      businessHours?: string | null;
      creditEnabled?: boolean;
      creditLimitCents?: number;
      creditNotes?: string | null;
      paymentTerms?: string | null;
      deliveryAddress?: string;
      deliveryFeeCents?: number;
      minimumOrderCents?: number;
      accountManagerName?: string | null;
      accountManagerPhone?: string | null;
      accountManagerEmail?: string | null;
      accountsEmail?: string | null;
    }) =>
      request<{ data: WholesaleAccount }>(`/director/wholesale/${accountId}`, { method: 'PATCH', body: JSON.stringify(data) }),
    wholesaleCards:      (accountId: string) => request<{ data: WholesaleCard[] }>(`/director/wholesale/${accountId}/cards`),

    // Wholesale order management (edit, adjust, resend invoice, create)
    editWholesaleOrderItems: (id: string, data: { items: { productId: string; qty: number; unitPriceCents?: number; productName?: string }[]; notes?: string }) =>
      request<{ data: WholesaleOrderRecord }>(`/director/wholesale/orders/${id}/items`, { method: 'PATCH', body: JSON.stringify(data) }),
    adjustWholesaleOrder: (id: string, data: { amountCents: number; reason: string; type?: string; lineItems?: Array<{ productId?: string; productName?: string; qty?: number; amountCents: number }> }) =>
      request<{ data: WholesaleOrderRecord & { creditEntry: any } }>(`/director/wholesale/orders/${id}/adjust`, { method: 'POST', body: JSON.stringify(data) }),
    sendRevisedWholesaleInvoice: (id: string) =>
      request<{ success: boolean; sentTo: string }>(`/director/wholesale/orders/${id}/send-revised-invoice`, { method: 'POST' }),
    createWholesaleOrder: (data: { accountId: string; items: { productId: string; qty: number; unitPriceCents?: number; productName?: string }[]; poReference?: string; notes?: string; deliveryType?: string; scheduledDate?: string; deliveryAddress?: string }) =>
      request<{ data: WholesaleOrderRecord }>('/director/wholesale/orders', { method: 'POST', body: JSON.stringify(data) }),

    // Product wholesale access
    setProductWholesaleAccess: (id: string, data: ProductWholesaleAccessInput) =>
      request<{ data: DirectorCatalogProduct }>(`/director/products/${id}/wholesale-access`, { method: 'PATCH', body: JSON.stringify(data) }),

    // Rewards CRUD
    rewards:             () => request<{ data: DirectorReward[] }>('/director/rewards'),
    createReward:        (data: Partial<DirectorReward>) => request<{ data: DirectorReward }>('/director/rewards', { method: 'POST', body: JSON.stringify(data) }),
    updateReward:        (id: string, data: Partial<DirectorReward>) => request<{ data: DirectorReward }>(`/director/rewards/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    deleteReward:        (id: string) => request<{ success: boolean }>(`/director/rewards/${id}`, { method: 'DELETE' }),
    restoreReward:       (id: string) => request<{ data: DirectorReward }>(`/director/rewards/${id}/restore`, { method: 'POST' }),
    rewardClaims:        (id: string) => request<{ data: DirectorRewardClaim[] }>(`/director/rewards/${id}/claims`),

    // Announcements / Notifications
    allAnnouncements:    () => request<{ data: DirectorAnnouncement[] }>('/director/announcements'),
    createAnnouncement:  (data: Partial<DirectorAnnouncement>) => request<{ data: DirectorAnnouncement }>('/director/announcements', { method: 'POST', body: JSON.stringify(data) }),
    updateAnnouncement:  (id: string, data: Partial<DirectorAnnouncement>) => request<{ data: DirectorAnnouncement }>(`/director/announcements/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    deleteAnnouncement:  (id: string) => request<{ success: boolean }>(`/director/announcements/${id}`, { method: 'DELETE' }),

    // Discount codes
    discountCodes:       () => request<{ data: DiscountCodeRecord[] }>('/director/discount-codes'),
    createDiscountCode:  (data: DiscountCodeInput) => request<{ data: DiscountCodeRecord }>('/director/discount-codes', { method: 'POST', body: JSON.stringify(data) }),
    updateDiscountCode:  (id: string, data: DiscountCodeInput) => request<{ data: DiscountCodeRecord }>(`/director/discount-codes/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    deleteDiscountCode:  (id: string) => request<{ success: boolean }>(`/director/discount-codes/${id}`, { method: 'DELETE' }),

    // Reports (legacy summary)
    reports:             () => request<{ data: DirectorReports }>('/director/reports'),
    // Analytics sub-endpoints (accept from/to YYYY-MM-DD params)
    reportsSummary: (from: string, to: string) =>
      request<{ data: ReportsSummary }>(`/director/reports/summary?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
    reportsProducts: (from: string, to: string) =>
      request<{ data: ReportsProduct[] }>(`/director/reports/products?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
    reportsBusyTimes: (from: string, to: string) =>
      request<{ data: ReportsBusyBucket[] }>(`/director/reports/busy-times?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
    reportsStaff: (from: string, to: string) =>
      request<{ data: ReportsStaffMember[] }>(`/director/reports/staff?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
    reportsPayments: (from: string, to: string) =>
      request<{ data: ReportsPaymentBreakdown[]; meta?: { totalCents: number; splitTransactionCount: number; splitTotalCents: number } }>(`/director/reports/payments?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
    reportsRefunds: (from: string, to: string) =>
      request<{ data: ReportsRefundsData }>(`/director/reports/refunds?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
    reportsCustomers: (from: string, to: string) =>
      request<{ data: ReportsCustomerGrowth }>(`/director/reports/customers?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),

    // Unified Finance Workspace
    financeOverview: (params: { from: string; to: string; channel?: 'all' | 'app' | 'pos' | 'wholesale'; storeId?: string }) => {
      const qs = new URLSearchParams({ from: params.from, to: params.to });
      if (params.channel && params.channel !== 'all') qs.set('channel', params.channel);
      if (params.storeId && params.storeId !== 'all') qs.set('storeId', params.storeId);
      return request<{ data: FinanceOverviewResponse }>(`/director/finance/overview?${qs.toString()}`);
    },
    financeTransactions: (params: {
      from: string;
      to: string;
      channel?: 'all' | 'app' | 'pos' | 'wholesale';
      tender?: 'all' | 'eftpos' | 'cash' | 'split' | 'other' | 'wholesale';
      status?: 'all' | 'active' | 'refunded' | 'voided' | 'cancelled';
      limit?: number;
    }) => {
      const qs = new URLSearchParams({ from: params.from, to: params.to });
      if (params.channel && params.channel !== 'all') qs.set('channel', params.channel);
      if (params.tender && params.tender !== 'all') qs.set('tender', params.tender);
      if (params.status && params.status !== 'all') qs.set('status', params.status);
      if (params.limit) qs.set('limit', String(params.limit));
      return request<{ data: FinanceTransactionsResponse }>(`/director/finance/transactions?${qs.toString()}`);
    },
    registerReports: (params?: { from?: string; to?: string; register?: string; staffUserId?: string; closeMethod?: 'manual' | 'auto'; variance?: 'all' | 'with_variance' | 'without_variance'; activity?: 'all' | 'meaningful' | 'empty' }) => {
      const qs = new URLSearchParams();
      if (params?.from) qs.set('from', params.from);
      if (params?.to) qs.set('to', params.to);
      if (params?.register) qs.set('register', params.register);
      if (params?.staffUserId) qs.set('staffUserId', params.staffUserId);
      if (params?.closeMethod) qs.set('closeMethod', params.closeMethod);
      if (params?.variance) qs.set('variance', params.variance);
      if (params?.activity) qs.set('activity', params.activity);
      return request<{ data: RegisterSessionReport[] }>(`/director/reports/register-sessions${qs.toString() ? `?${qs}` : ''}`);
    },
    registerReport: (id: string) =>
      request<{ data: RegisterSessionReport }>(`/director/reports/register-sessions/${id}`),
    updateRegisterReportNotes: (id: string, data: { closeNote?: string; varianceNote?: string }) =>
      request<{ data: RegisterSessionReport }>(`/director/reports/register-sessions/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

    // Timesheets & Workforce
    timesheets:          () => request<{ data: DirectorShift[] }>('/director/timesheets'),
    createTimesheet:     (data: { userId: string; clockIn: string; clockOut?: string; unpaidBreakMins?: number; rosterId?: string | null; storeId?: string | null; reason?: string }) =>
      request('/director/timesheets', { method: 'POST', body: JSON.stringify(data) }),
    createTimesheetsBulk:(entries: Array<{ userId: string; clockIn: string; clockOut?: string; unpaidBreakMins?: number }>) =>
      request<{ data: DirectorShift[]; count: number }>('/director/timesheets/bulk', { method: 'POST', body: JSON.stringify({ entries }) }),
    deleteTimesheet:     (id: string) =>
      request(`/director/timesheets/${id}`, { method: 'DELETE' }),
    deleteTimesheetsBulk: (ids: string[]) =>
      request<{ success: boolean; deletedCount: number; deletedIds: string[] }>('/director/timesheets/bulk-delete', { method: 'POST', body: JSON.stringify({ ids }) }),
    updateShift:         (id: string, data: { approve?: boolean; clockIn?: string; clockOut?: string | null; unpaidBreakMins?: number; reason?: string }) =>
      request<{ data: DirectorShift }>(`/director/timesheets/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

    // Workforce Reconciliation & Payroll Runs
    workforceReconciliation: (params: { from: string; to: string; storeId?: string; userId?: string }) => {
      const qs = new URLSearchParams({ from: params.from, to: params.to });
      if (params.storeId && params.storeId !== 'all') qs.set('storeId', params.storeId);
      if (params.userId && params.userId !== 'all') qs.set('userId', params.userId);
      return request<{ data: WorkforceReconciliationResponse }>(`/director/workforce/reconciliation?${qs.toString()}`);
    },
    workforceAuditLogs: (params?: { entityId?: string; entityType?: string; limit?: number }) => {
      const qs = new URLSearchParams();
      if (params?.entityId) qs.set('entityId', params.entityId);
      if (params?.entityType) qs.set('entityType', params.entityType);
      if (params?.limit) qs.set('limit', String(params.limit));
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return request<{ data: WorkforceAuditLog[] }>(`/director/workforce/audit-logs${suffix}`);
    },
    workforceLinkShift: (data: { shiftId: string; rosterId: string | null; reason?: string }) =>
      request<{ data: DirectorShift }>('/director/workforce/link-shift', { method: 'POST', body: JSON.stringify(data) }),
    payrollRuns: () =>
      request<{ data: PayrollRunRecord[] }>('/director/payroll-runs'),
    payrollRunPreview: (data: { periodStart: string; periodEnd: string; storeId?: string | null }) =>
      request<{ data: PayrollPreviewResponse }>('/director/payroll-runs/preview', { method: 'POST', body: JSON.stringify(data) }),
    payrollRunCreate: (data: { periodStart: string; periodEnd: string; storeId?: string | null; notes?: string }) =>
      request<{ data: { run: PayrollRunRecord; items: PayrollRunItemRecord[]; staffBreakdown: PayrollStaffSummary[] } }>('/director/payroll-runs', { method: 'POST', body: JSON.stringify(data) }),
    payrollRunDetail: (id: string) =>
      request<{ data: PayrollRunDetailResponse }>(`/director/payroll-runs/${id}`),
    payrollRunReview: (id: string, reviewNote?: string) =>
      request<{ data: PayrollRunRecord }>(`/director/payroll-runs/${id}/review`, { method: 'POST', body: JSON.stringify({ reviewNote }) }),
    payrollRunFinalise: (id: string) =>
      request<{ data: PayrollRunRecord }>(`/director/payroll-runs/${id}/finalise`, { method: 'POST', body: JSON.stringify({}) }),
    payrollRunVoid: (id: string, reason: string) =>
      request<{ data: PayrollRunRecord }>(`/director/payroll-runs/${id}/void`, { method: 'POST', body: JSON.stringify({ reason }) }),

    // Feedback
    allFeedback:         () => request<{ data: DirectorFeedback[] }>('/director/feedback'),
    markFeedbackRead:    (id: string) => request<{ data: DirectorFeedback }>(`/director/feedback/${id}/read`, { method: 'PATCH' }),
    markFeedbackUnread:  (id: string) => request<{ data: DirectorFeedback }>(`/director/feedback/${id}/read`, { method: 'PATCH', body: JSON.stringify({ isRead: false }) }),

    // Staff hub
    allWastage:          () => request<{ data: StaffWastageEntry[] }>('/director/wastage'),
    deleteWastage:       (id: string) => request<{ data: StaffWastageEntry }>(`/director/wastage/${id}`, { method: 'DELETE' }),
    allIssues:           () => request<{ data: StaffIssue[] }>('/director/issues'),
    resolveIssue:        (id: string, status: string) => request<{ data: StaffIssue }>(`/director/issues/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    tasks:               () => request<{ data: StaffTask[] }>('/director/tasks'),
    roster: (weekStart?: string) => {
      const qs = weekStart ? `?weekStart=${encodeURIComponent(weekStart)}` : '';
      return request<{ data: RosterShift[] }>(`/director/roster${qs}`);
    },
    rosterStaff: () => request<{ data: { id: string; name: string | null; email: string | null; position: string | null }[] }>('/director/roster/staff'),
    rosterCreate: (data: { userId: string; date: string; startTime: string; endTime: string; role?: string; notes?: string }) =>
      request<{ data: RosterShift }>('/director/roster', { method: 'POST', body: JSON.stringify(data) }),
    rosterCreateBulk: (entries: Array<{ userId: string; date: string; startTime: string; endTime: string; role?: string; notes?: string }>) =>
      request<{ data: RosterShift[]; count: number }>('/director/roster/bulk', { method: 'POST', body: JSON.stringify({ entries }) }),
    rosterUpdate: (id: string, data: { userId?: string; date?: string; startTime?: string; endTime?: string; role?: string; notes?: string; isConfirmed?: boolean }) =>
      request<{ data: RosterShift }>(`/director/roster/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    rosterDelete: (id: string) =>
      request<{ success: boolean }>(`/director/roster/${id}`, { method: 'DELETE' }),
    staffList:           () => request<{ data: { id: string; name: string; role: string; position: string | null }[] }>('/director/staff-list'),
    createTask:          (data: { title: string; description?: string; category?: string; cadence?: 'daily' | 'weekly' | 'one_off'; isRecurring?: boolean; assignedToUserId?: string | null; assignedToName?: string | null }) =>
      request<{ data: StaffTask }>('/director/tasks', { method: 'POST', body: JSON.stringify(data) }),
    updateTask:          (id: string, data: { title?: string; description?: string; category?: string; cadence?: 'daily' | 'weekly' | 'one_off'; isRecurring?: boolean; assignedToUserId?: string | null; assignedToName?: string | null }) =>
      request<{ data: StaffTask }>(`/director/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    reorderTasks:        (taskIds: string[]) => request<{ success: boolean }>('/director/tasks/reorder', { method: 'POST', body: JSON.stringify({ taskIds }) }),
    deleteTask:          (id: string) => request<{ success: boolean }>(`/director/tasks/${id}`, { method: 'DELETE' }),
    completeTask:        (id: string, isCompleted: boolean) =>
      request<{ data: StaffTask }>(`/director/tasks/${id}/complete`, { method: 'PATCH', body: JSON.stringify({ isCompleted }) }),
    allLeave:            () => request<{ data: StaffLeaveRequest[] }>('/director/leave'),
    deleteLeave:         (id: string) => request<{ data: StaffLeaveRequest }>(`/director/leave/${id}`, { method: 'DELETE' }),
    taskHistory:         (from?: string, to?: string) => {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to)   params.set('to', to);
      const qs = params.toString();
      return request<{ data: TaskHistoryEntry[] }>(`/director/tasks/history${qs ? `?${qs}` : ''}`);
    },

    // Pricing preview
    pricingPreview:      (data: { customerId: string; productId: string; qty: number }) =>
      request<{ data: WholesalePricePreview }>('/director/pricing-preview', { method: 'POST', body: JSON.stringify(data) }),

    // Retail delivery settings
    deliverySettings:    () => request<{ data: DirectorDeliverySettings }>('/director/delivery-settings'),
    updateDeliverySettings: (data: Partial<RetailDeliveryConfigPatch>) =>
      request<{ data: RetailDeliveryConfig }>('/director/delivery-settings', { method: 'PATCH', body: JSON.stringify(data) }),

    // CRM — Customer profiles
    customers: {
      list:         (params?: {
        search?: string; filter?: string; segment?: string;
        searchOrders?: string;
        dateFrom?: string; dateTo?: string;
        minSpendCents?: number; maxSpendCents?: number;
        minOrders?: number; maxOrders?: number;
        lastOrderFrom?: string; lastOrderTo?: string;
      }) => {
        const qs = new URLSearchParams();
        if (params?.search)          qs.set('search', params.search);
        if (params?.filter)          qs.set('filter', params.filter);
        if (params?.segment)         qs.set('segment', params.segment);
        if (params?.searchOrders)    qs.set('searchOrders', params.searchOrders);
        if (params?.dateFrom)        qs.set('dateFrom', params.dateFrom);
        if (params?.dateTo)          qs.set('dateTo', params.dateTo);
        if (params?.minSpendCents != null) qs.set('minSpendCents', String(params.minSpendCents));
        if (params?.maxSpendCents != null) qs.set('maxSpendCents', String(params.maxSpendCents));
        if (params?.minOrders != null)     qs.set('minOrders', String(params.minOrders));
        if (params?.maxOrders != null)     qs.set('maxOrders', String(params.maxOrders));
        if (params?.lastOrderFrom)   qs.set('lastOrderFrom', params.lastOrderFrom);
        if (params?.lastOrderTo)     qs.set('lastOrderTo', params.lastOrderTo);
        return request<{ data: CrmCustomer[] }>(`/director/customers${qs.toString() ? `?${qs}` : ''}`);
      },
      insights:     () => request<{ data: CrmInsights }>('/director/customers/insights'),
      segments:     () => request<{ data: CrmSegment[] }>('/director/customers/segments'),
      get:          (id: string) => request<{ data: CrmCustomerDetail }>(`/director/customers/${id}`),
      orders:       (id: string, params?: { limit?: number; offset?: number }) => {
        const qs = new URLSearchParams();
        if (params?.limit  != null) qs.set('limit',  String(params.limit));
        if (params?.offset != null) qs.set('offset', String(params.offset));
        return request<{ data: ApiOrder[]; total: number; offset: number; limit: number }>(
          `/director/customers/${id}/orders${qs.toString() ? `?${qs}` : ''}`
        );
      },
      timeline:     (id: string, params?: { limit?: number; offset?: number }) => {
        const qs = new URLSearchParams();
        if (params?.limit  != null) qs.set('limit',  String(params.limit));
        if (params?.offset != null) qs.set('offset', String(params.offset));
        return request<{ data: CrmTimelineEvent[]; total: number; offset: number; limit: number }>(
          `/director/customers/${id}/timeline${qs.toString() ? `?${qs}` : ''}`
        );
      },
      adjustStamps: (id: string, amount: number, reason: string) =>
        request<{ ok: boolean; newStampCount: number }>(`/director/customers/${id}/stamps/adjust`, { method: 'POST', body: JSON.stringify({ amount, reason }) }),
      notify:       (id: string, title: string, body: string) =>
        request<{ ok: boolean }>(`/director/customers/${id}/notify`, { method: 'POST', body: JSON.stringify({ title, body }) }),
      update:           (id: string, data: { name?: string; phone?: string | null; email?: string; status?: string; birthday?: string | null; payAtPickupEnabled?: boolean }) =>
        request<{ data: CrmCustomer }>(`/director/customers/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
      promote:          (id: string, role: 'staff' | 'manager' | 'director' | 'master', accessRole?: AccessRole) =>
        request<{ data: CrmCustomer }>(`/director/customers/${id}/promote`, { method: 'PATCH', body: JSON.stringify({ role, accessRole }) }),
      updateStatus:     (id: string, status: 'active' | 'inactive' | 'suspended') =>
        request<{ data: CrmCustomer }>(`/director/customers/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
      updateMarketing:  (id: string, emailMarketingOptIn: boolean) =>
        request<{ data: CrmCustomer }>(`/director/customers/${id}`, { method: 'PATCH', body: JSON.stringify({ emailMarketingOptIn }) }),
      addNote:      (id: string, content: string) =>
        request<{ data: CrmNote }>(`/director/customers/${id}/notes`, { method: 'POST', body: JSON.stringify({ content }) }),
      deleteNote:   (id: string, noteId: string) =>
        request<{ ok: boolean }>(`/director/customers/${id}/notes/${noteId}`, { method: 'DELETE' }),
      addBadge:     (id: string, badge: string, note?: string) =>
        request<{ data: CrmBadge }>(`/director/customers/${id}/badges`, { method: 'POST', body: JSON.stringify({ badge, note }) }),
      deleteBadge:  (id: string, badgeId: string) =>
        request<{ ok: boolean }>(`/director/customers/${id}/badges/${badgeId}`, { method: 'DELETE' }),
      segmentNotify: (segment: string, title: string, body: string) =>
        request<{ ok: boolean; sent: number }>(`/director/customers/segments/${segment}/notify`, { method: 'POST', body: JSON.stringify({ title, body }) }),
    },

    // Unified People workspace
    people: {
      summary: () => request<{ data: PeopleSummary }>('/director/people/summary'),
      wholesaleList: (params?: { search?: string; status?: string }) => {
        const qs = new URLSearchParams();
        if (params?.search) qs.set('search', params.search);
        if (params?.status) qs.set('status', params.status);
        return request<{ data: PeopleWholesaleRow[] }>(`/director/people/wholesale${qs.toString() ? `?${qs}` : ''}`);
      },
      wholesaleDetail: (accountId: string) =>
        request<{ data: PeopleWholesaleProfile }>(`/director/people/wholesale/${accountId}`),
      staffList: (params?: { search?: string; status?: string; role?: string }) => {
        const qs = new URLSearchParams();
        if (params?.search) qs.set('search', params.search);
        if (params?.status) qs.set('status', params.status);
        if (params?.role)   qs.set('role', params.role);
        return request<{ data: PeopleStaffRow[] }>(`/director/people/staff${qs.toString() ? `?${qs}` : ''}`);
      },
      staffDetail: (userId: string) =>
        request<{ data: PeopleStaffProfile }>(`/director/people/staff/${userId}`),
    },

    // Audit Logs
    auditLogs: (params?: { type?: string; userId?: string; actorName?: string; from?: string; to?: string; page?: number; pageSize?: number }) => {
      const qs = new URLSearchParams();
      if (params?.type)      qs.set('type',      params.type);
      if (params?.userId)    qs.set('userId',    params.userId);
      if (params?.actorName) qs.set('actorName', params.actorName);
      if (params?.from)      qs.set('from',      params.from);
      if (params?.to)        qs.set('to',        params.to);
      if (params?.page)      qs.set('page',      String(params.page));
      if (params?.pageSize)  qs.set('pageSize',  String(params.pageSize));
      return request<{ data: AuditLogEntry[]; total: number; page: number; pageSize: number }>(
        `/director/audit-logs${qs.toString() ? `?${qs}` : ''}`
      );
    },

    // Login History
    loginHistory: (params?: { userId?: string; email?: string; from?: string; to?: string; page?: number; pageSize?: number; success?: boolean }) => {
      const qs = new URLSearchParams();
      if (params?.userId)              qs.set('userId',   params.userId);
      if (params?.email)               qs.set('email',    params.email);
      if (params?.from)                qs.set('from',     params.from);
      if (params?.to)                  qs.set('to',       params.to);
      if (params?.page)                qs.set('page',     String(params.page));
      if (params?.pageSize)            qs.set('pageSize', String(params.pageSize));
      if (params?.success !== undefined) qs.set('success', String(params.success));
      return request<{ data: LoginHistoryEntry[]; total: number; page: number; pageSize: number }>(
        `/director/login-history${qs.toString() ? `?${qs}` : ''}`
      );
    },

    // POS Thresholds
    posThresholds:       () => request<{ data: PosThresholds }>('/director/pos-thresholds'),
    updatePosThresholds: (data: Partial<PosThresholds>) =>
      request<{ data: PosThresholds }>('/director/pos-thresholds', { method: 'PATCH', body: JSON.stringify(data) }),

    // Refund operator breakdown
    reportsRefundOperators: (from: string, to: string) =>
      request<{ grandTotalRefundedCents: number; data: RefundOperator[]; refunds: RefundEvent[] }>(`/director/reports/refund-operators?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),

    // Manager management (director/master)
    managers: {
      list:              () => request<{ data: DirectorManager[] }>('/director/managers'),
      create:            (data: { name: string; email: string; password: string; permissions?: string[]; notes?: string; accessRole?: AccessRole }) =>
        request<{ data: DirectorManager }>('/director/managers', { method: 'POST', body: JSON.stringify(data) }),
      updatePermissions: (id: string, data: { permissions: string[]; notes?: string; accessRole?: AccessRole }) =>
        request<{ data: DirectorManager }>(`/director/managers/${id}/permissions`, { method: 'PATCH', body: JSON.stringify(data) }),
      delete:            (id: string) =>
        request<{ success: boolean }>(`/director/managers/${id}`, { method: 'DELETE' }),
    },

    // Director management (master only)
    directors: {
      list:   () => request<{ data: DirectorIdentity[] }>('/director/directors'),
      create: (data: { name: string; email: string; password: string }) =>
        request<{ data: DirectorIdentity }>(`/director/directors`, { method: 'POST', body: JSON.stringify(data) }),
      delete: (id: string) =>
        request<{ success: boolean }>(`/director/directors/${id}`, { method: 'DELETE' }),
    },
  },

  // Manager's own profile endpoint
  manager: {
    profile: () => request<{ data: { userId: string; permissions: string[]; notes?: string | null; name?: string; email?: string } }>('/manager/profile'),
  },

  // Storage — image upload helpers
  storage: {
    requestUploadUrl: (data: { name: string; size: number; contentType: string }) =>
      request<{ uploadURL: string; objectPath: string; metadata: Record<string, unknown> }>('/storage/uploads/request-url', {
        method: 'POST', body: JSON.stringify(data),
      }),
    uploadFile: async (fileUri: string, filename: string, contentType: string): Promise<{ objectPath: string; servingUrl: string }> => {
      const token = await getFreshAccessToken();
      const formData = new FormData();
      if (Platform.OS === 'web') {
        const file = await fetch(fileUri);
        if (!file.ok) throw new Error('Could not read the selected file.');
        formData.append('file', await file.blob(), filename);
      } else formData.append('file', { uri: fileUri, name: filename, type: contentType } as any);
      const res = await fetch(`${BASE}/storage/uploads`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      const data = await res.json();
      return {
        ...data,
        servingUrl: normalizeServingUrl(data.servingUrl),
      };
    },
    uploadProductImage: async (
      fileUri: string, filename: string, contentType: string,
      category: string, productName: string
    ): Promise<{ objectPath: string; servingUrl: string }> => {
      const token = await getFreshAccessToken();
      const formData = new FormData();
      if (Platform.OS === 'web') {
        const file = await fetch(fileUri);
        if (!file.ok) throw new Error('Could not read the selected image.');
        formData.append('file', await file.blob(), filename);
      } else formData.append('file', { uri: fileUri, name: filename, type: contentType } as any);
      formData.append('category', category);
      formData.append('productName', productName);
      const res = await fetch(`${BASE}/storage/products/upload`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Upload failed (HTTP ${res.status})`);
      }
      const data = await res.json();
      return {
        ...data,
        servingUrl: normalizeServingUrl(data.servingUrl),
      };
    },
    deleteProductImage: async (objectPath: string): Promise<void> => {
      const token = await getToken();
      const res = await fetch(`${BASE}/storage/product-image`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ objectPath }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Delete failed (HTTP ${res.status})`);
      }
    },
  },

  pos: {
    customerSearch: (params: { q?: string; userId?: string; qrPayload?: string }) => {
      const qs = new URLSearchParams();
      if (params.q)          qs.set('q', params.q);
      if (params.userId)     qs.set('userId', params.userId);
      if (params.qrPayload)  qs.set('qrPayload', params.qrPayload);
      return request<{ data: PosCustomerResult[] }>(`/pos/customer-search?${qs}`);
    },
    createOrder: (data: {
      items: PosOrderItem[];
      coffeeItemCount?: number;
      orderType: 'dine_in' | 'takeaway' | 'counter';
      paymentMethod: 'cash' | 'eftpos' | 'split' | 'other';
      otherPaymentConfirmed?: boolean;
      amountTenderedCents?: number;
      surchargeCents?: number;
      splitPayments?: { method: string; amountCents: number; linklySessionId?: string | null; confirmed?: boolean }[];
      linklySessionId?: string;
      customerId?: string;
      customerDetails?: { firstName: string; lastName: string; email?: string; inviteConsent: boolean };
      discountCode?: string;
      discountCodeId?: string;
      manualDiscountPct?: number;
      redeemFreeCoffee?: boolean;
      claimedRewardId?: string;
      birthdayBonus?: boolean;
      notes?: string;
      idempotencyKey?: string;
      supervisorPin?: string;
      hasPriceOverride?: boolean;
    }) => request<{ data: { id: string; orderNumber: string; invoiceNumber: string; totalCents: number; surchargeCents?: number; paymentMethod: string; status: string }; loyaltyResult: PosLoyaltyResult | null }>(
      '/pos/orders', { method: 'POST', body: JSON.stringify(data) }
    ),
    syncOrder: (data: {
      items: PosOrderItem[];
      coffeeItemCount?: number;
      orderType: 'dine_in' | 'takeaway' | 'counter';
      paymentMethod: 'cash' | 'eftpos' | 'split' | 'other';
      otherPaymentConfirmed?: boolean;
      amountTenderedCents?: number;
      surchargeCents?: number;
      splitPayments?: { method: string; amountCents: number; linklySessionId?: string | null; confirmed?: boolean }[];
      linklySessionId?: string;
      customerId?: string;
      customerDetails?: { firstName: string; lastName: string; email?: string; inviteConsent: boolean };
      discountCode?: string;
      discountCodeId?: string;
      manualDiscountPct?: number;
      redeemFreeCoffee?: boolean;
      claimedRewardId?: string;
      birthdayBonus?: boolean;
      notes?: string;
      idempotencyKey?: string;
      supervisorPin?: string;
      hasPriceOverride?: boolean;
    }) => request<{ data: { id: string; orderNumber: string; invoiceNumber: string; totalCents: number; surchargeCents?: number; paymentMethod: string; status: string }; loyaltyResult: PosLoyaltyResult | null }>(
      '/pos/orders/sync', { method: 'POST', body: JSON.stringify(data) }
    ),
    addStamp: (customerId: string, items: { category: string; productId?: string }[], coffeeItemCount: number, ticketId: string) =>
      request<{ data: { stampCount: number; rewardUnlocked: boolean; freeCoffeeRewards: number } }>(
        `/pos/customers/${customerId}/stamp`, { method: 'POST', body: JSON.stringify({ items, coffeeItemCount, ticketId }) }
      ),
    registerCurrent: () =>
      request<{ data: PosRegisterCurrentResponse }>('/pos/register/current'),
    setRegisterFloat: (amountCents: number) =>
      request<{ data: RegisterSessionReport }>('/pos/register/float', { method: 'POST', body: JSON.stringify({ amountCents }) }),
    addRegisterCashMovement: (data: { movementType: 'add' | 'remove'; amountCents: number; reason?: string; supervisorPin?: string }) =>
      request<{ data: { session: RegisterSessionReport | null; cashMovements: PosRegisterCashMovement[] } }>(
        '/pos/register/cash-movements',
        { method: 'POST', body: JSON.stringify(data) },
      ),
    closeRegister: (data: { actualCountedCashCents: number; closeNote?: string; varianceNote?: string }) =>
      request<{ data: RegisterSessionReport | null }>('/pos/register/close', { method: 'POST', body: JSON.stringify(data) }),
    updateRegisterSettings: (data: { autoCloseEnabled: boolean }) =>
      request<{ data: { autoCloseEnabled: boolean } }>('/pos/register/settings', { method: 'PATCH', body: JSON.stringify(data) }),
    markRegisterSummaryPrinted: (sessionId: string) =>
      request<{ success: boolean }>(`/pos/register/summary/${sessionId}/printed`, { method: 'PATCH' }),
    registerSessions: () =>
      request<{ data: RegisterSessionReport[] }>('/pos/register/sessions'),
    registerSessionById: (id: string) =>
      request<{ data: RegisterSessionReport }>(`/pos/register/sessions/${id}`),
    summary: () => request<{ data: { orderCount: number; revenueCents: number } }>('/pos/summary'),
    orders: () => request<{ data: PosHistoryOrder[]; nextCursor: string | null }>('/pos/orders'),
    ordersPage: (params?: { cursor?: string; limit?: number }) => {
      const qs = new URLSearchParams();
      if (params?.cursor) qs.set('cursor', params.cursor);
      if (params?.limit)  qs.set('limit', String(params.limit));
      const q = qs.toString();
      return request<{ data: PosHistoryOrder[]; nextCursor: string | null }>(`/pos/orders${q ? `?${q}` : ''}`);
    },
    voidOrder: (id: string, supervisorPin?: string) =>
      request<{ success: boolean }>(`/pos/orders/${id}/void`, { method: 'PATCH', body: JSON.stringify({ supervisorPin }) }),
    logTicketVoid: (data: { items: { name: string; quantity: number }[]; totalCents: number; supervisorPin?: string }) =>
      request<{ success: boolean }>('/pos/ticket-void-log', { method: 'POST', body: JSON.stringify(data) }),
    refundOrder: (id: string, data: { amountCents: number; reason?: string; supervisorPin?: string; linklySessionId?: string; refundRequestId?: string }) =>
      request<{ success: boolean; refundAmountCents: number; isFullRefund: boolean }>(
        `/pos/orders/${id}/refund`, { method: 'POST', body: JSON.stringify(data) }
      ),
    loyaltyConfig: () => request<{ data: { birthdayBonusMultiplier: number; stampGoal: number } }>('/pos/loyalty-config'),
    surcharges: () => request<{ data: PosSurcharge[] }>('/pos/surcharges'),
    createSurcharge: (data: { name: string; triggerType: string; triggerValue: string; amountType: string; amountValue: number }) =>
      request<{ data: PosSurcharge }>('/pos/surcharges', { method: 'POST', body: JSON.stringify(data) }),
    updateSurcharge: (id: string, data: { name?: string; isActive?: boolean; amountValue?: number }) =>
      request<{ success: boolean }>(`/pos/surcharges/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    deleteSurcharge: (id: string) =>
      request<{ success: boolean }>(`/pos/surcharges/${id}`, { method: 'DELETE' }),
    getLinklyConfig: () =>
      request<{ data: LinklyConfig }>('/pos/linkly/config'),
    saveLinklyConfig: (data: {
      linklyEnabled?: boolean;
      environment?: 'sandbox' | 'production';
      linklyUsername?: string;
      linklyPassword?: string;
      linklyPairingCode?: string;
      linklyPosName?: string;
      linklyPosVersion?: string;
      linklyPosId?: string;
      linklyPosVendorId?: string;
    }) =>
      request<{ success: boolean }>('/pos/linkly/config', { method: 'PATCH', body: JSON.stringify(data) }),
    pairLinkly: () =>
      request<{ success: boolean; terminalId?: string | null }>('/pos/linkly/pair', { method: 'POST', body: '{}' }),
    refreshLinklyToken: () =>
      request<{ success: boolean; tokenExpiresAt?: string | null }>('/pos/linkly/token', { method: 'POST', body: '{}' }),
    runLinklySettlement: (settlementType: 'S' | 'P') =>
      request<{ data: LinklyManagementActionResult }>('/pos/linkly/settlement', { method: 'POST', body: JSON.stringify({ settlementType }) }),
    runLinklyReprint: (mode: 'pos' | 'pinpad') =>
      request<{ data: LinklyManagementActionResult }>('/pos/linkly/reprint', { method: 'POST', body: JSON.stringify({ mode }) }),
    linklyInitiate: (amountCents: number) =>
      request<{ data: { sessionId: string; amountCents: number; txnRef?: string; recoveryRequired?: boolean } }>(
        '/pos/linkly/transaction', { method: 'POST', body: JSON.stringify({ amountCents }) }
      ),
    linklyPoll: (sessionId: string) =>
      request<{ data: { status: string; responseText: string; approved: boolean; complete: boolean; receiptText?: string | null; amountSurchargeCents?: number; pollClassification?: 'success' | 'pending' | 'error' | 'timeout' } }>(
        `/pos/linkly/${sessionId}`
      ),
    linklyTerminalStatus: () =>
      request<{ data: { reachable: boolean; configured: boolean; message: string; tokenExpiresAt?: string | null } }>(
        '/pos/linkly/terminal-status'
      ),
    linklyCancel: (sessionId: string) =>
      request<{ success: boolean }>(`/pos/linkly/${sessionId}`, { method: 'DELETE' }),
    linklyInitiateRefund: (orderId: string, amountCents: number, supervisorPin: string) =>
      request<{ data: { sessionId: string; amountCents: number; txnRef?: string; recoveryRequired?: boolean } }>(
        '/pos/linkly/refund', { method: 'POST', body: JSON.stringify({ orderId, amountCents, supervisorPin }) }
      ),
    emailInvoice: (orderId: string, email: string) =>
      request<{ success: boolean }>(`/pos/orders/${orderId}/email-invoice`, { method: 'POST', body: JSON.stringify({ email }) }),
  },

  stock: {
    categories:       () => request<{ data: { id: string; label: string }[] }>('/stock/categories'),
    createCategory:   (name: string) => request<{ data: StockCategory }>('/stock/categories', { method: 'POST', body: JSON.stringify({ name }) }),
    deleteCategory:   (id: string) => request<{ data: { success: boolean } }>(`/stock/categories/${id}`, { method: 'DELETE' }),
    items:            () => request<{ data: StockItem[] }>('/stock/items'),
    create:           (data: StockItemInput) => request<{ data: StockItem }>('/stock/items', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Partial<StockItemInput>) => request<{ data: StockItem }>(`/stock/items/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    updateQuantity: (id: string, currentQuantity: number) =>
      request<{ data: StockItem }>(`/stock/items/${id}`, { method: 'PATCH', body: JSON.stringify({ currentQuantity }) }),
    delete: (id: string) => request<{ data: { success: boolean } }>(`/stock/items/${id}`, { method: 'DELETE' }),
  },
  vault: {
    status: () =>
      request<{ data: { isPinSet: boolean; isLockedOut: boolean; lockoutExpiresAt: string | null; failedAttempts: number } }>('/vault/status'),
    setupPin: (data: { newPin: string; currentPin?: string }) =>
      request<{ success: boolean }>('/vault/setup-pin', { method: 'POST', body: JSON.stringify(data) }),
    unlock: (data: { pin?: string; biometricAssisted?: boolean }) =>
      request<{ vaultToken: string }>('/vault/unlock', { method: 'POST', body: JSON.stringify(data) }),
    changePin: (data: { currentPin: string; newPin: string }) =>
      request<{ success: boolean }>('/vault/change-pin', { method: 'POST', body: JSON.stringify(data) }),
    recipes: (vaultToken: string, params?: { category?: string; status?: string }) => {
      const qs = new URLSearchParams();
      if (params?.category) qs.set('category', params.category);
      if (params?.status) qs.set('status', params.status);
      const q = qs.toString();
      return _vaultReq<{ data: any[] }>(`/vault/recipes${q ? `?${q}` : ''}`, vaultToken);
    },
    createRecipe: (vaultToken: string, data: Record<string, unknown>) =>
      _vaultReq<{ data: any }>('/vault/recipes', vaultToken, { method: 'POST', body: JSON.stringify(data) }),
    recipe: (vaultToken: string, id: string) =>
      _vaultReq<{ data: any }>(`/vault/recipes/${id}`, vaultToken),
    updateRecipe: (vaultToken: string, id: string, data: Record<string, unknown>) =>
      _vaultReq<{ data: any }>(`/vault/recipes/${id}`, vaultToken, { method: 'PATCH', body: JSON.stringify(data) }),
    archiveRecipe: (vaultToken: string, id: string) =>
      _vaultReq<{ data: any }>(`/vault/recipes/${id}/archive`, vaultToken, { method: 'PATCH' }),
    addIngredient: (vaultToken: string, recipeId: string, data: Record<string, unknown>) =>
      _vaultReq<{ data: any }>(`/vault/recipes/${recipeId}/ingredients`, vaultToken, { method: 'POST', body: JSON.stringify(data) }),
    updateIngredient: (vaultToken: string, ingredientId: string, data: Record<string, unknown>) =>
      _vaultReq<{ data: any }>(`/vault/ingredients/${ingredientId}`, vaultToken, { method: 'PATCH', body: JSON.stringify(data) }),
    deleteIngredient: (vaultToken: string, ingredientId: string) =>
      _vaultReq<{ success: boolean }>(`/vault/ingredients/${ingredientId}`, vaultToken, { method: 'DELETE' }),
    accessLog: (vaultToken: string, params?: { limit?: number; offset?: number }) => {
      const qs = new URLSearchParams();
      if (params?.limit) qs.set('limit', String(params.limit));
      if (params?.offset) qs.set('offset', String(params.offset));
      const q = qs.toString();
      return _vaultReq<{ data: any[] }>(`/vault/access-log${q ? `?${q}` : ''}`, vaultToken);
    },
  },
};

export interface PosClaimedReward {
  id: string;
  rewardType: string;
  rewardName: string;
  voucherValueCents: number | null;
}

export interface PosCustomerResult {
  userId: string;
  name: string;
  email?: string;
  loyaltyPoints: number;
  stampCount: number;
  stampGoal?: number;
  loyaltyTier: string;
  freeCoffeeRewards: number;
  birthday?: string | null;
  availableClaimedRewards: PosClaimedReward[];
}

export interface PosOrderItem {
  productId: string;
  productName: string;
  variantId?: string | null;
  variantName?: string | null;
  variantPriceCents?: number;
  selectedOptions?: { groupId: string; groupName: string; optionId: string; optionName: string; priceAdjustmentCents: number }[];
  category?: string;
  quantity: number;
  unitPriceCents: number;
  notes?: string;
  priceOverrideCents?: number;
  originalPriceCents?: number;
}

export interface PosLoyaltyResult {
  pointsEarned: number;
  newBalance: number;
  stampsAdded: number;
  newStampCount: number;
  stampGoal?: number;
  rewardUnlocked: boolean;
}

export interface PosHistoryOrder {
  id: string;
  orderNumber: string;
  createdAt: string;
  totalCents: number;
  status: string;
  paymentMethod: string;
  items: {
    productName: string;
    variantName?: string | null;
    quantity: number;
    unitPriceCents: number;
    totalPriceCents: number;
    notes?: string;
  }[];
  notes: string | null;
  surchargeCents: number;
  discountCents: number;
  splitPayments: { method: string; amountCents: number }[] | null;
  customerName: string | null;
  staffName: string | null;
}

export interface PosSurcharge {
  id: string;
  name: string;
  triggerType: string;
  triggerValue: string;
  amountType: string;
  amountValue: number;
  isActive: boolean;
  createdAt?: string;
}

export interface RegisterSessionSummary {
  startingFloatCents: number | null;
  cashSalesCents: number;
  cardSalesCents: number;
  otherSalesCents?: number;
  cashRefundsCents: number;
  cardRefundsCents: number;
  otherRefundsCents?: number;
  totalRefundsCents: number;
  discountsCents: number;
  surchargesCents: number;
  cashAddedCents: number;
  cashRemovedCents: number;
  expectedCashCents: number;
  actualCountedCashCents: number | null;
  varianceCents: number | null;
  totalSalesCents: number;
}

export interface RegisterSessionReport {
  id: string;
  storeId: string | null;
  registerName: string;
  registerLocation: string | null;
  tradingDate: string;
  openedAt: string;
  openedByUserId: string;
  openedByName: string | null;
  startingFloatEnteredAt: string | null;
  startingFloatEnteredByUserId: string | null;
  startingFloatEnteredByName: string | null;
  closedAt: string | null;
  closedByUserId: string | null;
  closedByName: string | null;
  closeMethod: 'manual' | 'auto' | null;
  closeNote: string | null;
  varianceNote: string | null;
  varianceApprovedByUserId: string | null;
  varianceApprovedByName: string | null;
  printedAt: string | null;
  autoClosed: boolean;
  isEmpty: boolean;
  summary: RegisterSessionSummary;
}

export interface PosRegisterCashMovement {
  id: string;
  movementType: 'add' | 'remove';
  amountCents: number;
  reason: string | null;
  createdAt: string | null;
  createdByUserId: string;
  createdByName: string | null;
  approvedByUserId: string | null;
  approvedByName: string | null;
}

export interface PosRegisterCurrentResponse {
  session: RegisterSessionReport | null;
  cashEnabled: boolean;
  autoCloseEnabled: boolean;
  canEditAutoClose: boolean;
  pendingAutoPrintReport: RegisterSessionReport | null;
  cashMovements: PosRegisterCashMovement[];
  inAppOrders: { count: number; revenueCents: number };
  wholesaleOrders: { count: number; revenueCents: number };
}

export interface StockItem {
  id: string;
  name: string;
  category: 'coffee' | 'drinks' | 'front_of_house' | 'sauces' | 'chocolate' | 'kitchen';
  unit: string;
  currentQuantity: number;
  lowStockThreshold: number;
  costCents?: number | null;
  supplier?: string | null;
  notes?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GeoSettings {
  shopLat: number;
  shopLng: number;
  radiusMeters: number;
}

export interface ApiUser {
  id: string;
  email: string;
  role: string;
  name: string;
  phone?: string;
}

export interface BuildABoxSize {
  size: number;
  label: string;
  priceCents: number;
  imageUrl?: string;
}

export interface BuildABoxProductConfig {
  id: string;
  name: string;
  excluded: boolean;
  premiumCents: number;
}

export interface ApiProduct {
  id: string;
  slug?: string;
  name: string;
  description: string;
  active?: boolean;
  images?: string[];
  galleryUrls?: string[] | string | null;
  productUrl?: string | null;
  shortDescription?: string | null;
  ingredients?: string | null;
  nutritionInfo?: string | null;
  storageInstructions?: string | null;
  servingInstructions?: string | null;
  metadata?: Record<string, string>;
  prices?: { id: string; unit_amount: number; currency: string; active?: boolean; metadata?: Record<string, string> }[];
  // Top-level fields returned by /products
  priceCents?: number | null;
  salePriceCents?: number | null;
  category?: string | null;
  categoryId?: string | null;
  isFeatured?: boolean;
  isNew?: boolean;
  isSoldOut?: boolean;
  isLimitedDrop?: boolean;
  isComingSoon?: boolean;
  isPickupOnly?: boolean;
  isAppOnly?: boolean;
  dietaryTags?: string[];
  allergens?: string[];
  tags?: string[];
  minOrderQty?: number | null;
  maxOrderQty?: number | null;
  stockCount?: number | null;
  sortOrder?: number;
  availableDays?: string[];
  availableTimes?: string | null;
  hasVariants?: boolean;
  variants?: Array<{ id: string; name: string; priceCents: number; isActive: boolean; sortOrder?: number }>;
  buildABoxSurchargeCents?: number;
  createdAt?: string;
}

export interface ProductListResponse {
  data: ApiProduct[];
  total?: number;
  hasMore?: boolean;
  nextOffset?: number | null;
}

export interface OrderTransactionEntry {
  id: string;
  kind: 'payment' | 'split_tender' | 'refund' | 'void' | 'credit_memo' | 'invoice';
  method: string;
  amountCents: number;
  status: string;
  reference: string | null;
  timestamp: string | null;
  note: string | null;
}

export interface UnifiedOrdersSummary {
  totalCount: number;
  revenueOrderCount: number;
  excludedOrderCount: number;
  totalRevenueCents: number;
  byChannel: Record<'app' | 'pos' | 'wholesale', { count: number; revenueOrderCount: number; revenueCents: number }>;
}

export interface ApiOrder {
  id: string;
  orderNumber?: string | null;
  userId: string;
  storeId?: string | null;
  status: string;
  type: string;
  channel?: 'app' | 'pos' | 'wholesale';
  fulfilmentStatus?: string | null;
  fulfilmentLabel?: string | null;
  paymentStatus?: string | null;
  paymentLabel?: string | null;
  paymentMethod?: string | null;
  countsTowardRevenue?: boolean;
  scheduledFor?: string | null;
  notes?: string | null;
  totalCents: number;
  items: ApiOrderItem[];
  createdAt: string;
  updatedAt: string;
  stripePaymentIntentId?: string | null;
  stripePaymentStatus?: string | null;
  paymentMethodType?: string | null;
  loyaltyPointsEarned?: number;
  loyaltyPointsUsed?: number;
  discountCents?: number;
  tipCents?: number;
  surchargeCents?: number;
  refundedCents?: number;
  splitPayments?: Array<{ method: string; amountCents: number }> | null;
  deliveryAddress?: string | null;
  invoiceUrl?: string | null;
  invoicePdfUrl?: string | null;
  invoiceNumber?: string | null;
  invoiceStatus?: string | null;
  invoiceDueDate?: string | null;
  stripeInvoiceId?: string | null;
  cancelReason?: string | null;
  orderSource?: string | null;
  poReference?: string | null;
  scheduledDate?: string | null;
  deliveryType?: string | null;
  street?: string | null;
  suburb?: string | null;
  postcode?: string | null;
  customerName?: string | null;
  customerEmail?: string | null;
  customerPhone?: string | null;
  companyAbn?: string | null;
  contactName?: string | null;
  contactPhone?: string | null;
  operatorName?: string | null;
  isPaid?: boolean | null;
  paidAt?: string | null;
  paymentReference?: string | null;
  deliveryFeeCents?: number | null;
  receiptEmailSentAt?: string | null;
  source?: string | null;
  tableNumber?: string | null;
  editHistory?: any[];
  creditMemos?: any[];
  transactions?: OrderTransactionEntry[];
  // Order modification fields
  originalItems?: any[] | null;
  modifiedItems?: any[] | null;
  modificationReason?: string | null;
  modificationExpiresAt?: string | null;
  modificationTotalDeltaCents?: number | null;
}

export interface PosTransaction {
  id: string;
  orderNumber: string;
  createdAt: string;
  sydneyHour?: number;
  period?: 'morning' | 'afternoon' | 'evening';
  totalCents: number;
  status: string;
  paymentMethod: string;
  items: any[];
  notes: string | null;
  tipCents: number;
  surchargeCents: number;
  splitPayments: any;
  discountCents: number;
  operatorName: string | null;
}

export interface PosSummary {
  date: string;
  totalRevenueCents: number;
  ticketCount: number;
  avgTicketCents: number;
  cashCents: number;
  eftposCents: number;
  otherCents?: number;
  voidCount: number;
  refundCount: number;
  topItem: { name: string; qty: number } | null;
}

export interface LiveContext {
  weather: {
    temp: number;
    apparentTemp: number;
    condition: 'clear' | 'cloudy' | 'foggy' | 'rainy' | 'showery' | 'stormy';
    emoji: string;
    description: string;
  } | null;
  publicHoliday: string | null;
  islamicHoliday: string | null;
  isRamadan: boolean;
  hijriDay: number;
  hijriMonth: number;
  hijriYear: number;
  fetchedAt: number;
}

export interface HomeBannerConfig {
  isActive: boolean;
  imageUrl?: string;
  headline?: string;
  headlineAccent?: string;
  subtext?: string;
  buttonText?: string;
  buttonRoute?: string;
  buttonUrl?: string;
}

export interface HomeBannerSlide {
  id: string;
  sortOrder: number;
  isActive: boolean;
  imageUrl?: string;
  headline?: string;
  headlineAccent?: string;
  subtext?: string;
  buttonText?: string;
  buttonRoute?: string;
  buttonUrl?: string;
  activeFrom?: string;
  activeUntil?: string;
}

export interface HomeBannerCarouselConfig {
  slides: HomeBannerSlide[];
}

export interface LoyaltyProfile {
  userId?: string;
  preferredStoreId?: string | null;
  customerName?: string;
  customerEmail?: string;
  birthday?: string | null;
  loyaltyPoints: number;
  loyaltyTier: string;
  stampCount: number;
  coffeeStampCount?: number;
  stampGoal?: number;
  freeCoffeeRewards?: number;
  totalVisits: number;
  totalSpentCents: number;
  /** Eligible spend in the rolling previous 12 months, used only for membership tiering. */
  annualTierSpendCents?: number;
  annualTierWindowStart?: string;
  /** Lifetime ledger credits/debits; includes reversals and restored claims. */
  pointHistory?: { totalPointsCredited: number; totalPointsDebited: number };
  referralCode: string;
  loyaltyQrToken?: string | null;
  qrPayload?: string | null;
  recentActivity?: LoyaltyActivity[];
  freeCoffeesEarned?: number;
  loyaltyTierSettings?: LoyaltyTierSettings;
  birthdayRewardGranted?: boolean;
  autoGrantedRewards?: string[];
}

export type LoyaltyTierKey = 'blue' | 'silver' | 'gold' | 'black';

export interface LoyaltyTierSetting {
  key: LoyaltyTierKey;
  label: string;
  spendThresholdCents: number;
  gradient: [string, string];
  accent: string;
  progressColor: string;
  benefits: string[];
  rewardSettings: string;
}

export type LoyaltyTierSettings = Record<LoyaltyTierKey, LoyaltyTierSetting>;

const DEFAULT_LOYALTY_TIER_SETTINGS: LoyaltyTierSettings = {
  blue: {
    key: 'blue',
    label: 'Blue',
    spendThresholdCents: 20000,
    gradient: ['#1493FF', '#0C63D8'],
    accent: '#1493FF',
    progressColor: '#7FD3FF',
    benefits: [
      'Base tier entry experience',
      'Birthday reward eligibility',
      'App-only member offers',
      'Standard points earning',
    ],
    rewardSettings: 'Standard member rewards and app offers.',
  },
  silver: {
    key: 'silver',
    label: 'Silver',
    spendThresholdCents: 50000,
    gradient: ['#B7C0CD', '#747F90'],
    accent: '#D6DEE8',
    progressColor: '#EEF3F9',
    benefits: [
      'Everything in Blue',
      'Higher-value monthly rewards',
      'Earlier drop access',
      'Stronger loyalty reward settings',
    ],
    rewardSettings: 'Improved monthly rewards and priority access.',
  },
  gold: {
    key: 'gold',
    label: 'Gold',
    spendThresholdCents: 100000,
    gradient: ['#E3B55F', '#A77516'],
    accent: '#F4D48C',
    progressColor: '#FFF2CC',
    benefits: [
      'Everything in Silver',
      'Priority member treatment',
      'Richer ongoing benefits',
      'Premium reward unlocks',
    ],
    rewardSettings: 'Premium monthly rewards and priority treatment.',
  },
  black: {
    key: 'black',
    label: 'Black',
    spendThresholdCents: 200000,
    gradient: ['#1A1E27', '#05070B'],
    accent: '#51A9FF',
    progressColor: '#93C5FD',
    benefits: [
      'Everything in Gold',
      'Top-tier exclusive benefits',
      'Best reward settings',
      'Highest-value member treatment',
    ],
    rewardSettings: 'Top-tier exclusives, highest-value rewards and VIP treatment.',
  },
};

function parseLoyaltyTierSettingsValue(raw: string | null | undefined): LoyaltyTierSettings {
  try {
    const parsed = raw ? JSON.parse(raw) : null;
    const source = parsed && typeof parsed === 'object' ? parsed as Record<string, any> : {};
    const pick = (key: LoyaltyTierKey): LoyaltyTierSetting => {
      const defaults = DEFAULT_LOYALTY_TIER_SETTINGS[key];
      const input = source[key] ?? {};
      return {
        key,
        label: typeof input.label === 'string' && input.label.trim() ? input.label.trim() : defaults.label,
        spendThresholdCents: Number.isFinite(Number(input.spendThresholdCents)) ? Math.max(0, Math.round(Number(input.spendThresholdCents))) : defaults.spendThresholdCents,
        gradient: [
          typeof input.gradient?.[0] === 'string' && input.gradient[0].trim() ? input.gradient[0].trim() : defaults.gradient[0],
          typeof input.gradient?.[1] === 'string' && input.gradient[1].trim() ? input.gradient[1].trim() : defaults.gradient[1],
        ],
        accent: typeof input.accent === 'string' && input.accent.trim() ? input.accent.trim() : defaults.accent,
        progressColor: typeof input.progressColor === 'string' && input.progressColor.trim() ? input.progressColor.trim() : defaults.progressColor,
        benefits: Array.isArray(input.benefits) && input.benefits.length > 0
          ? input.benefits.map((item: unknown) => String(item).trim()).filter(Boolean)
          : defaults.benefits,
        rewardSettings: typeof input.rewardSettings === 'string' && input.rewardSettings.trim()
          ? input.rewardSettings.trim()
          : defaults.rewardSettings,
      };
    };
    const normalized: LoyaltyTierSettings = {
      blue: pick('blue'),
      silver: pick('silver'),
      gold: pick('gold'),
      black: pick('black'),
    };
    normalized.silver.spendThresholdCents = Math.max(normalized.silver.spendThresholdCents, normalized.blue.spendThresholdCents);
    normalized.gold.spendThresholdCents = Math.max(normalized.gold.spendThresholdCents, normalized.silver.spendThresholdCents);
    normalized.black.spendThresholdCents = Math.max(normalized.black.spendThresholdCents, normalized.gold.spendThresholdCents);
    return normalized;
  } catch {
    return DEFAULT_LOYALTY_TIER_SETTINGS;
  }
}

export interface LoyaltyTransaction {
  id: string;
  points: number;
  type: string;
  description: string;
  createdAt: string;
  orderId?: string | null;
  coffeeStampsDelta?: number;
  freeCoffeeRewardsDelta?: number;
}

export interface LoyaltyActivity {
  id: string;
  customerId: string;
  loyaltyQrToken?: string | null;
  orderId?: string | null;
  activityType: string;
  pointsDelta: number;
  coffeeStampsDelta: number;
  freeCoffeeRewardsDelta: number;
  description: string;
  createdAt: string;
}

export interface LoyaltyLookupResult {
  customerId?: string;
  customerName: string;
  customerEmail: string;
  loyaltyPoints: number;
  coffeeStampCount: number;
  freeCoffeeRewards: number;
  stampCount: number;
  stampsUntilNextFreeCoffee?: number;
  freeCoffeesEarned: number;
  loyaltyQrToken?: string | null;
  qrPayload?: string | null;
  recentActivity?: LoyaltyActivity[];
  earnedFree?: boolean;
  pointsDelta?: number;
}

export interface LoyaltyReward {
  id: string;
  title?: string;
  name?: string;
  description: string;
  pointsCost: number;
  type?: string;
  isActive: boolean;
  rewardType?: 'item_reward' | 'money_voucher' | 'cookie_any' | 'birthday_cookie';
  voucherValueCents?: number | null;
  linkedProductId?: string | null;
  customerRedeemable?: boolean;
  staffRedeemable?: boolean;
  stock?: number | null;
  tierRestriction?: string | null;
  minOrderValueCents?: number | null;
  autoGrantPointsThreshold?: number | null;
  maxPerCustomer?: number | null;
  expiresAt?: string | null;
}

export interface SavedAddress {
  id: string;
  userId: string;
  label: string;
  street: string;
  apt?: string | null;
  suburb: string;
  postcode: string;
  state: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StaffProfile {
  userId: string;
  employeeId: string;
  position: string;
  department: string;
  isManager: boolean;
  hourlyRateCents: number;
  address?: string | null;
  taxFileNumber?: string | null;
  employmentStatus?: string | null;
  approvedByAdmin?: boolean;
}

export interface StaffShift {
  id: string;
  userId: string;
  storeId?: string | null;
  storeName?: string | null;
  clockIn: string;
  clockOut?: string | null;
  hoursWorked?: string | null;
  unpaidBreakMins?: number | null;
  createdAt?: string;
  hourlyRateCents?: number | null;
  position?: string | null;
  name?: string | null;
}

export interface ShopDisplayTaskHistory {
  id: string;
  taskId: string;
  taskTitle: string;
  taskCategory: string;
  completedByUserId?: string | null;
  completedByName?: string | null;
  completedByRole?: string | null;
  completionStatus: string;
  notes?: string | null;
  createdAt: string;
}

export interface ShopDisplayUser {
  id: string;
  name: string;
  email: string;
  role: 'shop_display';
  phone?: string | null;
  status: string;
  permissions?: string[];
  createdAt?: string;
  lastLogin?: string | null;
}

export interface StaffMember {
  userId: string;
  employeeId?: string;
  name?: string | null;
  email?: string | null;
  position?: string | null;
  isManager?: boolean;
  hourlyRateCents: number;
}

export interface DirectorProduct {
  id: string;
  name: string;
  priceCents?: number | null;
  isActive?: boolean;
  isWholesaleAvailable?: boolean;
  category?: string | null;
  wholesalePriceCents?: number | null;
}

export interface DirectorReward {
  id: string;
  name: string;
  description: string;
  pointsCost: number;
  category: string;
  imageUrl?: string | null;
  isActive: boolean;
  isAppOnly: boolean;
  stock?: number | null;
  expiresAt?: string | null;
  createdAt: string;
  deletedAt?: string | null;
  rewardType: 'item_reward' | 'money_voucher' | 'cookie_any' | 'birthday_cookie';
  voucherValueCents?: number | null;
  linkedProductId?: string | null;
  customerRedeemable: boolean;
  staffRedeemable: boolean;
  claimCount?: number;
  claimExpiryDays?: number | null;
  tierRestriction?: string | null;
  minOrderValueCents?: number | null;
  autoGrantPointsThreshold?: number | null;
  maxPerCustomer?: number | null;
}

export interface DirectorRewardClaim {
  id: string;
  userId: string;
  status: 'available' | 'applied_to_cart' | 'redeemed' | 'expired' | 'cancelled';
  claimedAt: string;
  redeemedAt?: string | null;
  orderId?: string | null;
  pointsSpent: number;
  expiresAt?: string | null;
  customerName: string;
  customerEmail: string;
}

export interface ClaimedReward {
  id: string;
  userId: string;
  rewardId: string;
  status: 'available' | 'applied_to_cart' | 'redeemed' | 'expired' | 'cancelled';
  claimedAt: string;
  redeemedAt?: string | null;
  orderId?: string | null;
  pointsSpent: number;
  voucherValueCents?: number | null;
  expiresAt?: string | null;
  rewardName?: string;
  rewardDescription?: string;
  rewardType?: 'item_reward' | 'money_voucher' | 'cookie_any' | 'birthday_cookie';
  linkedProductId?: string | null;
}

export interface AuditLogEntry {
  id: string;
  actorUserId?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  entityType: string;
  entityId: string;
  action: string;
  reason?: string | null;
  beforeJson?: string | null;
  afterJson?: string | null;
  metadataJson?: string | null;
  createdAt: string;
}

export interface LoginHistoryEntry {
  id: string;
  userId?: string | null;
  email?: string | null;
  role?: string | null;
  success: boolean;
  failReason?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  createdAt: string;
}

export interface PosThresholds {
  refundRequiresPin: boolean;
  discountPinThresholdCents: number;
}

export interface RefundOperator {
  userId: string;
  name: string;
  role: string;
  refunds: number;
  voids: number;
  discounts: number;
  totalRefundedCents: number;
}

export interface RefundEvent {
  id: string;
  orderId: string | null;
  operatorId: string | null;
  operatorName: string;
  operatorRole: string;
  refundAmountCents: number;
  refundType: string | null;
  reason: string | null;
  createdAt: string;
}

export interface DirectorAnnouncement {
  id: string;
  title: string;
  body: string;
  message?: string | null;
  targetRoles: string[];
  isActive: boolean;
  isPinned: boolean;
  imageUrl?: string | null;
  expiresAt?: string | null;
  createdAt: string;
}

export type ScheduledNotificationStatus = 'draft' | 'scheduled' | 'sent' | 'cancelled' | 'failed';
export type ScheduledNotificationAudienceType =
  | 'all_customers'
  | 'loyalty_tier'
  | 'active_rewards'
  | 'inactive_customers'
  | 'customer_segment'
  | 'custom_selected_customers';

export interface ScheduledNotificationFilters {
  loyaltyTier?: 'blue' | 'silver' | 'gold' | 'black';
  inactiveDays?: number;
}

export interface ScheduledNotificationRecord {
  id: string;
  title: string;
  message: string;
  imageUrl?: string | null;
  imageObjectPath?: string | null;
  actionType?: string | null;
  actionValue?: string | null;
  audienceType: ScheduledNotificationAudienceType;
  audienceFilters?: string | ScheduledNotificationFilters | null;
  scheduledAt: string;
  sentAt?: string | null;
  status: ScheduledNotificationStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  lastError?: string | null;
}

export interface NotificationLogRecord {
  id: string;
  targetUserId?: string | null;
  targetRole?: string | null;
  type: string;
  title: string;
  body: string;
  data?: string | null;
  sentBy?: string | null;
  successCount: number;
  failureCount: number;
  sentAt: string;
}

export interface DirectorReports {
  revenue: { today: number; week: number; month: number };
  orders:  { today: number; week: number; month: number; avgValueCents: number };
  byType:  { type: string; count: number }[];
  byStatus:{ status: string; count: number }[];
  dailyRevenue: { day: string; totalCents: number; count: number }[];
  topSellingItems: { name: string; quantity: number }[];
  recentOrders: ApiOrder[];
  feedback:  DirectorFeedback[];
  unreadFeedback: number;
  customers: { total: number; newWeek: number };
}

// ── Analytics / Reports types ─────────────────────────────────────────────────
export interface ReportsSummary {
  totalRevenueCents: number;
  retailAndPosRevenueCents?: number;
  retailAppCents?: number;
  posCents?: number;
  wholesalePaidCents?: number;
  wholesaleInvoicedCents?: number;
  orderCount: number;
  avgOrderValueCents: number;
  gstCents: number;
  netRevenueCents: number;
  refundCount: number;
  cancelCount: number;
  voidCount?: number;
  totalDiscountCents: number;
}

export interface FinanceOverviewResponse {
  period: { from: string; to: string; startUtc: string; endUtc: string; dayCount: number };
  previousPeriod: { from: string; to: string; totalRevenueCents: number; orderCount: number; avgOrderValueCents: number };
  sales: {
    totalRevenueCents: number;
    retailAndPosRevenueCents: number;
    retailAppCents: number;
    posCents: number;
    wholesalePaidCents: number;
    wholesaleInvoicedCents: number;
    orderCount: number;
    retailAppCount: number;
    posCount: number;
    wholesalePaidCount: number;
    wholesaleInvoicedCount: number;
    avgOrderValueCents: number;
    gstCents: number;
    netRevenueCents: number;
    totalDiscountCents: number;
    totalSurchargeCents: number;
    totalTipCents: number;
  };
  tenders: {
    eftposCents: number;
    cashCents: number;
    otherCents: number;
    wholesaleCents: number;
    totalCents: number;
    eftposOrderCount: number;
    cashOrderCount: number;
    otherOrderCount: number;
    wholesaleOrderCount: number;
    splitTransactionCount: number;
    splitTotalCents: number;
    breakdown: Array<{ method: string; label: string; orderCount: number; revenueCents: number; sharePct: number }>;
  };
  refunds: {
    totalRefundCents: number;
    refundCount: number;
    posRefundCents: number;
    appRefundCents: number;
    wholesaleRefundCents: number;
    voidCount: number;
    voidCents: number;
    cancelCount: number;
    cancelCents: number;
    topReasons: Array<{ reason: string; count: number; totalCents: number }>;
    recentRefunds: Array<{
      id: string;
      channel: 'pos' | 'app' | 'wholesale';
      reference: string;
      amountCents: number;
      method: string;
      reason: string | null;
      operatorName: string;
      createdAt: string;
    }>;
    discounts: {
      count: number;
      totalCents: number;
      byType: Array<{ type: string; count: number; totalDiscountCents: number }>;
      byCode: Array<{ code: string; count: number; totalDiscountCents: number }>;
    };
  };
  receivables: {
    totalOutstandingCents: number;
    currentCents: number;
    overdueCents: number;
    days1To30Cents: number;
    days31To60Cents: number;
    days61To90Cents: number;
    daysOver90Cents: number;
    undatedCents: number;
    unpaidInvoiceCount: number;
    overdueInvoiceCount: number;
    accountsWithBalanceCount: number;
    topAccounts: Array<{
      accountId: string;
      companyName: string;
      paymentTerms: string | null;
      outstandingCents: number;
      overdueCents: number;
      unpaidInvoiceCount: number;
      overdueInvoiceCount: number;
    }>;
  };
  payroll: {
    finalisedGrossCents: number;
    finalisedSuperCents: number;
    finalisedTaxEstCents: number;
    finalisedNetEstCents: number;
    finalisedTotalCostCents: number;
    finalisedHours: number;
    finalisedShiftCount: number;
    finalisedRunCount: number;
    pendingRunCostCents: number;
    pendingHours: number;
    pendingShiftCount: number;
    pendingRunCount: number;
    approvedUnbatchedCostCents: number;
    approvedUnbatchedHours: number;
    approvedUnbatchedShiftCount: number;
    totalRecordedLabourCents: number;
    runs: Array<{
      id: string;
      periodStart: string;
      periodEnd: string;
      status: string;
      actualHours: number;
      totalGrossCents: number;
      totalSuperCents: number;
      totalLabourCostCents: number;
      staffCount: number;
      shiftCount: number;
      finalisedAt: string | null;
    }>;
  };
  expenses: {
    wastageTotalCents: number;
    wastageCount: number;
    byReason: Array<{ reason: string; count: number; totalCostCents: number }>;
    recentEntries: Array<{
      id: string;
      productName: string;
      quantity: string;
      unit: string;
      reason: string;
      estimatedCostCents: number;
      staffName: string;
      createdAt: string;
    }>;
  };
  operatingSummary: {
    grossRevenueCents: number;
    gstCents: number;
    netRevenueExGstCents: number;
    totalRefundsCents: number;
    finalisedPayrollCostCents: number;
    approvedUnbatchedPayrollCents: number;
    wastageCostCents: number;
    totalTrackedCostsCents: number;
    estimatedOperatingSurplusCents: number;
  };
  calculationRules: string[];
}

export interface FinanceTransactionItem {
  id: string;
  reference: string;
  channel: 'pos' | 'app' | 'wholesale';
  customerName: string;
  operatorName: string | null;
  status: string;
  isActiveRevenue: boolean;
  totalCents: number;
  discountCents: number;
  refundedCents: number;
  tenderLabel: string;
  isSplit: boolean;
  tenders: { eftposCents: number; cashCents: number; otherCents: number; wholesaleCents: number };
  createdAt: string;
  paidAt: string | null;
}

export interface FinanceTransactionsResponse {
  period: { from: string; to: string };
  totalCount: number;
  activeRevenueCents: number;
  transactions: FinanceTransactionItem[];
}

export interface ReportsProduct {
  name: string;
  units: number;
  revenueCents: number;
}

export interface ReportsBusyBucket {
  hour: number;
  orderCount: number;
  avgPerDay: number;
}

export interface ReportsStaffMember {
  userId: string;
  name: string;
  employeeId: string | null;
  position: string | null;
  shiftCount: number;
  totalMinutes: number;
  /** null when orders table lacks a staffId/processedBy column for attribution */
  ordersProcessed: number | null;
  /** null when orders table lacks a staffId/processedBy column for attribution */
  revenueHandledCents: number | null;
}

export interface ReportsPaymentBreakdown {
  method: string;
  orderCount: number;
  revenueCents: number;
}

export interface ReportsRefundsData {
  refunds: {
    count: number;
    totalCents: number;
    topReasons: { reason: string; count: number; totalCents: number }[];
  };
  discounts: {
    count: number;
    totalCents: number;
    byType: { type: string; count: number; totalDiscountCents: number }[];
    byCode: { code: string; count: number; totalDiscountCents: number }[];
  };
}

export interface ReportsCustomerGrowth {
  newCustomers: number;
  totalCustomers: number;
  activeCustomers: number;
  byDay: { day: string; count: number }[];
}

// ── CRM types ─────────────────────────────────────────────────────────────────
export interface CrmCustomer {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  profileImage?: string | null;
  role: string;
  status: string;
  createdAt: string;
  lastLogin?: string | null;
  orderCount: number;
  totalSpentCents: number;
  lastOrderAt?: string | null;
  daysSinceLastOrder?: number | null;
  emailMarketingOptIn: boolean;
  suburb?: string | null;
  state?: string | null;
  profile?: {
    loyaltyPoints: number;
    loyaltyTier: string;
    stampCount: number;
    totalVisits: number;
    referralCode: string;
    birthday?: string | null;
    emailMarketingOptIn?: boolean;
    payAtPickupEnabled?: boolean;
  } | null;
  wholesaleAccount?: {
    id: string;
    companyName: string;
    status: string;
    pricingTier?: string | null;
  } | null;
  badges: string[];
  manualBadges: CrmBadge[];
}

export interface CrmInsights {
  totalCustomers: number;
  newThisMonth: number;
  newThisWeek: number;
  totalWholesale: number;
  repeatCustomers: number;
  inactiveCount: number;
  vipCount: number;
  rewardsMemberCount: number;
  coffeeStampUserCount: number;
  avgSpendCents: number;
  topSpenders: { userId: string; name: string; totalSpentCents: number; totalVisits: number }[];
}

export interface CrmSegment {
  key: string;
  label: string;
  count: number;
  icon: string;
  color: string;
  description: string;
}

export interface CrmTimelineEvent {
  type: 'order' | 'loyalty' | 'stamp' | 'notification' | 'note';
  date: string;
  summary: string;
  meta: Record<string, any>;
}

export interface CrmNote {
  id: string;
  userId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
}

export interface CrmBadge {
  id: string;
  userId: string;
  badge: string;
  addedByUserId: string;
  note?: string | null;
  createdAt: string;
}

export interface LinkedAccountsInfo {
  userId: string;
  role: string;
  hasCustomerProfile: boolean;
  hasWholesaleAccount: boolean;
  wholesaleAccountId?: string | null;
  wholesaleCompanyName?: string | null;
  hasStaffProfile: boolean;
  staffEmployeeId?: string | null;
}

export interface CrmCustomerDetail extends CrmCustomer {
  paymentMethods?: {
    id: string;
    brand: string;
    last4: string;
    expMonth: number | null;
    expYear: number | null;
    isDefault: boolean;
  }[];
  paymentMethodsRedacted?: boolean;
  linkedAccounts?: LinkedAccountsInfo;
  addresses: {
    id: string; label: string; street: string; apt?: string | null;
    suburb: string; postcode: string; state: string; isDefault: boolean;
  }[];
  orders: ApiOrder[];
  orderStats: {
    orderCount: number;
    totalOrderRecords?: number;
    totalSpentCents: number;
    avgOrderCents: number;
    cancelledCount: number;
    refundedCount: number;
    lastOrderAt?: string | null;
    daysSinceLastOrder?: number | null;
    pickupCount?: number;
    deliveryCount?: number;
    topProducts: { name: string; qty: number }[];
  };
  notes: CrmNote[];
  wholesaleAccount: WholesaleAccount | null;
  loyaltyStats?: { totalEarnedPoints: number; totalRedeemedPoints: number };
  loyaltyTransactions?: LoyaltyTransaction[];
}

export interface PeopleSummary {
  customers: { total: number };
  wholesale: { total: number; pending: number; suspended: number };
  staff: { active: number; pending: number; terminated: number };
}

export interface PeopleWholesaleRow extends WholesaleAccount {
  financialTermsRedacted?: boolean;
  user?: {
    id: string;
    name: string;
    email: string;
    phone?: string | null;
    role: string;
    status: string;
    profileImage?: string | null;
    createdAt: string;
    lastLogin?: string | null;
  } | null;
  tier?: { id: string; name: string; defaultDiscountPct: number } | null;
  orderStats: {
    orderCount: number;
    totalValueCents: number;
    outstandingCents: number;
    lastOrderAt: string | null;
  };
}

export interface PeopleWholesaleProfile {
  account: WholesaleAccount & {
    financialTermsRedacted?: boolean;
    notes?: string | null;
    internalNotes?: string | null;
  };
  user: PeopleWholesaleRow['user'];
  contacts: Array<{ role: string; name: string; email: string | null; phone: string | null }>;
  financialSummary: {
    outstandingBalanceCents: number;
    overdueCents: number;
    currentCents: number;
    undatedCents: number;
    unpaidInvoiceCount: number;
    totalOrderedCents: number;
    totalPaidCents: number;
    orderCount: number;
    creditLimitCents: number | null;
    availableCreditCents: number | null;
    reconciled: boolean;
    reconcileWarning: string | null;
    financialTermsRedacted: boolean;
  };
  orders: WholesaleOrderRecord[];
  invoices: Array<{
    id: string;
    orderNumber: string | null;
    invoiceNumber: string;
    status: string;
    invoiceStatus: string | null;
    isPaid: boolean;
    paidAt: string | null;
    invoiceDueDate: string | null;
    totalCents: number;
    refundedCents: number;
    paymentMethodType: string | null;
    poReference: string | null;
    createdAt: string;
  }>;
  payments: Array<{
    id: string;
    orderNumber: string | null;
    invoiceNumber: string;
    amountCents: number;
    refundedCents: number;
    paidAt: string;
    paymentMethodType: string;
    stripePaymentStatus: string;
  }>;
  savedCards: WholesaleCard[];
  pricing: {
    tier: PricingTier | null;
    pricingTierLabel: string | null;
    customPricingEnabled: boolean;
    customOverrides: Array<{
      id: string;
      productId: string | null;
      productName: string | null;
      category: string | null;
      unitPriceCents: number | null;
      discountPct: number | null;
      startsAt: string | null;
      endsAt: string | null;
      isActive: boolean;
      notes: string | null;
    }>;
    redacted: boolean;
  };
  notes: {
    customerNotes: string | null;
    internalNotes: string | null;
    creditNotes: string | null;
    redacted: boolean;
  };
  linkedAccounts: LinkedAccountsInfo;
}

export interface PeopleStaffRow {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: string;
  status: string;
  profileImage?: string | null;
  createdAt: string;
  lastLogin?: string | null;
  staffProfile: (StaffProfile & {
    hasClockPin?: boolean;
    sensitiveFieldsRedacted?: boolean;
    emergencyContact?: { name?: string | null; phone?: string | null; relationship?: string | null } | null;
  }) | null;
  managerPermissions: string[];
  stores: Array<{ storeId: string; storeName: string | null; isPrimary: boolean }>;
  isClockedIn: boolean;
  clockedInAt: string | null;
}

export interface PeopleStaffProfile {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: string;
  status: string;
  profileImage?: string | null;
  createdAt: string;
  lastLogin?: string | null;
  staffProfile: (StaffProfile & {
    hasClockPin?: boolean;
    sensitiveFieldsRedacted?: boolean;
    dateOfBirth?: string | null;
    startDate?: string | null;
    emergencyContact?: { name?: string | null; phone?: string | null; relationship?: string | null } | null;
    permissionsList?: string[];
    trainingCompletedList?: string[];
  }) | null;
  permissions: {
    role: string;
    isManager: boolean;
    canViewOrders: boolean;
    taskPermissions: string[];
    managerPermissions: string[];
  };
  storeAssignments: Array<{
    id: string;
    storeId: string;
    isPrimary: boolean;
    isActive: boolean;
    storeName: string | null;
    suburb: string | null;
  }>;
  availability: {
    leaveRequests: StaffLeaveRequest[];
    pendingLeaveCount: number;
    approvedLeaveCount: number;
  };
  rosteredShifts: Array<{
    id: string;
    userId: string;
    date: string;
    startTime: string;
    endTime: string;
    role: string;
    notes: string | null;
    isConfirmed: boolean;
    confirmedAt: string | null;
  }>;
  timesheets: Array<{
    id: string;
    userId: string;
    clockIn: string;
    clockOut: string | null;
    hoursWorked: string | null;
    unpaidBreakMins: number;
    approvedAt: string | null;
    approvedBy: string | null;
    storeId: string | null;
    storeName: string | null;
    notes: string | null;
    wasOverride: boolean;
    paidMins: number | null;
    estimatedPayCents: number | null;
  }>;
  recentShifts: StaffShift[];
  payrollHistory: Array<{
    weekStart: string;
    shiftCount: number;
    approvedShiftCount: number;
    totalHours: number;
    approvedHours: number;
    grossPayCents: number | null;
    approvedPayCents: number | null;
    payRedacted: boolean;
  }>;
  sensitiveFieldsRedacted: boolean;
  linkedAccounts: LinkedAccountsInfo;
}

export interface DirectorShift {
  id: string;
  userId: string;
  rosterId?: string | null;
  storeId?: string | null;
  clockIn: string;
  clockOut?: string | null;
  hoursWorked?: string | null;
  unpaidBreakMins?: number | null;
  hourlyRateCents?: number | null;
  approvedHourlyRateCents?: number | null;
  approvedAt?: string | null;
  approvedById?: string | null;
  wasOverride?: boolean;
  overrideReason?: string | null;
  name?: string | null;
  email?: string | null;
  position?: string | null;
  isManager?: boolean | null;
  createdAt?: string;
}

export type DiscrepancyFlag =
  | 'late_arrival'
  | 'early_departure'
  | 'missed_clock_out'
  | 'unscheduled_shift'
  | 'no_show'
  | 'hours_variance'
  | 'override_applied';

export interface ReconciledWorkforceEntry {
  id: string;
  entryType: 'linked' | 'rostered_only' | 'unscheduled';
  date: string;
  userId: string;
  staffName: string;
  staffEmail: string | null;
  position: string;
  storeId: string | null;
  storeName: string | null;
  rosterId: string | null;
  rosterStartTime: string | null;
  rosterEndTime: string | null;
  rosterRole: string | null;
  rosterConfirmed: boolean | null;
  rosterNotes: string | null;
  shiftId: string | null;
  clockIn: string | null;
  clockOut: string | null;
  unpaidBreakMins: number;
  wasOverride: boolean;
  overrideReason: string | null;
  approvedAt: string | null;
  approvedById: string | null;
  scheduledMinutes: number;
  workedMinutes: number;
  paidMinutes: number;
  varianceMinutes: number | null;
  arrivalDeltaMinutes: number | null;
  departureDeltaMinutes: number | null;
  flags: DiscrepancyFlag[];
  severity: 'none' | 'warning' | 'error';
  status: 'rostered_upcoming' | 'no_show' | 'clocked_in' | 'pending_approval' | 'approved' | 'in_payroll';
  hourlyRateCents: number | null;
  estimatedRosterCostCents: number | null;
  actualPayCents: number | null;
  payrollRunId: string | null;
  payrollRunStatus: string | null;
}

export interface WorkforceReconciliationResponse {
  period: { from: string; to: string };
  summary: {
    estimatedRosterHours: number;
    estimatedRosterCostCents: number | null;
    actualHours: number;
    actualLabourCostCents: number | null;
    approvedHours: number;
    approvedLabourCostCents: number | null;
    pendingApprovalCount: number;
    approvedCount: number;
    activeShiftCount: number;
    discrepancyCount: number;
    missedClockOutCount: number;
    lateArrivalCount: number;
    unscheduledCount: number;
    noShowCount: number;
    totalEntries: number;
  };
  entries: ReconciledWorkforceEntry[];
}

export interface WorkforceAuditLog {
  id: string;
  actorUserId: string | null;
  actorName: string | null;
  actorRole: string | null;
  entityType: string;
  entityId: string;
  action: string;
  reason: string | null;
  beforeJson: string | null;
  afterJson: string | null;
  createdAt: string;
}

export interface PayrollRunRecord {
  id: string;
  periodStart: string;
  periodEnd: string;
  storeId: string | null;
  storeName?: string | null;
  status: 'draft' | 'reviewed' | 'finalised' | 'voided';
  estimatedRosterHours: number;
  estimatedRosterCostCents: number;
  actualHours: number;
  actualLabourCostCents: number;
  totalGrossCents: number;
  totalTaxEstCents: number;
  totalSuperCents: number;
  totalNetEstCents: number;
  staffCount: number;
  shiftCount: number;
  notes: string | null;
  createdById: string;
  createdByName?: string | null;
  reviewedById: string | null;
  reviewedByName?: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  finalisedById: string | null;
  finalisedByName?: string | null;
  finalisedAt: string | null;
  voidedById: string | null;
  voidedByName?: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PayrollRunItemRecord {
  id: string;
  payrollRunId: string;
  shiftId: string;
  rosterId: string | null;
  userId: string;
  staffName: string;
  staffPosition: string;
  storeId: string | null;
  shiftDate: string;
  scheduledMinutes: number;
  workedMinutes: number;
  unpaidBreakMins: number;
  paidMinutes: number;
  hourlyRateCents: number;
  grossPayCents: number;
  taxEstCents: number;
  superCents: number;
  netEstCents: number;
  isActive: boolean;
  createdAt: string;
}

export interface PayrollStaffSummary {
  userId: string;
  staffName: string;
  staffPosition: string;
  hourlyRateCents: number;
  shiftCount: number;
  scheduledMinutes: number;
  paidMinutes: number;
  grossPayCents: number;
  taxEstCents: number;
  superCents: number;
  netEstCents: number;
}

export interface PayrollPreviewResponse {
  estimatedRosterHours: number;
  estimatedRosterCostCents: number;
  actualHours: number;
  actualLabourCostCents: number;
  totalGrossCents: number;
  totalTaxEstCents: number;
  totalSuperCents: number;
  totalNetEstCents: number;
  staffCount: number;
  shiftCount: number;
  openShiftsCount: number;
  unapprovedCompletedCount: number;
  alreadyInPayrollCount: number;
  existingRun: { id: string; status: string } | null;
  staffBreakdown: PayrollStaffSummary[];
}

export interface PayrollRunDetailResponse {
  run: PayrollRunRecord;
  items: PayrollRunItemRecord[];
  staffBreakdown: PayrollStaffSummary[];
  auditLogs: WorkforceAuditLog[];
}

export interface DirectorFeedback {
  id: string;
  userId?: string | null;
  userName?: string | null;
  userEmail?: string | null;
  category: string;
  message: string;
  rating?: number | null;
  orderId?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface AuthProfile {
  id?: string;
  userId?: string;
  preferredStoreId?: string | null;
  phone?: string | null;
  birthday?: string | null;
  deliveryAddress?: string | null;
  profileImage?: string | null;
  notificationPreferences?: Record<string, boolean> | null;
  loyaltyPoints?: number;
  loyaltyTier?: string;
  stampCount?: number;
  totalVisits?: number;
  referralCode?: string;
  emailMarketingOptIn?: boolean;
  payAtPickupEnabled?: boolean;
}

export interface ProductCategory {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  imageUrl?: string | null;
  sortOrder?: number;
  isActive?: boolean;
  showPublic?: boolean;
  showWholesale?: boolean;
  color?: string | null;
}

export interface ApiOrderItemOption {
  groupId?: string;
  optionId?: string;
  priceAdjustmentCents?: number;
  groupName?: string;
  optionName?: string;
  textValue?: string | null;
}

export interface ApiOrderItem {
  special?: { id: string; version: number; groupId: string; slotId: string };
  productId: string;
  variantId?: string | null;
  quantity: number;
  selectedOptions?: ApiOrderItemOption[];
  productName?: string;
  category?: string | null;
  metadata?: Record<string, string | null | undefined> | null;
  variantName?: string | null;
  basePriceCents?: number | null;
  unitPriceCents?: number;
  totalPriceCents?: number;
  imageUrl?: string | null;
}

export interface StaffShiftStats {
  currentWeekHours: number;
  previousWeekHours: number;
  pendingApprovalHours?: number;
  totalWagesCents?: number;
  hourlyRateCents?: number;
  todayMins?: number;
  todayEarningsCents?: number;
  weekMins?: number;
  weekEarningsCents?: number;
}

export interface StaffStoreAssignment {
  id: string;
  staffId: string;
  storeId: string;
  isPrimary: boolean;
  isActive?: boolean;
  storeName?: string | null;
  storeSuburb?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface StaffTask {
  id: string;
  title: string;
  description?: string | null;
  category: string;
  cadence?: 'daily' | 'weekly' | 'one_off' | null;
  isRecurring?: boolean;
  assignedToUserId?: string | null;
  assignedToName?: string | null;
  isCompleted: boolean;
  completedAt?: string | null;
  completedBy?: string | null;
  completedByUserId?: string | null;
  completedByName?: string | null;
  sortOrder?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface StaffWastageEntry {
  id: string;
  itemName: string;
  quantity: number;
  unit?: string | null;
  reason?: string | null;
  notes?: string | null;
  estimatedCostCents?: number | null;
  createdAt: string;
  createdByUserId?: string | null;
  createdByName?: string | null;
}

export interface StaffWastageInput {
  itemName?: string;
  productName?: string;
  quantity: number | string;
  unit?: string;
  reason?: string;
  notes?: string | null;
  estimatedCostCents?: number | null;
}

export interface StaffIssue {
  id: string;
  category?: string | null;
  title?: string | null;
  description: string;
  status: string;
  priority?: string | null;
  createdAt: string;
  createdByUserId?: string | null;
  createdByName?: string | null;
}

export interface StaffIssueInput {
  category?: string;
  title?: string;
  description: string;
  priority?: string;
}

export interface StaffLeaveRequest {
  id: string;
  userId?: string;
  type: string;
  startDate: string;
  endDate: string;
  reason?: string | null;
  status: string;
  reviewNote?: string | null;
  createdAt: string;
  reviewedAt?: string | null;
  reviewedByName?: string | null;
}

export interface StaffLeaveInput {
  type?: string;
  startDate: string;
  endDate: string;
  reason?: string;
}

export interface TaskHistoryEntry {
  id: string;
  taskId: string;
  taskTitle: string;
  taskCategory: string;
  completedByName?: string | null;
  completedByRole?: string | null;
  completionStatus: string;
  notes?: string | null;
  createdAt: string;
}

export interface ShopDisplayMe {
  id: string;
  name: string;
  email: string;
  role: 'shop_display';
  permissions?: string[];
  storeIds?: string[];
}

export interface ShopDisplayStore {
  id: string;
  name: string;
  address?: string | null;
  suburb?: string | null;
  status?: string | null;
  printerIp?: string | null;
  printerPort?: number | null;
  printerBrand?: string | null;
  autoPrint?: boolean | null;
  geofenceRadius?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  phone?: string | null;
  dailySpecial?: string | null;
}

export interface ShopDisplayPrinterConfig {
  printerIp: string | null;
  printerPort: number;
  printerBrand: 'epson' | 'star';
  autoPrint: boolean;
  autoDrawer: boolean;
  drawerPin: 0 | 1;
}

export interface ShopDisplayStaffMember {
  userId: string;
  name: string;
  employeeId: string;
  position: string;
  isClockedIn: boolean;
  shiftId?: string | null;
  shiftStart?: string | null;
}

export interface ShopDisplayShiftToday {
  shiftId: string;
  userId: string;
  name: string;
  position: string;
  employeeId: string;
  clockIn: string;
  clockOut: string | null;
  hoursWorked: string | null;
  isActive: boolean;
}

export interface ShopDisplayCustomer {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  loyaltyPoints: number;
  loyaltyTier: string;
  stampCount: number;
  freeCoffeeRewards: number;
  totalVisits: number;
  totalSpentCents: number;
  createdAt: string;
}

export interface ShopDisplayOrder extends ApiOrder {
  orderNumber?: string | null;
  customerName?: string | null;
  customerEmail?: string | null;
  customerPhone?: string | null;
  pickupTime?: string | null;
  paymentStatus?: string | null;
}

export interface LinklyConfig {
  linklyEnabled: boolean;
  environment: 'sandbox' | 'production';
  linklyUsername: string | null;
  linklyPairingCode: string | null;
  linklyTerminalId: string | null;
  linklyPosName: string;
  linklyPosVersion: string;
  linklyPosId: string | null;
  linklyPosVendorId: string | null;
  hasPassword: boolean;
  isPaired: boolean;
  tokenExpiresAt: string | null;
  lastPairedAt: string | null;
  linklyConfigComplete: boolean;
}

export interface LinklyTransactionStatus {
  status: 'pending' | 'approved' | 'declined' | 'unknown';
  sessionId?: string;
  txnRef?: string;
  responseCode?: string | null;
  responseText: string;
  approved: boolean;
  complete: boolean;
  authCode?: string | null;
  rrn?: string | null;
  stan?: string | null;
  catid?: string | null;
  caid?: string | null;
  rfn?: string | null;
  ref?: string | null;
  receiptText?: string | null;
}

export interface LinklyManagementActionResult {
  sessionId: string;
  requestType: 'settlement' | 'reprintreceipt';
  success: boolean;
  responseCode: string | null;
  responseText: string;
  settlementData?: string | null;
  receiptText?: string[] | null;
}

export interface WholesaleDeliverySlot {
  deliveryDow: number;
  deliveryLabel: string;
  cutoffDow: number;
  cutoffDayLabel: string;
  cutoffHour: number;
  windowOpen: string;
  windowClose: string;
}

export interface WholesaleProfile {
  userId?: string;
  companyName?: string;
  abn?: string | null;
  phone?: string | null;
  deliveryAddress?: string | null;
  pricingTier?: string | null;
  paymentTerms?: string | null;
}

export interface WholesaleAccount {
  id: string;
  userId?: string;
  companyName: string;
  abn?: string | null;
  status: string;
  email?: string | null;
  phone?: string | null;
  deliveryAddress?: string | null;
  pricingTier?: string | null;
  tierId?: string | null;
  tier?: PricingTier | null;
  creditEnabled?: boolean;
  creditLimitCents?: number | null;
  currentBalanceCents?: number | null;
  creditNotes?: string | null;
  paymentTerms?: string | null;
  deliveryFeeCents?: number | null;
  minimumOrderCents?: number | null;
  minOrderCents?: number | null;
  accountManagerName?: string | null;
  accountManagerPhone?: string | null;
  accountManagerEmail?: string | null;
  accountManager?: string | null;
  accountsEmail?: string | null;
  contactName?: string | null;
  howDidYouHear?: string | null;
  suburb?: string | null;
  state?: string | null;
  postcode?: string | null;
  isSuspended?: boolean;
  suspendedReason?: string | null;
  customPricingEnabled?: boolean;
  businessHours?: string | null;
  creditUsedCents?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface WholesaleOrderRecord {
  id: string;
  orderNumber?: string | null;
  status: string;
  items: ApiOrderItem[];
  totalCents: number;
  createdAt: string;
  updatedAt: string;
  poReference?: string | null;
  notes?: string | null;
  deliveryType?: string | null;
  scheduledDate?: string | null;
  deliveryAddress?: string | null;
  invoiceNumber?: string | null;
  invoiceStatus?: string | null;
  invoiceDueDate?: string | null;
  invoiceUrl?: string | null;
  invoicePdfUrl?: string | null;
  stripeInvoiceId?: string | null;
  stripePaymentIntentId?: string | null;
  stripePaymentStatus?: string | null;
  paymentMethodType?: string | null;
  refundedCents?: number;
  originalTotalCents?: number | null;
  isPaid?: boolean;
}

export interface WholesaleInvoice {
  id: string;
  invoiceNumber?: string | null;
  status: string;
  amountCents: number;
  dueDate?: string | null;
  issuedAt?: string | null;
  paidAt?: string | null;
  orderId?: string | null;
  pdfUrl?: string | null;
}

export interface WholesalePricingContext {
  account: WholesaleAccount | null;
  tier: PricingTier | null;
  quantityBreaks: QuantityPriceBreak[];
  customPricing: CustomerPricingRule[];
}

export interface WholesaleCard {
  id: string;
  stripePaymentMethodId?: string | null;
  nameOnCard: string;
  cardBrand: string;
  brand?: string;
  last4: string;
  expiry: string;
  expMonth?: number | null;
  expYear?: number | null;
  isDefault?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface StoreSummary {
  id: string;
  slug: string;
  name: string;
  address?: string | null;
  suburb?: string | null;
  state?: string | null;
  postcode?: string | null;
  country?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  geofenceRadius?: number | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  imageUrl?: string | null;
  printerIp?: string | null;
  printerPort?: number | null;
  printerBrand?: 'epson' | 'star' | null;
  autoPrint?: boolean;
  autoDrawer?: boolean;
  drawerPin?: 0 | 1;
  orderCutoffTime?: string | null;
  dailySpecial?: string | null;
  status?: string;
  pickupAvailable?: boolean;
  deliveryAvailable?: boolean;
  publicNotes?: string | null;
  internalNotes?: string | null;
  preDeleteStatus?: string | null;
  deletedAt?: string | null;
  purgeAt?: string | null;
  sortOrder?: number;
  openStatus?: string;
  openLabel?: string;
  todayHours?: StoreHour | null;
  openingHours?: StoreHour[];
}

export interface StoreDetail extends StoreSummary {
  assignments?: Array<{
    id: string;
    staffId: string;
    isPrimary?: boolean;
    isActive?: boolean;
    name?: string | null;
    email?: string | null;
    position?: string | null;
  }>;
}

export interface StoreInput {
  name: string;
  slug?: string | null;
  address?: string | null;
  suburb?: string | null;
  state?: string | null;
  postcode?: string | null;
  country?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  imageUrl?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  geofenceRadius?: number | null;
  printerIp?: string | null;
  printerPort?: number | null;
  printerBrand?: 'epson' | 'star' | null;
  autoPrint?: boolean;
  autoDrawer?: boolean;
  drawerPin?: 0 | 1;
  orderCutoffTime?: string | null;
  dailySpecial?: string | null;
  status?: 'open' | 'coming_soon' | 'temporarily_closed' | 'closed';
  pickupAvailable?: boolean;
  deliveryAvailable?: boolean;
  publicNotes?: string | null;
  internalNotes?: string | null;
  sortOrder?: number;
}

export interface StoreHour {
  id?: string;
  storeId?: string;
  dayOfWeek: number;
  openTime?: string | null;
  closeTime?: string | null;
  isClosed?: boolean;
  notes?: string | null;
}

export interface StoreTable {
  id: string;
  storeId: string;
  tableNumber: string;
  label?: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface DirectorStats {
  revenue: {
    today: number;
    week: number;
    month: number;
    todayDeltaPct?: number | null;
    weekDeltaPct?: number | null;
    monthDeltaPct?: number | null;
    aovTodayCents?: number;
    aovDeltaPct?: number | null;
    newCustomersToday?: number;
    returningCustomersToday?: number;
    dailyPacePct?: number | null;
    projectedEodCents?: number | null;
    lastWeekCents?: number;
  };
  orders: {
    today: number;
    active: number;
    wholesaleNew: number;
  };
  users: {
    pendingStaff: number;
    pendingWholesale: number;
  };
  staff: {
    clockedIn: number;
    pendingLeave: number;
    weekWagesOwedCents: number;
  };
  tasks: {
    open: number;
  };
  channels?: {
    appOrders:       { countToday: number; revenueTodayCents: number };
    posTransactions: { countToday: number; revenueTodayCents: number };
    wholesaleOrders: { activeCount: number; outstandingCents: number };
  };
  products: {
    soldOut: number;
    lowStock: number;
  };
  issues: {
    open: number;
    high: number;
  };
  wastage: {
    countToday: number;
    countWeek: number;
    costToday: number;
    costWeek: number;
  };
  customers: {
    total?: number;
    birthdayToday: number;
    unreadFeedback: number;
  };
}

export interface DirectorHourlyRevenue {
  hour: number;
  revenueCents: number;
}

export interface DirectorTopProduct {
  name: string;
  units: number;
  revenueCents: number;
}

export interface DirectorActivityItem {
  id: string;
  type: string;
  title: string;
  description?: string | null;
  createdAt: string;
}

export interface DeletedAccount {
  id: string;
  name: string;
  email: string;
  role: string;
  deletedAt: string;
}

export interface DirectorUserSummary {
  id: string;
  name: string;
  email: string;
  role: string;
  phone?: string | null;
  status?: string | null;
  createdAt?: string;
  lastLogin?: string | null;
  profileImage?: string | null;
  notes?: string | null;
  permissions?: string[] | null;
  wholesaleAccount?: WholesaleAccount | null;
  staffProfile?: {
    position?: string | null;
    department?: string | null;
    approvedByAdmin?: boolean;
    hourlyRateCents?: number | null;
  } | null;
}

export interface DirectorStaffMember extends DirectorUserSummary {
  employeeId?: string | null;
  address?: string | null;
  taxFileNumber?: string | null;
  position?: string | null;
  department?: string | null;
  hourlyRateCents?: number | null;
  employmentStatus?: string | null;
  dateOfBirth?: string | null;
  emergencyContact?: { name?: string | null; phone?: string | null; relationship?: string | null } | null;
  approvedByAdmin?: boolean;
  canViewOrders?: boolean;
  createdAt?: string;
  staffProfile?: {
    employeeId?: string | null;
    address?: string | null;
    taxFileNumber?: string | null;
    position?: string | null;
    department?: string | null;
    employmentStatus?: string | null;
    hourlyRateCents?: number | null;
    dateOfBirth?: string | null;
    emergencyContact?: { name?: string | null; phone?: string | null; relationship?: string | null } | null;
    canViewOrders?: boolean;
  } | null;
  recentShifts?: StaffShift[];
}

export interface DirectorCategory extends ProductCategory {
  productCount?: number;
  isPickupAvailable?: boolean;
  isDeliveryAvailable?: boolean;
  showOnHome?: boolean;
  homeOrder?: number;
}

export interface DirectorCategoryInput {
  name?: string;
  slug?: string;
  description?: string | null;
  imageUrl?: string | null;
  sortOrder?: number;
  isActive?: boolean;
  showPublic?: boolean;
  showWholesale?: boolean;
  isPickupAvailable?: boolean;
  isDeliveryAvailable?: boolean;
  showOnHome?: boolean;
  homeOrder?: number;
  color?: string | null;
}

export interface DirectorOption {
  id: string;
  groupId: string;
  name: string;
  priceAdjustmentCents: number;
  sortOrder?: number;
  isActive?: boolean;
  isDefault?: boolean;
}

export interface DirectorOptionInput {
  name?: string;
  priceAdjustmentCents?: number;
  sortOrder?: number;
  isActive?: boolean;
  isDefault?: boolean;
}

export interface DirectorOptionGroup {
  id: string;
  name: string;
  description?: string | null;
  selectionType?: 'single' | 'multiple' | 'multi' | 'text';
  isRequired?: boolean;
  minSelections?: number;
  maxSelections?: number | null;
  sortOrder?: number;
  isActive?: boolean;
  appliesToCategoryIds?: string[];
  appliesToProductIds?: string[];
  excludeProductIds?: string[];
  options?: DirectorOption[];
}

export interface DirectorOptionGroupInput {
  name?: string;
  description?: string | null;
  selectionType?: 'single' | 'multiple' | 'multi' | 'text';
  isRequired?: boolean;
  minSelections?: number;
  maxSelections?: number | null;
  sortOrder?: number;
  isActive?: boolean;
  appliesToCategoryIds?: string[];
  appliesToProductIds?: string[];
  excludeProductIds?: string[];
}

export interface DirectorProductVariant {
  id: string;
  productId: string;
  name: string;
  priceCents: number;
  sortOrder?: number;
  isActive?: boolean;
}

export interface DirectorProductVariantInput {
  name: string;
  priceCents: number;
  sortOrder?: number;
  isActive?: boolean;
}

export interface DirectorCatalogProduct {
  id: string;
  name: string;
  description?: string | null;
  shortDescription?: string | null;
  category?: string | null;
  categoryId?: string | null;
  imageUrl?: string | null;
  galleryUrls?: string[];
  priceCents?: number | null;
  wholesalePriceCents?: number | null;
  sku?: string | null;
  isActive?: boolean;
  isFeatured?: boolean;
  isSoldOut?: boolean;
  variants?: DirectorProductVariant[];
}

export interface DirectorProductInput {
  name?: string;
  description?: string | null;
  shortDescription?: string | null;
  category?: string | null;
  categoryId?: string | null;
  imageUrl?: string | null;
  galleryUrls?: string[];
  priceCents?: number | null;
  wholesalePriceCents?: number | null;
  sku?: string | null;
  isActive?: boolean;
  isAvailable?: boolean;
  isFeatured?: boolean;
  isSoldOut?: boolean;
}

export interface PrinterJob {
  orderId?: string;
  title?: string;
  lines?: string[];
  copies?: number;
  printerBrand?: 'epson' | 'star';
  jobType?: 'receipt' | 'tax_invoice' | 'register_summary' | 'open_drawer' | 'linkly_receipt';
  autoDrawer?: boolean;
  drawerPin?: 0 | 1;
}

export interface StaffInviteToken {
  id: string;
  token: string;
  note?: string;
  expiresAt: string;
  createdAt: string;
  usedAt?: string | null;
  revokedAt?: string | null;
}

export interface PricingTier {
  id: string;
  name: string;
  description?: string | null;
  status?: string | null;
  isActive?: boolean;
  defaultDiscountPct?: number;
  minOrderCents?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface PricingTierInput {
  name: string;
  description?: string | null;
  status?: string | null;
  isActive?: boolean;
  defaultDiscountPct?: number;
}

export interface QuantityPriceBreak {
  id: string;
  productId: string;
  scope?: string | null;
  tierId?: string | null;
  customerId?: string | null;
  minQty: number;
  unitPriceCents?: number | null;
  discountPct?: number | null;
  isActive?: boolean;
}

export interface TierProductRule extends QuantityPriceBreak {
  productName?: string | null;
  productCategory?: string | null;
}

export interface QuantityPriceBreakInput {
  productId: string;
  minQty: number;
  unitPriceCents?: number | null;
  discountPct?: number | null;
  scope?: string | null;
  tierId?: string | null;
  customerId?: string | null;
  isActive?: boolean;
}

export interface CustomerPricingRule {
  id: string;
  customerId: string;
  productId: string;
  unitPriceCents: number;
  isActive?: boolean;
}

export interface CustomerPricingRuleInput {
  customerId: string;
  productId: string;
  unitPriceCents: number;
  isActive?: boolean;
}

export interface ProductWholesaleAccessInput {
  isWholesaleVisible?: boolean;
  isWholesalePurchasable?: boolean;
  allowedTierIds?: string[];
}

export interface DiscountCodeRecord {
  id: string;
  code: string;
  description?: string | null;
  discountType: string;
  discountAmountCents?: number | null;
  isActive?: boolean;
  expiresAt?: string | null;
}

export interface DiscountCodeInput {
  code: string;
  description?: string | null;
  discountType: string;
  discountAmountCents?: number | null;
  isActive?: boolean;
  expiresAt?: string | null;
}

export interface WholesalePricePreview {
  productId: string;
  qty: number;
  unitPriceCents: number;
  totalCents: number;
  source?: string;
}

export interface DirectorManager {
  id: string;
  name: string;
  email: string;
  role: 'manager';
  accessRole?: AccessRole;
  permissions: string[];
  notes?: string | null;
  createdAt?: string;
}

export type AccessRole =
  | 'manager'
  | 'supervisor'
  | 'store_manager'
  | 'area_manager'
  | 'director'
  | 'master';

export interface DirectorIdentity {
  id: string;
  name: string;
  email: string;
  role: 'director' | 'master';
  createdAt?: string;
}

export interface StockCategory {
  id: string;
  label: string;
}

export interface StockItemInput {
  name: string;
  category: string;
  unit: string;
  currentQuantity: number;
  lowStockThreshold: number;
  costCents?: number | null;
  supplier?: string | null;
  notes?: string | null;
  isActive?: boolean;
}

export interface RosterShift {
  id: string;
  userId: string;
  userName?: string | null;
  storeId?: string | null;
  storeName?: string | null;
  linkedShiftId?: string | null;
  linkedShiftActive?: boolean;
  date: string;
  startTime: string;
  endTime: string;
  role: string;
  notes?: string | null;
  isConfirmed: boolean;
  confirmedAt?: string | null;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShopDisplayAnalytics {
  totalCents: number;
  prevPeriodTotalCents: number;
  transactionCount: number;
  avgSpendCents: number;
  itemsSold: number;
  cancelledCents: number;
  discountedCents: number;
  channelBreakdown: { appCents: number; posCents: number; wholesaleCents: number };
  chartData: Array<{ label: string; valueCents: number; prevValueCents: number }>;
  topSellers: Array<{ name: string; units: number; revenueCents: number; pct: number }>;
  tenderTypes: Array<{ type: string; count: number | null; pct: number }>;
  periodStart: string;
  periodEnd: string;
}

export interface RetailDeliverySlot {
  id: string;
  deliveryDow: number;
  deliveryLabel: string;
  cutoffDow: number;
  cutoffDayLabel: string;
  cutoffDayOffset: number;
  cutoffLabel: string;
  cutoffHour: number;
  windowOpen: string;
  windowClose: string;
}

export interface RetailDeliveryConfig {
  deliveryEnabled: boolean;
  feeCents: number;
  deliverableCategories: string[];
  pickupOnlyProductIds: string[];
  slots: RetailDeliverySlot[];
  blackoutDates: string[];
}

export interface RetailDeliveryConfigPatch {
  enabled: boolean;
  feeCents: number;
  slots: RetailDeliverySlot[];
  blackoutDates: string[];
}

export interface DirectorDeliveryCategory {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  isDeliveryAvailable: boolean;
  productCount: number;
}

export interface DirectorDeliveryProduct {
  id: string;
  name: string;
  category: string | null;
  categoryId: string | null;
  isPickupOnly: boolean;
  isActive: boolean;
}

export interface DirectorDeliverySettings {
  enabled: boolean;
  feeCents: number;
  slots: RetailDeliverySlot[];
  blackoutDates: string[];
  categories: DirectorDeliveryCategory[];
  products: DirectorDeliveryProduct[];
}

