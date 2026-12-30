import React, { useState, useCallback } from 'react';
import { View, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  EmptyState, Headline, ListCard, NewButton, ScreenHeader, formatExact, screen,
} from '../../components/ScreenParts';
import AccountSheet, { getAccountType } from '../../components/AccountSheet';
import { loadBusiness } from '../../data/BusinessStore';

export default function AccountsScreen({ route, navigation }) {
  const businessId = route?.params?.businessId;
  const [biz, setBiz]       = useState(null);
  const [adding, setAdding] = useState(false);

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  if (!biz) return <View style={screen.container} />;

  const accounts = biz.bankAccounts || [];

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader title="Accounts" onBack={() => navigation.goBack()} />
      <FlatList
        data={accounts}
        keyExtractor={a => a.id}
        contentContainerStyle={screen.listContent}
        ListHeaderComponent={
          <Headline
            label="Money you have"
            value={`${biz.meta?.currency || 'PKR'} ${formatExact(accounts.reduce((sum, a) => sum + (a.balance || 0), 0))}`}
            caption={`In ${accounts.length} account${accounts.length === 1 ? '' : 's'}`}
          />
        }
        ListEmptyComponent={
          <EmptyState icon="wallet-outline" title="No accounts yet" text="Tap New account to add cash, a bank account or a mobile wallet" />
        }
        renderItem={({ item }) => (
          <ListCard
            title={item.name}
            sub={getAccountType(item).label}
            value={formatExact(item.balance)}
            onPress={() => navigation.navigate('AccountLedger', { businessId, accountId: item.id })}
          />
        )}
      />
      <NewButton label="New account" onPress={() => setAdding(true)} />
      {adding ? (
        <AccountSheet
          biz={biz}
          onClose={() => setAdding(false)}
          onSaved={(saved) => { setBiz(saved); setAdding(false); }}
        />
      ) : null}
    </SafeAreaView>
  );
}
