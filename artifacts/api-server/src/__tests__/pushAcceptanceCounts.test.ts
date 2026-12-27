import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  tokens: ['ExponentPushToken[a]', 'ExponentPushToken[b]'],
  tickets: [{ status: 'ok' }, { status: 'error', message: 'DeviceNotRegistered' }],
  push: vi.fn(), save: vi.fn(), lookupFailure: false,
  preferences: [] as (string | null)[],
}));
vi.mock('@workspace/db', () => ({
  db: {
    select: (fields: Record<string, unknown>) => ({ from: () => {
      const where = async () => {
      if (state.lookupFailure) throw new Error('Database unavailable');
      if ('id' in fields) return [{ id: 'test-user' }];
      return state.tokens.map((token, index) => ({ token, preferences: state.preferences[index] ?? null }));
      };
      return { where, innerJoin: () => ({ where }) };
    } }),
    insert: () => ({ values: state.save }),
  },
  pushTokensTable: { userId: 'user_id', isActive: 'active', token: 'token' },
  notificationLogsTable: {}, usersTable: { id: 'id', role: 'role' },
}));
vi.mock('expo-server-sdk', () => ({
  default: class {
    static isExpoPushToken(token: string) { return token.startsWith('ExponentPushToken['); }
    chunkPushNotifications(messages: unknown[]) { return [messages]; }
    sendPushNotificationsAsync = state.push;
  },
}));
vi.mock('../lib/logger.js', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
import { sendNotification } from '../lib/notificationService.js';

beforeEach(() => {
  state.tokens = ['ExponentPushToken[a]', 'ExponentPushToken[b]'];
  state.lookupFailure = false;
  state.preferences = [];
  state.push.mockReset().mockResolvedValue(state.tickets);
  state.save.mockReset().mockResolvedValue(undefined);
});
const options = { userId: 'test-user', type: 'director_broadcast', title: 'Hello', body: 'Fresh cookies' };

describe('push acceptance accounting', () => {
  it('reports and saves accepted and rejected device counts with the same log ID', async () => {
    const result = await sendNotification(options);
    expect(result).toMatchObject({ successCount: 1, failureCount: 1 });
    expect(state.save.mock.calls[0][0]).toMatchObject({ id: result.logId, successCount: 1, failureCount: 1 });
    expect(state.push.mock.calls[0][0][0]).toMatchObject({ title: options.title, body: options.body, sound: 'butterfield-push-tone.mp3' });
  });
  it('reports zero sends and never calls Expo if there are no valid devices', async () => {
    state.tokens = ['not-an-expo-token'];
    expect(await sendNotification(options)).toMatchObject({ successCount: 0, failureCount: 0 });
    expect(state.push).not.toHaveBeenCalled();
    expect(state.save).toHaveBeenCalledOnce();
  });
  it('counts a failed provider request rather than claiming success', async () => {
    state.push.mockRejectedValue(new Error('Provider down'));
    expect(await sendNotification(options)).toMatchObject({ successCount: 0, failureCount: 2 });
  });
  it('does not disguise a token lookup failure as an empty audience', async () => {
    state.lookupFailure = true;
    expect(await sendNotification(options)).toMatchObject({ successCount: 0, failureCount: 1 });
    expect(state.push).not.toHaveBeenCalled();
  });
  it('deduplicates active device tokens for an all-role broadcast', async () => {
    state.tokens = ['ExponentPushToken[a]', 'ExponentPushToken[a]'];
    state.push.mockResolvedValue([{ status: 'ok' }]);
    expect(await sendNotification({ ...options, userId: undefined, roles: ['customer', 'staff'], logTargetLabel: 'all' }))
      .toMatchObject({ successCount: 1, failureCount: 0 });
    expect(state.push.mock.calls[0][0]).toHaveLength(1);
    expect(state.save.mock.calls[0][0]).toMatchObject({ targetRole: 'all' });
  });
  it('honours promotional opt-outs without suppressing transactional notifications', async () => {
    state.preferences = ['{"promotions":false}', null];
    state.push.mockResolvedValue([{ status: 'ok' }]);
    await sendNotification(options);
    expect(state.push.mock.calls[0][0].map((m: { to: string }) => m.to)).toEqual(['ExponentPushToken[b]']);
    state.push.mockClear();
    await sendNotification({ ...options, type: 'order_update' });
    expect(state.push.mock.calls[0][0]).toHaveLength(2);
  });
  it('honours the register-closure preference per director without affecting other alerts', async () => {
    state.preferences = ['{"registerClosureAlerts":false}', null];
    state.push.mockResolvedValue([{ status: 'ok' }]);

    await sendNotification({ ...options, type: 'register_closure' });
    expect(state.push.mock.calls[0][0].map((message: { to: string }) => message.to))
      .toEqual(['ExponentPushToken[b]']);

    state.push.mockClear();
    await sendNotification({ ...options, type: 'order_update' });
    expect(state.push.mock.calls[0][0]).toHaveLength(2);
  });
  it('keeps register-closure alerts enabled by default for existing users', async () => {
    state.preferences = [null, '{"otherAlert":false}'];
    state.push.mockResolvedValue([{ status: 'ok' }, { status: 'ok' }]);

    await sendNotification({ ...options, type: 'register_closure' });

    expect(state.push.mock.calls[0][0]).toHaveLength(2);
  });
});
