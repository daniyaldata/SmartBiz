import React, { useState } from 'react';
import { Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Note, ScreenHeader, screen } from '../components/ScreenParts';
import { Choices, Field, FormCard, FormScroll, PrimaryButton } from '../components/FormParts';
import { createEmptyBusiness, saveBusiness } from '../data/BusinessStore';
import { CURRENCIES } from '../data/currencies';

export default function CreateBusinessScreen({ navigation }) {
  const [name, setName]         = useState('');
  const [currency, setCurrency] = useState('PKR');
  const [saving, setSaving]     = useState(false);

  const handleCreate = async () => {
    if (!name.trim()) {
      Alert.alert('Name required', 'What is your business called?');
      return;
    }
    setSaving(true);
    try {
      const business = createEmptyBusiness(name.trim(), currency);
      await saveBusiness(business);
      navigation.reset({
        index: 0,
        routes: [{ name: 'Main', params: { businessId: business.id } }],
      });
    } catch (e) {
      setSaving(false);
      Alert.alert('Error', 'Could not create the business. Please try again.');
    }
  };

  // After the introduction there is no page to go back to
  const back = () => (navigation.canGoBack() ? navigation.goBack() : navigation.replace('BusinessList'));

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader title="New business" onBack={back} />
      <FormScroll>
        <FormCard>
          <Field label="Business name" value={name} onChangeText={setName} placeholder="e.g. Ahmed Trading Co." />
          <Choices label="Currency" options={CURRENCIES} selected={currency} onSelect={setCurrency} />
        </FormCard>
        <PrimaryButton label="Create business" onPress={handleCreate} disabled={saving} />
        <Note>
          You can change these later in Settings. Your data stays on this phone, so make backups under More.
        </Note>
      </FormScroll>
    </SafeAreaView>
  );
}
