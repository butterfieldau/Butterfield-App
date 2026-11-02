// Ephemeral browser files, never persisted with account data.
const files = new Map();
const objectUrls = new Set();
if (typeof window !== 'undefined') window.addEventListener('butterfield-session-cleared', () => {
  files.clear();
  for (const url of objectUrls) URL.revokeObjectURL(url);
  objectUrls.clear();
  document.querySelectorAll('dialog[data-butterfield-document]').forEach(dialog => dialog.remove());
});
function put(uri, value) { files.set(uri, value); }
function get(uri) {
  const file = files.get(uri);
  if (!file) throw new Error('This browser file has expired. Please generate it again.');
  return file;
}
function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  objectUrls.add(url);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => { URL.revokeObjectURL(url); objectUrls.delete(url); }, 30000);
}
function printPreview(html) {
  const dialog = document.createElement('dialog');
  dialog.setAttribute('data-butterfield-document', '');
  dialog.setAttribute('aria-label', 'Print or save PDF');
  dialog.style.cssText = 'width:90vw;height:90vh;padding:16px;border:1px solid #ddd;border-radius:12px';
  const heading = document.createElement('p');
  heading.textContent = 'Print preview — choose “Save as PDF” in your browser’s print dialog to download a PDF.';
  const print = document.createElement('button');
  print.textContent = 'Print / Save as PDF';
  const close = document.createElement('button');
  close.textContent = 'Close preview';
  close.style.marginLeft = '12px';
  const frame = document.createElement('iframe');
  frame.title = 'Printable document';
  frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
  frame.style.cssText = 'width:100%;height:calc(100% - 90px);border:0;display:block;margin-top:12px';
  frame.srcdoc = html;
  print.onclick = () => { frame.contentWindow.focus(); frame.contentWindow.print(); };
  close.onclick = () => dialog.close();
  dialog.addEventListener('close', () => dialog.remove());
  dialog.append(heading, print, close, frame);
  document.body.appendChild(dialog);
  dialog.showModal();
}
module.exports = { put, get, download, printPreview };
