import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput,
  TouchableOpacity, Alert, ActivityIndicator, FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { DeleteButton, ScreenHeader, formatExact, screen } from './ScreenParts';
import { LinePricing, DocumentPricing } from './PricingFields';
import ModalSheet from './ModalSheet';
import DateField from './DateField';
import { loadBusiness, saveBusiness, generateId } from '../data/BusinessStore';
import { nextNumber } from '../data/accounting';
import { todayString } from '../data/dates';
import { createItemFinder } from '../data/inventoryCost';
import { INVOICE_TYPES } from '../data/invoiceTypes';
import {
  getPricing, getPricingError, getTerms, newLine, newTerms,
} from '../data/pricing';
import { colors } from '../theme/colors';

// Items that would go below zero stock, as text to show the user
const getStockWarnings = (biz, lines, oldLines) => {
  const findItem = createItemFinder(biz);
  const needed   = new Map();
  const count = (list, sign) => list.forEach(line => {
    const item = findItem(line);
    if (item) needed.set(item, (needed.get(item) || 0) + sign * (parseFloat(line.qty) || 0));
  });
  count(lines, 1);
  count(oldLines, -1); // already taken out of stock when first saved
  return [...needed]
    .filter(([item, qty]) => qty > 0 && qty > (item.stock || 0))
    .map(([item, qty]) => `${item.name}: need ${qty}, only ${item.stock || 0} in stock`);
};

export default function InvoiceForm({ type, route, navigation }) {
  const { businessId, invoiceId } = route?.params || {};
  const kind = INVOICE_TYPES[type];

  const [biz, setBiz]         = useState(null);
  const [saving, setSaving]   = useState(false);
  const [party, setParty]     = useState(null);
  const [date, setDate]       = useState(todayString());
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes]     = useState('');
  const [lines, setLines]     = useState([]);
  const [terms, setTerms]     = useState(newTerms());
  const [choosingParty, setChoosingParty] = useState(false);
  const [itemLineId, setItemLineId]       = useState(null); // line choosing a stock item

  useEffect(() => {
    loadBusiness(businessId).then(b => {
      setBiz(b);
      const invoice = b?.[kind.list]?.find(i => i.id === invoiceId);
      setLines(invoice?.lines?.length ? invoice.lines : [newLine(b, generateId())]);
      setTerms(invoice ? getTerms(invoice) : newTerms(b));
      if (invoice) {
        setParty(b[kind.parties]?.find(p => p.id === invoice[kind.partyId]) || null);
        setDate(invoice.date || '');
        setDueDate(invoice.dueDate || '');
        setNotes(invoice.notes || '');
      }
    });
  }, [businessId, invoiceId, kind]);

  if (!biz) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const existing = biz[kind.list]?.find(i => i.id === invoiceId);

  const updateLine = (id, changes) =>
    setLines(prev => prev.map(l => (l.id === id ? {
      ...l,
      ...changes,
      // A new description may mean a different item, so match it again on save
      ...('description' in changes ? { itemId: null } : {}),
    } : l)));

  const save = async () => {
    setSaving(true);
    try {
      const invoice = {
        id: invoiceId || generateId(),
        number: existing?.number || nextNumber(biz[kind.list]),
        [kind.partyId]: party.id,
        [kind.partyName]: party.displayName,
        lines,
        ...terms,
        total: getPricing({ lines, ...terms }).total,
        date,
        dueDate,
        notes,
        createdAt: existing?.createdAt || new Date().toISOString(),
      };
      await saveBusiness({
        ...biz,
        [kind.list]: existing
          ? biz[kind.list].map(i => (i.id === invoiceId ? invoice : i))
          : [...(biz[kind.list] || []), invoice],
      });
      navigation.goBack();
    } catch (e) {
      Alert.alert('Error', `Could not save the ${kind.noun}.`);
      setSaving(false);
    }
  };

  const handleSave = () => {
    if (!party) {
      Alert.alert(`Choose a ${kind.partyLabel.toLowerCase()}`, `Who is this ${kind.noun} for?`);
      return;
    }
    if (!date) {
      Alert.alert('Choose a date', `When was this ${kind.noun} made?`);
      return;
    }
    if (lines.some(l => !l.description.trim())) {
      Alert.alert('Incomplete', 'Every item needs a description.');
      return;
    }
    const pricingError = getPricingError(lines, terms);
    if (pricingError) {
      Alert.alert('Check the amounts', pricingError);
      return;
    }
    const warnings = type === 'sales' ? getStockWarnings(biz, lines, existing?.lines || []) : [];
    if (warnings.length) {
      Alert.alert(
        'Not enough stock',
        `${warnings.join('\n')}\n\nDo you want to continue anyway?`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Continue anyway', style: 'destructive', onPress: save },
        ]
      );
      return;
    }
    save();
  };

  const handleDelete = () => {
    Alert.alert(`Delete ${kind.noun}`, 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          await saveBusiness({ ...biz, [kind.list]: biz[kind.list].filter(i => i.id !== invoiceId) });
          navigation.goBack();
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader
        title={`${existing ? 'Edit' : 'New'} ${kind.noun}`}
        backIcon="close"
        onBack={() => navigation.goBack()}
        action={{ label: 'Save', onPress: handleSave, loading: saving, primary: true }}
      />

      <ScrollView
        contentContainerStyle={screen.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
      >
        <View style={styles.card}>
          <Text style={styles.label}>{kind.partyLabel}</Text>
          <TouchableOpacity style={styles.picker} onPress={() => setChoosingParty(true)}>
            <Text style={[styles.pickerText, !party && { color: colors.textSecondary }]} numberOfLines={1}>
              {party ? party.displayName : `Select a ${kind.partyLabel.toLowerCase()}...`}
            </Text>
            <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
          </TouchableOpacity>
          <View style={styles.dates}>
            <View style={styles.date}>
              <DateField
                compact
                label="Date"
                value={date}
                onChange={setDate}
                dateFormat={biz.settings?.dateFormat}
              />
            </View>
            <View style={styles.date}>
              <DateField
                compact
                clearable
                label="Due date"
                value={dueDate}
                onChange={setDueDate}
                placeholder="Optional"
                dateFormat={biz.settings?.dateFormat}
              />
            </View>
          </View>
        </View>

        {lines.map((line, index) => (
          <View key={line.id} style={styles.card}>
            <View style={styles.itemHeader}>
              <Text style={styles.itemTitle}>Item {index + 1}</Text>
              {lines.length > 1 ? (
                <TouchableOpacity
                  style={styles.iconBtn}
                  onPress={() => setLines(prev => prev.filter(l => l.id !== line.id))}
                  accessibilityLabel={`Remove item ${index + 1}`}
                >
                  <Ionicons name="trash-outline" size={19} color={colors.danger} />
                </TouchableOpacity>
              ) : null}
            </View>
            <View style={styles.descriptionRow}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Description *"
                placeholderTextColor={colors.textSecondary}
                value={line.description}
                onChangeText={v => updateLine(line.id, { description: v })}
              />
              <TouchableOpacity style={styles.stockBtn} onPress={() => setItemLineId(line.id)}>
                <Ionicons name="cube-outline" size={18} color={colors.primary} />
                <Text style={styles.stockBtnText}>Stock</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.numbers}>
              <View style={{ flex: 2 }}>
                <Text style={styles.label}>Quantity</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Qty"
                  placeholderTextColor={colors.textSecondary}
                  value={line.qty}
                  onChangeText={v => updateLine(line.id, { qty: v })}
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 3 }}>
                <Text style={styles.label}>Rate</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Rate"
                  placeholderTextColor={colors.textSecondary}
                  value={line.rate}
                  onChangeText={v => updateLine(line.id, { rate: v })}
                  keyboardType="numeric"
                />
              </View>
              <View style={styles.amount}>
                <Text style={styles.label}>Amount</Text>
                <Text style={styles.amountText} numberOfLines={1} adjustsFontSizeToFit>
                  {formatExact((parseFloat(line.qty) || 0) * (parseFloat(line.rate) || 0))}
                </Text>
              </View>
            </View>
            <LinePricing
              biz={biz}
              line={line}
              onChange={(field, value) => updateLine(line.id, { [field]: value })}
            />
          </View>
        ))}

        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => setLines(prev => [...prev, newLine(biz, generateId())])}
        >
          <Ionicons name="add" size={20} color={colors.primary} />
          <Text style={styles.addText}>Add another item</Text>
        </TouchableOpacity>

        <View style={styles.card}>
          <DocumentPricing
            biz={biz}
            lines={lines}
            terms={terms}
            onChange={setTerms}
            purchase={type === 'purchase'}
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Notes</Text>
          <TextInput
            style={[styles.input, styles.notes]}
            placeholder="Optional"
            placeholderTextColor={colors.textSecondary}
            value={notes}
            onChangeText={setNotes}
            multiline
          />
        </View>

        {existing ? <DeleteButton label={`Delete ${kind.noun}`} onPress={handleDelete} /> : null}
      </ScrollView>

      <ModalSheet
        visible={choosingParty}
        onClose={() => setChoosingParty(false)}
        title={`Select ${kind.partyLabel}`}
      >
        <FlatList
          data={biz[kind.parties] || []}
          keyExtractor={p => p.id}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.option}
              onPress={() => { setParty(item); setChoosingParty(false); }}
            >
              <Text style={styles.optionName}>{item.displayName}</Text>
              {item.phone ? <Text style={styles.optionSub}>{item.phone}</Text> : null}
            </TouchableOpacity>
          )}
          ListEmptyComponent={<Text style={styles.optionEmpty}>{kind.noParties}</Text>}
        />
      </ModalSheet>

      <ModalSheet visible={!!itemLineId} onClose={() => setItemLineId(null)} title="Select Item">
        <FlatList
          data={biz.items || []}
          keyExtractor={i => i.id}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.option}
              onPress={() => {
                updateLine(itemLineId, { description: item.name, rate: String(kind.getPrice(item) || '') });
                setItemLineId(null);
              }}
            >
              <Text style={styles.optionName}>{item.name}</Text>
              <Text style={styles.optionSub}>
                {kind.priceLabel} {kind.getPrice(item).toLocaleString()} · {item.stock || 0} in stock
              </Text>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <Text style={styles.optionEmpty}>No items. Add from More → Inventory Items.</Text>
          }
        />
      </ModalSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16 },
  label: { fontSize: 13, fontWeight: '600', color: colors.textSecondary, marginBottom: 6 },
  input: {
    borderWidth: 1.5, borderColor: colors.border, borderRadius: 11,
    paddingHorizontal: 12, height: 46, minWidth: 0, fontSize: 15, color: colors.textPrimary,
  },
  picker: {
    flexDirection: 'row', alignItems: 'center', gap: 8, height: 46,
    borderWidth: 1.5, borderColor: colors.border, borderRadius: 11, paddingHorizontal: 12,
  },
  pickerText: { flex: 1, fontSize: 15, color: colors.textPrimary },
  // Side by side, or stacked on very small phones
  dates: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 10, marginTop: 14 },
  date: { flexGrow: 1, flexBasis: 140 },
  itemHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 24, marginBottom: 10 },
  itemTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  iconBtn: { padding: 10, margin: -10 },
  descriptionRow: { flexDirection: 'row', gap: 8 },
  stockBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5, height: 46,
    paddingHorizontal: 12, borderRadius: 11, backgroundColor: colors.primaryLight,
  },
  stockBtnText: { fontSize: 14, fontWeight: '600', color: colors.primary },
  numbers: { flexDirection: 'row', gap: 8, marginVertical: 12 },
  amount: { flex: 3, alignItems: 'flex-end' },
  amountText: { fontSize: 16, fontWeight: '700', color: colors.textPrimary, lineHeight: 46 },
  addBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    height: 50, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.primary,
  },
  addText: { fontSize: 15, fontWeight: '600', color: colors.primary },
  notes: { height: 84, paddingTop: 12, textAlignVertical: 'top' },
  option: { padding: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
  optionName: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  optionSub: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  optionEmpty: { textAlign: 'center', color: colors.textSecondary, padding: 40, fontSize: 14, lineHeight: 22 },
});
