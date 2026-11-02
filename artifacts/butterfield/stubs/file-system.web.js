const files = require('./browser-files');
exports.cacheDirectory = 'browser-cache/';
exports.documentDirectory = 'browser-cache/';
exports.EncodingType = { Base64: 'base64', UTF8: 'utf8' };
exports.Paths = { cache: 'browser-cache/', document: 'browser-cache/' };
exports.writeAsStringAsync = async (uri, content, options = {}) => {
  const bytes = options.encoding === 'base64'
    ? Uint8Array.from(atob(content), c => c.charCodeAt(0))
    : content;
  files.put(uri, { blob: new Blob([bytes]), filename: uri.split('/').pop() });
};
exports.File = class File {
  constructor(...parts) { this.uri = parts.join('/'); }
  create() { files.put(this.uri, { blob: new Blob([]), filename: this.uri.split('/').pop() }); }
  write(content) { files.put(this.uri, { blob: new Blob([content]), filename: this.uri.split('/').pop() }); }
};
