// Balances, worked out from the original records.
//
// Invoices, transactions, journals, write-offs and opening balances are the
// only source of truth. Everything calculated from them — what is paid on each
// invoice, account balances and stock — is rebuilt by recalculate() on every
// load and save. Nothing is adjusted by hand, so editing or deleting a record
// can never leave a balance behind.

import { createItemFinder, getAllItemLedgers } from './inventoryCost.js';

// The account that tax on invoices and bills is posted to
export const SALES_TAX_ACCOUNT_ID = 'cap-6';

const sum = (list, pick) => list.reduce((total, x) => total + (pick(x) || 0), 0);
const roundTo = (n, places) => Number(n.toFixed(places)) || 0;
const money = (n) => roundTo(n, 2);

const journalLines = (biz) => (biz.journalEntries || []).flatMap(je => je.lines || []);

export const SIDES = {
  customer: {
    list: 'customers', invoices: 'salesInvoices', returns: 'salesReturns', invoiceKey: 'customerId',
    linkedKey: 'linkedCustomerId', settledBy: 'receipt', refundedBy: 'payment',
    settles: (line) => (line.credit || 0) - (line.debit || 0),
  },
  supplier: {
    list: 'suppliers', invoices: 'purchaseInvoices', returns: 'purchaseReturns', invoiceKey: 'supplierId',
    linkedKey: 'linkedSupplierId', settledBy: 'payment', refundedBy: 'receipt',
    settles: (line) => (line.debit || 0) - (line.credit || 0),
  },
};

// Everything that settles (+) or refunds (−) a customer's or supplier's account
const getSettlements = (biz, partyType) => {
  const side = SIDES[partyType];
  return [
    ...(biz.transactions || [])
      .filter(t => t.partyType === partyType && t.partyId &&
        (t.transactionType === side.settledBy || t.transactionType === side.refundedBy))
      .map(t => ({
        partyId:   t.partyId,
        invoiceId: t.linkedInvoiceId || null,
        amount:    t.transactionType === side.settledBy ? t.amount || 0 : -(t.amount || 0),
      })),
    ...journalLines(biz)
      .filter(l => l.accountCategory === partyType)
      .map(l => ({
        partyId:   l.accountId || l[side.linkedKey],
        invoiceId: l.linkedInvoiceId || null,
        amount:    side.settles(l),
      })),
    ...(biz[side.returns] || []).map(r => ({
      partyId: r[side.invoiceKey], invoiceId: r.invoiceId, amount: r.total || 0,
    })),
  ];
};

// ─── Paid amounts ─────────────────────────────────────────────────────────────

// Money linked to an invoice pays that invoice first. Whatever is left over,
// plus anything not linked, pays the party's oldest unpaid invoices.
const settleInvoices = (biz, partyType) => {
  const side     = SIDES[partyType];
  const invoices = biz[side.invoices] || [];
  const byId     = new Map(invoices.map(inv => [inv.id, inv]));
  const linked   = new Map(); // invoice id → amount
  const pool     = new Map(); // party id  → amount
  const add = (map, key, amount) => map.set(key, (map.get(key) || 0) + amount);

  getSettlements(biz, partyType).forEach(s => {
    const invoice = byId.get(s.invoiceId);
    if (invoice && invoice[side.invoiceKey] === s.partyId) add(linked, invoice.id, s.amount);
    else add(pool, s.partyId, s.amount);
  });

  const paid = new Map();
  invoices.forEach(inv => {
    const amount  = linked.get(inv.id) || 0;
    const applied = Math.min(Math.max(amount, 0), Math.max(inv.total || 0, 0));
    paid.set(inv.id, applied);
    if (amount !== applied) add(pool, inv[side.invoiceKey], amount - applied);
  });

  [...invoices]
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .forEach(inv => {
      const available = pool.get(inv[side.invoiceKey]) || 0;
      const due       = (inv.total || 0) - paid.get(inv.id);
      if (available <= 0 || due <= 0) return;
      const applied = Math.min(available, due);
      paid.set(inv.id, paid.get(inv.id) + applied);
      pool.set(inv[side.invoiceKey], available - applied);
    });

  const returned = new Map();
  (biz[side.returns] || []).forEach(r => add(returned, r.invoiceId, r.total || 0));

  // amountPaid is everything settled, returns included. amountReturned says how
  // much of it was goods rather than money.
  return invoices.map(inv => ({
    ...inv,
    amountPaid:     money(paid.get(inv.id)),
    amountReturned: money(Math.min(inv.total || 0, returned.get(inv.id) || 0)),
  }));
};

// ─── Account balances ─────────────────────────────────────────────────────────

const getBankAccountBalance = (biz, account) => {
  const txns = biz.transactions || [];
  const total = (type, key) =>
    sum(txns.filter(t => t.transactionType === type && t[key] === account.id), t => t.amount);

  return money(
    (account.openingBalance || 0)
    + total('receipt', 'accountId') - total('payment', 'accountId')
    + total('transfer', 'toAccountId') - total('transfer', 'fromAccountId')
    + sum(
      journalLines(biz).filter(l => l.accountCategory === 'bank' && l.accountId === account.id),
      l => (l.debit || 0) - (l.credit || 0)
    )
  );
};

// Every party's balance, added up in one pass and remembered for as long as
// this version of the business is in use
const balances = { customer: new WeakMap(), supplier: new WeakMap() };

const getPartyBalances = (biz, partyType) => {
  const known = balances[partyType].get(biz);
  if (known) return known;

  const side   = SIDES[partyType];
  const result = new Map();
  const add = (id, amount) => result.set(id, (result.get(id) || 0) + (amount || 0));
  (biz[side.list] || []).forEach(p => add(p.id, p.openingBalance));
  (biz[side.invoices] || []).forEach(i => add(i[side.invoiceKey], i.total));
  getSettlements(biz, partyType).forEach(s => add(s.partyId, -s.amount));
  balances[partyType].set(biz, result);
  return result;
};

// Customer: what they owe you. Supplier: what you owe them.
// Negative means the other side is in advance.
export const getPartyBalance = (biz, partyType, partyId) =>
  money(getPartyBalances(biz, partyType).get(partyId) || 0);

// ─── Rebuild ──────────────────────────────────────────────────────────────────

// Remember which item each invoice line refers to, so that renaming an item
// doesn't disconnect it from its history
const linkLinesToItems = (biz, documents) => {
  const findItem = createItemFinder(biz);
  return (documents || []).map(inv => ({
    ...inv,
    lines: (inv.lines || []).map(line => {
      const itemId = findItem(line)?.id || null;
      return itemId === (line.itemId || null) ? line : { ...line, itemId };
    }),
  }));
};

export const recalculate = (business) => {
  const biz = {
    ...business,
    salesInvoices:    linkLinesToItems(business, business.salesInvoices),
    purchaseInvoices: linkLinesToItems(business, business.purchaseInvoices),
    salesReturns:     linkLinesToItems(business, business.salesReturns),
    purchaseReturns:  linkLinesToItems(business, business.purchaseReturns),
  };
  biz.salesInvoices    = settleInvoices(biz, 'customer');
  biz.purchaseInvoices = settleInvoices(biz, 'supplier');
  biz.bankAccounts     = (biz.bankAccounts || []).map(a =>
    ({ ...a, balance: getBankAccountBalance(biz, a) }));

  const ledgers = getAllItemLedgers(biz);
  biz.items = (biz.items || []).map(item => {
    const { entries } = ledgers.get(item.id);
    const last = entries[entries.length - 1];
    return { ...item, stock: last ? roundTo(last.runningQty, 6) : 0 };
  });
  return biz;
};

// ─── Changing records ─────────────────────────────────────────────────────────

// These don't rebuild balances: saveBusiness() does that

const upsertIn = (key) => (biz, record) => ({
  ...biz,
  [key]: [...(biz[key] || []).filter(r => r.id !== record.id), record],
});
const removeFrom = (key) => (biz, id) => ({
  ...biz,
  [key]: (biz[key] || []).filter(r => r.id !== id),
});

export const upsertTransaction  = upsertIn('transactions');
export const removeTransaction  = removeFrom('transactions');
export const upsertJournalEntry = upsertIn('journalEntries');
export const removeJournalEntry = removeFrom('journalEntries');

// Next document number. Uses the highest number, not the count, so numbers
// are never repeated after something is deleted.
export const nextNumber = (documents) => {
  const highest = (documents || [])
    .reduce((max, doc) => Math.max(max, parseInt(doc.number, 10) || 0), 0);
  return String(highest + 1).padStart(4, '0');
};

// True if any record uses this account, customer, supplier or item. Deleting
// it would remove money or stock from the reports.
export const isInUse = (biz, id) =>
  id === SALES_TAX_ACCOUNT_ID ||
  (biz.transactions || []).some(t => [
    t.accountId, t.fromAccountId, t.toAccountId, t.partyId,
    t.incomeAccountId, t.expenseAccountId,
  ].includes(id)) ||
  journalLines(biz).some(l =>
    [l.accountId, l.linkedCustomerId, l.linkedSupplierId].includes(id)) ||
  [...(biz.salesInvoices || []), ...(biz.purchaseInvoices || [])].some(inv =>
    inv.customerId === id || inv.supplierId === id ||
    (inv.lines || []).some(l => l.itemId === id)) ||
  (biz.inventoryWriteOffs || []).some(w => w.itemId === id);
