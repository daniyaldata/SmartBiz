import {
  AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync,
  CryptoDigestAlgorithm, digest, digestStringAsync, getRandomBytesAsync,
} from 'expo-crypto';
import { createBackupFiles } from './backupFile';

const { SHA256 } = CryptoDigestAlgorithm;

// Backup files, using the phone's own encryption
export const backups = createBackupFiles({
  randomBytes: getRandomBytesAsync,
  sha256:      async (bytes) => new Uint8Array(await digest(SHA256, bytes)),
  sha256Hex:   (text) => digestStringAsync(SHA256, text),
  encrypt: async (bytes, key) =>
    (await aesEncryptAsync(bytes, await AESEncryptionKey.import(key))).combined('base64'),
  decrypt: async (base64, key) =>
    aesDecryptAsync(AESSealedData.fromCombined(base64), await AESEncryptionKey.import(key)),
});
