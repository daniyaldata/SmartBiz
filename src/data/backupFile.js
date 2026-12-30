// Backup files.
//
// The contents are encrypted with AES-256-GCM, which also detects any change
// to them. The key is made from the password with the iterated and salted
// method from OpenPGP (RFC 9580, section 3.7.1.3) using SHA-256: the password
// has to be hashed along with 62 MB of data. That takes the phone a moment, but
// makes trying many passwords slow. It is used rather than PBKDF2 because the
// phone can do it in fast built-in code.
//
// The encryption itself is passed in, so that this can be tested off the phone.

import { decryptOldBackup } from './oldBackupCipher.js';

const FORMAT = 4;
const SALT_BYTES = 16;
const BYTES_TO_HASH = 65011712; // the most the OpenPGP method allows

export const MIN_PASSWORD_LENGTH = 8;

const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text) => Uint8Array.from(atob(text), c => c.charCodeAt(0));

// reason: 'password' (wrong, or the file is damaged), 'damaged' or 'newer'
const failure = (reason) => Object.assign(new Error(`Could not open the backup: ${reason}`), { reason });

export const createBackupFiles = ({ randomBytes, sha256, sha256Hex, encrypt, decrypt }) => {
  const getKey = async (password, salt) => {
    // The same letters can be typed as different codes on different phones
    const typed = new TextEncoder().encode(password.normalize('NFKC'));
    const data  = new Uint8Array(BYTES_TO_HASH);
    data.set(salt);
    data.set(typed, salt.length);
    for (let filled = salt.length + typed.length; filled < data.length; filled *= 2) {
      data.copyWithin(filled, 0, Math.min(filled, data.length - filled));
    }
    return sha256(data);
  };

  const readOld = async (text, password) => {
    let payload;
    try {
      payload = JSON.parse(decryptOldBackup(text, await sha256Hex(password)));
    } catch {
      throw failure('password');
    }
    if (typeof payload?.data !== 'string' || await sha256Hex(payload.data) !== payload.checksum) {
      throw failure('damaged');
    }
    return JSON.parse(payload.data);
  };

  const readCurrent = async (text, password) => {
    let file;
    let salt;
    try {
      file = JSON.parse(text);
      salt = fromBase64(file.salt || '');
    } catch {
      throw failure('damaged');
    }
    if (file.format > FORMAT) throw failure('newer');
    if (file.format !== FORMAT || salt.length !== SALT_BYTES || typeof file.data !== 'string') {
      throw failure('damaged');
    }
    const key = await getKey(password, salt);
    let bytes;
    try {
      bytes = await decrypt(file.data, key);
    } catch {
      throw failure('password');
    }
    return JSON.parse(new TextDecoder().decode(bytes)).business;
  };

  return {
    // The text of a backup file. Checked by opening it again before it's returned.
    make: async (business, password) => {
      const text = JSON.stringify({ business, exportedAt: new Date().toISOString() });
      const salt = await randomBytes(SALT_BYTES);
      const key  = await getKey(password, salt);
      const data = await encrypt(new TextEncoder().encode(text), key);
      if (new TextDecoder().decode(await decrypt(data, key)) !== text) {
        throw new Error('The backup could not be checked. Please try again.');
      }
      return JSON.stringify({ app: 'SmartBiz', format: FORMAT, salt: toBase64(salt), data });
    },

    // The business in a backup file. Throws an error with a `reason`.
    read: async (text, password) => {
      const trimmed  = text.trim();
      const business = await (trimmed.startsWith('{') ? readCurrent : readOld)(trimmed, password);
      if (!business?.id || !business.meta) throw failure('damaged');
      return business;
    },
  };
};
