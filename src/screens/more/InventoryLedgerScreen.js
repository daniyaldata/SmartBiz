import React, { useState, useCallback } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  EmptyState, Headline, History, Row, ScreenHeader, Section, formatExact, screen,
} from '../../components/ScreenParts';
import { loadBusiness } from '../../data/BusinessStore';
import { dayOf, formatDay } from '../../data/dates';
import { getItemLedger } from '../../data/inventoryCost';

// "+10", "−5", or the amount for a change in value only
const getChange = (entry) => {
  const qty = entry.qtyIn - entry.qtyOut;
  if (!qty) return `Value ${entry.lineValue > 0 ? '+' : ''}${formatExact(entry.lineValue)}`;
  return `${qty > 0 ? '+' : '−'}${Math.abs(qty)}`;
};

export default function InventoryLedgerScreen({ route, navigation }) {
  const { businessId, itemId } = route?.params || {};
  const [biz, setBiz] = useState(null);

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  if (!biz) return <View style={screen.container} />;

  const item = biz.items?.find(i => i.id === itemId);
  if (!item) {
    return (
      <SafeAreaView style={screen.container}>
        <ScreenHeader title="Stock" onBack={() => navigation.goBack()} />
        <EmptyState icon="cube-outline" title="This item no longer exists" />
      </SafeAreaView>
    );
  }

  const { entries, avgCost } = getItemLedger(biz, item);
  const stock = item.stock || 0;
  const unit  = item.unit || 'units';
  const value = entries[entries.length - 1]?.runningValue || 0;

  const getCaption = () => {
    if (stock < 0) return 'Sold more than you had. Add the missing bill.';
    return stock === 0 ? 'Out of stock' : `Worth ${biz.meta?.currency || 'PKR'} ${formatExact(value)}`;
  };

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader
        title={item.name}
        onBack={() => navigation.goBack()}
        action={{
          label: 'Edit', icon: 'create-outline',
          onPress: () => navigation.navigate('ItemForm', { businessId, itemId }),
        }}
      />
      <History
        title="Movements"
        empty="Nothing yet. Bills and invoices with this item show here."
        entries={[...entries].reverse()}
        header={
          <>
            <Headline label="In stock" value={`${formatExact(stock)} ${unit}`} caption={getCaption()} />
            <Section title="Prices">
              <Row label="Average cost" sub="Worked out from your bills" value={formatExact(avgCost)} />
              <Row label="Sale price" value={formatExact(item.salePrice)} />
              <Row label="Purchase price" value={formatExact(item.purchasePrice || item.costPrice)} />
            </Section>
          </>
        }
        renderEntry={entry => (
          <Row
            label={entry.description}
            sub={[
              formatDay(dayOf(entry.date)),
              entry.party !== entry.description && entry.party,
              entry.unitCost > 0 && `Cost ${formatExact(entry.unitCost)} each`,
            ].filter(Boolean).join(' · ')}
            value={getChange(entry)}
            valueSub={`${formatExact(entry.runningQty)} left`}
          />
        )}
      />
    </SafeAreaView>
  );
}
