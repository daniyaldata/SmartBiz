import React, { useState, useEffect } from 'react';
import { Text, StyleSheet, Alert, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader, screen } from '../../components/ScreenParts';
import { Choices, Field, FormCard, FormScroll } from '../../components/FormParts';
import { loadBusiness, saveBusiness } from '../../data/BusinessStore';
import { orAlert } from '../../components/orAlert';
import LogoField from '../../components/LogoField';
import { CheckRow } from '../../components/PricingFields';
import { CURRENCIES } from '../../data/currencies';
import { getTaxSettings, parseRates } from '../../data/pricing';
import { colors } from '../../theme/colors';
import { appPin } from '../../data/appPin';
import { expo } from '../../../app.json';
import PinLockScreen from '../PinLockScreen';

const { version } = expo;

export default function SettingsScreen({ route, navigation }) {
  const businessId = route?.params?.businessId;
  const [biz, setBiz] = useState(null);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState('PKR');
  const [logo, setLogo] = useState(null);
  const [tax, setTax] = useState(getTaxSettings());
  const [ratesText, setRatesText] = useState('');
  const [pinEnabled, setPinEnabled] = useState(appPin.isOn());
  const [pinScreen, setPinScreen] = useState(null); // 'setup', or 'unlock' to turn it off

  useEffect(() => {
    loadBusiness(businessId).then(b => {
      setBiz(b);
      setName(b?.meta?.name || '');
      setCurrency(b?.meta?.currency || 'PKR');
      setLogo(b?.meta?.logo || null);
      setTax(getTaxSettings(b));
      setRatesText(getTaxSettings(b).rates.join(', '));
    });
  }, [businessId]);

  const closePinScreen = () => setPinScreen(null);

  const handlePinSetupComplete = () => {
    closePinScreen();
    setPinEnabled(true);
  };

  const handlePinRemove = orAlert(async () => {
    closePinScreen();
    await appPin.remove();
    setPinEnabled(false);
  });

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
        meta: { ...biz.meta, name, currency, logo },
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
          <LogoField value={logo} onChange={setLogo} />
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
            label="Lock the app with a 4-digit PIN"
            checked={pinEnabled}
            onPress={() => setPinScreen(pinEnabled ? 'unlock' : 'setup')}
          />
          <Text style={styles.note}>
            {pinEnabled
              ? 'Asked for when you open the app, and after a minute away from it. If you forget it, use your phone\'s own lock.'
              : 'Keeps your records private if someone else uses your phone.'}
          </Text>
        </FormCard>

        <Text style={[styles.note, { textAlign: 'center' }]}>SmartBiz · v{version}</Text>
      </FormScroll>

      {pinScreen ? (
        <Modal visible animationType="slide" onRequestClose={closePinScreen}>
          <PinLockScreen
            mode={pinScreen}
            title="Turn off the PIN"
            onSetupComplete={handlePinSetupComplete}
            onUnlock={handlePinRemove}
            onCancel={closePinScreen}
          />
        </Modal>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  note: { fontSize: 13, lineHeight: 19, color: colors.textSecondary },
});
