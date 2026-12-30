import React, { useState, useEffect } from 'react';
import { View, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionBar, DeleteButton, ScreenHeader, formatExact, screen } from '../../components/ScreenParts';
import {
  Choices, Field, FormCard, FormScroll, SelectField, SelectSheet, SideBySide,
} from '../../components/FormParts';
import DateField from '../../components/DateField';
import {
  loadBusiness, saveTransaction, deleteTransaction, generateId, getInvoiceBalance,
} from '../../data/BusinessStore';
import { formatDay, todayString } from '../../data/dates';
import { INVOICE_TYPES, getInvoiceRef } from '../../data/invoiceTypes';
import { generateTransactionPdf } from '../../data/PdfGenerator';
import { orAlert } from '../../components/orAlert';

const TYPES = [
  { id: 'receipt',  label: 'Money in' },
  { id: 'payment',  label: 'Money out' },
  { id: 'transfer', label: 'Transfer' },
];

const TEXT = {
  receipt: {
    party: 'Received from', category: 'What was it for?', example: 'Income, owner\'s capital, loan...',
    account: 'Put into', categories: 'incomeAccounts', invoices: 'sales', invoiceParty: 'customer',
  },
  payment: {
    party: 'Paid to', category: 'What was it for?', example: 'Expense, owner\'s drawings, equipment...',
    account: 'Paid from', categories: 'expenseAccounts', invoices: 'purchase', invoiceParty: 'supplier',
  },
  transfer: { account: 'From' },
};

const OLDEST_FIRST = { id: 'auto', label: 'Oldest unpaid first', sub: 'Pays the oldest one, then the next' };

const isLinked = (party) => party?.type === 'customer' || party?.type === 'supplier';

export default function TransactionFormScreen({ route, navigation }) {
  const {
    businessId, transactionId, defaultType, accountId: startAccountId,
    prefillCustomerId, prefillSupplierId, prefillInvoiceId, prefillAmount,
  } = route?.params || {};

  const [biz, setBiz]             = useState(null);
  const [saving, setSaving]       = useState(false);
  const [choosing, setChoosing]   = useState(null); // which list is open
  const [type, setType]           = useState(defaultType || 'receipt');
  const [amount, setAmount]       = useState(prefillAmount || '');
  const [date, setDate]           = useState(todayString());
  const [reference, setReference] = useState('');
  const [notes, setNotes]         = useState('');
  // { type: 'customer' | 'supplier' | 'freetext', id, name }
  const [party, setParty]             = useState(null);
  const [invoiceId, setInvoiceId]     = useState(prefillInvoiceId || null);
  const [categoryId, setCategoryId]   = useState(null);
  const [accountId, setAccountId]     = useState(null);
  const [toAccountId, setToAccountId] = useState(null);

  useEffect(() => {
    loadBusiness(businessId).then(b => {
      const accounts  = b?.bankAccounts || [];
      const findParty = (partyType, id) => {
        const list  = partyType === 'customer' ? b?.customers : b?.suppliers;
        const found = list?.find(p => p.id === id);
        return found ? { type: partyType, id, name: found.displayName } : null;
      };
      const saved = b?.transactions?.find(t => t.id === transactionId);
      if (saved) {
        const isTransfer = saved.transactionType === 'transfer';
        setType(saved.transactionType);
        setAmount(String(saved.amount || ''));
        setDate(saved.date || '');
        setReference(saved.reference || '');
        setNotes(saved.notes || '');
        setParty((saved.partyId && findParty(saved.partyType, saved.partyId)) ||
          (saved.partyName ? { type: 'freetext', id: null, name: saved.partyName } : null));
        setInvoiceId(saved.linkedInvoiceId || null);
        setCategoryId(saved.incomeAccountId || saved.expenseAccountId || null);
        setAccountId(isTransfer ? saved.fromAccountId : saved.accountId);
        setToAccountId(saved.toAccountId || null);
      } else {
        const start = accounts.find(a => a.id === startAccountId) || accounts[0];
        setAccountId(start?.id || null);
        setToAccountId(accounts.find(a => a.id !== start?.id)?.id || null);
        setParty(prefillCustomerId ? findParty('customer', prefillCustomerId)
          : prefillSupplierId ? findParty('supplier', prefillSupplierId) : null);
      }
      setBiz(b);
    });
  }, [businessId, transactionId, startAccountId, prefillCustomerId, prefillSupplierId]);

  if (!biz) return <View style={screen.container} />;

  const cur        = biz.meta?.currency || 'PKR';
  const text       = TEXT[type];
  const existing   = biz.transactions?.find(t => t.id === transactionId);
  const accounts   = biz.bankAccounts || [];
  const account    = accounts.find(a => a.id === accountId);
  const toAccount  = accounts.find(a => a.id === toAccountId);
  const categories = [...(biz[text.categories] || []), ...(biz.capitalAccounts || [])];
  const category   = categories.find(c => c.id === categoryId);

  const invoiceKind = INVOICE_TYPES[text.invoices];
  const invoices    = invoiceKind && party?.type === text.invoiceParty
    ? (biz[invoiceKind.list] || []).filter(i =>
      i[invoiceKind.partyId] === party.id && (getInvoiceBalance(i) > 0 || i.id === invoiceId))
    : [];
  const invoice = invoices.find(i => i.id === invoiceId);

  const changeType = (next) => {
    setType(next);
    setCategoryId(null);
    setInvoiceId(null);
  };

  const save = async () => {
    setSaving(true);
    try {
      const base = {
        id: transactionId || generateId(),
        transactionType: type,
        amount: parseFloat(amount),
        date,
        reference: reference.trim(),
        notes: notes.trim(),
        createdAt: existing?.createdAt || new Date().toISOString(),
      };
      // A customer or supplier says what the money was for, so no category
      const chosen = isLinked(party) ? null : category;
      const [idKey, nameKey] = type === 'receipt'
        ? ['incomeAccountId', 'incomeAccountName'] : ['expenseAccountId', 'expenseAccountName'];
      await saveTransaction(biz, type === 'transfer' ? {
        ...base,
        fromAccountId: account.id, fromAccountName: account.name,
        toAccountId: toAccount.id, toAccountName: toAccount.name,
      } : {
        ...base,
        partyType: party?.type || null,
        partyId: isLinked(party) ? party.id : null,
        partyName: party?.name || null,
        accountId: account.id, accountName: account.name,
        [idKey]: chosen?.id || null, [nameKey]: chosen?.name || null,
        linkedInvoiceId: invoice?.id || null,
      });
      navigation.goBack();
    } catch (e) {
      Alert.alert('Error', 'Could not save: ' + e.message);
      setSaving(false);
    }
  };

  const handleSave = () => {
    const value = parseFloat(amount);
    if (!(value > 0)) {
      Alert.alert('Amount required', 'Enter an amount more than zero.');
      return;
    }
    if (!date) {
      Alert.alert('Date required', 'When did this happen?');
      return;
    }
    if (!account || (type === 'transfer' && !toAccount)) {
      Alert.alert('Account required', type === 'transfer' ? 'Choose both accounts.' : 'Choose an account.');
      return;
    }
    if (type === 'transfer' && account.id === toAccount.id) {
      Alert.alert('Same account', 'Choose two different accounts.');
      return;
    }
    // Without a category the money can't be placed on any report
    if (type !== 'transfer' && !category && !isLinked(party)) {
      Alert.alert('Category required', 'Choose a customer or supplier, or say what this money was for.');
      return;
    }
    // When editing, the old amount is already out of the account
    const alreadyOut = existing && [existing.accountId, existing.fromAccountId].includes(account.id) &&
      existing.transactionType !== 'receipt' ? existing.amount || 0 : 0;
    const available = (account.balance || 0) + alreadyOut;
    if (type !== 'receipt' && value > available) {
      Alert.alert(
        'Not enough money',
        `${account.name} has ${cur} ${formatExact(available)}. This would take it below zero. Continue?`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Continue anyway', style: 'destructive', onPress: save },
        ]
      );
      return;
    }
    save();
  };

  const isChanged = () => parseFloat(amount) !== existing.amount
    || date !== (existing.date || '')
    || reference !== (existing.reference || '')
    || notes !== (existing.notes || '')
    || (party?.name || null) !== (existing.partyName || null)
    || (party?.id || null) !== (existing.partyId || null)
    || invoiceId !== (existing.linkedInvoiceId || null)
    || categoryId !== (existing.incomeAccountId || existing.expenseAccountId || null)
    || accountId !== existing.accountId;

  // The PDF shows what is saved, so it can't differ from your records
  const handleShare = async () => {
    if (isChanged()) {
      Alert.alert('Save first', 'You changed this record. Save it, then open it again to share it.');
      return;
    }
    try {
      await generateTransactionPdf(existing, biz);
    } catch (e) {
      Alert.alert('Error', 'Could not generate PDF: ' + e.message);
    }
  };

  const handleDelete = () => {
    Alert.alert('Delete record', 'Balances and reports go back to how they were without it.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: orAlert(async () => {
          await deleteTransaction(biz, transactionId);
          navigation.goBack();
        }),
      },
    ]);
  };

  const accountOptions = accounts.map(a => ({ id: a.id, label: a.name, sub: `Balance ${formatExact(a.balance)}` }));
  const lists = {
    party: {
      title: text.party,
      options: [
        ...(biz.customers || []).map(p => ({ id: p.id, label: p.displayName, sub: p.phone, group: 'Customers', type: 'customer' })),
        ...(biz.suppliers || []).map(p => ({ id: p.id, label: p.displayName, sub: p.phone, group: 'Suppliers', type: 'supplier' })),
      ],
      onText: (name) => { setParty({ type: 'freetext', id: null, name }); setInvoiceId(null); },
      onSelect: (o) => { setParty({ type: o.type, id: o.id, name: o.label }); setInvoiceId(null); },
      empty: 'Type a name above.',
    },
    invoice: {
      title: `Which ${invoiceKind?.noun}?`,
      options: [OLDEST_FIRST, ...invoices.map(i => ({
        id: i.id, label: getInvoiceRef(text.invoices, i),
        sub: `${formatDay(i.date)} · ${formatExact(getInvoiceBalance(i))} left`,
      }))],
      onSelect: (o) => {
        const picked = invoices.find(i => i.id === o.id);
        setInvoiceId(picked?.id || null);
        if (picked) setAmount(String(getInvoiceBalance(picked)));
      },
    },
    category: {
      title: text.category,
      options: categories.map(c => ({ id: c.id, label: c.name, sub: c.group, group: c.group })),
      onSelect: (o) => setCategoryId(o.id),
    },
    account:   { title: text.account, options: accountOptions, onSelect: (o) => setAccountId(o.id) },
    toAccount: { title: 'To', options: accountOptions, onSelect: (o) => setToAccountId(o.id) },
  };
  const list = lists[choosing];
  const thenClose = (fn) => (value) => { fn(value); setChoosing(null); };

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader
        title={existing ? `Edit ${TYPES.find(t => t.id === type).label.toLowerCase()}` : 'New record'}
        backIcon="close"
        onBack={() => navigation.goBack()}
        action={{ label: 'Save', onPress: handleSave, loading: saving, primary: true }}
      />
      <FormScroll>
        {existing ? null : <Choices options={TYPES} selected={type} onSelect={changeType} />}
        {existing && type !== 'transfer' ? (
          <ActionBar actions={[{
            label: type === 'receipt' ? 'Share receipt' : 'Share payment', icon: 'share-outline', onPress: handleShare,
          }]} />
        ) : null}

        <FormCard>
          <Field
            large
            label={`Amount (${cur})`}
            value={amount}
            onChangeText={setAmount}
            placeholder="0"
            keyboardType="numeric"
          />
          {type === 'transfer' ? null : (
            <SelectField
              label={text.party}
              value={party?.name}
              placeholder="Customer, supplier or any name"
              onPress={() => setChoosing('party')}
            />
          )}
          {invoices.length ? (
            <SelectField
              label={`For which ${invoiceKind.noun}?`}
              value={invoice ? `${getInvoiceRef(text.invoices, invoice)} · ${formatExact(invoice.total)}` : OLDEST_FIRST.label}
              onPress={() => setChoosing('invoice')}
            />
          ) : null}
          {type === 'transfer' || isLinked(party) ? null : (
            <SelectField
              label={text.category}
              value={category?.name}
              placeholder={text.example}
              onPress={() => setChoosing('category')}
            />
          )}
          <SelectField
            label={text.account}
            value={account?.name}
            placeholder="Choose an account"
            onPress={() => setChoosing('account')}
          />
          {type === 'transfer' ? (
            <SelectField
              label="To"
              value={toAccount?.name}
              placeholder="Choose an account"
              onPress={() => setChoosing('toAccount')}
            />
          ) : null}
        </FormCard>

        <FormCard>
          <SideBySide>
            <DateField compact label="Date" value={date} onChange={setDate} dateFormat={biz.settings?.dateFormat} />
            <Field label="Reference" value={reference} onChangeText={setReference} placeholder="Cheque no. etc." />
          </SideBySide>
          <Field label="Notes" value={notes} onChangeText={setNotes} placeholder="Optional" multiline />
        </FormCard>

        {existing ? <DeleteButton label="Delete record" onPress={handleDelete} /> : null}
      </FormScroll>

      <SelectSheet
        key={choosing}
        visible={!!list}
        title={list?.title}
        options={list?.options || []}
        empty={list?.empty}
        onSelect={thenClose(list?.onSelect)}
        onText={list?.onText ? thenClose(list.onText) : undefined}
        onClose={() => setChoosing(null)}
      />
    </SafeAreaView>
  );
}
