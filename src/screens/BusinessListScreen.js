import React, { useState, useCallback } from 'react';
import { View, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  EmptyState, HeaderButton, ListCard, NewButton, TabHeader, screen,
} from '../components/ScreenParts';
import useRestore from '../components/useRestore';
import { getBusinessIndex } from '../data/BusinessStore';
import { dayOf, formatDay } from '../data/dates';

export default function BusinessListScreen({ navigation }) {
  const [businesses, setBusinesses] = useState([]);
  const refresh = useCallback(() => { getBusinessIndex().then(setBusinesses); }, []);
  const restore = useRestore(refresh);

  useFocusEffect(refresh);

  const open = (business) => navigation.reset({
    index: 0,
    routes: [{ name: 'Main', params: { businessId: business.id } }],
  });

  return (
    <SafeAreaView style={screen.container}>
      <TabHeader title="Your businesses">
        <HeaderButton
          label="Restore"
          icon="cloud-download-outline"
          onPress={restore.start}
          loading={restore.busy}
        />
      </TabHeader>
      <FlatList
        data={businesses}
        keyExtractor={b => b.id}
        contentContainerStyle={screen.listContent}
        ListEmptyComponent={
          <EmptyState
            icon="business-outline"
            title="No businesses yet"
            text="Tap New business to start, or Restore to open a backup"
          />
        }
        renderItem={({ item }) => (
          <ListCard
            title={item.name}
            sub={`Last changed ${formatDay(dayOf(item.updatedAt))}`}
            onPress={() => open(item)}
          />
        )}
      />
      <NewButton label="New business" onPress={() => navigation.navigate('CreateBusiness')} />
      <View>{restore.sheet}</View>
    </SafeAreaView>
  );
}
