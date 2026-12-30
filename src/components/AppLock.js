import React, { useEffect, useRef, useState } from 'react';
import { AppState, Keyboard, Modal, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { FullWindowOverlay } from 'react-native-screens';
import { Ionicons } from '@expo/vector-icons';
import PinLockScreen from '../screens/PinLockScreen';
import { appPin } from '../data/appPin';
import { colors } from '../theme/colors';

const LOCK_AFTER = 60 * 1000; // away from the app, in milliseconds

// Covers everything, including open sheets
const Cover = ({ children }) => {
  const content = <SafeAreaProvider style={styles.cover}>{children}</SafeAreaProvider>;
  return Platform.OS === 'ios'
    ? <FullWindowOverlay unstable_accessibilityContainerViewIsModal>{content}</FullWindowOverlay>
    : <Modal visible statusBarTranslucent navigationBarTranslucent onRequestClose={() => {}}>{content}</Modal>;
};

// Asks for the PIN when the app starts and after a minute away. What was open
// stays as it was underneath, so nothing half-typed is lost.
export default function AppLock({ children }) {
  const [started, setStarted] = useState(!appPin.isOn());
  const [locked, setLocked]   = useState(appPin.isOn());
  const [away, setAway]       = useState(false); // hides the app in the app switcher
  const leftAt = useRef(null);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        if (state === 'background' && leftAt.current === null) leftAt.current = Date.now();
        setAway(appPin.isOn());
        return;
      }
      const time = leftAt.current === null ? 0 : Date.now() - leftAt.current;
      leftAt.current = null;
      setAway(false);
      // Less than 0 means the clock was turned back
      if (appPin.isOn() && (time >= LOCK_AFTER || time < 0)) {
        Keyboard.dismiss();
        setLocked(true);
      }
    });
    return () => subscription.remove();
  }, []);

  const unlock = () => {
    leftAt.current = null;
    setStarted(true);
    setLocked(false);
  };

  if (!started) return <PinLockScreen onUnlock={unlock} />;
  return (
    <>
      {children}
      {locked ? <Cover><PinLockScreen onUnlock={unlock} /></Cover> : null}
      {away && !locked ? (
        <Cover>
          <View style={styles.hidden}>
            <Ionicons name="lock-closed" size={44} color={colors.primary} />
          </View>
        </Cover>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  cover: { flex: 1, backgroundColor: '#fff' },
  hidden: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
