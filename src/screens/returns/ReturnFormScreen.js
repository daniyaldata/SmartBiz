import React, { useState, useEffect } from 'react';
import { View, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  CardLinks, Headline, ScreenHeader, formatExact, screen,
} from '../../components/ScreenParts';
import { Field, FormCard, FormScroll } from '../../components/FormParts';
import { loadBusiness, saveBusiness, generateId } from '../../data/BusinessStore';
import { nextNumber } from '../../data/accounting';
import {
  RETURN_TYPES, getReturnableLines, getReturnError, priceReturn,
} from '../../data/returns';
import { getTaxSettings } from '../../data/pricing';
import { todayString } from '../../data/dates';
import { CheckRow } from '../../components/PricingFields';
import DateField from '../../components/DateField';

export default function ReturnFormScreen({ route, navigation }) {
  const { businessId, type, invoiceId } = route.params;
  const kind = RETURN_TYPES[type];

  const [biz, setBiz]               = useState(null);
  const [quantities, setQuantities] = useState({});
  const [date, setDate]             = useState(todayString());
  const [reason, setReason]         = useState('');
  const [restock, setRestock]       = useState(true);
  const [saving, setSaving]         = useState(false);

  useEffect(() => {
    loadBusiness(businessId).then(setBiz);
  }, [businessId]);

  const invoice = biz?.[kind.invoices]?.find(i => i.id === invoiceId);
  if (!invoice) {
    return <View style={screen.container} />;
  }

  const cur    = biz.meta?.currency || 'PKR';
  const lines  = getReturnableLines(biz, type, invoice);
  const priced = priceReturn(biz, type, invoice, quantities);

  const returnAll = () =>
    setQuantities(Object.fromEntries(lines.map(l => [l.lineIndex, String(l.left)])));

  const handleSave = async () => {
    const error = getReturnError(biz, type, invoice, { quantities, date });
    if (error) {
      Alert.alert('Check the return', error);
      return;
    }
    setSaving(true);
    try {
      const ret = {
        id: generateId(),
        number: nextNumber(biz[kind.list]),
        date,
        invoiceId,
        invoiceNumber: invoice.number,
        [kind.partyId]: invoice[kind.partyId],
        [kind.partyName]: invoice[kind.partyName],
        ...priced,
        taxClaimable: invoice.taxClaimable !== false,
        ...(type === 'sales' ? { restock } : {}),
        reason: reason.trim(),
        createdAt: new Date().toISOString(),
      };
      await saveBusiness({ ...biz, [kind.list]: [...(biz[kind.list] || []), ret] });
      navigation.replace('ReturnView', { businessId, type, returnId: ret.id });
    } catch (e) {
      Alert.alert('Error', 'Could not save the return.');
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader
        title="New return"
        backIcon="close"
        onBack={() => navigation.goBack()}
        action={{ label: 'Save', onPress: handleSave, loading: saving, primary: true }}
      />
      <FormScroll>
        <Headline
          label={kind.note}
          value={`${cur} ${formatExact(priced.total)}`}
          caption={`${invoice[kind.partyName]} · ${kind.invoicePrefix}-${invoice.number}${
            priced.tax ? ` · includes ${getTaxSettings(biz).name} ${formatExact(priced.tax)}` : ''}`}
        />

        <FormCard title="How many are coming back?">
          {lines.map(line => (
            <Field
              key={line.lineIndex}
              label={line.description}
              hint={`${line.left} of ${line.qty} can be returned`}
              placeholder="0"
              value={quantities[line.lineIndex] || ''}
              onChangeText={v => setQuantities(prev => ({ ...prev, [line.lineIndex]: v }))}
              keyboardType="numeric"
              editable={line.left > 0}
            />
          ))}
          <CardLinks links={[{ label: 'Return all', icon: 'checkmark-done-outline', onPress: returnAll }]} />
        </FormCard>

        <FormCard>
          <DateField compact label="Date" value={date} onChange={setDate} dateFormat={biz.settings?.dateFormat} />
          <Field label="Reason" value={reason} onChangeText={setReason} placeholder="Optional, e.g. wrong size" />
          {type === 'sales' ? (
            <CheckRow
              label="Put the items back in stock (untick if they are damaged)"
              checked={restock}
              onPress={() => setRestock(!restock)}
            />
          ) : null}
        </FormCard>
      </FormScroll>
    </SafeAreaView>
  );
}
