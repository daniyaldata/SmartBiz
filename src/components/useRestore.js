import React, { useState } from 'react';
import { Alert } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import PasswordSheet from './PasswordSheet';
import { getBusinessIndex, saveBusiness } from '../data/BusinessStore';
import { backups } from '../data/backups';

const PROBLEMS = {
  password: ['Could not open this backup', 'The password is wrong, or the file is damaged. Check your password and try again.'],
  damaged:  ['Damaged backup', 'This file was changed or damaged, so it can\'t be restored.'],
  newer:    ['Update SmartBiz', 'This backup was made by a newer version of the app.'],
};

const readBackup = async (file, password) => {
  const text = await FileSystem.readAsStringAsync(file.uri, { encoding: FileSystem.EncodingType.UTF8 });
  try {
    return await backups.read(text, password);
  } catch (e) {
    if (!PROBLEMS[e.reason]) throw e;
    Alert.alert(...PROBLEMS[e.reason]);
    return null;
  }
};

// Restores a business from a backup file. Render the returned sheet, and call
// start() from a button. A business already on this phone is never replaced
// without asking.
export default function useRestore(onRestored) {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    try {
      // These types make iOS show every file, not just known ones
      const result = await DocumentPicker.getDocumentAsync({
        type: ['public.data', 'public.content', 'public.item', '*/*'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      const picked = result.assets?.[0];
      if (result.canceled || !picked) return;
      if (!picked.name?.endsWith('.smartbiz')) {
        Alert.alert('Wrong file', 'Choose a backup file ending in .smartbiz.');
        return;
      }
      setFile(picked);
    } catch (e) {
      Alert.alert('Error', 'Could not open your files: ' + e.message);
    }
  };

  const save = async (business) => {
    try {
      await saveBusiness(business);
      Alert.alert('Restored ✓', `"${business.meta.name}" is ready to use.`);
      onRestored?.();
    } catch (e) {
      Alert.alert('Restore failed', e.message);
    }
  };

  const submit = async (password) => {
    if (!password) {
      Alert.alert('Password required', 'Enter the password you chose for this backup.');
      return;
    }
    setFile(null);
    setBusy(true);
    try {
      const business = await readBackup(file, password);
      if (!business) return;
      const { name } = business.meta;
      if (!(await getBusinessIndex()).some(b => b.id === business.id)) {
        await save(business);
        return;
      }
      Alert.alert('Business already exists', `"${name}" is already on this phone. What would you like to do?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Overwrite', style: 'destructive', onPress: () => save(business) },
        {
          text: 'Add as new',
          onPress: () => save({
            ...business,
            id: `${business.id}_${Date.now()}`,
            meta: { ...business.meta, name: `${name} (restored)` },
          }),
        },
      ]);
    } catch (e) {
      Alert.alert('Restore failed', e.message);
    } finally {
      setBusy(false);
    }
  };

  const sheet = file ? (
    <PasswordSheet
      title="Enter the backup password"
      text={`The password you chose when you made ${file.name}.`}
      buttonLabel="Restore"
      icon="cloud-download-outline"
      onSubmit={submit}
      onCancel={() => setFile(null)}
    />
  ) : null;

  return { start, busy, sheet };
}
