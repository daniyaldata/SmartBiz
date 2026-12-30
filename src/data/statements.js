// The history of one customer, supplier or bank account, oldest first, with the
// balance after each entry. The last balance always equals the one shown
// elsewhere in the app.

import { SIDES } from './accounting.js';
import { dayOf } from './dates.js';
import { RETURN_TYPES } from './returns.js';
import { getInvoiceRef } from './invoiceTypes.js';

const withBalances = (opening, entries) => {
  const sorted = entries
    .filter(e => e.change)
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  let balance = 0;
  return [
    ...(opening ? [{ id: 'opening', title: 'Opening balance', change: opening }] : []),
    ...sorted,
  ].map(entry => {
    balance = Math.round((balance + entry.change) * 100) / 100;
    return { ...entry, balance };
  });
};

const reference = (t) => (t.reference ? ` · Ref ${t.reference}` : '');

const fromJournals = (biz, matches, getChange) => (biz.journalEntries || []).flatMap(je =>
  (je.lines || []).filter(matches).map((line, i) => ({
    id: `${je.id}-${i}`, date: dayOf(je.date), title: je.description, detail: 'Journal entry',
    change: getChange(line), open: { route: 'JournalEntries' },
  })));

// change is + when they owe more (customer) or you owe more (supplier)
export const getPartyStatement = (biz, partyType, partyId) => {
  const side = SIDES[partyType];
  const type = partyType === 'customer' ? 'sales' : 'purchase';
  const kind = RETURN_TYPES[type];
  const party = (biz[side.list] || []).find(p => p.id === partyId);
  const own = (list) => (list || []).filter(doc => doc[side.invoiceKey] === partyId);

  return withBalances(party?.openingBalance || 0, [
    ...own(biz[side.invoices]).map(inv => ({
      id: inv.id, date: inv.date, title: type === 'sales' ? 'Invoice' : 'Bill', detail: getInvoiceRef(type, inv),
      change: inv.total || 0,
      open: { route: type === 'sales' ? 'SalesInvoiceView' : 'PurchaseInvoiceView', params: { invoiceId: inv.id } },
    })),
    ...own(biz[side.returns]).map(ret => ({
      id: ret.id, date: ret.date, title: 'Return', detail: `${kind.prefix}-${ret.number}`,
      change: -(ret.total || 0),
      open: { route: 'ReturnView', params: { type, returnId: ret.id } },
    })),
    ...(biz.transactions || [])
      .filter(t => t.partyType === partyType && t.partyId === partyId &&
        [side.settledBy, side.refundedBy].includes(t.transactionType))
      .map(t => {
        const settled = t.transactionType === side.settledBy;
        const title   = !settled ? 'Refund' : type === 'sales' ? 'Money received' : 'Money paid';
        return {
          id: t.id, date: t.date, title, detail: `${t.accountName || 'Account'}${reference(t)}`,
          change: settled ? -(t.amount || 0) : t.amount || 0,
          open: { route: 'TransactionForm', params: { transactionId: t.id } },
        };
      }),
    ...fromJournals(biz,
      l => l.accountCategory === partyType && (l.accountId || l[side.linkedKey]) === partyId,
      l => -side.settles(l)),
  ]);
};

// change is + for money in
export const getAccountStatement = (biz, accountId) => {
  const account = (biz.bankAccounts || []).find(a => a.id === accountId);
  const open    = (t) => ({ route: 'TransactionForm', params: { transactionId: t.id } });
  const entries = (biz.transactions || []).flatMap(t => {
    const base = { date: t.date, open: open(t) };
    switch (t.transactionType) {
      case 'receipt':
      case 'payment': {
        if (t.accountId !== accountId) return [];
        const isReceipt = t.transactionType === 'receipt';
        const category  = isReceipt ? t.incomeAccountName : t.expenseAccountName;
        return [{
          ...base, id: t.id, title: t.partyName || category || 'Uncategorised',
          detail: `${isReceipt ? 'Money received' : 'Money paid'}${reference(t)}`,
          change: isReceipt ? t.amount || 0 : -(t.amount || 0),
        }];
      }
      case 'transfer':
        return [
          t.toAccountId === accountId &&
            { ...base, id: `${t.id}-in`, title: `From ${t.fromAccountName}`, detail: 'Transfer', change: t.amount || 0 },
          t.fromAccountId === accountId &&
            { ...base, id: `${t.id}-out`, title: `To ${t.toAccountName}`, detail: 'Transfer', change: -(t.amount || 0) },
        ].filter(Boolean);
      default:
        return [];
    }
  });
  return withBalances(account?.openingBalance || 0, [
    ...entries,
    ...fromJournals(biz,
      l => l.accountCategory === 'bank' && l.accountId === accountId,
      l => (l.debit || 0) - (l.credit || 0)),
  ]);
};
