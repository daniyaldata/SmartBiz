import React, { useState, useCallback } from 'react';
import { View, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  EmptyState, Headline, ListCard, NewButton, ScreenHeader, SearchBar, formatExact, screen,
} from './ScreenParts';
import { loadBusiness } from '../data/BusinessStore';
import { getPartyBalance } from '../data/accounting';
import { PARTY_TYPES } from '../data/partyTypes';

export default function PartyList({ type, route, navigation }) {
  const businessId = route?.params?.businessId;
  const kind = PARTY_TYPES[type];
  const [biz, setBiz]       = useState(null);
  const [search, setSearch] = useState('');

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  if (!biz) return <View style={screen.container} />;

  const cur     = biz.meta?.currency || 'PKR';
  const parties = (biz[kind.list] || [])
    .map(p => ({ ...p, balance: getPartyBalance(biz, type, p.id) }))
    .sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
  const owing = parties.filter(p => p.balance > 0);
  const text  = search.trim().toLowerCase();
  const shown = parties.filter(p => `${p.displayName} ${p.phone || ''}`.toLowerCase().includes(text));

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader title={kind.title} onBack={() => navigation.goBack()} />
      <FlatList
        data={shown}
        keyExtractor={p => p.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={screen.listContent}
        ListHeaderComponent={parties.length ? (
          <View style={{ gap: 12 }}>
            <Headline
              label={kind.owedTotal}
              value={`${cur} ${formatExact(owing.reduce((sum, p) => sum + p.balance, 0))}`}
              caption={`${owing.length} of ${parties.length} ${kind.noun}${parties.length === 1 ? '' : 's'}`}
            />
            <SearchBar value={search} onChange={setSearch} placeholder={`Search ${kind.noun}s`} />
          </View>
        ) : null}
        ListEmptyComponent={
          <EmptyState
            icon="people-outline"
            title={parties.length ? 'No matches' : `No ${kind.noun}s yet`}
            text={parties.length ? null : `Tap New ${kind.noun} to add your first one`}
          />
        }
        renderItem={({ item }) => (
          <ListCard
            title={item.displayName}
            sub={item.phone}
            value={item.balance ? formatExact(Math.abs(item.balance)) : undefined}
            note={item.balance > 0 ? kind.owed : item.balance < 0 ? kind.credit : 'Settled'}
            onPress={() => navigation.navigate(kind.ledgerRoute, { businessId, [kind.idParam]: item.id })}
          />
        )}
      />
      <NewButton
        label={`New ${kind.noun}`}
        onPress={() => navigation.navigate(kind.formRoute, { businessId })}
      />
    </SafeAreaView>
  );
}
