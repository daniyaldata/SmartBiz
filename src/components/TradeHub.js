import React, { useState, useCallback } from 'react';
import { View, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActionBar, Headline, Menu, TabHeader, formatExact, screen,
} from './ScreenParts';
import {
  getInvoiceBalance, getTotalPayables, getTotalReceivables, isOverdue, loadBusiness,
} from '../data/BusinessStore';
import { INVOICE_TYPES, QUOTE_TYPES } from '../data/invoiceTypes';
import { PARTY_TYPES } from '../data/partyTypes';
import { RETURN_TYPES } from '../data/returns';

const LISTS = {
  sales:    { title: 'Sales', invoices: 'SalesInvoices', quotes: 'SalesQuotes', returns: 'SalesReturns', party: 'customer' },
  purchase: { title: 'Purchases', invoices: 'PurchaseInvoices', quotes: 'PurchaseQuotes', returns: 'PurchaseReturns', party: 'supplier' },
};

// The Sales and Purchases pages of the bottom bar
export default function TradeHub({ type, route, navigation }) {
  const businessId = route?.params?.businessId;
  const lists   = LISTS[type];
  const invoice = INVOICE_TYPES[type];
  const quote   = QUOTE_TYPES[type];
  const party   = PARTY_TYPES[lists.party];
  const [biz, setBiz] = useState(null);

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  if (!biz) return <View style={screen.container} />;

  const open    = (name) => () => navigation.navigate(name, { businessId });
  const unpaid  = (biz[invoice.list] || []).filter(i => getInvoiceBalance(i) > 0);
  const overdue = unpaid.filter(isOverdue);
  const quotes  = (biz[quote.list] || []).filter(q => !q.convertedToInvoiceId);
  const owed    = type === 'sales' ? getTotalReceivables(biz) : getTotalPayables(biz);
  const count   = (list) => String((biz[list] || []).length);

  return (
    <SafeAreaView style={screen.container}>
      <TabHeader title={lists.title} />
      <ScrollView contentContainerStyle={screen.content}>
        <Headline
          label={party.owedTotal}
          value={`${biz.meta?.currency || 'PKR'} ${formatExact(owed)}`}
          caption={`${unpaid.length} unpaid ${invoice.noun}${unpaid.length === 1 ? '' : 's'}`}
          stats={overdue.length ? [{
            label: `Overdue (${overdue.length})`,
            value: formatExact(overdue.reduce((sum, i) => sum + getInvoiceBalance(i), 0)),
          }] : []}
        />
        <ActionBar actions={[
          { label: `New ${invoice.noun}`, icon: 'document-text-outline', onPress: open(invoice.formRoute) },
          { label: 'New quote', icon: 'clipboard-outline', onPress: open(quote.formRoute) },
          { label: `New ${party.noun}`, icon: 'person-add-outline', onPress: open(party.formRoute) },
        ]} />
        <Menu items={[
          { label: party.title, icon: 'people-outline', value: count(party.list), onPress: open(party.title) },
          { label: `${type === 'sales' ? 'Invoices' : 'Bills'}`, sub: `${unpaid.length} unpaid`, icon: 'document-text-outline', value: count(invoice.list), onPress: open(lists.invoices) },
          { label: 'Quotes', sub: `${quotes.length} open`, icon: 'clipboard-outline', value: count(quote.list), onPress: open(lists.quotes) },
          { label: 'Returns', sub: `${RETURN_TYPES[type].note}s`, icon: 'return-down-back-outline', value: count(RETURN_TYPES[type].list), onPress: open(lists.returns) },
        ]} />
      </ScrollView>
    </SafeAreaView>
  );
}
