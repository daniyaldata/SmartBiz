import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import {
  loadBusiness, saveBusiness, getCustomerBalance, getSupplierBalance,
} from '../../data/BusinessStore';
import { RETURN_TYPES } from '../../data/returns';
import { getTaxSettings } from '../../data/pricing';
import { generateReturnPdf } from '../../data/PdfGenerator';
import { colors } from '../../theme/colors';

export default function ReturnViewScreen({ route, navigation }) {
  const { businessId, type, returnId } = route.params;
  const kind = RETURN_TYPES[type];
  const [biz, setBiz] = useState(null);

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  const ret = biz?.[kind.list]?.find(r => r.id === returnId);
  if (!ret) return <View style={styles.container} />;

  const cur     = biz.meta?.currency || 'PKR';
  const isSales = type === 'sales';
  const partyId = ret[kind.partyId];
  const balance = isSales ? getCustomerBalance(biz, partyId) : getSupplierBalance(biz, partyId);
  // A negative balance means they are in credit, so money can be given back
  const refundable = Math.min(ret.total, Math.max(0, -balance));

  const handleRefund = () =>
    navigation.navigate('TransactionForm', {
      businessId,
      defaultType: isSales ? 'payment' : 'receipt',
      [isSales ? 'prefillCustomerId' : 'prefillSupplierId']: partyId,
      prefillAmount: refundable.toString(),
    });

  const handleShare = async () => {
    try {
      await generateReturnPdf(ret, biz, type);
    } catch (e) {
      Alert.alert('Error', 'Could not generate PDF: ' + e.message);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete return',
      'This puts the stock, balances and reports back to how they were before the return.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: async () => {
            await saveBusiness({ ...biz, [kind.list]: biz[kind.list].filter(r => r.id !== returnId) });
            navigation.goBack();
          },
        },
      ]
    );
  };

  const Detail = ({ label, value }) => (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{kind.note} {kind.prefix}-{ret.number}</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Detail label={kind.partyLabel} value={ret[kind.partyName]} />
          <Detail label="Date" value={new Date(ret.date).toLocaleDateString()} />
          <Detail label="Invoice" value={`${kind.invoicePrefix}-${ret.invoiceNumber}`} />
          {isSales ? (
            <Detail label="Back in stock" value={ret.restock === false ? 'No' : 'Yes'} />
          ) : null}
          {ret.reason ? <Detail label="Reason" value={ret.reason} /> : null}
        </View>

        <View style={styles.card}>
          {ret.lines.map(line => (
            <Detail
              key={line.lineIndex}
              label={`${line.description} × ${line.qty}`}
              value={(Math.round(line.net * 100) / 100).toLocaleString()}
            />
          ))}
          {ret.tax ? <Detail label={getTaxSettings(biz).name} value={ret.tax.toLocaleString()} /> : null}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue}>{cur} {ret.total.toLocaleString()}</Text>
          </View>
        </View>

        <TouchableOpacity style={styles.primaryBtn} onPress={handleShare}>
          <Ionicons name="share-outline" size={20} color="#fff" />
          <Text style={styles.primaryBtnText}>Share {kind.note} PDF</Text>
        </TouchableOpacity>

        {refundable > 0 ? (
          <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: '#10B981' }]} onPress={handleRefund}>
            <Ionicons name="cash-outline" size={20} color="#fff" />
            <Text style={styles.primaryBtnText}>
              {isSales ? 'Refund' : 'Record refund of'} {cur} {refundable.toLocaleString()}
            </Text>
          </TouchableOpacity>
        ) : null}

        <TouchableOpacity style={styles.deleteBtn} onPress={handleDelete}>
          <Ionicons name="trash-outline" size={18} color={colors.danger} />
          <Text style={styles.deleteBtnText}>Delete Return</Text>
        </TouchableOpacity>
      </ScrollView>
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
  headerTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
  content: { padding: 16, gap: 12, paddingBottom: 48 },
  card: {
    backgroundColor: '#fff', borderRadius: 14, padding: 16,
    shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, elevation: 1,
  },
  row: {
    flexDirection: 'row', justifyContent: 'space-between', gap: 12,
    paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  rowLabel: { flex: 1, fontSize: 14, color: colors.textSecondary },
  rowValue: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 12 },
  totalLabel: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  totalValue: { fontSize: 18, fontWeight: '700', color: colors.primary },
  primaryBtn: {
    backgroundColor: colors.primary, borderRadius: 13, paddingVertical: 15,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  deleteBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    borderWidth: 1.5, borderColor: colors.danger, borderRadius: 13, paddingVertical: 14,
  },
  deleteBtnText: { color: colors.danger, fontSize: 15, fontWeight: '600' },
});
