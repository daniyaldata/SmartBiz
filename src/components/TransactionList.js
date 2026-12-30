import React, { useState, useCallback } from 'react';
import { View, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  EmptyState, Headline, ListCard, NewButton, ScreenHeader, formatExact, screen,
} from './ScreenParts';
import { loadBusiness } from '../data/BusinessStore';
import { formatDay, getDateRange } from '../data/dates';

const KINDS = {
  receipt: {
    title: 'Receipts', noun: 'receipt', headline: 'Received this month', sign: '+', icon: 'arrow-down-circle-outline',
    getTitle: (t) => t.partyName || t.incomeAccountName, getAccount: (t) => t.accountName,
  },
  payment: {
    title: 'Payments', noun: 'payment', headline: 'Paid this month', sign: '−', icon: 'arrow-up-circle-outline',
    getTitle: (t) => t.partyName || t.expenseAccountName, getAccount: (t) => t.accountName,
  },
  transfer: {
    title: 'Transfers', noun: 'transfer', headline: 'Moved this month', sign: '', icon: 'swap-horizontal-outline',
    getTitle: (t) => `${t.fromAccountName} → ${t.toAccountName}`, getAccount: () => null,
  },
};

export default function TransactionList({ type, route, navigation }) {
  const businessId = route?.params?.businessId;
  const kind = KINDS[type];
  const [biz, setBiz] = useState(null);

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  if (!biz) return <View style={screen.container} />;

  const records = (biz.transactions || [])
    .filter(t => t.transactionType === type)
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const { startDate, endDate } = getDateRange('month');
  const thisMonth = records.filter(t => t.date >= startDate && t.date <= endDate);
  const total = (list) => list.reduce((sum, t) => sum + (t.amount || 0), 0);

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader title={kind.title} onBack={() => navigation.goBack()} />
      <FlatList
        data={records}
        keyExtractor={t => t.id}
        contentContainerStyle={screen.listContent}
        ListHeaderComponent={records.length ? (
          <Headline
            label={kind.headline}
            value={`${biz.meta?.currency || 'PKR'} ${formatExact(total(thisMonth))}`}
            caption={`${thisMonth.length} ${kind.noun}${thisMonth.length === 1 ? '' : 's'}`}
            stats={[{ label: 'All time', value: formatExact(total(records)) }]}
          />
        ) : null}
        ListEmptyComponent={
          <EmptyState icon={kind.icon} title={`No ${kind.noun}s yet`} text={`Tap New ${kind.noun} to add your first one`} />
        }
        renderItem={({ item }) => (
          <ListCard
            title={kind.getTitle(item) || 'Uncategorised'}
            sub={[formatDay(item.date), kind.getAccount(item)].filter(Boolean).join(' · ')}
            extra={item.reference ? `Ref ${item.reference}` : null}
            value={kind.sign + formatExact(item.amount)}
            good={type === 'receipt'}
            onPress={() => navigation.navigate('TransactionForm', { businessId, transactionId: item.id })}
          />
        )}
      />
      <NewButton
        label={`New ${kind.noun}`}
        onPress={() => navigation.navigate('TransactionForm', { businessId, defaultType: type })}
      />
    </SafeAreaView>
  );
}
