import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity, Alert, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { DeleteButton, ScreenHeader, formatExact, screen } from './ScreenParts';
import { Field, FormCard, FormScroll, SelectField, SelectSheet } from './FormParts';
import { LinePricing, DocumentPricing } from './PricingFields';
import DateField from './DateField';
import { loadBusiness, saveBusiness, generateId } from '../data/BusinessStore';
import { nextNumber } from '../data/accounting';
import { todayString } from '../data/dates';
import { createItemFinder } from '../data/inventoryCost';
import { INVOICE_TYPES, QUOTE_TYPES } from '../data/invoiceTypes';
import {
  getPricing, getPricingError, getTerms, newLine, newTerms,
} from '../data/pricing';
import { colors } from '../theme/colors';
import { orAlert } from './orAlert';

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

// For invoices, bills and, with quote, quotes
export default function InvoiceForm({ type, quote = false, route, navigation }) {
  const kind = (quote ? QUOTE_TYPES : INVOICE_TYPES)[type];
  const { businessId, partyId, [kind.idParam]: invoiceId } = route?.params || {};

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
      const chosen = invoice ? invoice[kind.partyId] : partyId;
      setParty(b?.[kind.parties]?.find(p => p.id === chosen) || null);
      if (invoice) {
        setDate(invoice.date || '');
        setDueDate(invoice[kind.dueKey] || '');
        setNotes(invoice.notes || '');
      }
    });
  }, [businessId, invoiceId, partyId, kind]);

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
        ...existing,
        id: invoiceId || generateId(),
        number: existing?.number || nextNumber(biz[kind.list]),
        [kind.partyId]: party.id,
        [kind.partyName]: party.displayName,
        lines,
        ...terms,
        total: getPricing({ lines, ...terms }).total,
        date,
        [kind.dueKey]: dueDate,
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
      Alert.alert(`Choose a ${kind.partyLabel.toLowerCase()}`, `Every ${kind.noun} needs one.`);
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
    const warnings = type === 'sales' && !quote ? getStockWarnings(biz, lines, existing?.lines || []) : [];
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
        onPress: orAlert(async () => {
          await saveBusiness({ ...biz, [kind.list]: biz[kind.list].filter(i => i.id !== invoiceId) });
          navigation.pop(2); // the page behind this one showed it
        }),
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

      <FormScroll>
        <View style={styles.card}>
          <SelectField
            label={kind.partyLabel}
            value={party?.displayName}
            placeholder={`Select a ${kind.partyLabel.toLowerCase()}...`}
            onPress={() => setChoosingParty(true)}
          />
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
                label={kind.dueLabel}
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
                placeholderTextColor={colors.textTertiary}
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
                  placeholderTextColor={colors.textTertiary}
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
                  placeholderTextColor={colors.textTertiary}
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

        <FormCard>
          <Field label="Notes" placeholder="Optional" value={notes} onChangeText={setNotes} multiline />
        </FormCard>

        {existing ? <DeleteButton label={`Delete ${kind.noun}`} onPress={handleDelete} /> : null}
      </FormScroll>

      <SelectSheet
        visible={choosingParty}
        onClose={() => setChoosingParty(false)}
        title={`Select ${kind.partyLabel}`}
        options={(biz[kind.parties] || []).map(p => ({ id: p.id, label: p.displayName, sub: p.phone, party: p }))}
        onSelect={option => { setParty(option.party); setChoosingParty(false); }}
        empty={kind.noParties}
      />
      <SelectSheet
        visible={!!itemLineId}
        onClose={() => setItemLineId(null)}
        title="Select Item"
        options={(biz.items || []).map(item => ({
          id: item.id, label: item.name, item,
          sub: `${kind.priceLabel} ${kind.getPrice(item).toLocaleString()} · ${item.stock || 0} in stock`,
        }))}
        onSelect={({ item }) => {
          updateLine(itemLineId, { description: item.name, rate: String(kind.getPrice(item) || '') });
          setItemLineId(null);
        }}
        empty="No items. Add from More → Inventory Items."
      />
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
});
