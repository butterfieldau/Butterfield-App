const files = require('./browser-files');
exports.isAvailableAsync = async () => true;
exports.shareAsync = async (uri, options = {}) => {
  const file = files.get(uri);
  if (file.html !== undefined) return files.printPreview(file.html);
  files.download(file.blob.slice(0, file.blob.size, options.mimeType), file.filename || 'butterfield-download');
};
