import React from 'react';

export function StatementPreviewFrame({ html, title }: { html: string; title: string }) {
  return React.createElement('iframe', {
    title,
    srcDoc: html,
    sandbox: '',
    referrerPolicy: 'no-referrer',
    style: { width: '100%', height: '100%', minHeight: 420, border: '1px solid #E5E7EB', borderRadius: 8, background: '#fff' },
  });
}
