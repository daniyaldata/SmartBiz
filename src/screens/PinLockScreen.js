import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  Vibration,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as LocalAuthentication from 'expo-local-authentication';
import { Ionicons } from '@expo/vector-icons';
import { appPin } from '../data/appPin';
import { reportError } from '../data/crashReports';
import { PIN_LENGTH } from '../data/pinLock';
import { colors } from '../theme/colors';

const KEYS = ['1','2','3','4','5','6','7','8','9','','0','⌫'];

const formatWait = (ms) => {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

// mode 'unlock' asks for the PIN, 'setup' chooses a new one. With onCancel, it
// can be closed without either.
export default function PinLockScreen({ mode = 'unlock', title, onUnlock, onSetupComplete, onCancel }) {
  const [pin, setPin] = useState('');
  const [firstPin, setFirstPin] = useState(null); // when setting up, to compare with
  const [error, setError] = useState('');
  const [waitUntil, setWaitUntil] = useState(0); // after too many wrong tries
  const [now, setNow] = useState(Date.now());
  const [phoneLock, setPhoneLock] = useState(LocalAuthentication.SecurityLevel.NONE);
  const typed = useRef(''); // the same as pin, but never behind when typing fast
  const busy  = useRef(false);

  const unlocking = mode === 'unlock';
  const wait = Math.max(0, waitUntil - now);

  const showPin = (value) => {
    typed.current = value;
    setPin(value);
  };

  const startWait = (ms) => {
    setNow(Date.now());
    setWaitUntil(Date.now() + ms);
  };

  // Face ID, fingerprint or the phone's passcode. Also the way in if the PIN
  // is forgotten.
  const openWithPhone = async () => {
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock SmartBiz',
        fallbackLabel: 'Use phone passcode',
        cancelLabel: 'Cancel',
      });
      if (!result.success) return;
      await appPin.forgive();
      onUnlock?.();
    } catch (e) {
      reportError(e, 'Phone unlock failed');
    }
  };

  useEffect(() => {
    if (!unlocking) return;
    appPin.getWait().then(startWait).catch(() => {});
    LocalAuthentication.getEnrolledLevelAsync().then(level => {
      setPhoneLock(level);
      if (level > LocalAuthentication.SecurityLevel.SECRET) openWithPhone();
    }).catch(() => {});
    // Only when the screen opens
  }, []);

  useEffect(() => {
    if (!wait) return undefined;
    const timer = setTimeout(() => setNow(Date.now()), 500);
    return () => clearTimeout(timer);
  }, [wait, now]);

  const refuse = (message) => {
    Vibration.vibrate(400);
    setError(message);
    showPin('');
  };

  const submit = async (entered) => {
    if (unlocking) {
      const result = await appPin.check(entered);
      if (result.ok) {
        onUnlock?.();
        return;
      }
      startWait(result.wait);
      const left = result.triesLeft;
      refuse(left ? `Wrong PIN. ${left} ${left === 1 ? 'try' : 'tries'} left.` : '');
    } else if (firstPin === null) {
      setFirstPin(entered);
      showPin('');
    } else if (entered === firstPin) {
      await appPin.set(entered);
      onSetupComplete?.();
    } else {
      setFirstPin(null);
      refuse('The PINs did not match. Start again.');
    }
  };

  const handleKey = async (key) => {
    if (busy.current || wait) return;
    setError('');
    if (key === '⌫') {
      showPin(typed.current.slice(0, -1));
      return;
    }
    showPin(typed.current + key);
    if (typed.current.length < PIN_LENGTH) return;

    busy.current = true;
    try {
      await submit(typed.current);
    } catch (e) {
      reportError(e, 'PIN storage failed');
      refuse('Something went wrong. Please try again.');
    } finally {
      busy.current = false;
    }
  };

  const getTitle = () => {
    if (unlocking) return title || 'Enter PIN';
    return firstPin === null ? 'Set a 4-digit PIN' : 'Confirm your PIN';
  };

  const getSubtitle = () => {
    if (wait) return `Too many wrong tries. Try again in ${formatWait(wait)}`;
    if (unlocking) return onCancel ? 'Enter your current PIN' : 'SmartBiz is locked';
    return firstPin === null ? 'Choose a PIN to secure SmartBiz' : 'Enter the same PIN again';
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.inner}>

        {/* Icon */}
        <View style={styles.iconWrap}>
          <Ionicons
            name={unlocking ? 'lock-closed' : 'shield-checkmark'}
            size={44}
            color={colors.primary}
          />
        </View>

        {/* Title */}
        <Text style={styles.title}>{getTitle()}</Text>
        <Text style={styles.subtitle}>{getSubtitle()}</Text>

        {/* PIN dots */}
        <View style={styles.dotsRow}>
          {[0, 1, 2, 3].map(i => (
            <View
              key={i}
              style={[
                styles.dot,
                i < pin.length && styles.dotFilled,
                error && styles.dotError,
              ]}
            />
          ))}
        </View>

        {/* Error message */}
        <Text style={styles.errorText}>{error}</Text>

        {/* Keypad */}
        <View style={[styles.keypad, wait > 0 && { opacity: 0.3 }]}>
          {KEYS.map((key, idx) => (
            <TouchableOpacity
              key={idx}
              style={[
                styles.key,
                key === '' && styles.keyEmpty,
              ]}
              onPress={() => handleKey(key)}
              disabled={key === '' || wait > 0}
              accessibilityLabel={key === '⌫' ? 'Delete' : key}
              activeOpacity={0.7}
            >
              <Text style={[
                styles.keyText,
                key === '⌫' && styles.keyBackspace,
              ]}>
                {key}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {unlocking && phoneLock > LocalAuthentication.SecurityLevel.NONE ? (
          <TouchableOpacity style={styles.linkBtn} onPress={openWithPhone}>
            <Ionicons name="finger-print-outline" size={24} color={colors.primary} />
            <Text style={styles.linkText}>
              {phoneLock > LocalAuthentication.SecurityLevel.SECRET
                ? 'Use Face ID, fingerprint or phone passcode' : 'Use your phone passcode'}
            </Text>
          </TouchableOpacity>
        ) : null}
        {onCancel ? (
          <TouchableOpacity style={styles.linkBtn} onPress={onCancel}>
            <Text style={styles.linkText}>Cancel</Text>
          </TouchableOpacity>
        ) : null}

      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  inner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    gap: 0,
  },
  iconWrap: {
    width: 88,
    height: 88,
    borderRadius: 24,
    backgroundColor: colors.primaryLight || '#E8F4FD',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 36,
    textAlign: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 20,
    marginBottom: 12,
  },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: 'transparent',
  },
  dotFilled: {
    backgroundColor: colors.primary,
  },
  dotError: {
    borderColor: '#EF4444',
    backgroundColor: '#EF4444',
  },
  errorText: {
    fontSize: 13,
    color: '#EF4444',
    height: 20,
    marginBottom: 24,
    textAlign: 'center',
  },
  keypad: {
    width: 280,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    justifyContent: 'center',
  },
  key: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  keyEmpty: {
    backgroundColor: 'transparent',
  },
  keyText: {
    fontSize: 26,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  keyBackspace: {
    fontSize: 22,
    color: colors.textSecondary,
  },
  linkBtn: {
    marginTop: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  linkText: {
    fontSize: 15,
    color: colors.primary,
    fontWeight: '500',
  },
});