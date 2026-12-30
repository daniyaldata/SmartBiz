import React, { useState, useCallback } from 'react';
import { View, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  EmptyState, Headline, ListCard, NewButton, ScreenHeader, SearchBar, formatExact, screen,
} from '../../components/ScreenParts';
import { loadBusiness } from '../../data/BusinessStore';
import { getAllItemLedgers } from '../../data/inventoryCost';

const getStockBadge = (stock) => {
  if (stock < 0) return { label: 'Oversold', tone: 'bad' };
  return stock === 0 ? { label: 'Out of stock', tone: 'warning' } : null;
};

export default function InventoryScreen({ route, navigation }) {
  const businessId = route?.params?.businessId;
  const [biz, setBiz]       = useState(null);
  const [search, setSearch] = useState('');

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  if (!biz) return <View style={screen.container} />;

  const items = [...(biz.items || [])].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const value = [...getAllItemLedgers(biz).values()]
    .reduce((sum, { entries }) => sum + (entries[entries.length - 1]?.runningValue || 0), 0);
  const toOrder = items.filter(i => (i.stock || 0) <= 0).length;
  const text    = search.trim().toLowerCase();
  const shown   = items.filter(i => `${i.name} ${i.sku || ''}`.toLowerCase().includes(text));

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader title="Stock" onBack={() => navigation.goBack()} />
      <FlatList
        data={shown}
        keyExtractor={i => i.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={screen.listContent}
        ListHeaderComponent={items.length ? (
          <View style={{ gap: 12 }}>
            <Headline
              label="Stock value"
              value={`${biz.meta?.currency || 'PKR'} ${formatExact(value)}`}
              caption="At weighted average cost"
              stats={[
                { label: 'Items', value: String(items.length) },
                { label: 'Out of stock', value: String(toOrder) },
              ]}
            />
            <SearchBar value={search} onChange={setSearch} placeholder="Search items" />
          </View>
        ) : null}
        ListEmptyComponent={
          <EmptyState
            icon="cube-outline"
            title={items.length ? 'No matches' : 'No items yet'}
            text={items.length ? null : 'Tap New item to add something you buy or sell'}
          />
        }
        renderItem={({ item }) => (
          <ListCard
            title={item.name}
            sub={`Sells for ${formatExact(item.salePrice)}`}
            value={`${item.stock || 0} ${item.unit || 'units'}`}
            badge={getStockBadge(item.stock || 0)}
            onPress={() => navigation.navigate('InventoryLedger', { businessId, itemId: item.id })}
          />
        )}
      />
      <NewButton label="New item" onPress={() => navigation.navigate('ItemForm', { businessId })} />
    </SafeAreaView>
  );
}
