/** Browser-only: prints generated HTML via a detached same-origin srcdoc iframe (no URL, no popup). */
export function printStatementHtml(html: string, beforePrint?: () => void): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') { reject(new Error('Printing is only available in the browser.')); return; }
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.setAttribute('sandbox', 'allow-modals allow-same-origin');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;';
    let done = false;
    const cleanup = () => { setTimeout(() => frame.remove(), 1000); };
    const timer = setTimeout(() => {
      if (done) return; done = true; frame.remove();
      reject(new Error('The print preview did not load. Please try again.'));
    }, 10000);
    frame.onload = () => {
      if (done) return; done = true; clearTimeout(timer);
      try {
        beforePrint?.();
        const w = frame.contentWindow;
        if (!w) throw new Error('The print preview could not be opened.');
        w.addEventListener('afterprint', cleanup, { once: true });
        w.focus();
        w.print();
        setTimeout(cleanup, 60000);
        resolve();
      } catch (err) { frame.remove(); reject(err); }
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
}

export function downloadStatementHtml(html: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const a = document.createElement('a');
  a.href = url; a.download = `${fileName}.html`; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const canPrintStatements = true;
