import React, { useState } from 'react';
import {
  View, Text, StyleSheet, Modal, KeyboardAvoidingView, Platform,
} from 'react-native';
import { CheckRow } from './PricingFields';
import { DeleteButton } from './ScreenParts';
import { Field, PrimaryButton } from './FormParts';
import { colors } from '../theme/colors';

// Asks for a backup password. With confirm, it has to be typed twice.
// Only mount it while it's open.
//
// There is no animation, because iOS can't open the share sheet while a
// closing animation is still running.
export default function PasswordSheet({ title, text, buttonLabel, icon, confirm, onSubmit, onCancel }) {
  const [password, setPassword] = useState('');
  const [again, setAgain]       = useState('');
  const [visible, setVisible]   = useState(false);
  return (
    <Modal visible transparent onRequestClose={onCancel}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.sheet}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.text}>{text}</Text>
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!visible}
            autoCapitalize="none"
            autoFocus
          />
          {confirm ? (
            <Field
              label="Password again"
              value={again}
              onChangeText={setAgain}
              secureTextEntry={!visible}
              autoCapitalize="none"
            />
          ) : null}
          <CheckRow label="Show password" checked={visible} onPress={() => setVisible(!visible)} />
          <PrimaryButton label={buttonLabel} icon={icon} onPress={() => onSubmit(password, again)} />
          <DeleteButton label="Cancel" icon="close" onPress={onCancel} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: '#fff', padding: 20, paddingBottom: 28, gap: 12,
    borderTopLeftRadius: 20, borderTopRightRadius: 20,
  },
  title: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
  text: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
});
