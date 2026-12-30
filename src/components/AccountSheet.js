import React, { useState } from 'react';
import { Alert } from 'react-native';
import { DeleteButton } from './ScreenParts';
import { Choices, Field, FormCard, FormScroll } from './FormParts';
import ModalSheet from './ModalSheet';
import { saveBusiness, generateId } from '../data/BusinessStore';
import { isInUse } from '../data/accounting';
import { orAlert } from './orAlert';

export const ACCOUNT_TYPES = [
  { id: 'cash',   label: 'Cash',          icon: 'cash-outline' },
  { id: 'bank',   label: 'Bank',          icon: 'business-outline' },
  { id: 'mobile', label: 'Mobile wallet', icon: 'phone-portrait-outline' },
];

export const getAccountType = (account) =>
  ACCOUNT_TYPES.find(t => t.id === account.type) || ACCOUNT_TYPES[1];

// Adds an account, or edits the one given. Only mount it while it's open.
export default function AccountSheet({ biz, account, onClose, onSaved, onDeleted }) {
  const [name, setName]       = useState(account?.name || '');
  const [type, setType]       = useState(account?.type || 'bank');
  const [opening, setOpening] = useState(account?.openingBalance ? String(account.openingBalance) : '');
  const [saving, setSaving]   = useState(false);

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Name required', 'What is this account called?');
      return;
    }
    setSaving(true);
    try {
      const saved = {
        ...account,
        id: account?.id || generateId(),
        name: name.trim(),
        type,
        openingBalance: parseFloat(opening) || 0,
      };
      const accounts = biz.bankAccounts || [];
      onSaved(await saveBusiness({
        ...biz,
        bankAccounts: account
          ? accounts.map(a => (a.id === account.id ? saved : a))
          : [...accounts, saved],
      }));
    } catch (e) {
      Alert.alert('Error', 'Could not save the account.');
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (isInUse(biz, account.id)) {
      Alert.alert('Cannot delete', 'This account has transactions. Deleting it would make your reports wrong.');
      return;
    }
    Alert.alert('Delete account', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: orAlert(async () => {
          await saveBusiness({ ...biz, bankAccounts: biz.bankAccounts.filter(a => a.id !== account.id) });
          onDeleted();
        }),
      },
    ]);
  };

  return (
    <ModalSheet
      visible
      onClose={onClose}
      title={account ? 'Edit account' : 'New account'}
      rightAction={handleSave}
      rightActionLoading={saving}
    >
      <FormScroll>
        <FormCard>
          <Field label="Account name" value={name} onChangeText={setName} placeholder="e.g. HBL Current Account" />
          <Choices label="Type" options={ACCOUNT_TYPES} selected={type} onSelect={setType} />
          <Field
            label="Opening balance"
            value={opening}
            onChangeText={setOpening}
            placeholder="0"
            keyboardType="numeric"
            hint="What was in this account when you started using SmartBiz."
          />
        </FormCard>
        {account ? <DeleteButton label="Delete account" onPress={handleDelete} /> : null}
      </FormScroll>
    </ModalSheet>
  );
}
