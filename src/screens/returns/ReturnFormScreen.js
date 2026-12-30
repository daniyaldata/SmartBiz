import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput,
  TouchableOpacity, Alert, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { loadBusiness, saveBusiness, generateId } from '../../data/BusinessStore';
import { nextNumber } from '../../data/accounting';
import {
  RETURN_TYPES, getReturnableLines, getReturnError, priceReturn,
} from '../../data/returns';
import { getTaxSettings } from '../../data/pricing';
import { todayString } from '../../data/dates';
import { CheckRow } from '../../components/PricingFields';
import DateField from '../../components/DateField';
import { colors } from '../../theme/colors';

export default function ReturnFormScreen({ route, navigation }) {
  const { businessId, type, invoiceId } = route.params;
  const kind = RETURN_TYPES[type];

  const [biz, setBiz]               = useState(null);
  const [quantities, setQuantities] = useState({});
  const [date, setDate]             = useState(todayString());
  const [reason, setReason]         = useState('');
  const [restock, setRestock]       = useState(true);
  const [saving, setSaving]         = useState(false);

  useEffect(() => {
    loadBusiness(businessId).then(setBiz);
  }, [businessId]);

  const invoice = biz?.[kind.invoices]?.find(i => i.id === invoiceId);
  if (!invoice) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const cur    = biz.meta?.currency || 'PKR';
  const lines  = getReturnableLines(biz, type, invoice);
  const priced = priceReturn(biz, type, invoice, quantities);

  const returnAll = () =>
    setQuantities(Object.fromEntries(lines.map(l => [l.lineIndex, String(l.left)])));

  const handleSave = async () => {
    const error = getReturnError(biz, type, invoice, { quantities, date });
    if (error) {
      Alert.alert('Check the return', error);
      return;
    }
    setSaving(true);
    try {
      const ret = {
        id: generateId(),
        number: nextNumber(biz[kind.list]),
        date,
        invoiceId,
        invoiceNumber: invoice.number,
        [kind.partyId]: invoice[kind.partyId],
        [kind.partyName]: invoice[kind.partyName],
        ...priced,
        taxClaimable: invoice.taxClaimable !== false,
        ...(type === 'sales' ? { restock } : {}),
        reason: reason.trim(),
        createdAt: new Date().toISOString(),
      };
      await saveBusiness({ ...biz, [kind.list]: [...(biz[kind.list] || []), ret] });
      navigation.replace('ReturnView', { businessId, type, returnId: ret.id });
    } catch (e) {
      Alert.alert('Error', 'Could not save the return.');
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="close" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>New {kind.title}</Text>
        <TouchableOpacity onPress={handleSave} disabled={saving}>
          {saving
            ? <ActivityIndicator size="small" color={colors.primary} />
            : <Text style={styles.saveBtn}>Save</Text>}
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}>
          {invoice[kind.partyName]} · {kind.invoicePrefix}-{invoice.number}
        </Text>

        <DateField
          label="Return date"
          value={date}
          onChange={setDate}
          dateFormat={biz.settings?.dateFormat}
        />

        <View style={styles.itemsHeader}>
          <Text style={styles.label}>How many are coming back?</Text>
          <TouchableOpacity onPress={returnAll}>
            <Text style={styles.link}>Return all</Text>
          </TouchableOpacity>
        </View>
        {lines.map(line => (
          <View key={line.lineIndex} style={styles.lineCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lineName}>{line.description}</Text>
              <Text style={styles.lineSub}>
                {line.left} of {line.qty} can be returned
              </Text>
            </View>
            <TextInput
              style={[styles.input, styles.qtyInput]}
              placeholder="0"
              placeholderTextColor={colors.textTertiary}
              value={quantities[line.lineIndex] || ''}
              onChangeText={v => setQuantities(prev => ({ ...prev, [line.lineIndex]: v }))}
              keyboardType="numeric"
              editable={line.left > 0}
            />
          </View>
        ))}

        {type === 'sales' ? (
          <CheckRow
            label="Put the items back in stock (untick if they are damaged)"
            checked={restock}
            onPress={() => setRestock(!restock)}
          />
        ) : null}

        <Text style={styles.label}>Reason</Text>
        <TextInput
          style={styles.input}
          placeholder="Optional, e.g. wrong size"
          placeholderTextColor={colors.textTertiary}
          value={reason}
          onChangeText={setReason}
        />

        <View style={styles.totals}>
          {priced.tax ? (
            <View style={styles.totalRow}>
              <Text style={styles.lineSub}>Includes {getTaxSettings(biz).name}</Text>
              <Text style={styles.lineSub}>{cur} {priced.tax.toLocaleString()}</Text>
            </View>
          ) : null}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>{kind.note} total</Text>
            <Text style={styles.totalValue}>{cur} {priced.total.toLocaleString()}</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  headerTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
  saveBtn: { fontSize: 16, color: colors.primary, fontWeight: '700' },
  form: { padding: 16, paddingBottom: 48 },
  intro: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  label: {
    fontSize: 12, fontWeight: '700', color: colors.textSecondary,
    textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 7, marginTop: 16,
  },
  itemsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  link: { fontSize: 13, color: colors.primary, fontWeight: '600', marginBottom: 7 },
  lineCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    borderWidth: 1, borderColor: colors.border, borderRadius: 12,
    padding: 12, marginBottom: 10, backgroundColor: colors.background,
  },
  lineName: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  lineSub: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  input: {
    borderWidth: 1.5, borderColor: colors.border, borderRadius: 11,
    paddingHorizontal: 13, paddingVertical: 11, fontSize: 15,
    color: colors.textPrimary, backgroundColor: '#fff',
  },
  qtyInput: { width: 80, textAlign: 'center' },
  totals: { borderTopWidth: 1.5, borderTopColor: colors.border, marginTop: 20, paddingTop: 12 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  totalLabel: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  totalValue: { fontSize: 20, fontWeight: '700', color: colors.primary },
});
