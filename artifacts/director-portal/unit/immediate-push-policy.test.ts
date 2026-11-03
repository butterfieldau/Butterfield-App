import { MutationObserver, QueryClient, onlineManager } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { IMMEDIATE_PUSH_MUTATION_OPTIONS } from '../../butterfield/lib/immediatePushPolicy';

afterEach(() => onlineManager.setOnline(true));

it('attempts an explicitly confirmed push now even when connectivity detection reports offline', async () => {
  onlineManager.setOnline(false);
  const client = new QueryClient();
  const request = vi.fn().mockResolvedValue({ successCount: 2 });
  const mutation = new MutationObserver(client, { ...IMMEDIATE_PUSH_MUTATION_OPTIONS, mutationFn: request });
  await expect(mutation.mutate()).resolves.toEqual({ successCount: 2 });
  expect(request).toHaveBeenCalledOnce();
  expect(mutation.getCurrentResult().isPaused).toBe(false);
  client.clear();
});

it('fails once rather than queueing or retrying a broadcast after reconnect', async () => {
  onlineManager.setOnline(false);
  const client = new QueryClient();
  const request = vi.fn().mockRejectedValue(new Error('Network unavailable'));
  const mutation = new MutationObserver(client, { ...IMMEDIATE_PUSH_MUTATION_OPTIONS, mutationFn: request });
  await expect(mutation.mutate()).rejects.toThrow('Network unavailable');
  onlineManager.setOnline(true);
  await Promise.resolve();
  expect(request).toHaveBeenCalledOnce();
  expect(mutation.getCurrentResult().isPaused).toBe(false);
  client.clear();
});
