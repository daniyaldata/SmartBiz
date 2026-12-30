import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import {
  Badge, EmptyState, Headline, ScreenHeader, Tabs, formatExact, screen,
} from './ScreenParts';
import { getInvoiceBadge, getInvoiceBalance, isOverdue, loadBusiness } from '../data/BusinessStore';
import { formatDay } from '../data/dates';
import { INVOICE_TYPES, getInvoiceRef } from '../data/invoiceTypes';
import { colors } from '../theme/colors';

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
        contentContainerStyle={[screen.content, styles.list]}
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
            <TouchableOpacity
              style={styles.card}
              onPress={() => navigation.navigate(kind.viewRoute, { businessId, invoiceId: item.id })}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.party} numberOfLines={1}>{item[kind.partyName] || '—'}</Text>
                <Text style={styles.sub}>
                  {getInvoiceRef(type, item)} · {formatDay(item.date)}
                </Text>
                {balance > 0 && item.dueDate ? (
                  <Text style={[styles.sub, isOverdue(item) && { color: colors.danger }]}>
                    Due {formatDay(item.dueDate)}
                  </Text>
                ) : null}
              </View>
              <View style={styles.right}>
                <Text style={styles.total}>{formatExact(item.total)}</Text>
                <Badge {...getInvoiceBadge(item)} />
                {balance > 0 && balance < item.total ? (
                  <Text style={styles.sub}>{formatExact(balance)} left</Text>
                ) : null}
              </View>
            </TouchableOpacity>
          );
        }}
      />

      <TouchableOpacity
        style={styles.newBtn}
        onPress={() => navigation.navigate(kind.formRoute, { businessId })}
      >
        <Ionicons name="add" size={24} color="#fff" />
        <Text style={styles.newText}>New {kind.noun}</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: 110 },
  card: {
    flexDirection: 'row', gap: 12,
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
  },
  party: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  sub: { fontSize: 13, color: colors.textSecondary, marginTop: 3 },
  right: { alignItems: 'flex-end', gap: 4 },
  total: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  newBtn: {
    position: 'absolute', bottom: 28, right: 20,
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.primary, borderRadius: 28, height: 56, paddingLeft: 16, paddingRight: 20,
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 }, elevation: 6,
  },
  newText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
