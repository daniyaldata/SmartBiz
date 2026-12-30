import React, { useState, useCallback } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActionBar, EmptyState, Headline, History, Row, ScreenHeader, formatExact, screen,
} from '../../components/ScreenParts';
import AccountSheet, { getAccountType } from '../../components/AccountSheet';
import { loadBusiness } from '../../data/BusinessStore';
import { formatDay } from '../../data/dates';
import { getAccountStatement } from '../../data/statements';

export default function AccountLedgerScreen({ route, navigation }) {
  const { businessId, accountId } = route?.params || {};
  const [biz, setBiz]         = useState(null);
  const [editing, setEditing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  if (!biz) return <View style={screen.container} />;

  const account = biz.bankAccounts?.find(a => a.id === accountId);
  if (!account) {
    return (
      <SafeAreaView style={screen.container}>
        <ScreenHeader title="Account" onBack={() => navigation.goBack()} />
        <EmptyState icon="wallet-outline" title="This account no longer exists" />
      </SafeAreaView>
    );
  }

  const open = (name, params) => navigation.navigate(name, { businessId, ...params });
  const add  = (defaultType) => () => open('TransactionForm', { defaultType, accountId });

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader
        title={account.name}
        onBack={() => navigation.goBack()}
        action={{ label: 'Edit', icon: 'create-outline', onPress: () => setEditing(true) }}
      />
      <History
        title="History"
        empty="Nothing yet. Record money in or out to see it here."
        entries={getAccountStatement(biz, accountId).reverse()}
        header={
          <>
            <Headline
              label="Balance"
              value={`${biz.meta?.currency || 'PKR'} ${formatExact(account.balance)}`}
              caption={getAccountType(account).label}
            />
            <ActionBar actions={[
              { label: 'Money in', icon: 'arrow-down-outline', onPress: add('receipt') },
              { label: 'Money out', icon: 'arrow-up-outline', onPress: add('payment') },
              { label: 'Transfer', icon: 'swap-horizontal-outline', onPress: add('transfer') },
            ]} />
          </>
        }
        renderEntry={entry => (
          <Row
            label={entry.title}
            sub={[entry.date && formatDay(entry.date), entry.detail].filter(Boolean).join(' · ')}
            value={(entry.change > 0 ? '+' : '') + formatExact(entry.change)}
            valueSub={`Balance ${formatExact(entry.balance)}`}
            good={entry.change > 0}
            onPress={entry.open ? () => open(entry.open.route, entry.open.params) : undefined}
          />
        )}
      />
      {editing ? (
        <AccountSheet
          biz={biz}
          account={account}
          onClose={() => setEditing(false)}
          onSaved={(saved) => { setBiz(saved); setEditing(false); }}
          onDeleted={() => navigation.goBack()}
        />
      ) : null}
    </SafeAreaView>
  );
}
