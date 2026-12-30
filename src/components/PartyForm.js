import React, { useState, useEffect } from 'react';
import { Alert, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DeleteButton, ScreenHeader, screen } from './ScreenParts';
import { Field, FormCard, FormScroll } from './FormParts';
import { loadBusiness, saveBusiness, generateId } from '../data/BusinessStore';
import { isInUse } from '../data/accounting';
import { PARTY_TYPES } from '../data/partyTypes';
import { orAlert } from './orAlert';

const EMPTY = { displayName: '', fullName: '', phone: '', email: '', address: '', openingBalance: '' };

export default function PartyForm({ type, route, navigation }) {
  const kind = PARTY_TYPES[type];
  const { businessId, [kind.idParam]: partyId } = route?.params || {};
  const [biz, setBiz]       = useState(null);
  const [values, setValues] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadBusiness(businessId).then(b => {
      setBiz(b);
      const party = b?.[kind.list]?.find(p => p.id === partyId);
      if (party) {
        setValues(Object.fromEntries(
          Object.keys(EMPTY).map(key => [key, party[key] ? String(party[key]) : ''])
        ));
      }
    });
  }, [businessId, partyId, kind]);

  if (!biz) return <View style={screen.container} />;

  const existing = biz[kind.list]?.find(p => p.id === partyId);
  const bind = (key) => ({
    value: values[key],
    onChangeText: (text) => setValues(prev => ({ ...prev, [key]: text })),
  });

  const handleSave = async () => {
    if (!values.displayName.trim()) {
      Alert.alert('Name required', `What is this ${kind.noun} called?`);
      return;
    }
    setSaving(true);
    try {
      const party = {
        id: partyId || generateId(),
        displayName: values.displayName.trim(),
        fullName: values.fullName.trim(),
        phone: values.phone.trim(),
        email: values.email.trim(),
        address: values.address.trim(),
        openingBalance: parseFloat(values.openingBalance) || 0,
        createdAt: existing?.createdAt || new Date().toISOString(),
      };
      await saveBusiness({
        ...biz,
        [kind.list]: existing
          ? biz[kind.list].map(p => (p.id === partyId ? party : p))
          : [...(biz[kind.list] || []), party],
      });
      navigation.goBack();
    } catch (e) {
      Alert.alert('Error', `Could not save the ${kind.noun}.`);
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (isInUse(biz, partyId)) {
      Alert.alert('Cannot delete', `This ${kind.noun} has invoices or payments. Deleting them would make your reports wrong.`);
      return;
    }
    Alert.alert(`Delete ${kind.noun}`, 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: orAlert(async () => {
          await saveBusiness({ ...biz, [kind.list]: biz[kind.list].filter(p => p.id !== partyId) });
          navigation.pop(2); // the page behind this one was theirs
        }),
      },
    ]);
  };

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader
        title={`${existing ? 'Edit' : 'New'} ${kind.noun}`}
        backIcon="close"
        onBack={() => navigation.goBack()}
        action={{ label: 'Save', onPress: handleSave, loading: saving, primary: true }}
      />
      <FormScroll>
        <FormCard>
          <Field label="Name" placeholder={kind.example} {...bind('displayName')} />
          <Field label="Full name" placeholder="Optional" {...bind('fullName')} />
        </FormCard>
        <FormCard title="Contact">
          <Field
            label="Phone"
            placeholder="03XX-XXXXXXX"
            keyboardType="phone-pad"
            hint={type === 'customer' ? 'Used for WhatsApp reminders. Start with + and the country code if they are abroad.' : null}
            {...bind('phone')}
          />
          <Field label="Email" placeholder="Optional" keyboardType="email-address" autoCapitalize="none" {...bind('email')} />
          <Field label="Address" placeholder="Optional" multiline {...bind('address')} />
        </FormCard>
        <FormCard>
          <Field
            label="Opening balance"
            placeholder="0"
            keyboardType="numeric"
            hint={type === 'customer'
              ? 'What they already owed you when you started using SmartBiz.'
              : 'What you already owed them when you started using SmartBiz.'}
            {...bind('openingBalance')}
          />
        </FormCard>
        {existing ? <DeleteButton label={`Delete ${kind.noun}`} onPress={handleDelete} /> : null}
      </FormScroll>
    </SafeAreaView>
  );
}
