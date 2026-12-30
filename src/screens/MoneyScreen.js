import React, { useState, useCallback } from 'react';
import { View, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActionBar, Headline, Menu, TabHeader, formatExact, screen,
} from '../components/ScreenParts';
import { getAccountType } from '../components/AccountSheet';
import { getBankBalance, getCashBalance, loadBusiness } from '../data/BusinessStore';

export default function MoneyScreen({ route, navigation }) {
  const businessId = route?.params?.businessId;
  const [biz, setBiz] = useState(null);

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  if (!biz) return <View style={screen.container} />;

  const cash = getCashBalance(biz);
  const bank = getBankBalance(biz);
  const open = (name, params) => () => navigation.navigate(name, { businessId, ...params });
  const add  = (defaultType) => open('TransactionForm', { defaultType });

  return (
    <SafeAreaView style={screen.container}>
      <TabHeader title="Money" />
      <ScrollView contentContainerStyle={screen.content}>
        <Headline
          label="Money you have"
          value={`${biz.meta?.currency || 'PKR'} ${formatExact(cash + bank)}`}
          caption="Cash, bank and mobile accounts"
          stats={[
            { label: 'Cash', value: formatExact(cash) },
            { label: 'Bank and mobile', value: formatExact(bank) },
          ]}
        />
        <ActionBar actions={[
          { label: 'Money in', icon: 'arrow-down-outline', onPress: add('receipt') },
          { label: 'Money out', icon: 'arrow-up-outline', onPress: add('payment') },
          { label: 'Transfer', icon: 'swap-horizontal-outline', onPress: add('transfer') },
        ]} />
        <Menu
          title="Accounts"
          items={[
            ...(biz.bankAccounts || []).map(a => ({
              label: a.name, sub: getAccountType(a).label, icon: getAccountType(a).icon,
              value: formatExact(a.balance), onPress: open('AccountLedger', { accountId: a.id }),
            })),
            { label: 'Manage accounts', icon: 'add-outline', onPress: open('Accounts') },
          ]}
        />
        <Menu
          title="Records"
          items={[
            { label: 'Receipts', sub: 'Money received', icon: 'arrow-down-circle-outline', onPress: open('Receipts') },
            { label: 'Payments', sub: 'Money paid', icon: 'arrow-up-circle-outline', onPress: open('Payments') },
            { label: 'Transfers', sub: 'Between your accounts', icon: 'swap-horizontal-outline', onPress: open('Transfers') },
          ]}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
