import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  recalculate, getPartyBalance, nextNumber, isInUse,
  upsertTransaction, removeTransaction, upsertJournalEntry, removeJournalEntry,
} from '../src/data/accounting.js';
import { getPostings, getReports } from '../src/data/ledger.js';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const YEAR = { startDate: '2026-01-01', endDate: '2026-12-31' };
const near = (actual, expected, what = 'value') =>
  assert.ok(Math.abs(actual - expected) < 0.01, `${what}: expected ${expected}, got ${actual}`);

const business = (data = {}) => ({
  bankAccounts: [
    { id: 'cash', name: 'Cash', type: 'cash', openingBalance: 0 },
    { id: 'bank', name: 'Bank', type: 'bank', openingBalance: 0 },
  ],
  incomeAccounts:  [{ id: 'comm', name: 'Commission', group: 'Revenue' }],
  expenseAccounts: [
    { id: 'rent', name: 'Rent', group: 'Operating Expenses' },
    { id: 'freight', name: 'Freight', group: 'Cost of Sales' },
    { id: 'depn', name: 'Depreciation', group: 'Operating Expenses' },
  ],
  capitalAccounts: [
    { id: 'capital', name: 'Capital', type: 'equity' },
    { id: 'drawings', name: 'Drawings', type: 'equity' },
    { id: 'loan', name: 'Loan', type: 'liability' },
    { id: 'equip', name: 'Equipment', type: 'asset' },
    { id: 'accdep', name: 'Accumulated Depreciation', type: 'asset' },
  ],
  customers: [{ id: 'c1', displayName: 'Ali' }, { id: 'c2', displayName: 'Sara' }],
  suppliers: [{ id: 's1', displayName: 'Traders' }],
  items: [{ id: 'pen', name: 'Pen' }],
  salesInvoices: [], purchaseInvoices: [], transactions: [],
  journalEntries: [], inventoryWriteOffs: [],
  ...data,
});

const lines = (qty, rate, name) => [{ id: 'l1', description: name, qty: String(qty), rate: String(rate) }];
const sale = (id, date, qty, rate, extra = {}) => ({
  id, number: '0001', date, customerId: 'c1', total: qty * rate, lines: lines(qty, rate, 'Pen'), ...extra,
});
const bill = (id, date, qty, rate, extra = {}) => ({
  id, number: '0001', date, supplierId: 's1', total: qty * rate, lines: lines(qty, rate, 'Pen'), ...extra,
});
const receipt = (id, amount, extra = {}) => ({
  id, transactionType: 'receipt', date: '2026-06-01', accountId: 'cash',
  partyType: 'customer', partyId: 'c1', amount, ...extra,
});
const payment = (id, amount, extra = {}) => ({
  id, transactionType: 'payment', date: '2026-06-01', accountId: 'cash',
  partyType: 'supplier', partyId: 's1', amount, ...extra,
});
const noParty = { partyType: null, partyId: null };
const journal = (id, ...entries) => ({
  id, date: '2026-06-01', description: id,
  lines: entries.map(([accountCategory, accountId, debit, credit, extra], i) =>
    ({ lineId: `${id}-${i}`, accountCategory, accountId, debit, credit, ...extra })),
});
const paid = (biz, list = 'salesInvoices') =>
  Object.fromEntries(recalculate(biz)[list].map(i => [i.id, i.amountPaid]));

// The rules that must hold for any set of books
const assertBooksAreSound = (unsaved, range = YEAR) => {
  const biz = recalculate(unsaved);

  const bySource = new Map();
  getPostings(biz).forEach(p => bySource.set(p.source, (bySource.get(p.source) || 0) + p.amount));
  bySource.forEach((total, source) => near(total, 0, `debits = credits for ${source}`));

  const reports = getReports(biz, range);
  const { balanceSheet: bs, trialBalance: tb, cashFlow } = reports;
  near(bs.difference, 0, 'assets − liabilities − equity');
  near(tb.totalDebit, tb.totalCredit, 'trial balance');
  near(cashFlow.closing, bs.cashOnHand + bs.bankBalance, 'cash flow closing balance');

  // The ledger must agree with every balance shown elsewhere in the app
  near(bs.cashOnHand + bs.bankBalance, biz.bankAccounts.reduce((s, a) => s + a.balance, 0), 'bank balances');
  const parties = (type, list) => biz[list].map(p => getPartyBalance(biz, type, p.id));
  const positive = (list) => list.filter(n => n > 0).reduce((s, n) => s + n, 0);
  near(bs.receivables, positive(parties('customer', 'customers')), 'receivables');
  near(bs.payables, positive(parties('supplier', 'suppliers')), 'payables');
  bs.inventoryBreakdown.forEach(row =>
    near(row.stock, biz.items.find(i => i.name === row.name).stock, `${row.name} stock`));
  return reports;
};

// ─── Invoices and payments ────────────────────────────────────────────────────

const twoInvoices = [sale('i1', '2026-01-01', 1, 100), sale('i2', '2026-01-02', 1, 100)];

test('an overpaid receipt pays later invoices, and deleting it undoes everything', () => {
  const before = business({ salesInvoices: twoInvoices });
  const after  = upsertTransaction(before, receipt('r1', 150, { linkedInvoiceId: 'i1' }));
  assert.deepEqual(paid(after), { i1: 100, i2: 50 });
  assert.deepEqual(paid(removeTransaction(after, 'r1')), { i1: 0, i2: 0 });
});

test('editing a receipt replaces its old effect', () => {
  let biz = upsertTransaction(business({ salesInvoices: twoInvoices }), receipt('r1', 150));
  biz = recalculate(upsertTransaction(biz, receipt('r1', 30, { accountId: 'bank' })));
  assert.deepEqual(paid(biz), { i1: 30, i2: 0 });
  assert.deepEqual(biz.bankAccounts.map(a => a.balance), [0, 30]);
});

test('an advance is used when the invoice arrives later', () => {
  const biz = business({ transactions: [receipt('r1', 60)], salesInvoices: [twoInvoices[0]] });
  assert.deepEqual(paid(biz), { i1: 60 });
});

test('unlinked money pays the oldest invoice by date, not by entry order', () => {
  const biz = business({ salesInvoices: [...twoInvoices].reverse(), transactions: [receipt('r1', 100)] });
  assert.deepEqual(paid(biz), { i2: 0, i1: 100 });
});

test('one customer\'s money never pays another customer\'s invoice', () => {
  const biz = business({
    salesInvoices: [sale('i1', '2026-01-01', 1, 100, { customerId: 'c2' })],
    transactions: [receipt('r1', 100, { linkedInvoiceId: 'i1' })],
  });
  assert.deepEqual(paid(biz), { i1: 0 });
});

test('reducing or deleting a paid invoice frees the money for others', () => {
  const biz = business({ salesInvoices: twoInvoices, transactions: [receipt('r1', 100, { linkedInvoiceId: 'i1' })] });
  const smaller = { ...biz, salesInvoices: [sale('i1', '2026-01-01', 1, 40), twoInvoices[1]] };
  assert.deepEqual(paid(smaller), { i1: 40, i2: 60 });
  assert.deepEqual(paid({ ...biz, salesInvoices: [twoInvoices[1]] }), { i2: 100 });
});

test('journals settle invoices, and deleting the journal undoes it', () => {
  const entry = journal('j1', ['bank', 'cash', 100, 0], ['customer', 'c1', 0, 100]);
  const after = upsertJournalEntry(business({ salesInvoices: twoInvoices }), entry);
  assert.deepEqual(paid(after), { i1: 100, i2: 0 });
  assert.deepEqual(paid(removeJournalEntry(after, 'j1')), { i1: 0, i2: 0 });
});

test('a refund to a customer and from a supplier changes what is owed', () => {
  const biz = business({
    salesInvoices: [twoInvoices[0]], purchaseInvoices: [bill('b1', '2026-01-01', 1, 80)],
    transactions: [
      receipt('r1', 100), payment('p1', 80),
      payment('refund-out', 25, { partyType: 'customer', partyId: 'c1' }),
      receipt('refund-in', 10, { partyType: 'supplier', partyId: 's1' }),
    ],
  });
  near(getPartyBalance(biz, 'customer', 'c1'), 25);
  near(getPartyBalance(biz, 'supplier', 's1'), 10);
  assertBooksAreSound(biz);
});

// ─── Stock ────────────────────────────────────────────────────────────────────

test('saving a stock journal twice does not double the stock', () => {
  const entry = journal('j1', ['inventory', 'pen', 1000, 0, { qty: 10 }], ['capital', 'capital', 0, 1000]);
  let biz = recalculate(upsertJournalEntry(business(), entry));
  biz = recalculate(upsertJournalEntry(biz, entry));
  assert.equal(biz.items[0].stock, 10);
  assertBooksAreSound(biz);
});

test('renaming an item keeps its stock and cost history', () => {
  const saved = recalculate(business({
    purchaseInvoices: [bill('b1', '2026-01-01', 10, 100)],
    salesInvoices: [sale('i1', '2026-01-02', 4, 150)],
  }));
  const renamed = recalculate({ ...saved, items: [{ ...saved.items[0], name: 'Blue Pen' }] });
  assert.equal(renamed.items[0].stock, 6);
  near(getReports(renamed, YEAR).pnl.totalCOGS, 400);
});

// ─── Reports ──────────────────────────────────────────────────────────────────

test('owner\'s money, loans and equipment are not income or expenses', () => {
  const biz = business({ transactions: [
    receipt('t1', 5000, { ...noParty, incomeAccountId: 'capital' }),
    receipt('t2', 2000, { ...noParty, incomeAccountId: 'loan' }),
    payment('t3', 1500, { ...noParty, expenseAccountId: 'equip' }),
    payment('t4', 300, { ...noParty, expenseAccountId: 'drawings' }),
    payment('t5', 200, { ...noParty, expenseAccountId: 'rent' }),
  ] });
  const { pnl, balanceSheet } = assertBooksAreSound(biz);
  near(pnl.netProfit, -200);
  near(balanceSheet.totalAssets, 6500);
  near(balanceSheet.totalLiabilities, 2000);
  near(balanceSheet.totalEquity, 4500);
});

test('journals reach the profit and loss on both sides', () => {
  const { pnl } = assertBooksAreSound(business({ journalEntries: [
    journal('j1', ['bank', 'bank', 700, 0], ['income', 'comm', 0, 700]),
    journal('j2', ['expense', 'rent', 300, 0], ['bank', 'bank', 0, 300]),
    journal('j3', ['bank', 'bank', 100, 0], ['expense', 'rent', 0, 100]),
    journal('j4', ['expense', 'depn', 50, 0], ['capital', 'accdep', 0, 50]),
  ] }));
  near(pnl.otherIncome, 700);
  near(pnl.totalExpenses, 250);
  near(pnl.netProfit, 450);
});

test('a bill for something not in stock is an expense', () => {
  const { pnl, balanceSheet } = assertBooksAreSound(business({ purchaseInvoices: [
    { ...bill('b1', '2026-01-01', 1, 900), lines: lines(1, 900, 'Electricity') },
  ] }));
  near(pnl.totalExpenses, 900);
  near(balanceSheet.payables, 900);
});

test('cost of sales accounts reduce gross profit', () => {
  const { pnl } = assertBooksAreSound(business({
    salesInvoices: [{ ...sale('i1', '2026-01-01', 1, 500), lines: lines(1, 500, 'Service') }],
    transactions: [payment('p1', 120, { ...noParty, expenseAccountId: 'freight' })],
  }));
  near(pnl.grossProfit, 380);
  near(pnl.totalExpenses, 0);
});

test('money in advance is a liability, not negative receivables', () => {
  const { balanceSheet } = assertBooksAreSound(business({
    salesInvoices: [sale('i1', '2026-01-01', 1, 100)],
    transactions: [receipt('r1', 70, { partyId: 'c2' })],
  }));
  near(balanceSheet.receivables, 100);
  near(balanceSheet.customerAdvances, 70);
});

test('transfers between own accounts are not cash flow', () => {
  const { cashFlow } = assertBooksAreSound(business({
    bankAccounts: [
      { id: 'cash', name: 'Cash', type: 'cash', openingBalance: 1000 },
      { id: 'bank', name: 'Wallet', type: 'mobile', openingBalance: 0 },
    ],
    transactions: [{ id: 't1', transactionType: 'transfer', date: '2026-06-01', fromAccountId: 'cash', toAccountId: 'bank', amount: 400 }],
    journalEntries: [journal('j1', ['bank', 'cash', 50, 0], ['bank', 'bank', 0, 50])],
  }));
  near(cashFlow.totalIn, 0);
  near(cashFlow.totalOut, 0);
  near(cashFlow.closing, 1000);
});

test('last year\'s profit stays in equity and out of this year\'s profit', () => {
  const biz = business({ salesInvoices: [
    { ...sale('i1', '2025-12-31', 1, 100), lines: lines(1, 100, 'Service') },
    { ...sale('i2', '2026-01-01', 1, 250), lines: lines(1, 250, 'Service') },
  ] });
  const { pnl, balanceSheet } = assertBooksAreSound(biz);
  near(pnl.netProfit, 250);
  near(balanceSheet.retainedProfit, 350);
  near(getReports(biz, { startDate: '2025-01-01', endDate: '2025-12-31' }).balanceSheet.totalAssets, 100);
});

test('a one-sided record is caught by the balance check', () => {
  const biz = business({ journalEntries: [journal('bad', ['bank', 'cash', 100, 0])] });
  near(getReports(biz, YEAR).balanceSheet.difference, 100);
});

test('a full trading year gives the figures worked out by hand', () => {
  const { pnl, balanceSheet: bs } = assertBooksAreSound(business({
    bankAccounts: [
      { id: 'cash', name: 'Cash', type: 'cash', openingBalance: 5000 },
      { id: 'bank', name: 'Bank', type: 'bank', openingBalance: 20000 },
    ],
    customers: [{ id: 'c1', displayName: 'Ali', openingBalance: 1000 }],
    suppliers: [{ id: 's1', displayName: 'Traders', openingBalance: 2000 }],
    items: [{ id: 'pen', name: 'Pen', openingStock: 10, openingStockRate: 100, createdAt: '2026-01-01T00:00:00Z' }],
    purchaseInvoices: [bill('b1', '2026-02-01', 30, 120)],         // average (1000 + 3600) / 40 = 115
    salesInvoices: [sale('i1', '2026-03-01', 20, 200)],            // sales 4000, cost 2300
    inventoryWriteOffs: [{ id: 'w1', itemId: 'pen', date: '2026-04-01', qty: 2 }], // loss 230
    transactions: [
      receipt('r1', 3500), payment('p1', 4000, { accountId: 'bank' }),
      payment('p2', 600, { ...noParty, expenseAccountId: 'rent' }),
    ],
  }));
  near(pnl.grossProfit, 1700);
  near(pnl.totalExpenses, 830);
  near(pnl.netProfit, 870);
  near(bs.cashOnHand, 7900);
  near(bs.bankBalance, 16000);
  near(bs.receivables, 1500);
  near(bs.payables, 1600);
  near(bs.inventoryValue, 18 * 115);
  near(bs.openingEquity, 25000);
  near(bs.totalAssets, 27470);
  near(bs.totalEquity, 25870);
});

test('the books stay balanced for 300 random businesses', () => {
  let seed = 7;
  const random = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const pick = (list) => list[random(list.length)];
  const day  = () => `2026-${String(1 + random(12)).padStart(2, '0')}-${String(1 + random(28)).padStart(2, '0')}`;

  for (let run = 0; run < 300; run++) {
    let biz = business({
      items: [
        { id: 'pen', name: 'Pen', openingStock: random(5), openingStockRate: 90, purchasePrice: 80 },
        { id: 'ink', name: 'Ink' },
      ],
      customers: [{ id: 'c1', openingBalance: random(500) - 100 }, { id: 'c2' }],
      suppliers: [{ id: 's1', openingBalance: random(300) }],
    });
    for (let n = 0; n < 25; n++) {
      const id = `x${random(18)}`; // repeats, so records also get edited
      const amount = 1 + random(90000) / 100;
      const document = {
        ...sale(id, day(), 1 + random(9), amount), customerId: pick(['c1', 'c2']), supplierId: 's1',
        lines: lines(1, 1, 'x'),
      };
      const qty = 1 + random(9);
      document.lines = [...lines(qty, amount, pick(['Pen', 'Ink', 'Service'])), ...lines(2, 5, 'Delivery')];
      document.total = qty * amount + 10;
      const put = (key) => { biz = { ...biz, [key]: [...biz[key].filter(r => r.id !== id), document] }; };
      const linkedInvoiceId = pick([null, `x${random(18)}`]);
      const type = pick(['customer', 'supplier']);
      const party = { partyType: type, partyId: type === 'customer' ? pick(['c1', 'c2']) : 's1', date: day() };
      const accountId = pick(['cash', 'bank']);
      switch (random(9)) {
        case 0: case 1: put('salesInvoices'); break;
        case 2: case 3: put('purchaseInvoices'); break;
        case 4: biz = upsertTransaction(biz, receipt(id, amount, { ...party, linkedInvoiceId, accountId })); break;
        case 5: biz = upsertTransaction(biz, payment(id, amount, { ...party, linkedInvoiceId, accountId })); break;
        case 6: biz = upsertTransaction(biz, payment(id, amount, { ...noParty, date: day(), expenseAccountId: pick(['rent', 'equip', null]) })); break;
        case 7: biz = upsertJournalEntry(biz, {
          ...journal(id,
            ['inventory', pick(['pen', 'ink']), ...pick([[amount, 0], [0, amount]]), { qty: random(4) }],
            [...pick([['bank', 'cash'], ['customer', 'c1'], ['supplier', 's1'], ['income', 'comm']]), 0, 0]),
          date: day(),
        }); {
          const [first, second] = biz.journalEntries.at(-1).lines;
          second.debit = first.credit; second.credit = first.debit;
        } break;
        default:
          biz = random(2)
            ? removeTransaction(biz, id)
            : { ...biz, inventoryWriteOffs: [...biz.inventoryWriteOffs.filter(w => w.id !== id), { id, itemId: 'pen', date: day(), qty: 1 + random(3) }] };
      }
    }
    assertBooksAreSound(biz);
    assertBooksAreSound(biz, { startDate: '2026-04-01', endDate: '2026-12-31' });
    assert.deepEqual(recalculate(recalculate(biz)), recalculate(biz));
    [...recalculate(biz).salesInvoices, ...recalculate(biz).purchaseInvoices].forEach(inv =>
      assert.ok(inv.amountPaid >= 0 && inv.amountPaid <= inv.total + 0.01));
  }
});

// ─── Safeguards ───────────────────────────────────────────────────────────────

test('invoice numbers are never reused after a deletion', () => {
  assert.equal(nextNumber([]), '0001');
  assert.equal(nextNumber([{ number: '0001' }, { number: '0003' }]), '0004');
});

test('records in use are detected before deleting', () => {
  const biz = recalculate(business({ salesInvoices: [twoInvoices[0]], transactions: [receipt('r1', 10)] }));
  ['c1', 'pen', 'cash'].forEach(id => assert.ok(isInUse(biz, id), id));
  ['c2', 's1', 'bank', 'rent'].forEach(id => assert.ok(!isInUse(biz, id), id));
});
