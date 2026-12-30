import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BalanceCheck, formatExact } from './ScreenParts';
import {
  Choices, Field, FormCard, FormScroll, SelectField, SelectList, SideBySide,
} from './FormParts';
import DateField from './DateField';
import ModalSheet from './ModalSheet';
import { generateId, getInvoiceBalance, saveJournalEntry } from '../data/BusinessStore';
import { formatDay, todayString } from '../data/dates';
import { INVOICE_TYPES, getInvoiceRef } from '../data/invoiceTypes';
import { colors } from '../theme/colors';

const SIDES = [{ id: 'debit', label: 'Debit' }, { id: 'credit', label: 'Credit' }];

// Which invoices a customer or supplier line can settle
const INVOICES_OF = { customer: 'sales', supplier: 'purchase' };

const newLine = (side) => ({ lineId: generateId(), side, amount: '', qty: '' });

const toFormLine = (line) => ({
  ...line,
  lineId: line.lineId || generateId(),
  side:   line.credit > 0 ? 'credit' : 'debit',
  amount: String(line.debit || line.credit || ''),
  qty:    line.qty ? String(line.qty) : '',
});

const getAccountOptions = (biz) => [
  ['bankAccounts', 'bank', 'Bank & cash'], ['incomeAccounts', 'income', 'Income'],
  ['expenseAccounts', 'expense', 'Expenses'], ['capitalAccounts', 'capital', 'Capital & loans'],
  ['customers', 'customer', 'Customers'], ['suppliers', 'supplier', 'Suppliers'], ['items', 'inventory', 'Stock'],
].flatMap(([list, category, group]) => (biz[list] || []).map(a => ({
  id: a.id, label: a.name || a.displayName, category, group, sub: a.group || group,
})));

// Adds a journal entry, or edits or copies the one given. Only mount it while it's open.
export default function JournalSheet({ biz, entry, copy, onClose, onSaved }) {
  const editing = entry && !copy;
  const [description, setDescription] = useState(entry?.description || '');
  const [date, setDate]     = useState(editing ? entry.date || '' : todayString());
  const [lines, setLines]   = useState(() => (entry?.lines?.length >= 2
    ? entry.lines.map(l => toFormLine(copy ? { ...l, lineId: null } : l))
    : [newLine('debit'), newLine('credit')]));
  // The line choosing an account and, once a customer or supplier is chosen, that option
  const [choosing, setChoosing] = useState(null);
  const [saving, setSaving]     = useState(false);

  const total = (side) => lines.filter(l => l.side === side)
    .reduce((sum, l) => sum + (parseFloat(l.amount) || 0), 0);
  const debit    = total('debit');
  const credit   = total('credit');
  const balanced = Math.abs(debit - credit) < 0.005 && debit > 0;

  const updateLine = (lineId, changes) =>
    setLines(prev => prev.map(l => (l.lineId === lineId ? { ...l, ...changes } : l)));

  const getUnpaid = (option) => {
    const type = INVOICES_OF[option.category];
    if (!type) return [];
    return (biz[INVOICE_TYPES[type].list] || [])
      .filter(i => i[INVOICE_TYPES[type].partyId] === option.id && getInvoiceBalance(i) > 0);
  };

  const applyAccount = (option, invoice) => {
    updateLine(choosing.lineId, {
      accountId: option.id, accountName: option.label, accountCategory: option.category,
      linkedCustomerId: option.category === 'customer' ? option.id : null,
      linkedSupplierId: option.category === 'supplier' ? option.id : null,
      linkedInvoiceId: invoice?.id || null, linkedInvoiceNumber: invoice?.number || null,
    });
    setChoosing(null);
  };

  const handleSave = async () => {
    if (!description.trim()) {
      Alert.alert('Description required', 'What is this entry for?');
      return;
    }
    if (!date) {
      Alert.alert('Date required', 'When did this happen?');
      return;
    }
    if (lines.some(l => !l.accountId || !(parseFloat(l.amount) > 0))) {
      Alert.alert('Incomplete lines', 'Each line needs an account and an amount.');
      return;
    }
    if (!balanced) {
      Alert.alert('Not balanced', `Debits are ${formatExact(debit)} but credits are ${formatExact(credit)}.`);
      return;
    }
    setSaving(true);
    try {
      onSaved(await saveJournalEntry(biz, {
        id: editing ? entry.id : generateId(),
        description: description.trim(),
        date,
        lines: lines.map(({ side, amount, ...line }) => ({
          ...line,
          qty:    line.accountCategory === 'inventory' ? parseFloat(line.qty) || 0 : 0,
          debit:  side === 'debit' ? parseFloat(amount) : 0,
          credit: side === 'credit' ? parseFloat(amount) : 0,
        })),
        totalAmount: debit,
        createdAt: (editing && entry.createdAt) || new Date().toISOString(),
      }));
    } catch (e) {
      Alert.alert('Error', 'Could not save: ' + e.message);
      setSaving(false);
    }
  };

  // The lists replace the form: iOS can't open a second sheet over this one
  if (choosing?.party) {
    const type = INVOICES_OF[choosing.party.category];
    return (
      <ModalSheet visible onClose={() => setChoosing(null)} title={`Which ${INVOICE_TYPES[type].noun}?`}>
        <SelectList
          key="invoices"
          options={[
            { id: 'auto', label: 'Oldest unpaid first', sub: 'Settles the oldest one, then the next' },
            ...getUnpaid(choosing.party).map(i => ({
              id: i.id, label: getInvoiceRef(type, i), invoice: i,
              sub: `${formatDay(i.date)} · ${formatExact(getInvoiceBalance(i))} left`,
            })),
          ]}
          onSelect={option => applyAccount(choosing.party, option.invoice)}
        />
      </ModalSheet>
    );
  }
  if (choosing) {
    return (
      <ModalSheet visible onClose={() => setChoosing(null)} title="Choose an account">
        <SelectList
          key="accounts"
          options={getAccountOptions(biz)}
          onSelect={option => (getUnpaid(option).length
            ? setChoosing({ ...choosing, party: option })
            : applyAccount(option))}
        />
      </ModalSheet>
    );
  }

  return (
    <ModalSheet
      visible
      onClose={onClose}
      title={editing ? 'Edit entry' : 'New journal entry'}
      rightAction={handleSave}
      rightActionLoading={saving}
    >
      <FormScroll>
        <FormCard>
          <Field label="Description" value={description} onChangeText={setDescription} placeholder="e.g. Discount given to customer" />
          <DateField compact label="Date" value={date} onChange={setDate} dateFormat={biz.settings?.dateFormat} />
        </FormCard>

        {lines.map((line, index) => {
          const type = INVOICES_OF[line.accountCategory];
          const qty  = parseFloat(line.qty) || 0;
          return (
            <FormCard key={line.lineId}>
              <View style={styles.lineHeader}>
                <Text style={styles.lineTitle}>Line {index + 1}</Text>
                {lines.length > 2 ? (
                  <TouchableOpacity
                    style={styles.remove}
                    onPress={() => setLines(prev => prev.filter(l => l.lineId !== line.lineId))}
                    accessibilityLabel={`Remove line ${index + 1}`}
                  >
                    <Ionicons name="trash-outline" size={19} color={colors.danger} />
                  </TouchableOpacity>
                ) : null}
              </View>
              <SelectField
                label="Account"
                value={line.accountName && (line.linkedInvoiceNumber && type
                  ? `${line.accountName} · ${INVOICE_TYPES[type].prefix}-${line.linkedInvoiceNumber}`
                  : line.accountName)}
                placeholder="Choose an account"
                onPress={() => setChoosing({ lineId: line.lineId })}
              />
              <SideBySide>
                <Choices options={SIDES} label="Side" selected={line.side} onSelect={side => updateLine(line.lineId, { side })} />
                <Field
                  label="Amount"
                  value={line.amount}
                  onChangeText={amount => updateLine(line.lineId, { amount })}
                  placeholder="0"
                  keyboardType="numeric"
                />
              </SideBySide>
              {line.accountCategory === 'inventory' ? (
                <Field
                  label="Quantity"
                  value={line.qty}
                  onChangeText={value => updateLine(line.lineId, { qty: value })}
                  placeholder="0"
                  keyboardType="numeric"
                  hint={qty > 0 && line.side === 'debit'
                    ? `Cost of each: ${formatExact((parseFloat(line.amount) || 0) / qty)}`
                    : 'Leave empty to change only the value of the stock.'}
                />
              ) : null}
            </FormCard>
          );
        })}

        <TouchableOpacity
          style={styles.add}
          onPress={() => setLines(prev => [...prev, newLine(debit > credit ? 'credit' : 'debit')])}
        >
          <Ionicons name="add" size={20} color={colors.primary} />
          <Text style={styles.addText}>Add another line</Text>
        </TouchableOpacity>

        <BalanceCheck
          ok={balanced}
          okText={`Balanced: ${formatExact(debit)} on each side`}
          failText={`Debits ${formatExact(debit)}, credits ${formatExact(credit)}`}
        />
      </FormScroll>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  lineHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  lineTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  remove: { padding: 10, margin: -10 },
  add: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    height: 50, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.primary,
  },
  addText: { fontSize: 15, fontWeight: '600', color: colors.primary },
});
