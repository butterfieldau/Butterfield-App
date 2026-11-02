import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Alert } from 'react-native';
import '@/lib/browserAlerts';
import { configureDirectorBrowserMode } from '@/lib/directorBrowserMode';
import { endBrowserSession, registerBrowserCredentials } from '@/lib/browserRequestBoundary';

beforeEach(() => {
  configureDirectorBrowserMode(true);
  endBrowserSession();
  registerBrowserCredentials('access-a', 'director-a', true);
});
afterEach(() => {
  endBrowserSession();
  window.dispatchEvent(new Event('butterfield-session-cleared'));
  configureDirectorBrowserMode(false);
});
const dialog = () => document.querySelector<HTMLDialogElement>('dialog')!;

it('preserves all three choices and executes only the selected action', async () => {
  const first = vi.fn(), second = vi.fn(), third = vi.fn();
  Alert.alert('Choose', 'Fixture', [
    { text: 'Cancel', style: 'cancel', onPress: first },
    { text: 'Save', onPress: second },
    { text: 'Approve', onPress: third },
  ]);
  const buttons = dialog().querySelectorAll('button');
  expect([...buttons].map(button => button.textContent)).toEqual(['Cancel', 'Save', 'Approve']);
  buttons[2].click();
  await vi.waitFor(() => expect(third).toHaveBeenCalledOnce());
  expect(first).not.toHaveBeenCalled();
  expect(second).not.toHaveBeenCalled();
});

it('does not execute a detached previous-account confirmation', () => {
  const action = vi.fn();
  Alert.alert('Delete fixture', '', [{ text: 'Delete', onPress: action }]);
  const oldButton = dialog().querySelector('button')!;
  endBrowserSession();
  window.dispatchEvent(new Event('butterfield-session-cleared'));
  registerBrowserCredentials('access-b', 'director-b', true);
  oldButton.click();
  expect(action).not.toHaveBeenCalled();
  expect(dialog()).toBeNull();
});

it('does not reveal a previous-account asynchronous error', async () => {
  let reject!: (error: Error) => void;
  const pending = new Promise<void>((_, fail) => { reject = fail; });
  Alert.alert('Update fixture', '', [{ text: 'Save', onPress: () => pending }]);
  dialog().querySelector('button')!.click();
  endBrowserSession();
  window.dispatchEvent(new Event('butterfield-session-cleared'));
  registerBrowserCredentials('access-b', 'director-b', true);
  reject(new Error('Private previous-account detail'));
  await Promise.resolve();
  await Promise.resolve();
  expect(dialog()).toBeNull();
});

it('reports a failed dismissal callback without leaving the dialog queue stuck', async () => {
  const dismissed = vi.fn();
  Alert.alert('Fixture', '', [{
    text: 'Cancel', style: 'cancel', onPress: () => { throw new Error('Fixture cancellation failed'); },
  }], { onDismiss: dismissed });
  dialog().close();
  await vi.waitFor(() => expect(dialog()?.textContent).toContain('Fixture cancellation failed'));
  expect(dialog().textContent).toContain('Unable to complete action');
  expect(dismissed).toHaveBeenCalledOnce();
});

it('honours a non-cancellable confirmation', () => {
  Alert.alert('Required choice', '', [{ text: 'OK' }], { cancelable: false });
  const cancel = new Event('cancel', { cancelable: true });
  dialog().dispatchEvent(cancel);
  expect(cancel.defaultPrevented).toBe(true);
  expect(dialog().open).toBe(true);
});
