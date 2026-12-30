import React, { useState, useCallback } from 'react';
import { View, ScrollView, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActionBar, DeleteButton, Headline, Row, ScreenHeader, Section, formatExact, screen,
} from '../../components/ScreenParts';
import {
  loadBusiness, saveBusiness, getCustomerBalance, getSupplierBalance,
} from '../../data/BusinessStore';
import { formatDay } from '../../data/dates';
import { INVOICE_TYPES } from '../../data/invoiceTypes';
import { RETURN_TYPES } from '../../data/returns';
import { getTaxSettings } from '../../data/pricing';
import { generateReturnPdf } from '../../data/PdfGenerator';
import { orAlert } from '../../components/orAlert';

export default function ReturnViewScreen({ route, navigation }) {
  const { businessId, type, returnId } = route.params;
  const kind = RETURN_TYPES[type];
  const [biz, setBiz] = useState(null);

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  const ret = biz?.[kind.list]?.find(r => r.id === returnId);
  if (!ret) return <View style={screen.container} />;

  const cur     = biz.meta?.currency || 'PKR';
  const isSales = type === 'sales';
  const partyId = ret[kind.partyId];
  const balance = isSales ? getCustomerBalance(biz, partyId) : getSupplierBalance(biz, partyId);
  // A negative balance means they are in credit, so money can be given back
  const refundable = Math.min(ret.total, Math.max(0, -balance));

  const handleRefund = () =>
    navigation.navigate('TransactionForm', {
      businessId,
      defaultType: isSales ? 'payment' : 'receipt',
      [isSales ? 'prefillCustomerId' : 'prefillSupplierId']: partyId,
      prefillAmount: refundable.toString(),
    });

  const handleShare = async () => {
    try {
      await generateReturnPdf(ret, biz, type);
    } catch (e) {
      Alert.alert('Error', 'Could not generate PDF: ' + e.message);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete return',
      'This puts the stock, balances and reports back to how they were before the return.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: orAlert(async () => {
            await saveBusiness({ ...biz, [kind.list]: biz[kind.list].filter(r => r.id !== returnId) });
            navigation.goBack();
          }),
        },
      ]
    );
  };

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader title={`${kind.prefix}-${ret.number}`} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={screen.content}>
        <Headline
          label={kind.note}
          value={`${cur} ${formatExact(ret.total)}`}
          caption={ret[kind.partyName] || kind.partyLabel}
        />
        <ActionBar actions={[
          refundable > 0 && { label: `Refund ${formatExact(refundable)}`, icon: 'cash-outline', onPress: handleRefund },
          { label: 'Share PDF', icon: 'share-outline', onPress: handleShare },
        ]} />
        <Section title="Details">
          <Row label="Date" value={formatDay(ret.date)} />
          <Row
            label={isSales ? 'Invoice' : 'Bill'}
            value={`${kind.invoicePrefix}-${ret.invoiceNumber}`}
            onPress={() => navigation.navigate(INVOICE_TYPES[type].viewRoute, { businessId, invoiceId: ret.invoiceId })}
          />
          {isSales ? <Row label="Back in stock" value={ret.restock === false ? 'No' : 'Yes'} /> : null}
          {ret.reason ? <Row label="Reason" value={ret.reason} /> : null}
        </Section>
        <Section title="Items">
          {ret.lines.map(line => (
            <Row key={line.lineIndex} label={line.description} sub={`${line.qty} returned`} value={formatExact(line.net)} />
          ))}
          {ret.tax ? <Row label={getTaxSettings(biz).name} value={formatExact(ret.tax)} /> : null}
        </Section>
        <DeleteButton label="Delete return" onPress={handleDelete} />
      </ScrollView>
    </SafeAreaView>
  );
}
