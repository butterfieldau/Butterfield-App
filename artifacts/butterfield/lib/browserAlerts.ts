import { Alert, Platform } from 'react-native';
import { assertBrowserBoundary, captureBrowserBoundary } from './browserRequestBoundary';

// RN Web's Alert is a no-op. Adapt every existing confirmation, including
// three-or-more choices, without rewriting the management business logic.
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const queue: (() => void)[] = [];
  let open = false;
  window.addEventListener('butterfield-session-cleared', () => {
    queue.length = 0;
    document.querySelectorAll<HTMLDialogElement>('dialog[data-butterfield-alert]').forEach(dialog => {
      dialog.dataset.accountCleared = 'true';
      dialog.close();
    });
  });
  Alert.alert = (title, message, buttons, options) => {
    const boundary = captureBrowserBoundary();
    queue.push(() => {
      open = true;
      const previousFocus = document.activeElement as HTMLElement | null;
      const dialog = document.createElement('dialog');
      dialog.setAttribute('data-butterfield-alert', '');
      dialog.setAttribute('aria-labelledby', 'butterfield-dialog-title');
      dialog.style.cssText = 'max-width:480px;width:calc(100vw - 48px);border:1px solid #dbeafe;border-radius:16px;padding:24px;color:#1a2b4a;font:16px system-ui;box-shadow:0 20px 70px #0003';
      const heading = document.createElement('h2');
      heading.id = 'butterfield-dialog-title';
      heading.textContent = title;
      const text = document.createElement('p');
      text.textContent = message || '';
      text.style.whiteSpace = 'pre-wrap';
      const actions = document.createElement('div');
      actions.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end;margin-top:24px';
      const choices = buttons?.length ? buttons : [{ text: 'OK' }];
      let selected = false;
      const report = (error: unknown) => {
        try { assertBrowserBoundary(boundary); } catch { return; }
        Alert.alert('Unable to complete action', error instanceof Error ? error.message : String(error));
      };
      const runAction = (action?: () => unknown) => {
        try {
          assertBrowserBoundary(boundary);
          void Promise.resolve(action?.()).catch(report);
        } catch (error) { report(error); }
      };
      choices.forEach(choice => {
        const button = document.createElement('button');
        button.textContent = choice.text || 'OK';
        button.style.cssText = `padding:10px 16px;border-radius:8px;border:1px solid #dbeafe;background:white;cursor:pointer;color:${choice.style === 'destructive' ? '#dc2626' : '#146dc8'};font:inherit`;
        button.onclick = () => {
          selected = true;
          dialog.close();
          runAction(choice.onPress);
        };
        actions.appendChild(button);
      });
      dialog.addEventListener('cancel', event => {
        if (options?.cancelable === false) event.preventDefault();
      });
      dialog.addEventListener('close', () => {
        dialog.remove();
        previousFocus?.focus();
        if (!selected && !dialog.dataset.accountCleared) {
          runAction(choices.find(choice => choice.style === 'cancel')?.onPress);
          runAction(options?.onDismiss);
        }
        open = false;
        queue.shift()?.();
      }, { once: true });
      dialog.append(heading, text, actions);
      document.body.appendChild(dialog);
      dialog.showModal();
    });
    if (!open) queue.shift()?.();
  };
}
