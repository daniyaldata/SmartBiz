// General ledger — turns every record into balanced double-entry postings and
// builds all the financial reports from them.
//
// A posting's amount is signed: debit is positive, credit is negative. Each
// record's postings add up to zero, so the balance sheet check is a real test:
// it fails if any record is one-sided.

import { SALES_TAX_ACCOUNT_ID } from './accounting.js';
import { getAllItemLedgers, getCostOfGoodsSold } from './inventoryCost.js';
import { getPricing } from './pricing.js';

// Opening balances have no date, so they sort before every real one
const OPENING = '';
const PROFIT_KINDS = ['sales', 'income', 'cogs', 'expense'];
const EPSILON = 0.005;

const sum = (list, pick) => list.reduce((total, x) => total + (pick(x) || 0), 0);

// ─── Postings ─────────────────────────────────────────────────────────────────

export const getPostings = (biz) => {
  const postings = [];
  const post = (date, source, account, amount, extra) => {
    if (amount || extra?.qty) postings.push({ date, source, ...account, amount: amount || 0, ...extra });
  };

  const lookup = (list) => new Map((list || []).map(x => [x.id, x]));
  const banks     = lookup(biz.bankAccounts);
  const customers = lookup(biz.customers);
  const suppliers = lookup(biz.suppliers);
  const items     = lookup(biz.items);
  const incomes   = lookup(biz.incomeAccounts);
  const expenses  = lookup(biz.expenseAccounts);
  const capitals  = lookup(biz.capitalAccounts);

  const bank = (id, name) => ({
    kind: 'bank', id: id || 'unknown', name: banks.get(id)?.name || name || 'Deleted account',
    group: banks.get(id)?.type === 'cash' ? 'cash' : 'bank',
  });
  const customer  = (id, name) => ({ kind: 'customer', id, name: customers.get(id)?.displayName || name || 'Customer' });
  const supplier  = (id, name) => ({ kind: 'supplier', id, name: suppliers.get(id)?.displayName || name || 'Supplier' });
  const inventory = (id, name) => ({ kind: 'inventory', id, name: items.get(id)?.name || name || 'Item' });
  const income    = (id, name) => ({ kind: 'income', id, name: incomes.get(id)?.name || name || 'Other income' });
  const expense   = (id, name) => {
    const account = expenses.get(id);
    return {
      kind: account?.group === 'Cost of Sales' ? 'cogs' : 'expense',
      id, name: account?.name || name || 'Other expense',
    };
  };
  const capital = (id, name) => ({
    kind: 'capital', id, name: capitals.get(id)?.name || name || 'Capital',
    group: id === SALES_TAX_ACCOUNT_ID ? 'liability' : capitals.get(id)?.type || 'equity',
  });

  const SALES          = { kind: 'sales', id: 'sales', name: 'Sales' };
  const SALES_RETURNS  = { kind: 'sales', id: 'sales-returns', name: 'Sales Returns' };
  const SALES_TAX      = capital(SALES_TAX_ACCOUNT_ID, 'Sales Tax Payable');
  const STOCK_COGS     = { kind: 'cogs', id: 'stock-cogs', name: 'Cost of stock sold' };
  const NON_STOCK      = { kind: 'expense', id: 'non-stock', name: 'Bills not linked to stock' };
  const WRITE_OFF      = expense('exp-13', 'Inventory Write-off Loss');
  const REVALUATION    = { kind: 'expense', id: 'revaluation', name: 'Stock value adjustment' };
  const OPENING_EQUITY = { kind: 'openingEquity', id: 'opening', name: 'Opening balances' };
  const SUSPENSE       = { kind: 'suspense', id: 'suspense', name: 'Uncategorised transactions' };

  // Opening balances
  const open = (account, amount, extra) => {
    post(OPENING, 'opening', account, amount, extra);
    post(OPENING, 'opening', OPENING_EQUITY, -amount);
  };
  banks.forEach(a => open(bank(a.id), a.openingBalance || 0));
  customers.forEach(c => open(customer(c.id), c.openingBalance || 0));
  suppliers.forEach(s => open(supplier(s.id), -(s.openingBalance || 0)));

  // Stock movements. Purchases and journals are only half posted here: their
  // other half comes from the bill or journal itself.
  const stockOnBill = new Map(); // bill or purchase return → value of its stock items
  getAllItemLedgers(biz).forEach(({ entries }, itemId) => entries.forEach(e => {
    const stock = inventory(itemId);
    const qty   = e.qtyIn - e.qtyOut;
    switch (e.type) {
      case 'opening':
        open(stock, e.lineValue, { qty });
        break;
      case 'purchase':
        post(e.date, e.sourceId, stock, e.lineValue, { qty });
        stockOnBill.set(e.sourceId, (stockOnBill.get(e.sourceId) || 0) + e.lineValue);
        break;
      case 'sale':
        post(e.date, e.sourceId, stock, -e.lineValue, { qty });
        post(e.date, e.sourceId, STOCK_COGS, e.lineValue);
        break;
      case 'sale_return':
        post(e.date, e.sourceId, stock, e.lineValue, { qty });
        post(e.date, e.sourceId, STOCK_COGS, -e.lineValue);
        break;
      case 'purchase_return':
        // The supplier's credit can differ from what the stock was valued at
        post(e.date, e.sourceId, stock, -e.lineValue, { qty });
        post(e.date, e.sourceId, REVALUATION, e.lineValue - e.credit);
        stockOnBill.set(e.sourceId, (stockOnBill.get(e.sourceId) || 0) + e.credit);
        break;
      case 'writeoff':
        post(e.date, e.sourceId, stock, -e.lineValue, { qty });
        post(e.date, e.sourceId, WRITE_OFF, e.lineValue);
        break;
      default: {
        // The journal posts its own amount below. If stock really changed by a
        // different value (it leaves at average cost), post the difference.
        const change = e.type === 'journal_out' ? -e.lineValue : e.lineValue;
        post(e.date, e.sourceId, stock, change - e.journalAmount, { qty });
        post(e.date, e.sourceId, REVALUATION, e.journalAmount - change);
      }
    }
  }));

  (biz.salesInvoices || []).forEach(inv => {
    post(inv.date, inv.id, customer(inv.customerId, inv.customerName), inv.total || 0);
    const { tax } = getPricing(inv);
    post(inv.date, inv.id, SALES_TAX, -tax);
    post(inv.date, inv.id, SALES, tax - (inv.total || 0));
  });

  (biz.purchaseInvoices || []).forEach(inv => {
    const total = inv.total || 0;
    post(inv.date, inv.id, supplier(inv.supplierId, inv.supplierName), -total);
    const tax = inv.taxClaimable === false ? 0 : getPricing(inv).tax;
    post(inv.date, inv.id, SALES_TAX, tax);
    const nonStock = total - tax - (stockOnBill.get(inv.id) || 0);
    if (Math.abs(nonStock) > 1e-6) post(inv.date, inv.id, NON_STOCK, nonStock);
  });

  (biz.salesReturns || []).forEach(ret => {
    post(ret.date, ret.id, customer(ret.customerId, ret.customerName), -ret.total);
    post(ret.date, ret.id, SALES_TAX, ret.tax);
    post(ret.date, ret.id, SALES_RETURNS, ret.total - ret.tax);
  });

  (biz.purchaseReturns || []).forEach(ret => {
    const tax = ret.taxClaimable === false ? 0 : ret.tax;
    post(ret.date, ret.id, supplier(ret.supplierId, ret.supplierName), ret.total);
    post(ret.date, ret.id, SALES_TAX, -tax);
    const nonStock = ret.total - tax - (stockOnBill.get(ret.id) || 0);
    if (Math.abs(nonStock) > 1e-6) post(ret.date, ret.id, NON_STOCK, -nonStock);
  });

  // What a receipt or payment was for
  const getPurpose = (t) => {
    if (t.partyId && t.partyType === 'customer') return customer(t.partyId, t.partyName);
    if (t.partyId && t.partyType === 'supplier') return supplier(t.partyId, t.partyName);
    const id   = t.transactionType === 'receipt' ? t.incomeAccountId   : t.expenseAccountId;
    const name = t.transactionType === 'receipt' ? t.incomeAccountName : t.expenseAccountName;
    if (!id) return SUSPENSE;
    if (capitals.has(id)) return capital(id);
    return t.transactionType === 'receipt' ? income(id, name) : expense(id, name);
  };

  (biz.transactions || []).forEach(t => {
    const amount = t.amount || 0;
    if (t.transactionType === 'transfer') {
      post(t.date, t.id, bank(t.toAccountId, t.toAccountName), amount);
      post(t.date, t.id, bank(t.fromAccountId, t.fromAccountName), -amount);
      return;
    }
    const purpose = getPurpose(t);
    const signed  = t.transactionType === 'receipt' ? amount : -amount;
    const party   = t.partyName || (purpose === SUSPENSE ? 'Uncategorised' : purpose.name);
    // Cash flow lists payments by category, and receipts by who paid
    const label   = t.transactionType === 'payment' && !t.partyId && purpose !== SUSPENSE
      ? purpose.name : party;
    post(t.date, t.id, bank(t.accountId, t.accountName), signed, { label });
    post(t.date, t.id, purpose, -signed);
  });

  const journalAccounts = { bank, customer, supplier, inventory, income, expense, capital };
  (biz.journalEntries || []).forEach(je => (je.lines || []).forEach(line => {
    const account = journalAccounts[line.accountCategory];
    if (!account) return;
    post(
      je.date, je.id,
      account(line.accountId || line.linkedCustomerId || line.linkedSupplierId, line.accountName),
      (line.debit || 0) - (line.credit || 0),
      line.accountCategory === 'bank' ? { label: 'Journal entries' } : undefined
    );
  }));

  return postings;
};

// ─── Grouping ─────────────────────────────────────────────────────────────────

const balancesByAccount = (postings) => {
  const accounts = new Map();
  postings.forEach(p => {
    const key = `${p.kind}:${p.id}`;
    if (!accounts.has(key)) {
      accounts.set(key, { kind: p.kind, id: p.id, name: p.name, group: p.group, amount: 0, qty: 0 });
    }
    const account = accounts.get(key);
    account.amount += p.amount;
    account.qty    += p.qty || 0;
  });
  return [...accounts.values()];
};

const isMaterial = (account) => Math.abs(account.amount) >= EPSILON;

// ─── Profit & loss ────────────────────────────────────────────────────────────

const getProfitAndLoss = (biz, postings, startDate, endDate) => {
  const accounts = balancesByAccount(
    postings.filter(p => p.date >= startDate && p.date <= endDate && PROFIT_KINDS.includes(p.kind))
  );
  const rows = (kind, sign) => accounts
    .filter(a => a.kind === kind && isMaterial(a))
    .map(a => ({ name: a.name, amount: a.amount * sign, id: a.id }))
    .sort((a, b) => b.amount - a.amount);

  const salesRows    = rows('sales', -1);
  const totalSales   = sum(salesRows, r => r.amount);
  const salesReturns = -sum(salesRows.filter(r => r.id === 'sales-returns'), r => r.amount);
  const incomeRows   = rows('income', -1);
  const otherIncome  = sum(incomeRows, r => r.amount);
  const costRows     = rows('cogs', 1);
  const totalCOGS    = sum(costRows, r => r.amount);
  const expenseRows  = rows('expense', 1);
  const totalExpenses = sum(expenseRows, r => r.amount);
  const grossProfit  = totalSales - totalCOGS;
  const netProfit    = grossProfit + otherIncome - totalExpenses;
  const margin = (profit) => (totalSales > 0 ? (profit / totalSales) * 100 : 0).toFixed(1);

  return {
    totalSales, salesReturns,
    invoiceCount: (biz.salesInvoices || [])
      .filter(i => i.date >= startDate && i.date <= endDate).length,
    incomeRows, otherIncome,
    cogsBreakdown: getCostOfGoodsSold(biz, startDate, endDate).breakdown,
    otherCostRows: costRows.filter(r => r.id !== 'stock-cogs'),
    totalCOGS, grossProfit, grossMargin: margin(grossProfit),
    expenseBreakdown: expenseRows, totalExpenses,
    netProfit, netMargin: margin(netProfit),
  };
};

// ─── Balance sheet ────────────────────────────────────────────────────────────

const getBalanceSheet = (biz, postings, asOf) => {
  const accounts = balancesByAccount(postings.filter(p => p.date <= asOf));
  const of       = (kind) => accounts.filter(a => a.kind === kind);
  const debits   = (list) => sum(list.filter(a => a.amount > 0), a => a.amount);
  const credits  = (list) => -sum(list.filter(a => a.amount < 0), a => a.amount);
  const capitalRows = (group, sign) => of('capital')
    .filter(a => a.group === group && isMaterial(a))
    .map(a => ({ id: a.id, name: a.name, amount: a.amount * sign }));

  const suspense    = sum(of('suspense'), a => a.amount);
  const cashOnHand  = sum(of('bank').filter(a => a.group === 'cash'), a => a.amount);
  const bankBalance = sum(of('bank').filter(a => a.group !== 'cash'), a => a.amount);

  const receivables      = debits(of('customer'));
  const customerAdvances = credits(of('customer'));
  const payables         = credits(of('supplier'));
  const supplierAdvances = debits(of('supplier'));
  const inventoryValue   = debits(of('inventory'));
  const oversoldStock    = credits(of('inventory'));

  const otherAssets      = capitalRows('asset', 1);
  // More tax paid to suppliers than collected: the tax office owes you
  const isRefund = (row) => row.id === SALES_TAX_ACCOUNT_ID && row.amount < 0;
  const otherLiabilities = capitalRows('liability', -1).filter(row => !isRefund(row));
  capitalRows('liability', -1).filter(isRefund)
    .forEach(row => otherAssets.push({ name: 'Sales Tax Refundable', amount: -row.amount }));
  const equityRows       = capitalRows('equity', -1);
  if (suspense > EPSILON)  otherAssets.push({ name: 'Uncategorised payments', amount: suspense });
  if (suspense < -EPSILON) otherLiabilities.push({ name: 'Uncategorised receipts', amount: -suspense });

  const openingEquity  = -sum(of('openingEquity'), a => a.amount);
  const retainedProfit = -sum(accounts.filter(a => PROFIT_KINDS.includes(a.kind)), a => a.amount);

  const totalAssets = cashOnHand + bankBalance + receivables + supplierAdvances
    + inventoryValue + sum(otherAssets, r => r.amount);
  const totalLiabilities = payables + customerAdvances + oversoldStock
    + sum(otherLiabilities, r => r.amount);
  const totalEquity = openingEquity + sum(equityRows, r => r.amount) + retainedProfit;

  const units = new Map((biz.items || []).map(i => [i.id, i.unit]));
  return {
    asOf,
    cashOnHand, bankBalance, receivables, supplierAdvances, inventoryValue, otherAssets,
    totalAssets,
    payables, customerAdvances, oversoldStock, otherLiabilities, totalLiabilities,
    openingEquity, equityRows, retainedProfit, totalEquity,
    difference: totalAssets - totalLiabilities - totalEquity,
    inventoryBreakdown: of('inventory').filter(a => a.amount >= EPSILON).map(a => ({
      name: a.name, stock: Number(a.qty.toFixed(6)), value: a.amount,
      avgCost: a.qty > 0 ? a.amount / a.qty : 0,
      unit: units.get(a.id) || 'units',
    })),
  };
};

// ─── Cash flow ────────────────────────────────────────────────────────────────

const getCashFlow = (postings, startDate, endDate) => {
  const cash    = postings.filter(p => p.kind === 'bank');
  const opening = sum(cash.filter(p => p.date < startDate), p => p.amount);

  // Net each record first: moving money between your own accounts isn't cash flow
  const bySource = new Map();
  cash.filter(p => p.date >= startDate && p.date <= endDate).forEach(p => {
    const row = bySource.get(p.source) || { label: p.label || 'Other', amount: 0 };
    row.amount += p.amount;
    bySource.set(p.source, row);
  });

  const group = (sign) => {
    const totals = new Map();
    bySource.forEach(({ label, amount }) => {
      if (amount * sign < EPSILON) return;
      totals.set(label, (totals.get(label) || 0) + amount * sign);
    });
    return [...totals].map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount);
  };

  const inRows   = group(1);
  const outRows  = group(-1);
  const totalIn  = sum(inRows, r => r.amount);
  const totalOut = sum(outRows, r => r.amount);
  return { opening, inRows, outRows, totalIn, totalOut, net: totalIn - totalOut, closing: opening + totalIn - totalOut };
};

// ─── Sales tax ────────────────────────────────────────────────────────────────

// Tax charged and tax that can be claimed back, by rate, less returns
const getTaxReport = (biz, startDate, endDate) => {
  const byRate = new Map();
  const add = (list, sign, netKey, taxKey) => (list || [])
    .filter(d => d.date >= startDate && d.date <= endDate && d.taxClaimable !== false)
    .forEach(doc => {
      // Returns keep their own amounts; invoices are worked out from their lines
      const lines = doc.invoiceId ? doc.lines : getPricing(doc).lines;
      lines.forEach(l => {
        const row = byRate.get(l.taxRate) ||
          { rate: l.taxRate, salesNet: 0, outputTax: 0, purchasesNet: 0, inputTax: 0 };
        row[netKey] += sign * l.net;
        row[taxKey] += sign * l.tax;
        byRate.set(l.taxRate, row);
      });
    });
  const charged = (list) => (list || []).map(d => ({ ...d, taxClaimable: true }));
  add(charged(biz.salesInvoices), 1, 'salesNet', 'outputTax');
  add(charged(biz.salesReturns), -1, 'salesNet', 'outputTax');
  add(biz.purchaseInvoices, 1, 'purchasesNet', 'inputTax');
  add(biz.purchaseReturns, -1, 'purchasesNet', 'inputTax');

  const rows      = [...byRate.values()].sort((a, b) => b.rate - a.rate);
  const outputTax = sum(rows, r => r.outputTax);
  const inputTax  = sum(rows, r => r.inputTax);
  return { rows, outputTax, inputTax, payable: outputTax - inputTax };
};

// ─── Trial balance ────────────────────────────────────────────────────────────

const CONTROL_ACCOUNTS = {
  customer:  'Accounts Receivable',
  supplier:  'Accounts Payable',
  inventory: 'Inventory',
};

// The usual order: what you own, what you owe, equity, income, then costs
const TRIAL_ORDER = [
  'bank', 'customer', 'inventory', 'supplier', 'capital', 'openingEquity', 'suspense',
  'sales', 'income', 'cogs', 'expense',
];

const getTrialBalance = (postings, asOf) => {
  const rows = balancesByAccount(
    postings.filter(p => p.date <= asOf).map(p => (CONTROL_ACCOUNTS[p.kind]
      ? { ...p, id: p.kind, name: CONTROL_ACCOUNTS[p.kind] } : p))
  )
    .filter(isMaterial)
    .sort((a, b) => TRIAL_ORDER.indexOf(a.kind) - TRIAL_ORDER.indexOf(b.kind))
    .map(a => ({ name: a.name, debit: Math.max(a.amount, 0), credit: Math.max(-a.amount, 0) }));
  return {
    rows,
    totalDebit:  sum(rows, r => r.debit),
    totalCredit: sum(rows, r => r.credit),
  };
};

// ─── All reports ──────────────────────────────────────────────────────────────

export const getReports = (biz, { startDate, endDate }) => {
  const postings = getPostings(biz);
  return {
    pnl:          getProfitAndLoss(biz, postings, startDate, endDate),
    balanceSheet: getBalanceSheet(biz, postings, endDate),
    cashFlow:     getCashFlow(postings, startDate, endDate),
    trialBalance: getTrialBalance(postings, endDate),
    tax:          getTaxReport(biz, startDate, endDate),
  };
};
