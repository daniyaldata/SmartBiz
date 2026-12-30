import React, { useState, useCallback } from 'react';
import { View, ScrollView, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActionBar, EmptyState, Headline, Row, ScreenHeader, Section, formatExact, screen,
} from './ScreenParts';
import { PricingSummary, getLineNote } from './PricingFields';
import {
  loadBusiness, saveBusiness, generateId, getInvoiceBalance, isFullyReturned, isOverdue,
} from '../data/BusinessStore';
import { generateInvoicePdf, generatePurchasePdf } from '../data/PdfGenerator';
import { nextNumber } from '../data/accounting';
import { formatDay, todayString } from '../data/dates';
import { INVOICE_TYPES, getInvoiceRef } from '../data/invoiceTypes';
import { RETURN_TYPES, getInvoiceReturns, getReturnableLines } from '../data/returns';

export default function InvoiceDetail({ type, route, navigation }) {
  const { businessId, invoiceId } = route?.params || {};
  const kind = INVOICE_TYPES[type];
  const [biz, setBiz] = useState(null);

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  if (!biz) return <View style={screen.container} />;

  const invoice = biz[kind.list]?.find(i => i.id === invoiceId);
  if (!invoice) {
    return (
      <SafeAreaView style={screen.container}>
        <ScreenHeader title={`${kind.partyLabel} ${kind.noun}`} onBack={() => navigation.goBack()} />
        <EmptyState icon="document-text-outline" title={`This ${kind.noun} no longer exists`} />
      </SafeAreaView>
    );
  }

  const cur       = biz.meta?.currency || 'PKR';
  const balance   = getInvoiceBalance(invoice);
  const returned  = invoice.amountReturned || 0;
  const paid      = (invoice.amountPaid || 0) - returned;
  const returns   = getInvoiceReturns(biz, type, invoice.id);
  const canReturn = getReturnableLines(biz, type, invoice).some(l => l.left > 0);

  const getHeadline = () => {
    if (isFullyReturned(invoice)) return ['Returned', invoice.total];
    if (!balance) return ['Paid in full', invoice.total];
    return [type === 'sales' ? 'Left to receive' : 'Left to pay', balance];
  };
  const getCaption = () => {
    if (!balance || !invoice.dueDate) return invoice[kind.partyName];
    return `${isOverdue(invoice) ? 'Overdue since' : 'Due'} ${formatDay(invoice.dueDate)}`;
  };
  const [label, amount] = getHeadline();

  // Returns use this invoice's prices, so it can't change underneath them
  const handleEdit = () => {
    if (returns.length) {
      Alert.alert('Cannot edit', `Items on this ${kind.noun} were returned. Delete the return first.`);
      return;
    }
    navigation.navigate(kind.formRoute, { businessId, invoiceId });
  };

  const handleCopy = async () => {
    const copy = {
      ...invoice,
      id: generateId(),
      number: nextNumber(biz[kind.list]),
      amountPaid: 0,
      date: todayString(),
      dueDate: '',
      createdAt: new Date().toISOString(),
    };
    setBiz(await saveBusiness({ ...biz, [kind.list]: [...biz[kind.list], copy] }));
    Alert.alert('Copied', `${getInvoiceRef(type, copy)} was created with the same items.`);
    navigation.replace(kind.viewRoute, { businessId, invoiceId: copy.id });
  };

  const handleShare = async () => {
    try {
      await (type === 'sales' ? generateInvoicePdf : generatePurchasePdf)(invoice, biz);
    } catch (e) {
      Alert.alert('Error', 'Could not generate PDF: ' + e.message);
    }
  };

  const handlePay = () => navigation.navigate('TransactionForm', {
    businessId,
    defaultType: kind.moneyType,
    [kind.prefillParty]: invoice[kind.partyId],
    prefillInvoiceId: invoice.id,
    prefillAmount: balance.toString(),
  });

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader
        title={getInvoiceRef(type, invoice)}
        onBack={() => navigation.goBack()}
        action={{ label: 'Edit', icon: 'create-outline', onPress: handleEdit }}
      />

      <ScrollView contentContainerStyle={screen.content}>
        <Headline
          label={label}
          value={`${cur} ${formatExact(amount)}`}
          caption={getCaption()}
          stats={[
            { label: 'Total', value: formatExact(invoice.total) },
            { label: 'Paid', value: formatExact(paid) },
            ...(returned ? [{ label: 'Returned', value: formatExact(returned) }] : []),
          ]}
        />

        <ActionBar actions={[
          balance > 0 && { label: kind.payLabel, icon: 'cash-outline', onPress: handlePay },
          { label: 'Share PDF', icon: 'share-outline', onPress: handleShare },
          canReturn && {
            label: 'Return', icon: 'return-down-back-outline',
            onPress: () => navigation.navigate('ReturnForm', { businessId, type, invoiceId }),
          },
          { label: 'Copy', icon: 'copy-outline', onPress: handleCopy },
        ]} />

        <Section title="Details">
          <Row label={kind.partyLabel} value={invoice[kind.partyName]} />
          <Row label="Date" value={formatDay(invoice.date)} />
          {invoice.dueDate ? <Row label="Due date" value={formatDay(invoice.dueDate)} /> : null}
        </Section>

        <Section title="Items">
          {(invoice.lines || []).map((line, i) => {
            const qty  = parseFloat(line.qty) || 0;
            const rate = parseFloat(line.rate) || 0;
            const note = getLineNote(biz, line);
            return (
              <Row
                key={i}
                label={line.description}
                sub={`${qty} × ${formatExact(rate)}${note ? ` · ${note}` : ''}`}
                value={formatExact(qty * rate)}
              />
            );
          })}
          <PricingSummary biz={biz} doc={invoice} />
        </Section>

        {returns.length ? (
          <Section title="Returns">
            {returns.map(ret => (
              <Row
                key={ret.id}
                label={`${RETURN_TYPES[type].prefix}-${ret.number}`}
                sub={formatDay(ret.date)}
                value={formatExact(ret.total)}
                onPress={() => navigation.navigate('ReturnView', { businessId, type, returnId: ret.id })}
              />
            ))}
          </Section>
        ) : null}

        {invoice.notes ? <Section title="Notes" empty={invoice.notes} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
