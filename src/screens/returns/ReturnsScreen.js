import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { loadBusiness } from '../../data/BusinessStore';
import { RETURN_TYPES } from '../../data/returns';
import { colors } from '../../theme/colors';

export default function ReturnsScreen({ route, navigation }) {
  const { businessId, type } = route.params;
  const kind = RETURN_TYPES[type];
  const [biz, setBiz] = useState(null);

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  const returns = [...(biz?.[kind.list] || [])]
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>{kind.title}s</Text>
        <View style={{ width: 22 }} />
      </View>

      <FlatList
        data={returns}
        keyExtractor={r => r.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="return-down-back-outline" size={52} color={colors.textTertiary} />
            <Text style={styles.emptyTitle}>No returns yet</Text>
            <Text style={styles.emptySub}>
              To record one, open the invoice and tap Return Items
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            onPress={() => navigation.navigate('ReturnView', { businessId, type, returnId: item.id })}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.cardNum}>{kind.prefix}-{item.number}</Text>
              <Text style={styles.cardSub}>
                {item[kind.partyName]} · {kind.invoicePrefix}-{item.invoiceNumber}
              </Text>
              <Text style={styles.cardSub}>{new Date(item.date).toLocaleDateString()}</Text>
            </View>
            <Text style={styles.cardTotal}>
              {biz.meta?.currency || 'PKR'} {item.total.toLocaleString()}
            </Text>
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 14,
    backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  title: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
  list: { padding: 16, gap: 10, paddingBottom: 48 },
  card: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
    backgroundColor: '#fff', borderRadius: 14, padding: 14,
    shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, elevation: 1,
  },
  cardNum: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  cardSub: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  cardTotal: { fontSize: 16, fontWeight: '700', color: colors.primary },
  emptyBox: { alignItems: 'center', paddingTop: 80, gap: 10, paddingHorizontal: 40 },
  emptyTitle: { fontSize: 17, fontWeight: '600', color: colors.textSecondary },
  emptySub: { fontSize: 13, color: colors.textTertiary, textAlign: 'center' },
});
