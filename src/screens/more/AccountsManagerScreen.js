import React, { useState, useCallback } from 'react';
import { View, ScrollView, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  DeleteButton, EmptyState, NewButton, Row, ScreenHeader, Section, Tabs, screen,
} from '../../components/ScreenParts';
import { Choices, Field, FormCard, FormScroll } from '../../components/FormParts';
import ModalSheet from '../../components/ModalSheet';
import { loadBusiness, saveBusiness, generateId } from '../../data/BusinessStore';
import { isInUse } from '../../data/accounting';
import { orAlert } from '../../components/orAlert';

// What each capital group is on the balance sheet
const CAPITAL_GROUPS = { Equity: 'equity', Liabilities: 'liability', 'Fixed Assets': 'asset' };

const TABS = [
  {
    id: 'income', label: 'Income', list: 'incomeAccounts', example: 'e.g. Rental Income',
    groups: ['Revenue', 'Other Income'],
  },
  {
    id: 'expense', label: 'Expenses', list: 'expenseAccounts', example: 'e.g. Office Supplies',
    groups: ['Cost of Sales', 'Operating Expenses', 'Administrative Expenses', 'Financial Expenses'],
  },
  {
    id: 'capital', label: 'Capital', list: 'capitalAccounts', example: 'e.g. Bank Loan',
    groups: Object.keys(CAPITAL_GROUPS),
  },
];

const AccountForm = ({ biz, tab, account, onClose, onSaved }) => {
  const [name, setName]     = useState(account?.name || '');
  const [code, setCode]     = useState(account?.code || '');
  const [group, setGroup]   = useState(account?.group || tab.groups[0]);
  const [saving, setSaving] = useState(false);
  const accounts = biz[tab.list] || [];

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Name required', 'What is this account called?');
      return;
    }
    setSaving(true);
    try {
      const saved = {
        id: account?.id || generateId(),
        name: name.trim(),
        code: code.trim(),
        type: tab.id === 'capital' ? CAPITAL_GROUPS[group] : tab.id,
        group,
        isDefault: account?.isDefault || false,
      };
      onSaved(await saveBusiness({
        ...biz,
        [tab.list]: account ? accounts.map(a => (a.id === account.id ? saved : a)) : [...accounts, saved],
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
        onPress: orAlert(async () => onSaved(await saveBusiness({
          ...biz, [tab.list]: accounts.filter(a => a.id !== account.id),
        }))),
      },
    ]);
  };

  return (
    <ModalSheet
      visible
      onClose={onClose}
      title={account ? 'Edit account' : `New ${tab.label.toLowerCase()} account`}
      rightAction={handleSave}
      rightActionLoading={saving}
    >
      <FormScroll>
        <FormCard>
          <Field
            label="Account name"
            value={name}
            onChangeText={setName}
            placeholder={tab.example}
            hint={account?.isDefault ? 'This account came with SmartBiz. You can rename it but not delete it.' : null}
          />
          <Field label="Code" value={code} onChangeText={setCode} placeholder="Optional, e.g. 4500" keyboardType="numeric" />
          <Choices
            label="Group"
            options={[...new Set([...tab.groups, group])].map(g => ({ id: g, label: g }))}
            selected={group}
            onSelect={setGroup}
          />
        </FormCard>
        {account && !account.isDefault ? <DeleteButton label="Delete account" onPress={handleDelete} /> : null}
      </FormScroll>
    </ModalSheet>
  );
};

export default function AccountsManagerScreen({ route, navigation }) {
  const businessId = route?.params?.businessId;
  const [biz, setBiz]     = useState(null);
  const [tabId, setTabId] = useState('income');
  const [form, setForm]   = useState(null); // {} for a new account, or { account }

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  if (!biz) return <View style={screen.container} />;

  const tab      = TABS.find(t => t.id === tabId);
  const accounts = biz[tab.list] || [];
  const groups   = [...new Set(accounts.map(a => a.group || 'Other'))];

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader title="Chart of accounts" onBack={() => navigation.goBack()} />
      <Tabs tabs={TABS} active={tabId} onChange={setTabId} />
      <ScrollView key={tabId} contentContainerStyle={screen.listContent}>
        {groups.map(group => (
          <Section key={group} title={group}>
            {accounts.filter(a => (a.group || 'Other') === group).map(account => (
              <Row
                key={account.id}
                label={account.name}
                value={account.code || ''}
                onPress={() => setForm({ account })}
              />
            ))}
          </Section>
        ))}
        {accounts.length === 0 ? <EmptyState icon="list-outline" title="No accounts yet" /> : null}
      </ScrollView>
      <NewButton label="New account" onPress={() => setForm({})} />
      {form ? (
        <AccountForm
          biz={biz}
          tab={tab}
          {...form}
          onClose={() => setForm(null)}
          onSaved={(saved) => { setBiz(saved); setForm(null); }}
        />
      ) : null}
    </SafeAreaView>
  );
}
