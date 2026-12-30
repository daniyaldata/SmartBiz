import React, { useState, useCallback } from 'react';
import { View, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  EmptyState, Headline, ListCard, NewButton, ScreenHeader, Tabs, formatExact, screen,
} from './ScreenParts';
import { getInvoiceBadge, getInvoiceBalance, isOverdue, loadBusiness } from '../data/BusinessStore';
import { formatDay } from '../data/dates';
import { INVOICE_TYPES, getInvoiceRef } from '../data/invoiceTypes';

const FILTERS = [
  { id: 'all',    label: 'All' },
  { id: 'unpaid', label: 'Unpaid' },
  { id: 'paid',   label: 'Paid' },
];

export default function InvoiceList({ type, route, navigation }) {
  const businessId = route?.params?.businessId;
  const kind = INVOICE_TYPES[type];
  const [biz, setBiz]       = useState(null);
  const [filter, setFilter] = useState('all');

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  if (!biz) return <View style={screen.container} />;

  const cur      = biz.meta?.currency || 'PKR';
  const invoices = [...(biz[kind.list] || [])].sort((a, b) =>
    (b.date || '').localeCompare(a.date || '') || (parseInt(b.number, 10) || 0) - (parseInt(a.number, 10) || 0));
  const unpaid  = invoices.filter(i => getInvoiceBalance(i) > 0);
  const overdue = unpaid.filter(isOverdue);
  const owed    = (list) => list.reduce((sum, i) => sum + getInvoiceBalance(i), 0);
  const shown   = { all: invoices, unpaid, paid: invoices.filter(i => !getInvoiceBalance(i)) }[filter];

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader title={kind.title} onBack={() => navigation.goBack()} />
      <Tabs tabs={FILTERS} active={filter} onChange={setFilter} />

      <FlatList
        data={shown}
        keyExtractor={i => i.id}
        contentContainerStyle={screen.listContent}
        ListHeaderComponent={invoices.length ? (
          <Headline
            label={kind.owedLabel}
            value={`${cur} ${formatExact(owed(unpaid))}`}
            caption={unpaid.length
              ? `${unpaid.length} unpaid ${kind.noun}${unpaid.length === 1 ? '' : 's'}`
              : 'Everything is paid'}
            stats={overdue.length
              ? [{ label: `Overdue (${overdue.length})`, value: formatExact(owed(overdue)) }]
              : []}
          />
        ) : null}
        ListEmptyComponent={
          <EmptyState
            icon="document-text-outline"
            title={invoices.length ? `No ${filter} ${kind.noun}s` : `No ${kind.noun}s yet`}
            text={invoices.length ? null : `Tap New ${kind.noun} to add your first one`}
          />
        }
        renderItem={({ item }) => {
          const balance = getInvoiceBalance(item);
          return (
            <ListCard
              title={item[kind.partyName] || '—'}
              sub={`${getInvoiceRef(type, item)} · ${formatDay(item.date)}`}
              extra={balance > 0 && item.dueDate ? `Due ${formatDay(item.dueDate)}` : null}
              extraBad={isOverdue(item)}
              value={formatExact(item.total)}
              badge={getInvoiceBadge(item)}
              note={balance > 0 && balance < item.total ? `${formatExact(balance)} left` : null}
              onPress={() => navigation.navigate(kind.viewRoute, { businessId, invoiceId: item.id })}
            />
          );
        }}
      />

      <NewButton
        label={`New ${kind.noun}`}
        onPress={() => navigation.navigate(kind.formRoute, { businessId })}
      />
    </SafeAreaView>
  );
}
