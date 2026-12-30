import React, { useState, useCallback } from 'react';
import { View, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  EmptyState, Headline, ListCard, ScreenHeader, formatExact, screen,
} from '../../components/ScreenParts';
import { loadBusiness } from '../../data/BusinessStore';
import { formatDay } from '../../data/dates';
import { RETURN_TYPES } from '../../data/returns';

export default function ReturnsScreen({ route, navigation }) {
  const { businessId, type } = route.params;
  const kind = RETURN_TYPES[type];
  const [biz, setBiz] = useState(null);

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  if (!biz) return <View style={screen.container} />;

  const returns = [...(biz[kind.list] || [])]
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader title={`${kind.title}s`} onBack={() => navigation.goBack()} />
      <FlatList
        data={returns}
        keyExtractor={r => r.id}
        contentContainerStyle={screen.listContent}
        ListHeaderComponent={returns.length ? (
          <Headline
            label="Total returned"
            value={`${biz.meta?.currency || 'PKR'} ${formatExact(returns.reduce((sum, r) => sum + r.total, 0))}`}
            caption={`${returns.length} ${kind.note.toLowerCase()}${returns.length === 1 ? '' : 's'}`}
          />
        ) : null}
        ListEmptyComponent={
          <EmptyState
            icon="return-down-back-outline"
            title="No returns yet"
            text={`To record one, open the ${type === 'sales' ? 'invoice' : 'bill'} and tap Return`}
          />
        }
        renderItem={({ item }) => (
          <ListCard
            title={item[kind.partyName] || kind.partyLabel}
            sub={`${kind.prefix}-${item.number} · ${formatDay(item.date)}`}
            extra={`From ${kind.invoicePrefix}-${item.invoiceNumber}`}
            value={formatExact(item.total)}
            onPress={() => navigation.navigate('ReturnView', { businessId, type, returnId: item.id })}
          />
        )}
      />
    </SafeAreaView>
  );
}
