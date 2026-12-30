import * as SecureStore from 'expo-secure-store';
import { createPinLock } from './pinLock';

export const appPin = createPinLock(SecureStore);
