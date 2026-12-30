// Scrambles backup files with a key made from the user's password.
//
// This is a repeating XOR cipher: it keeps a backup from being read casually,
// but it is not strong encryption.

const xor = (codes, key) => codes.map((code, i) => code ^ key.charCodeAt(i % key.length));

// The text is converted to base64 first so that Urdu, ₨ and other non-English
// characters survive
export const encrypt = (text, key) => {
  const base64 = btoa(unescape(encodeURIComponent(text)));
  return xor(Array.from(base64, c => c.charCodeAt(0)), key)
    .map(code => code.toString(16).padStart(2, '0'))
    .join('');
};

// Throws, or returns unreadable text, if the key is wrong
export const decrypt = (hex, key) => {
  const codes = (hex.trim().match(/../g) || []).map(pair => parseInt(pair, 16));
  const text  = xor(codes, key).map(code => String.fromCharCode(code)).join('');
  // Older backups hold the JSON itself. Base64 never contains a brace.
  if (text.startsWith('{')) return text;
  return decodeURIComponent(escape(atob(text)));
};
