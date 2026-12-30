import React, { useState, useCallback } from 'react';
import { View, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { ScreenHeader, screen } from '../../components/ScreenParts';
import { FormCard, FormScroll, PrimaryButton } from '../../components/FormParts';
import PasswordSheet from '../../components/PasswordSheet';
import useRestore from '../../components/useRestore';
import { loadBusiness } from '../../data/BusinessStore';
import { backups } from '../../data/backups';
import { reportError } from '../../data/crashReports';
import { MIN_PASSWORD_LENGTH } from '../../data/backupFile';
import { todayString } from '../../data/dates';
import { colors } from '../../theme/colors';

export default function BackupRestoreScreen({ route, navigation }) {
  const businessId = route?.params?.businessId;
  const [biz, setBiz]       = useState(null);
  const [asking, setAsking] = useState(false); // for a password
  const [saving, setSaving] = useState(false);
  const [ready, setReady]   = useState(null); // the backup file that was made
  const restore = useRestore(() => navigation.goBack());

  useFocusEffect(
    useCallback(() => {
      if (businessId) loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  const handleBackup = async (password, again) => {
    if (password.length < MIN_PASSWORD_LENGTH) {
      Alert.alert('Password too short', `Use at least ${MIN_PASSWORD_LENGTH} characters. A few words together are easy to remember.`);
      return;
    }
    if (password !== again) {
      Alert.alert('Passwords don\'t match', 'Type the same password twice.');
      return;
    }
    setAsking(false);
    setReady(null);
    setSaving(true);
    try {
      const name = `${(biz.meta?.name || 'backup').replace(/[\s\\/:*?"<>|]+/g, '_')}_${todayString()}.smartbiz`;
      const uri  = FileSystem.cacheDirectory + encodeURIComponent(name);
      await FileSystem.writeAsStringAsync(uri, await backups.make(biz, password), { encoding: 'utf8' });
      setReady({ name, uri });
    } catch (e) {
      reportError(e, 'Backup failed');
      Alert.alert('Backup failed', e.message);
    } finally {
      setSaving(false);
    }
  };

  // Has its own button because iOS can't open the share sheet while the password
  // sheet is still closing: it never appears, and shareAsync() never finishes
  const handleShare = async () => {
    try {
      await Sharing.shareAsync(ready.uri, {
        mimeType: 'application/octet-stream', dialogTitle: `Save ${ready.name}`, UTI: 'public.data',
      });
    } catch (e) {
      Alert.alert('Could not share the backup', e.message);
    }
  };

  const busy = saving || restore.busy || !biz;

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader title="Backup and restore" onBack={() => navigation.goBack()} />
      <FormScroll>
        <FormCard
          title="Make a backup"
          hint="Your data is only on this phone. Save a copy to Google Drive, iCloud or WhatsApp, so you can get it back if the phone is lost."
        >
          <PrimaryButton
            label="Make a backup"
            icon="cloud-upload-outline"
            onPress={() => setAsking(true)}
            disabled={busy}
          />
        </FormCard>
        {ready ? (
          <FormCard
            title="Your backup is ready"
            hint={`One more step: save ${ready.name} somewhere other than this phone.`}
          >
            <PrimaryButton label="Save or share it" icon="share-outline" onPress={handleShare} />
          </FormCard>
        ) : null}
        <FormCard
          title="Restore a backup"
          hint="Choose a .smartbiz file and enter its password. If the business is already here, you'll be asked before anything is replaced."
        >
          <PrimaryButton
            label="Restore from a file"
            icon="cloud-download-outline"
            onPress={restore.start}
            disabled={busy}
          />
        </FormCard>
        <FormCard
          title="Keep your password safe"
          hint="Backups are encrypted, and nobody can open one without its password, including us. Backups made before this version were weaker, so make a new one and delete the old files."
        />
        {busy ? <View><ActivityIndicator color={colors.primary} /></View> : null}
      </FormScroll>
      {asking ? (
        <PasswordSheet
          confirm
          title="Choose a backup password"
          text={`At least ${MIN_PASSWORD_LENGTH} characters. You'll need it to restore this backup.`}
          buttonLabel="Make backup"
          icon="cloud-upload-outline"
          onSubmit={handleBackup}
          onCancel={() => setAsking(false)}
        />
      ) : null}
      {restore.sheet}
    </SafeAreaView>
  );
}
