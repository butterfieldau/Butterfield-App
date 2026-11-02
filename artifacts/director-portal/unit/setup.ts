import { vi } from 'vitest';

const fixture = vi.hoisted(() => ({
  storage: new Map<string, string>(),
  user: { id: 'director-a', role: 'director' } as { id: string; role: string } | null,
  secureGet: vi.fn(),
  secureSet: vi.fn(),
}));
export { fixture };

vi.mock('react-native', () => ({
  Platform: { OS: 'web' },
  AppState: { addEventListener: vi.fn(() => ({ remove: vi.fn() })) },
  Alert: { alert: vi.fn() },
}));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(async (key: string) => fixture.storage.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => { fixture.storage.set(key, value); }),
    removeItem: vi.fn(async (key: string) => { fixture.storage.delete(key); }),
  },
}));
vi.mock('expo-secure-store', () => ({
  getItemAsync: fixture.secureGet,
  setItemAsync: fixture.secureSet,
  deleteItemAsync: vi.fn(),
}));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: fixture.user }) }));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
