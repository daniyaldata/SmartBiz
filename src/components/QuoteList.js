import React, { useState, useCallback } from 'react';
import { View, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  EmptyState, Headline, ListCard, NewButton, ScreenHeader, Tabs, formatExact, screen,
} from './ScreenParts';
import { loadBusiness } from '../data/BusinessStore';
import { formatDay } from '../data/dates';
import { QUOTE_TYPES, getQuoteBadge, getQuoteRef } from '../data/invoiceTypes';

const FILTERS = [
  { id: 'open',     label: 'Open' },
  { id: 'invoiced', label: 'Invoiced' },
  { id: 'all',      label: 'All' },
];

export default function QuoteList({ type, route, navigation }) {
  const businessId = route?.params?.businessId;
  const kind = QUOTE_TYPES[type];
  const [biz, setBiz]       = useState(null);
  const [filter, setFilter] = useState('open');

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  if (!biz) return <View style={screen.container} />;

  const quotes = [...(biz[kind.list] || [])]
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const open  = quotes.filter(q => !q.convertedToInvoiceId);
  const shown = { open, invoiced: quotes.filter(q => q.convertedToInvoiceId), all: quotes }[filter];

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader title={kind.title} onBack={() => navigation.goBack()} />
      <Tabs tabs={FILTERS} active={filter} onChange={setFilter} />
      <FlatList
        data={shown}
        keyExtractor={q => q.id}
        contentContainerStyle={screen.listContent}
        ListHeaderComponent={quotes.length ? (
          <Headline
            label="Open quotes"
            value={`${biz.meta?.currency || 'PKR'} ${formatExact(open.reduce((sum, q) => sum + (q.total || 0), 0))}`}
            caption={`${open.length} of ${quotes.length} not invoiced yet`}
          />
        ) : null}
        ListEmptyComponent={
          <EmptyState
            icon="clipboard-outline"
            title={quotes.length ? `No ${filter} quotes` : 'No quotes yet'}
            text={quotes.length ? null : 'Tap New quote to add your first one'}
          />
        }
        renderItem={({ item }) => (
          <ListCard
            title={item[kind.partyName] || '—'}
            sub={`${getQuoteRef(type, item)} · ${formatDay(item.date)}`}
            extra={item.expiryDate && !item.convertedToInvoiceId ? `Valid until ${formatDay(item.expiryDate)}` : null}
            value={formatExact(item.total)}
            badge={getQuoteBadge(item)}
            onPress={() => navigation.navigate(kind.viewRoute, { businessId, quoteId: item.id })}
          />
        )}
      />
      <NewButton label="New quote" onPress={() => navigation.navigate(kind.formRoute, { businessId })} />
    </SafeAreaView>
  );
}
