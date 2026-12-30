import React, { useState, useCallback } from 'react';
import { View, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActionBar, EmptyState, Headline, History, Row, ScreenHeader, Section, formatExact, screen,
} from './ScreenParts';
import { getInvoiceBalance, isOverdue, loadBusiness } from '../data/BusinessStore';
import { getPartyBalance } from '../data/accounting';
import { formatDay } from '../data/dates';
import { INVOICE_TYPES } from '../data/invoiceTypes';
import { PARTY_TYPES } from '../data/partyTypes';
import { getReminderText, toWhatsAppNumber } from '../data/reminders';
import { getPartyStatement } from '../data/statements';
import { openWhatsApp } from './whatsApp';

export default function PartyDetail({ type, route, navigation }) {
  const kind    = PARTY_TYPES[type];
  const invoice = INVOICE_TYPES[kind.invoiceType];
  const { businessId, [kind.idParam]: partyId } = route?.params || {};
  const [biz, setBiz] = useState(null);

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  if (!biz) return <View style={screen.container} />;

  const party = biz[kind.list]?.find(p => p.id === partyId);
  if (!party) {
    return (
      <SafeAreaView style={screen.container}>
        <ScreenHeader title={kind.title} onBack={() => navigation.goBack()} />
        <EmptyState icon="person-outline" title={`This ${kind.noun} no longer exists`} />
      </SafeAreaView>
    );
  }

  const balance = getPartyBalance(biz, type, partyId);
  const unpaid  = (biz[invoice.list] || [])
    .filter(i => i[invoice.partyId] === partyId && getInvoiceBalance(i) > 0);
  const overdue = unpaid.filter(isOverdue);
  const open = (name, params) => navigation.navigate(name, { businessId, ...params });

  const handleRemind = async () => {
    try {
      await openWhatsApp(getReminderText(biz, partyId), toWhatsAppNumber(party.phone, biz.meta?.currency));
    } catch {
      Alert.alert('Could not open WhatsApp', 'Please try again.');
    }
  };

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader
        title={party.displayName}
        onBack={() => navigation.goBack()}
        action={{
          label: 'Edit', icon: 'create-outline',
          onPress: () => open(kind.formRoute, { [kind.idParam]: partyId }),
        }}
      />
      <History
        title="History"
        empty={`Nothing yet. Add ${invoice.noun === 'bill' ? 'a bill' : 'an invoice'} to get started.`}
        entries={getPartyStatement(biz, type, partyId).reverse()}
        header={
          <>
            <Headline
              label={balance > 0 ? kind.owed : balance < 0 ? kind.credit : 'Settled'}
              value={`${biz.meta?.currency || 'PKR'} ${formatExact(Math.abs(balance))}`}
              caption={balance < 0 ? 'Paid more than was due' : `${unpaid.length} unpaid ${invoice.noun}${unpaid.length === 1 ? '' : 's'}`}
              stats={overdue.length ? [{
                label: `Overdue (${overdue.length})`,
                value: formatExact(overdue.reduce((sum, i) => sum + getInvoiceBalance(i), 0)),
              }] : []}
            />
            <ActionBar actions={[
              {
                label: `New ${invoice.noun}`, icon: 'document-text-outline',
                onPress: () => open(invoice.formRoute, { partyId }),
              },
              {
                label: invoice.payLabel, icon: 'cash-outline',
                onPress: () => open('TransactionForm', {
                  defaultType: invoice.moneyType, [invoice.prefillParty]: partyId,
                }),
              },
              type === 'customer' && balance > 0 && {
                label: 'Remind', icon: 'logo-whatsapp', onPress: handleRemind,
              },
              {
                label: 'Statement', icon: 'share-outline',
                onPress: () => open('Statement', { type, partyId }),
              },
            ]} />
            {party.phone || party.email || party.address ? (
              <Section title="Contact">
                {party.phone ? <Row label="Phone" value={party.phone} /> : null}
                {party.email ? <Row label="Email" value={party.email} /> : null}
                {party.address ? <Row label="Address" sub={party.address} value="" /> : null}
              </Section>
            ) : null}
          </>
        }
        renderEntry={entry => (
          <Row
            label={entry.title}
            sub={[entry.date && formatDay(entry.date), entry.detail].filter(Boolean).join(' · ')}
            value={(entry.change > 0 ? '+' : '') + formatExact(entry.change)}
            valueSub={`Balance ${formatExact(entry.balance)}`}
            onPress={entry.open ? () => open(entry.open.route, entry.open.params) : undefined}
          />
        )}
      />
    </SafeAreaView>
  );
}
