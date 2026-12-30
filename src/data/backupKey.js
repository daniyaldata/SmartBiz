import { digestStringAsync, CryptoDigestAlgorithm } from 'expo-crypto';

export const sha256 = (text) => digestStringAsync(CryptoDigestAlgorithm.SHA256, text);

// The password itself is never stored: its SHA-256 hash is the key
export const getKey = sha256;
