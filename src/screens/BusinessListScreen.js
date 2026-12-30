import React, { useState, useCallback } from 'react';
import { View, FlatList, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  EmptyState, HeaderButton, ListCard, NewButton, TabHeader, screen,
} from '../components/ScreenParts';
import useRestore from '../components/useRestore';
import { getBusinessIndex, loadBusiness } from '../data/BusinessStore';
import { reportError } from '../data/crashReports';
import { dayOf, formatDay } from '../data/dates';

export default function BusinessListScreen({ navigation }) {
  const [businesses, setBusinesses] = useState([]);
  const [opening, setOpening] = useState(false);
  const refresh = useCallback(() => {
    getBusinessIndex().then(setBusinesses).catch(e => Alert.alert('Could not open your businesses', e.message));
  }, []);
  const restore = useRestore(refresh);

  useFocusEffect(refresh);

  // Loads it first, so that one that can't be read never opens as an empty page
  const open = async (business) => {
    if (opening) return;
    setOpening(true);
    let loaded = null;
    try {
      loaded = business.unreadable ? null : await loadBusiness(business.id);
    } catch (e) {
      reportError(e, 'Could not open a business');
    }
    setOpening(false);
    if (!loaded) {
      Alert.alert(
        'Could not open this business',
        'Its data could not be read. Nothing was deleted. Close SmartBiz and open it again, or restore your latest backup.'
      );
      return;
    }
    navigation.reset({ index: 0, routes: [{ name: 'Main', params: { businessId: business.id } }] });
  };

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
            sub={item.unreadable ? 'Could not be opened' : `Last changed ${formatDay(dayOf(item.updatedAt))}`}
            onPress={() => open(item)}
          />
        )}
      />
      <NewButton label="New business" onPress={() => navigation.navigate('CreateBusiness')} />
      <View>{restore.sheet}</View>
    </SafeAreaView>
  );
}
