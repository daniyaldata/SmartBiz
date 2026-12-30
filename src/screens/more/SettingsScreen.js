import React, { useState, useEffect } from 'react';
import { Text, StyleSheet, Alert, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader, screen } from '../../components/ScreenParts';
import { Choices, Field, FormCard, FormScroll } from '../../components/FormParts';
import { loadBusiness, saveBusiness } from '../../data/BusinessStore';
import { CheckRow } from '../../components/PricingFields';
import { CURRENCIES } from '../../data/currencies';
import { getTaxSettings, parseRates } from '../../data/pricing';
import { colors } from '../../theme/colors';
import * as SecureStore from 'expo-secure-store';
import PinLockScreen from '../PinLockScreen';

export default function SettingsScreen({ route, navigation }) {
  const businessId = route?.params?.businessId;
  const [biz, setBiz] = useState(null);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState('PKR');
  const [tax, setTax] = useState(getTaxSettings());
  const [ratesText, setRatesText] = useState('');
  const [pinEnabled, setPinEnabled] = useState(false);
  const [showPinSetup, setShowPinSetup] = useState(false);

  useEffect(() => {
    loadBusiness(businessId).then(b => {
      setBiz(b);
      setName(b?.meta?.name || '');
      setCurrency(b?.meta?.currency || 'PKR');
      setTax(getTaxSettings(b));
      setRatesText(getTaxSettings(b).rates.join(', '));
    });
  }, [businessId]);

  useEffect(() => {
    SecureStore.getItemAsync('smartbiz_pin_enabled').then(val => {
      setPinEnabled(val === 'true');
    });
  }, []);

  const handleTogglePin = async () => {
    if (pinEnabled) {
      Alert.alert(
        'Disable PIN Lock',
        'Are you sure you want to remove the PIN?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Remove PIN',
            style: 'destructive',
            onPress: async () => {
              await SecureStore.deleteItemAsync('smartbiz_pin');
              await SecureStore.deleteItemAsync('smartbiz_pin_enabled');
              setPinEnabled(false);
            },
          },
        ]
      );
    } else {
      setShowPinSetup(true);
    }
  };

  const handlePinSetupComplete = () => {
    setShowPinSetup(false);
    setPinEnabled(true);
    Alert.alert('PIN enabled', 'SmartBiz is now protected with a PIN.');
  };

  const handleSave = async () => {
    const rates = parseRates(ratesText);
    if (!rates || (tax.enabled && !rates.length)) {
      Alert.alert('Check the tax rates', 'Enter percentages like 18, or 18, 5 for more than one.');
      return;
    }
    setLoading(true);
    try {
      const updated = {
        ...biz,
        meta: { ...biz.meta, name, currency },
        settings: { ...biz.settings, tax: { ...tax, name: tax.name.trim() || 'GST', rates } },
      };
      await saveBusiness(updated);
      Alert.alert('Saved', 'Business details updated.');
      navigation.goBack();
    } catch (e) {
      Alert.alert('Error', 'Could not save settings.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader
        title="Settings"
        onBack={() => navigation.goBack()}
        action={{ label: 'Save', onPress: handleSave, loading, primary: true }}
      />
      <FormScroll>
        <FormCard title="Business">
          <Field label="Business name" value={name} onChangeText={setName} placeholder="Your business name" />
          <Choices label="Currency" options={CURRENCIES} selected={currency} onSelect={setCurrency} />
        </FormCard>

        <FormCard title="Sales tax">
          <CheckRow
            label="I charge sales tax"
            checked={tax.enabled}
            onPress={() => setTax({ ...tax, enabled: !tax.enabled })}
          />
          {tax.enabled ? (
            <>
              <Field
                label="Tax name"
                value={tax.name}
                onChangeText={v => setTax({ ...tax, name: v })}
                placeholder="GST, VAT, Sales Tax..."
              />
              <Field
                label="Rates (%)"
                value={ratesText}
                onChangeText={setRatesText}
                placeholder="e.g. 18, 5"
                hint="The first rate is used by default. Ask your accountant which rates apply to you."
              />
              <Field
                label="Tax registration number"
                value={tax.number}
                onChangeText={v => setTax({ ...tax, number: v })}
                placeholder="Optional, printed on your invoices"
              />
              <CheckRow
                label="My prices already include tax"
                checked={tax.pricesIncludeTax}
                onPress={() => setTax({ ...tax, pricesIncludeTax: !tax.pricesIncludeTax })}
              />
              <CheckRow
                label="I can claim back tax I pay to suppliers"
                checked={tax.claimInputTax}
                onPress={() => setTax({ ...tax, claimInputTax: !tax.claimInputTax })}
              />
              <Text style={styles.note}>Changes apply to new invoices only.</Text>
            </>
          ) : null}
        </FormCard>

        <FormCard title="Security">
          <CheckRow
            label={pinEnabled ? 'PIN lock is on. Tap to remove it.' : 'Lock the app with a 4-digit PIN'}
            checked={pinEnabled}
            onPress={handleTogglePin}
          />
        </FormCard>

        <Text style={[styles.note, { textAlign: 'center' }]}>SmartBiz · v1.0</Text>
      </FormScroll>

      {showPinSetup ? (
        <Modal visible animationType="slide" onRequestClose={() => setShowPinSetup(false)}>
          <PinLockScreen mode="setup" onSetupComplete={handlePinSetupComplete} />
        </Modal>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  note: { fontSize: 13, lineHeight: 19, color: colors.textSecondary },
});
