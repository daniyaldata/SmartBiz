import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import {
  ActionBar, EmptyState, Headline, Row, Section, formatAmount, screen,
} from '../components/ScreenParts';
import {
  loadBusiness, getTotalReceivables, getTotalPayables, getCashBalance, getBankBalance,
} from '../data/BusinessStore';
import { dayOf, formatDay, toDateString, todayString } from '../data/dates';
import { getInvoiceRef } from '../data/invoiceTypes';
import { RETURN_TYPES } from '../data/returns';
import { colors } from '../theme/colors';

const RECENT_COUNT = 15;

// The latest records of every kind, newest first. A sign means money
// really moved: + received, − paid.
const getRecentActivity = (biz, open) => {
  const transactions = (type) => (biz.transactions || []).filter(t => t.transactionType === type);
  const entries = [
    ...(biz.salesInvoices || []).map(i => ({
      record: i, title: i.customerName || 'Customer', sub: `Invoice ${getInvoiceRef('sales', i)}`, amount: i.total,
      onPress: open('SalesInvoiceView', { invoiceId: i.id }),
    })),
    ...(biz.purchaseInvoices || []).map(i => ({
      record: i, title: i.supplierName || 'Supplier', sub: `Bill ${getInvoiceRef('purchase', i)}`, amount: i.total,
      onPress: open('PurchaseInvoiceView', { invoiceId: i.id }),
    })),
    ...Object.entries(RETURN_TYPES).flatMap(([type, kind]) => (biz[kind.list] || []).map(r => ({
      record: r, title: r[kind.partyName] || kind.partyLabel, sub: `${kind.title} ${kind.prefix}-${r.number}`, amount: r.total,
      onPress: open('ReturnView', { type, returnId: r.id }),
    }))),
    ...transactions('receipt').map(t => ({
      record: t, title: t.partyName || t.incomeAccountName, sub: 'Money received', amount: t.amount,
      sign: '+', onPress: open('Receipts'),
    })),
    ...transactions('payment').map(t => ({
      record: t, title: t.partyName || t.expenseAccountName, sub: 'Money paid', amount: t.amount,
      sign: '−', onPress: open('Payments'),
    })),
    ...transactions('transfer').map(t => ({
      record: t, title: `${t.fromAccountName} → ${t.toAccountName}`, sub: 'Transfer', amount: t.amount,
      onPress: open('Transfers'),
    })),
    ...(biz.journalEntries || []).map(j => ({
      record: j, title: j.description, sub: 'Journal entry', amount: j.totalAmount,
      onPress: open('JournalEntries'),
    })),
    ...(biz.inventoryWriteOffs || []).map(w => ({
      record: w, title: `${w.itemName} × ${w.qty}`, sub: 'Stock write-off', amount: w.amount,
      onPress: open('InventoryWriteOff'),
    })),
  ];
  const time = ({ record }) => new Date(record.createdAt || record.date).getTime() || 0;
  return entries.sort((a, b) => time(b) - time(a)).slice(0, RECENT_COUNT);
};

const groupByDay = (activity) => {
  const days = new Map();
  activity.forEach(entry => {
    const day = dayOf(entry.record.createdAt || entry.record.date);
    days.set(day, [...(days.get(day) || []), entry]);
  });
  return [...days];
};

const nameDay = (day) => {
  const now = new Date();
  if (day === todayString()) return 'Today';
  if (day === toDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return 'Yesterday';
  return formatDay(day);
};

const Tile = ({ label, value, onPress }) => (
  <TouchableOpacity style={styles.tile} onPress={onPress}>
    <View style={styles.tileTop}>
      <Text style={styles.tileLabel}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
    </View>
    <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
  </TouchableOpacity>
);

export default function DashboardScreen({ route, navigation }) {
  const businessId = route?.params?.businessId;
  const [biz, setBiz] = useState(null);

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  if (!biz) return <View style={screen.container} />;

  const cur  = biz.meta?.currency || 'PKR';
  const cash = getCashBalance(biz);
  const bank = getBankBalance(biz);
  const money = (n) => `${Math.round(n) < 0 ? '−' : ''}${cur} ${formatAmount(Math.abs(n))}`;
  const open = (screenName, params) => () => navigation.navigate(screenName, { businessId, ...params });
  const days = groupByDay(getRecentActivity(biz, open));

  return (
    <SafeAreaView style={screen.container}>
      <View style={styles.header}>
        <Text style={styles.name} numberOfLines={1}>{biz.meta?.name}</Text>
        <TouchableOpacity style={styles.switchBtn} onPress={() => navigation.navigate('BusinessList')}>
          <Ionicons name="swap-horizontal-outline" size={18} color={colors.primary} />
          <Text style={styles.switchText}>Switch</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={screen.content} showsVerticalScrollIndicator={false}>
        <TouchableOpacity activeOpacity={0.9} onPress={open('Accounts')}>
          <Headline
            label="Money you have"
            value={money(cash + bank)}
            caption="Cash, bank and mobile accounts"
            stats={[
              { label: 'Cash', value: formatAmount(cash) },
              { label: 'Bank and mobile', value: formatAmount(bank) },
            ]}
          />
        </TouchableOpacity>

        <View style={styles.tiles}>
          <Tile label="Customers owe you" value={money(getTotalReceivables(biz))} onPress={open('Customers')} />
          <Tile label="You owe suppliers" value={money(getTotalPayables(biz))} onPress={open('Suppliers')} />
        </View>

        <ActionBar actions={[
          { label: 'New invoice', icon: 'document-text-outline', onPress: open('SalesInvoiceForm') },
          { label: 'New bill', icon: 'cart-outline', onPress: open('PurchaseInvoiceForm') },
          { label: 'Money in', icon: 'arrow-down-outline', onPress: open('TransactionForm', { defaultType: 'receipt' }) },
          { label: 'Money out', icon: 'arrow-up-outline', onPress: open('TransactionForm', { defaultType: 'payment' }) },
        ]} />

        {days.map(([day, entries]) => (
          <Section key={day} title={nameDay(day)}>
            {entries.map((entry, i) => (
              <Row
                key={i}
                label={entry.title || 'Uncategorised'}
                sub={entry.sub}
                value={(entry.sign || '') + formatAmount(entry.amount)}
                good={entry.sign === '+'}
                onPress={entry.onPress}
              />
            ))}
          </Section>
        ))}
        {days.length === 0 ? (
          <EmptyState
            icon="time-outline"
            title="No activity yet"
            text="Create an invoice or record some money to get started"
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 16, paddingVertical: 10,
    backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  name: { flex: 1, fontSize: 22, fontWeight: '700', color: colors.textPrimary },
  switchBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40,
    paddingHorizontal: 14, borderRadius: 20, backgroundColor: colors.primaryLight,
  },
  switchText: { fontSize: 14, fontWeight: '600', color: colors.primary },
  tiles: { flexDirection: 'row', gap: 12 },
  tile: { flex: 1, backgroundColor: '#fff', borderRadius: 16, padding: 16 },
  tileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tileLabel: { flex: 1, fontSize: 13, color: colors.textSecondary },
  tileValue: { fontSize: 18, fontWeight: '700', color: colors.textPrimary, marginTop: 6 },
});
