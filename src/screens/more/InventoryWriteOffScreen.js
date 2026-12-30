import React, { useState, useCallback } from 'react';
import { View, FlatList, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  CardLinks, EmptyState, Headline, ListCard, NewButton, ScreenHeader, formatExact, screen,
} from '../../components/ScreenParts';
import {
  Field, FormCard, FormScroll, SelectField, SelectList, SideBySide,
} from '../../components/FormParts';
import DateField from '../../components/DateField';
import ModalSheet from '../../components/ModalSheet';
import { loadBusiness, saveBusiness, generateId } from '../../data/BusinessStore';
import { formatDay, todayString } from '../../data/dates';
import { getItemLedger } from '../../data/inventoryCost';
import { orAlert } from '../../components/orAlert';

const WriteOffSheet = ({ biz, onClose, onSaved }) => {
  const [item, setItem]         = useState(null);
  const [choosing, setChoosing] = useState(false);
  const [qty, setQty]           = useState('');
  const [date, setDate]         = useState(todayString());
  const [reason, setReason]     = useState('');
  const [saving, setSaving]     = useState(false);

  const quantity = parseFloat(qty) || 0;
  const cost     = item ? getItemLedger(biz, item, date).avgCost : 0;
  const amount   = Math.round(quantity * cost * 100) / 100;

  const handleSave = async () => {
    if (!item) {
      Alert.alert('Choose an item', 'Which item was damaged or lost?');
      return;
    }
    if (!(quantity > 0)) {
      Alert.alert('Quantity required', 'Enter a quantity more than zero.');
      return;
    }
    if (quantity > (item.stock || 0)) {
      Alert.alert('Not enough stock', `Only ${item.stock || 0} in stock.`);
      return;
    }
    if (!date) {
      Alert.alert('Date required', 'When did this happen?');
      return;
    }
    setSaving(true);
    try {
      onSaved(await saveBusiness({
        ...biz,
        inventoryWriteOffs: [...(biz.inventoryWriteOffs || []), {
          id: generateId(), itemId: item.id, itemName: item.name,
          qty: quantity, costPrice: cost, amount,
          reason: reason.trim(), date, createdAt: new Date().toISOString(),
        }],
      }));
    } catch (e) {
      Alert.alert('Error', 'Could not save the write-off.');
      setSaving(false);
    }
  };

  // The item list replaces the form: iOS can't open a second sheet over this one
  if (choosing) {
    return (
      <ModalSheet visible onClose={() => setChoosing(false)} title="Which item?">
        <SelectList
          options={(biz.items || []).map(i => ({ id: i.id, label: i.name, sub: `${i.stock || 0} in stock`, item: i }))}
          onSelect={option => { setItem(option.item); setChoosing(false); }}
          empty="No items yet. Add them under Stock."
        />
      </ModalSheet>
    );
  }

  return (
    <ModalSheet
      visible
      onClose={onClose}
      title="New write-off"
      rightAction={handleSave}
      rightActionLoading={saving}
    >
      <FormScroll>
        <FormCard>
          <SelectField label="Item" value={item?.name} placeholder="Choose an item" onPress={() => setChoosing(true)} />
          <SideBySide>
            <Field
              label="Quantity"
              value={qty}
              onChangeText={setQty}
              placeholder="0"
              keyboardType="numeric"
              hint={item ? `${item.stock || 0} in stock` : null}
            />
            <DateField compact label="Date" value={date} onChange={setDate} dateFormat={biz.settings?.dateFormat} />
          </SideBySide>
          <Field
            label="Reason"
            value={reason}
            onChangeText={setReason}
            placeholder="e.g. Damaged, expired, lost"
            hint={amount ? `Recorded as a loss of ${formatExact(amount)}` : null}
          />
        </FormCard>
      </FormScroll>
    </ModalSheet>
  );
};

export default function InventoryWriteOffScreen({ route, navigation }) {
  const businessId = route?.params?.businessId;
  const [biz, setBiz]       = useState(null);
  const [adding, setAdding] = useState(false);

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  if (!biz) return <View style={screen.container} />;

  const writeOffs = [...(biz.inventoryWriteOffs || [])]
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const handleReverse = (writeOff) => {
    Alert.alert('Reverse write-off', 'The stock comes back and the loss is removed from your reports.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reverse', style: 'destructive',
        onPress: orAlert(async () => setBiz(await saveBusiness({
          ...biz, inventoryWriteOffs: biz.inventoryWriteOffs.filter(w => w.id !== writeOff.id),
        }))),
      },
    ]);
  };

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader title="Stock write-offs" onBack={() => navigation.goBack()} />
      <FlatList
        data={writeOffs}
        keyExtractor={w => w.id}
        contentContainerStyle={screen.listContent}
        ListHeaderComponent={writeOffs.length ? (
          <Headline
            label="Total written off"
            value={`${biz.meta?.currency || 'PKR'} ${formatExact(writeOffs.reduce((sum, w) => sum + (w.amount || 0), 0))}`}
            caption="Damaged, expired or lost stock"
          />
        ) : null}
        ListEmptyComponent={
          <EmptyState icon="alert-circle-outline" title="No write-offs yet" text="Record stock that was damaged, expired or lost" />
        }
        renderItem={({ item }) => (
          <ListCard
            title={`${item.itemName} × ${item.qty}`}
            sub={formatDay(item.date)}
            extra={item.reason}
            value={formatExact(item.amount)}
          >
            <CardLinks links={[
              { label: 'Reverse', icon: 'refresh-outline', danger: true, onPress: () => handleReverse(item) },
            ]} />
          </ListCard>
        )}
      />
      <NewButton label="New write-off" onPress={() => setAdding(true)} />
      {adding ? (
        <WriteOffSheet
          biz={biz}
          onClose={() => setAdding(false)}
          onSaved={(saved) => { setBiz(saved); setAdding(false); }}
        />
      ) : null}
    </SafeAreaView>
  );
}
