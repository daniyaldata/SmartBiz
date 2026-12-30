import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Note, ScreenHeader, screen } from '../../components/ScreenParts';
import { FormCard, FormScroll } from '../../components/FormParts';
import { POLICY_DATE, PRIVACY_POLICY } from '../../data/privacyPolicy';

export default function PrivacyScreen({ navigation }) {
  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader title="Privacy policy" onBack={() => navigation.goBack()} />
      <FormScroll>
        {PRIVACY_POLICY.map(({ title, text }) => <FormCard key={title} title={title} hint={text} />)}
        <Note>Last updated {POLICY_DATE}</Note>
      </FormScroll>
    </SafeAreaView>
  );
}
