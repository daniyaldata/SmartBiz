import React, { useState, useCallback } from 'react';
import { View, FlatList, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  CardLinks, EmptyState, ListCard, NewButton, Row, ScreenHeader, formatExact, screen,
} from '../../components/ScreenParts';
import JournalSheet from '../../components/JournalSheet';
import { deleteJournalEntry, loadBusiness } from '../../data/BusinessStore';
import { formatDay } from '../../data/dates';
import { orAlert } from '../../components/orAlert';

export default function JournalEntriesScreen({ route, navigation }) {
  const businessId = route?.params?.businessId;
  const [biz, setBiz]   = useState(null);
  const [form, setForm] = useState(null); // {} for a new entry, or { entry, copy }

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  if (!biz) return <View style={screen.container} />;

  const entries = [...(biz.journalEntries || [])]
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const handleDelete = (entry) => {
    Alert.alert('Delete entry', 'Balances and reports go back to how they were without it.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: orAlert(async () => setBiz(await deleteJournalEntry(biz, entry.id))) },
    ]);
  };

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader title="Journal entries" onBack={() => navigation.goBack()} />
      <FlatList
        data={entries}
        keyExtractor={e => e.id}
        contentContainerStyle={screen.listContent}
        ListEmptyComponent={
          <EmptyState
            icon="book-outline"
            title="No journal entries yet"
            text="Use these for things that aren't an invoice or a payment, such as depreciation"
          />
        }
        renderItem={({ item }) => (
          <ListCard title={item.description} sub={formatDay(item.date)} value={formatExact(item.totalAmount)}>
            <View style={{ marginTop: 10 }}>
              {(item.lines || []).map((line, i) => (
                <Row
                  key={i}
                  label={line.accountName}
                  value={formatExact(line.debit || line.credit)}
                  valueSub={line.debit > 0 ? 'Debit' : 'Credit'}
                />
              ))}
            </View>
            <CardLinks links={[
              { label: 'Edit', icon: 'create-outline', onPress: () => setForm({ entry: item }) },
              { label: 'Copy', icon: 'copy-outline', onPress: () => setForm({ entry: item, copy: true }) },
              { label: 'Delete', icon: 'trash-outline', danger: true, onPress: () => handleDelete(item) },
            ]} />
          </ListCard>
        )}
      />
      <NewButton label="New entry" onPress={() => setForm({})} />
      {form ? (
        <JournalSheet
          biz={biz}
          {...form}
          onClose={() => setForm(null)}
          onSaved={(saved) => { setBiz(saved); setForm(null); }}
        />
      ) : null}
    </SafeAreaView>
  );
}
