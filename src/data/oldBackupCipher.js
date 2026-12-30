// Opens backups made before format 4. New backups never use this.
//
// They were scrambled by repeating a hash of the password over the text, which
// is not strong encryption.

// Throws, or returns unreadable text, if the key is wrong
export const decryptOldBackup = (hex, key) => {
  const codes = (hex.trim().match(/../g) || []).map(pair => parseInt(pair, 16));
  const text  = codes.map((code, i) => String.fromCharCode(code ^ key.charCodeAt(i % key.length))).join('');
  // The oldest hold the JSON itself. Base64 never contains a brace.
  if (text.startsWith('{')) return text;
  return decodeURIComponent(escape(atob(text)));
};
