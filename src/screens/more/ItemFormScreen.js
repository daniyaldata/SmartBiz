import React, { useState, useEffect } from 'react';
import { View, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DeleteButton, ScreenHeader, formatExact, screen } from '../../components/ScreenParts';
import { Field, FormCard, FormScroll, SideBySide } from '../../components/FormParts';
import { loadBusiness, saveBusiness, generateId } from '../../data/BusinessStore';
import { isInUse } from '../../data/accounting';
import { orAlert } from '../../components/orAlert';

const EMPTY = {
  name: '', description: '', unit: '', sku: '',
  salePrice: '', purchasePrice: '', openingStock: '', openingStockRate: '',
};

export default function ItemFormScreen({ route, navigation }) {
  const { businessId, itemId } = route?.params || {};
  const [biz, setBiz]       = useState(null);
  const [values, setValues] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadBusiness(businessId).then(b => {
      setBiz(b);
      const item = b?.items?.find(i => i.id === itemId);
      if (item) {
        // Older items only have costPrice
        const saved = {
          ...item,
          purchasePrice:    item.purchasePrice || item.costPrice,
          openingStockRate: item.openingStockRate || item.costPrice,
        };
        setValues(Object.fromEntries(
          Object.keys(EMPTY).map(key => [key, saved[key] ? String(saved[key]) : ''])
        ));
      }
    });
  }, [businessId, itemId]);

  if (!biz) return <View style={screen.container} />;

  const existing = biz.items?.find(i => i.id === itemId);
  const number   = (key) => parseFloat(values[key]) || 0;
  const openingValue = number('openingStock') * number('openingStockRate');
  const bind = (key) => ({
    value: values[key],
    onChangeText: (text) => setValues(prev => ({ ...prev, [key]: text })),
  });

  const handleSave = async () => {
    if (!values.name.trim()) {
      Alert.alert('Name required', 'What is this item called?');
      return;
    }
    setSaving(true);
    try {
      const item = {
        id:                itemId || generateId(),
        name:              values.name.trim(),
        description:       values.description.trim(),
        unit:              values.unit.trim(),
        sku:               values.sku.trim(),
        salePrice:         number('salePrice'),
        purchasePrice:     number('purchasePrice'),
        costPrice:         number('purchasePrice'), // name used by older versions
        openingStock:      number('openingStock'),
        openingStockRate:  number('openingStockRate'),
        openingStockValue: openingValue,
        // Stock is worked out from the item's history when saved
        stock:             existing?.stock || 0,
        createdAt:         existing?.createdAt || new Date().toISOString(),
      };
      await saveBusiness({
        ...biz,
        items: existing
          ? biz.items.map(i => (i.id === itemId ? item : i))
          : [...(biz.items || []), item],
      });
      navigation.goBack();
    } catch (e) {
      Alert.alert('Error', 'Could not save the item: ' + e.message);
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (isInUse(biz, itemId)) {
      Alert.alert('Cannot delete', 'This item is used in invoices, write-offs or journals. Deleting it would make your reports wrong.');
      return;
    }
    Alert.alert('Delete item', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: orAlert(async () => {
          await saveBusiness({ ...biz, items: biz.items.filter(i => i.id !== itemId) });
          navigation.pop(2); // the page behind this one was its history
        }),
      },
    ]);
  };

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader
        title={existing ? 'Edit item' : 'New item'}
        backIcon="close"
        onBack={() => navigation.goBack()}
        action={{ label: 'Save', onPress: handleSave, loading: saving, primary: true }}
      />
      <FormScroll>
        <FormCard>
          <Field label="Item name" placeholder="e.g. Basmati Rice" {...bind('name')} />
          <Field label="Description" placeholder="Optional" {...bind('description')} />
          <SideBySide>
            <Field label="Unit" placeholder="kg, pcs, ltr" {...bind('unit')} />
            <Field label="Code" placeholder="Optional" {...bind('sku')} />
          </SideBySide>
        </FormCard>
        <FormCard title="Usual prices" hint="Filled in for you on new invoices and bills. Changing them doesn't affect old ones.">
          <SideBySide>
            <Field label="Sale price" placeholder="0" keyboardType="numeric" {...bind('salePrice')} />
            <Field label="Purchase price" placeholder="0" keyboardType="numeric" {...bind('purchasePrice')} />
          </SideBySide>
        </FormCard>
        <FormCard title="Opening stock" hint="What you had when you started using SmartBiz. Leave empty if none.">
          <SideBySide>
            <Field label="Quantity" placeholder="0" keyboardType="numeric" {...bind('openingStock')} />
            <Field
              label="Cost of each"
              placeholder="0"
              keyboardType="numeric"
              hint={openingValue ? `Worth ${formatExact(openingValue)} in total` : null}
              {...bind('openingStockRate')}
            />
          </SideBySide>
        </FormCard>
        {existing ? <DeleteButton label="Delete item" onPress={handleDelete} /> : null}
      </FormScroll>
    </SafeAreaView>
  );
}
