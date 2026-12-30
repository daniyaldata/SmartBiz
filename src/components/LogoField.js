import React from 'react';
import { View, Text, Image, StyleSheet, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { CardLinks } from './ScreenParts';
import { reportError } from '../data/crashReports';
import { colors } from '../theme/colors';

// Kept small because it is stored with the business and in every backup
const MAX_SIZE = 300;

// A small copy of a chosen picture as text, or null if none was chosen
const pickLogo = async () => {
  const { canceled, assets } = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
  if (canceled) return null;
  const { uri, mimeType } = assets[0];
  const image = await ImageManipulator
    .manipulate(uri, { maxWidth: MAX_SIZE, maxHeight: MAX_SIZE })
    .renderAsync();
  // Photos are much smaller as JPEG, but only PNG keeps a see-through background
  const format = /jpe?g|hei[cf]/i.test(mimeType || '') ? SaveFormat.JPEG : SaveFormat.PNG;
  const { base64 } = await image.saveAsync({ format, compress: 0.85, base64: true });
  return `data:image/${format};base64,${base64}`;
};

export default function LogoField({ value, onChange }) {
  const handleChoose = async () => {
    try {
      const logo = await pickLogo();
      if (logo) onChange(logo);
    } catch (e) {
      reportError(e, 'Could not open a logo');
      Alert.alert('Could not use this picture', 'Try another one, such as a PNG or JPEG.');
    }
  };

  return (
    <View>
      <Text style={styles.label}>Logo</Text>
      {value ? (
        <Image source={{ uri: value }} style={styles.logo} resizeMode="contain" accessibilityLabel="Your logo" />
      ) : null}
      <Text style={styles.hint}>Printed on your invoices, receipts and statements.</Text>
      <CardLinks links={[
        { label: value ? 'Change logo' : 'Choose logo', icon: 'image-outline', onPress: handleChoose },
        ...(value ? [{
          label: 'Remove', icon: 'trash-outline', danger: true, onPress: () => onChange(null),
        }] : []),
      ]} />
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '600', color: colors.textSecondary, marginBottom: 6 },
  logo: { width: 140, height: 80, marginBottom: 6 },
  hint: { fontSize: 13, lineHeight: 19, color: colors.textSecondary },
});
