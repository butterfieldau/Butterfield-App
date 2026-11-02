const files = require('./browser-files');
exports.printToFileAsync = async ({ html }) => {
  if (!html) throw new Error('The printable document is empty.');
  const uri = 'browser-print/' + Date.now() + '-' + Math.random();
  files.put(uri, { html });
  return { uri, numberOfPages: 0 };
};
exports.printAsync = async ({ html, uri }) => {
  if (html) return files.printPreview(html);
  return files.printPreview(files.get(uri).html);
};
