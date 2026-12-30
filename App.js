import React, { useState, useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { View, Text, ActivityIndicator, TouchableOpacity } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';

import OnboardingScreen from './src/screens/OnboardingScreen';
import BusinessListScreen from './src/screens/BusinessListScreen';
import CreateBusinessScreen from './src/screens/CreateBusinessScreen';
import AppNavigator from './src/navigation/AppNavigator';
import PinLockScreen from './src/screens/PinLockScreen';
import { getBusinessIndex } from './src/data/BusinessStore';

const Stack = createStackNavigator();

// While opening, or with a way to try again if the data couldn't be opened
function SplashContent({ error, onRetry }) {
  return (
    <View style={{
      flex: 1,
      backgroundColor: '#0077C5',
      justifyContent: 'center',
      alignItems: 'center',
    }}>
      <View style={{
        width: 84,
        height: 84,
        borderRadius: 22,
        backgroundColor: 'rgba(255,255,255,0.2)',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 18,
      }}>
        <Text style={{ fontSize: 34, fontWeight: '700', color: '#fff' }}>
          SB
        </Text>
      </View>
      <Text style={{
        fontSize: 32,
        fontWeight: '700',
        color: '#fff',
        marginBottom: 8,
        letterSpacing: 0.5,
      }}>
        SmartBiz
      </Text>
      <Text style={{
        fontSize: 14,
        color: 'rgba(255,255,255,0.75)',
        marginBottom: 48,
      }}>
        Your pocket accountant
      </Text>
      {error ? (
        <View style={{ paddingHorizontal: 32, alignItems: 'center' }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: '#fff', marginBottom: 8, textAlign: 'center' }}>
            Your data could not be opened
          </Text>
          <Text style={{ fontSize: 14, lineHeight: 20, color: '#fff', marginBottom: 24, textAlign: 'center' }}>
            Nothing was deleted. {error}
          </Text>
          <TouchableOpacity
            onPress={onRetry}
            style={{ backgroundColor: '#fff', borderRadius: 12, paddingVertical: 14, paddingHorizontal: 28 }}
          >
            <Text style={{ fontSize: 16, fontWeight: '700', color: '#0077C5' }}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ActivityIndicator color="rgba(255,255,255,0.5)" size="small" />
      )}
    </View>
  );
}

export default function App() {
  const [appState, setAppState] = useState('loading'); // 'loading' | 'failed' | 'locked' | 'ready'
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [initialRoute, setInitialRoute] = useState('Onboarding');

  useEffect(() => {
    setAppState('loading');
    const timer = setTimeout(async () => {
      try {
        // The first time, this also moves data from the old storage. If it fails, the
        // introduction must not be shown, as if there were no businesses.
        const businesses = await getBusinessIndex();
        setInitialRoute(businesses.length > 0 ? 'BusinessList' : 'Onboarding');
      } catch (e) {
        setError(e.message || 'Please try again.');
        setAppState('failed');
        return;
      }
      try {
        const pinEnabled = await SecureStore.getItemAsync('smartbiz_pin_enabled');

        // If PIN is enabled, show lock screen before the app
        if (pinEnabled === 'true') {
          setAppState('locked');
        } else {
          setAppState('ready');
        }
      } catch (e) {
        setAppState('ready');
      }
    }, attempt ? 0 : 2000);

    return () => clearTimeout(timer);
  }, [attempt]);

  // Splash screen
  if (appState === 'loading' || appState === 'failed') {
    return (
      <SafeAreaProvider>
        <SplashContent
          error={appState === 'failed' ? error : null}
          onRetry={() => setAttempt(attempt + 1)}
        />
      </SafeAreaProvider>
    );
  }

  // PIN lock screen — shown after splash, before the app
  if (appState === 'locked') {
    return (
      <SafeAreaProvider>
        <PinLockScreen
          mode="unlock"
          onUnlock={() => setAppState('ready')}
        />
      </SafeAreaProvider>
    );
  }

  // Normal app
  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Stack.Navigator
          screenOptions={{ headerShown: false }}
          initialRouteName={initialRoute}
        >
          <Stack.Screen name="Onboarding" component={OnboardingScreen} />
          <Stack.Screen name="BusinessList" component={BusinessListScreen} />
          <Stack.Screen name="CreateBusiness" component={CreateBusinessScreen} />
          <Stack.Screen name="Main" component={AppNavigator} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}