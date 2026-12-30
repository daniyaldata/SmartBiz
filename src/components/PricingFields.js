import React from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getPricing, getTaxSettings } from '../data/pricing';
import { colors } from '../theme/colors';

const Chip = ({ label, active, onPress }) => (
  <TouchableOpacity style={[styles.chip, active && styles.chipActive]} onPress={onPress}>
    <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
  </TouchableOpacity>
);

export const CheckRow = ({ label, checked, onPress }) => (
  <TouchableOpacity style={styles.checkRow} onPress={onPress}>
    <Ionicons
      name={checked ? 'checkbox' : 'square-outline'}
      size={21}
      color={checked ? colors.primary : colors.textTertiary}
    />
    <Text style={styles.checkLabel}>{label}</Text>
  </TouchableOpacity>
);

// Discount and tax for one line of an invoice, bill or quote
export const LinePricing = ({ biz, line, onChange }) => {
  const tax   = getTaxSettings(biz);
  const rate  = parseFloat(line.taxRate) || 0;
  // Keep offering the line's own rate even if it was removed from the settings
  const rates = [...new Set([...(tax.enabled ? tax.rates : []), rate].filter(r => r > 0))];
  return (
    <View style={styles.lineRow}>
      <TextInput
        style={styles.discountInput}
        placeholder="Discount %"
        placeholderTextColor={colors.textTertiary}
        value={line.discount || ''}
        onChangeText={v => onChange('discount', v)}
        keyboardType="numeric"
      />
      {rates.length > 0 ? (
        <>
          <Chip label="No tax" active={rate === 0} onPress={() => onChange('taxRate', 0)} />
          {rates.map(r => (
            <Chip
              key={r}
              label={`${tax.name} ${r}%`}
              active={rate === r}
              onPress={() => onChange('taxRate', r)}
            />
          ))}
        </>
      ) : null}
    </View>
  );
};

// The overall discount and tax options, followed by the totals
export const DocumentPricing = ({ biz, lines, terms, onChange, purchase = false }) => {
  const tax   = getTaxSettings(biz);
  const taxed = tax.enabled || lines.some(l => parseFloat(l.taxRate) > 0);
  const { type, value } = terms.discount;
  const setDiscount = (change) => onChange({ ...terms, discount: { ...terms.discount, ...change } });
  const currency = biz.meta?.currency || 'PKR';
  return (
    <View>
      <Text style={styles.label}>Overall discount</Text>
      <View style={styles.lineRow}>
        <TextInput
          style={[styles.discountInput, { flex: 1 }]}
          placeholder="0"
          placeholderTextColor={colors.textTertiary}
          value={value}
          onChangeText={v => setDiscount({ value: v })}
          keyboardType="numeric"
        />
        <Chip label="%" active={type === 'percent'} onPress={() => setDiscount({ type: 'percent' })} />
        <Chip label={currency} active={type === 'amount'} onPress={() => setDiscount({ type: 'amount' })} />
      </View>
      {taxed ? (
        <CheckRow
          label={`Rates already include ${tax.name}`}
          checked={terms.pricesIncludeTax}
          onPress={() => onChange({ ...terms, pricesIncludeTax: !terms.pricesIncludeTax })}
        />
      ) : null}
      {taxed && purchase ? (
        <CheckRow
          label={`I can claim back the ${tax.name} on this bill`}
          checked={terms.taxClaimable}
          onPress={() => onChange({ ...terms, taxClaimable: !terms.taxClaimable })}
        />
      ) : null}
      <PricingSummary biz={biz} doc={{ lines, ...terms }} purchase={purchase} />
    </View>
  );
};

const SummaryRow = ({ label, value }) => (
  <View style={styles.summaryRow}>
    <Text style={styles.summaryLabel}>{label}</Text>
    <Text style={styles.summaryValue}>{value}</Text>
  </View>
);

// Subtotal, discounts, tax and total. Shows only the total if nothing else applies.
export const PricingSummary = ({ biz, doc, purchase = false }) => {
  const currency = biz.meta?.currency || 'PKR';
  const { name } = getTaxSettings(biz);
  const { subtotal, lineDiscount, documentDiscount, taxes, total } = getPricing(doc);
  const included = doc.pricesIncludeTax ? ' (included)' : '';
  return (
    <View style={styles.summary}>
      {lineDiscount || documentDiscount || taxes.length ? (
        <SummaryRow label="Subtotal" value={subtotal.toLocaleString()} />
      ) : null}
      {lineDiscount ? <SummaryRow label="Item discounts" value={`− ${lineDiscount.toLocaleString()}`} /> : null}
      {documentDiscount ? <SummaryRow label="Discount" value={`− ${documentDiscount.toLocaleString()}`} /> : null}
      {taxes.map(t => (
        <SummaryRow key={t.rate} label={`${name} ${t.rate}%${included}`} value={t.tax.toLocaleString()} />
      ))}
      <View style={styles.totalRow}>
        <Text style={styles.totalLabel}>Total</Text>
        <Text style={[styles.totalValue, purchase && { color: '#EF4444' }]}>
          {currency} {total.toLocaleString()}
        </Text>
      </View>
    </View>
  );
};

// "10% off · GST 18%" for a line, or null
export const getLineNote = (biz, line) => {
  const discount = parseFloat(line.discount) || 0;
  const taxRate  = parseFloat(line.taxRate) || 0;
  return [
    discount ? `${discount}% off` : null,
    taxRate ? `${getTaxSettings(biz).name} ${taxRate}%` : null,
  ].filter(Boolean).join(' · ') || null;
};

const styles = StyleSheet.create({
  lineRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  discountInput: {
    borderWidth: 1.5, borderColor: colors.border, borderRadius: 11,
    paddingHorizontal: 13, paddingVertical: 9, minWidth: 110,
    fontSize: 14, color: colors.textPrimary, backgroundColor: '#fff',
  },
  chip: {
    paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10,
    borderWidth: 1.5, borderColor: colors.border, backgroundColor: '#fff',
  },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  chipTextActive: { color: colors.primary },
  label: {
    fontSize: 12, fontWeight: '700', color: colors.textSecondary,
    textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 7, marginTop: 8,
  },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  checkLabel: { flex: 1, fontSize: 14, color: colors.textPrimary },
  summary: { borderTopWidth: 1.5, borderTopColor: colors.border, paddingTop: 12, marginTop: 10 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  summaryLabel: { fontSize: 14, color: colors.textSecondary },
  summaryValue: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
  totalRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6,
  },
  totalLabel: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  totalValue: { fontSize: 20, fontWeight: '700', color: colors.primary },
});
