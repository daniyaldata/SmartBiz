import React, { useState, useCallback } from 'react';
import { View, ScrollView, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActionBar, EmptyState, Headline, Row, ScreenHeader, Section, formatExact, screen,
} from './ScreenParts';
import DocumentItems from './DocumentItems';
import { loadBusiness, saveBusiness, generateId } from '../data/BusinessStore';
import { generateQuotePdf } from '../data/PdfGenerator';
import { nextNumber } from '../data/accounting';
import { formatDay, todayString } from '../data/dates';
import {
  INVOICE_TYPES, QUOTE_TYPES, getInvoiceRef, getQuoteRef, isExpired,
} from '../data/invoiceTypes';
import { getTerms } from '../data/pricing';
import { orAlert } from './orAlert';

export default function QuoteDetail({ type, route, navigation }) {
  const { businessId, quoteId } = route?.params || {};
  const kind    = QUOTE_TYPES[type];
  const invoice = INVOICE_TYPES[type];
  const [biz, setBiz] = useState(null);

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  if (!biz) return <View style={screen.container} />;

  const quote = biz[kind.list]?.find(q => q.id === quoteId);
  if (!quote) {
    return (
      <SafeAreaView style={screen.container}>
        <ScreenHeader title="Quote" onBack={() => navigation.goBack()} />
        <EmptyState icon="clipboard-outline" title="This quote no longer exists" />
      </SafeAreaView>
    );
  }

  const madeInvoice = biz[invoice.list]?.find(i => i.id === quote.convertedToInvoiceId);
  const openInvoice = (id) => navigation.navigate(invoice.viewRoute, { businessId, invoiceId: id });

  const convert = orAlert(async () => {
    const created = {
      id: generateId(),
      number: nextNumber(biz[invoice.list]),
      [kind.partyId]: quote[kind.partyId],
      [kind.partyName]: quote[kind.partyName],
      lines: quote.lines,
      ...getTerms(quote),
      total: quote.total,
      date: todayString(),
      dueDate: '',
      notes: quote.notes,
      createdAt: new Date().toISOString(),
    };
    setBiz(await saveBusiness({
      ...biz,
      [invoice.list]: [...(biz[invoice.list] || []), created],
      [kind.list]: biz[kind.list].map(q => (q.id === quoteId ? { ...q, convertedToInvoiceId: created.id } : q)),
    }));
    openInvoice(created.id);
  });

  const handleConvert = () => {
    Alert.alert(
      `Make ${invoice.noun === 'bill' ? 'a bill' : 'an invoice'}`,
      `This creates ${invoice.noun === 'bill' ? 'a bill' : 'an invoice'} dated today with the same items and prices.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Create', onPress: convert },
      ]
    );
  };

  const handleCopy = orAlert(async () => {
    const copy = {
      ...quote,
      id: generateId(),
      number: nextNumber(biz[kind.list]),
      convertedToInvoiceId: null,
      date: todayString(),
      expiryDate: '',
      createdAt: new Date().toISOString(),
    };
    setBiz(await saveBusiness({ ...biz, [kind.list]: [...biz[kind.list], copy] }));
    Alert.alert('Copied', `${getQuoteRef(type, copy)} was created with the same items.`);
    navigation.replace(kind.viewRoute, { businessId, quoteId: copy.id });
  });

  const handleShare = async () => {
    try {
      await generateQuotePdf(quote, biz, type);
    } catch (e) {
      Alert.alert('Error', 'Could not generate PDF: ' + e.message);
    }
  };

  const getLabel = () => {
    if (quote.convertedToInvoiceId) return 'Invoiced';
    return isExpired(quote) ? 'Expired quote' : 'Open quote';
  };

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader
        title={getQuoteRef(type, quote)}
        onBack={() => navigation.goBack()}
        action={{
          label: 'Edit', icon: 'create-outline',
          onPress: () => navigation.navigate(kind.formRoute, { businessId, quoteId }),
        }}
      />
      <ScrollView contentContainerStyle={screen.content}>
        <Headline
          label={getLabel()}
          value={`${biz.meta?.currency || 'PKR'} ${formatExact(quote.total)}`}
          caption={quote[kind.partyName]}
        />
        <ActionBar actions={[
          !quote.convertedToInvoiceId &&
            { label: `Make ${invoice.noun}`, icon: 'arrow-forward-circle-outline', onPress: handleConvert },
          { label: 'Share PDF', icon: 'share-outline', onPress: handleShare },
          { label: 'Copy', icon: 'copy-outline', onPress: handleCopy },
        ]} />
        <Section title="Details">
          <Row label={kind.partyLabel} value={quote[kind.partyName]} />
          <Row label="Date" value={formatDay(quote.date)} />
          {quote.expiryDate ? <Row label="Valid until" value={formatDay(quote.expiryDate)} /> : null}
          {madeInvoice ? (
            <Row
              label={invoice.noun === 'bill' ? 'Bill' : 'Invoice'}
              value={getInvoiceRef(type, madeInvoice)}
              onPress={() => openInvoice(madeInvoice.id)}
            />
          ) : null}
        </Section>
        <DocumentItems biz={biz} doc={quote} />
        {quote.notes ? <Section title="Notes" empty={quote.notes} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
