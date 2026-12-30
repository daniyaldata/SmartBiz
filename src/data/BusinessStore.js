import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  SALES_TAX_ACCOUNT_ID, recalculate, getPartyBalance,
  upsertTransaction, removeTransaction,
  upsertJournalEntry, removeJournalEntry,
} from './accounting';
import { todayString } from './dates';

const BUSINESSES_INDEX_KEY = 'smartbiz_businesses';

// ─── DEFAULT ACCOUNTS ────────────────────────────────────────────────────────

export const DEFAULT_INCOME_ACCOUNTS = [
  { id: 'inc-1', name: 'Sales Revenue', code: '4000', type: 'income', group: 'Revenue', isDefault: true },
  { id: 'inc-2', name: 'Other Income', code: '4100', type: 'income', group: 'Revenue', isDefault: true },
  { id: 'inc-3', name: 'Interest Received', code: '4200', type: 'income', group: 'Revenue', isDefault: true },
  { id: 'inc-4', name: 'Commission Received', code: '4300', type: 'income', group: 'Revenue', isDefault: true },
  { id: 'inc-5', name: 'Rental Income', code: '4400', type: 'income', group: 'Revenue', isDefault: true },
  { id: 'inc-6', name: 'Discount Received', code: '4500', type: 'income', group: 'Revenue', isDefault: true },
];

export const DEFAULT_EXPENSE_ACCOUNTS = [
  { id: 'exp-1',  name: 'Cost of Goods Sold',      code: '5000', type: 'expense', group: 'Cost of Sales',       isDefault: true },
  { id: 'exp-2',  name: 'Rent',                     code: '6000', type: 'expense', group: 'Operating Expenses',  isDefault: true },
  { id: 'exp-3',  name: 'Salaries',                 code: '6100', type: 'expense', group: 'Operating Expenses',  isDefault: true },
  { id: 'exp-4',  name: 'Utilities',                code: '6200', type: 'expense', group: 'Operating Expenses',  isDefault: true },
  { id: 'exp-5',  name: 'Transport',                code: '6300', type: 'expense', group: 'Operating Expenses',  isDefault: true },
  { id: 'exp-6',  name: 'Fuel',                     code: '6400', type: 'expense', group: 'Operating Expenses',  isDefault: true },
  { id: 'exp-7',  name: 'Repairs & Maintenance',    code: '6500', type: 'expense', group: 'Operating Expenses',  isDefault: true },
  { id: 'exp-8',  name: 'Stationery',               code: '6600', type: 'expense', group: 'Operating Expenses',  isDefault: true },
  { id: 'exp-9',  name: 'Telephone & Internet',     code: '6700', type: 'expense', group: 'Operating Expenses',  isDefault: true },
  { id: 'exp-10', name: 'Discount Provided',        code: '6800', type: 'expense', group: 'Operating Expenses',  isDefault: true },
  { id: 'exp-11', name: 'Bank Charges',             code: '6900', type: 'expense', group: 'Operating Expenses',  isDefault: true },
  { id: 'exp-12', name: 'Miscellaneous',            code: '7000', type: 'expense', group: 'Operating Expenses',  isDefault: true },
  { id: 'exp-13', name: 'Inventory Write-off Loss', code: '7100', type: 'expense', group: 'Operating Expenses',  isDefault: true },
  { id: 'exp-14', name: 'Depreciation',             code: '7200', type: 'expense', group: 'Operating Expenses',  isDefault: true },
];

// Balance sheet accounts: money put in, taken out, borrowed or spent on assets.
// None of these are income or expenses.
export const DEFAULT_CAPITAL_ACCOUNTS = [
  { id: 'cap-1', name: "Owner's Capital",          code: '3000', type: 'equity',    group: 'Equity',       isDefault: true },
  { id: 'cap-2', name: "Owner's Drawings",         code: '3100', type: 'equity',    group: 'Equity',       isDefault: true },
  { id: 'cap-3', name: 'Loans Payable',            code: '2500', type: 'liability', group: 'Liabilities',  isDefault: true },
  { id: 'cap-4', name: 'Equipment & Fixed Assets', code: '1500', type: 'asset',     group: 'Fixed Assets', isDefault: true },
  { id: 'cap-5', name: 'Accumulated Depreciation', code: '1600', type: 'asset',     group: 'Fixed Assets', isDefault: true },
  // Tax charged on sales, less tax on purchases that can be claimed back
  { id: 'cap-6', name: 'Sales Tax Payable',        code: '2200', type: 'liability', group: 'Liabilities',  isDefault: true },
];

export const DEFAULT_BANK_ACCOUNTS = [
  { id: 'cash-1', name: 'Cash on Hand', type: 'cash', openingBalance: 0, balance: 0 },
];

// ─── BUSINESS TEMPLATE ───────────────────────────────────────────────────────

export const createEmptyBusiness = (name, currency = 'PKR') => ({
  id: Date.now().toString(),
  meta: {
    name,
    currency,
    logo: null,
    createdAt: new Date().toISOString(),
    version: 4,
  },
  settings: {
    pin: null,
    numberFormat: '0,0.00',
    dateFormat: 'DD/MM/YYYY',
  },
  bankAccounts:    [...DEFAULT_BANK_ACCOUNTS],
  incomeAccounts:  [...DEFAULT_INCOME_ACCOUNTS],
  expenseAccounts: [...DEFAULT_EXPENSE_ACCOUNTS],
  customers:          [],
  suppliers:          [],
  items:              [],
  salesInvoices:      [],
  salesReturns:       [],
  purchaseReturns:    [],
  purchaseInvoices:   [],
  salesQuotes:        [],
  salesOrders:        [],
  purchaseQuotes:     [],
  purchaseOrders:     [],
  transactions:       [],
  journalEntries:     [],
  inventoryWriteOffs: [],
  capitalAccounts:    [...DEFAULT_CAPITAL_ACCOUNTS],
});

// ─── STORAGE ─────────────────────────────────────────────────────────────────

export const getBusinessIndex = async () => {
  try {
    const raw = await AsyncStorage.getItem(BUSINESSES_INDEX_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
};

export const saveBusinessIndex = async (index) => {
  try {
    await AsyncStorage.setItem(BUSINESSES_INDEX_KEY, JSON.stringify(index));
  } catch (e) { console.log('saveBusinessIndex error:', e); }
};

// Rebuilds all balances, saves, and returns the business exactly as saved
export const saveBusiness = async (unsaved) => {
  try {
    const business = recalculate(unsaved);
    const key = `smartbiz_biz_${business.id}`;
    await AsyncStorage.setItem(key, JSON.stringify(business));
    const index = await getBusinessIndex();
    const existing = index.findIndex(b => b.id === business.id);
    const entry = {
      id: business.id,
      name: business.meta.name,
      updatedAt: new Date().toISOString(),
    };
    if (existing >= 0) index[existing] = entry;
    else index.push(entry);
    await saveBusinessIndex(index);
    return business;
  } catch (e) {
    console.log('saveBusiness error:', e);
    throw e;
  }
};

export const loadBusiness = async (id) => {
  try {
    const key = `smartbiz_biz_${id}`;
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    const biz = JSON.parse(raw);
    return recalculate(migrateBusiness(biz));
  } catch (e) {
    console.log('loadBusiness error:', e);
    return null;
  }
};

export const deleteBusiness = async (id) => {
  try {
    await AsyncStorage.removeItem(`smartbiz_biz_${id}`);
    const index = await getBusinessIndex();
    await saveBusinessIndex(index.filter(b => b.id !== id));
  } catch (e) { console.log('deleteBusiness error:', e); }
};

// ─── MIGRATION ────────────────────────────────────────────────────────────────

const migrateBusiness = (biz) => {
  if (biz.meta?.version >= 4) return biz;
  const migrated = biz.meta?.version >= 3 ? { ...biz } : migrateToV3(biz);

  const salesTax = DEFAULT_CAPITAL_ACCOUNTS.find(a => a.id === SALES_TAX_ACCOUNT_ID);
  if (!(migrated.capitalAccounts || []).some(a => a.id === salesTax.id)) {
    migrated.capitalAccounts = [...(migrated.capitalAccounts || []), salesTax];
  }

  migrated.meta = { ...migrated.meta, version: 4 };
  return migrated;
};

const migrateToV3 = (biz) => {
  const migrated = biz.meta?.version >= 2 ? { ...biz } : migrateToV2(biz);

  if (!migrated.capitalAccounts?.length) {
    migrated.capitalAccounts = [...DEFAULT_CAPITAL_ACCOUNTS];
  }
  const depreciation = DEFAULT_EXPENSE_ACCOUNTS.find(a => a.id === 'exp-14');
  if (!(migrated.expenseAccounts || []).some(a => a.id === depreciation.id)) {
    migrated.expenseAccounts = [...(migrated.expenseAccounts || []), depreciation];
  }
  // Write-offs used to be stored a second time as a payment, though no money moved
  migrated.transactions = (migrated.transactions || []).filter(t => !t.isWriteOff);

  migrated.meta = { ...migrated.meta, version: 3 };
  return migrated;
};

const migrateToV2 = (biz) => {
  const migrated = { ...biz };

  if (!migrated.transactions)       migrated.transactions = [];
  if (!migrated.journalEntries)     migrated.journalEntries = [];
  if (!migrated.inventoryWriteOffs) migrated.inventoryWriteOffs = [];
  if (!migrated.incomeAccounts)     migrated.incomeAccounts = [...DEFAULT_INCOME_ACCOUNTS];
  if (!migrated.expenseAccounts)    migrated.expenseAccounts = [...DEFAULT_EXPENSE_ACCOUNTS];

  if (biz.receipts?.length > 0) {
    const migratedReceipts = biz.receipts.map(r => ({
      ...r,
      transactionType: 'receipt',
      partyType: 'customer',
      partyId: r.customerId,
      partyName: r.customerName,
      incomeAccountId: null,
      incomeAccountName: null,
      linkedInvoiceId: null,
    }));
    migrated.transactions = [...migrated.transactions, ...migratedReceipts];
    delete migrated.receipts;
  }

  if (biz.payments?.length > 0) {
    const migratedPayments = biz.payments.map(p => ({
      ...p,
      transactionType: 'payment',
      partyType: 'supplier',
      partyId: p.supplierId,
      partyName: p.supplierName,
      expenseAccountId: null,
      expenseAccountName: null,
      linkedInvoiceId: null,
    }));
    migrated.transactions = [...migrated.transactions, ...migratedPayments];
    delete migrated.payments;
  }

  migrated.meta = { ...migrated.meta, version: 2 };
  return migrated;
};

// ─── ID GENERATOR ─────────────────────────────────────────────────────────────

export const generateId = () =>
  Date.now().toString() + Math.random().toString(36).slice(2, 6);

// ─── INVOICE STATUS ───────────────────────────────────────────────────────────

export const getInvoiceStatus = (invoice) => {
  try {
    const paid = invoice.amountPaid || 0;
    if (invoice.total - paid < 0.005) return 'paid';
    if (paid > 0) return 'partial';
    return 'due';
  } catch { return 'due'; }
};

// Everything on the invoice was sent back
export const isFullyReturned = (invoice) =>
  invoice.total > 0 && invoice.total - (invoice.amountReturned || 0) < 0.005;

// What is still to be paid; 0 once settled
export const getInvoiceBalance = (invoice) => {
  const balance = Math.round(((invoice.total || 0) - (invoice.amountPaid || 0)) * 100) / 100;
  return Math.max(0, balance);
};

export const isOverdue = (invoice) =>
  !!invoice.dueDate && invoice.dueDate < todayString() && getInvoiceBalance(invoice) > 0;

export const getInvoiceBadge = (invoice) => {
  if (isFullyReturned(invoice)) return { label: 'Returned', tone: 'warning' };
  if (isOverdue(invoice)) return { label: 'Overdue', tone: 'bad' };
  return {
    paid:    { label: 'Paid', tone: 'good' },
    partial: { label: 'Part paid', tone: 'warning' },
    due:     { label: 'Unpaid', tone: 'warning' },
  }[getInvoiceStatus(invoice)];
};

// ─── BALANCE CALCULATORS ──────────────────────────────────────────────────────

export const getCashBalance = (business) => {
  try {
    return (business.bankAccounts || [])
      .filter(a => a.type === 'cash')
      .reduce((sum, a) => sum + (a.balance || 0), 0);
  } catch { return 0; }
};

export const getBankBalance = (business) => {
  try {
    return (business.bankAccounts || [])
      .filter(a => a.type !== 'cash') // bank accounts and mobile wallets
      .reduce((sum, a) => sum + (a.balance || 0), 0);
  } catch { return 0; }
};

export const getExpenseAccountBalance = (business, accountId) => {
  try {
    return (business.transactions || [])
      .filter(t =>
        t.transactionType === 'payment' && t.expenseAccountId === accountId
      )
      .reduce((sum, t) => sum + (t.amount || 0), 0);
  } catch { return 0; }
};

export const getIncomeAccountBalance = (business, accountId) => {
  try {
    return (business.transactions || [])
      .filter(t =>
        t.transactionType === 'receipt' && t.incomeAccountId === accountId
      )
      .reduce((sum, t) => sum + (t.amount || 0), 0);
  } catch { return 0; }
};

// ─── SAVING TRANSACTIONS & JOURNALS ───────────────────────────────────────────

export const saveTransaction = (biz, txn) => saveBusiness(upsertTransaction(biz, txn));

export const deleteTransaction = (biz, txnId) => saveBusiness(removeTransaction(biz, txnId));

export const saveJournalEntry = (biz, entry) => saveBusiness(upsertJournalEntry(biz, entry));

export const deleteJournalEntry = (biz, entryId) => saveBusiness(removeJournalEntry(biz, entryId));

// ─── CUSTOMER & SUPPLIER BALANCES ─────────────────────────────────────────────

// What the customer owes you, including their opening balance
export const getCustomerBalance = (business, customerId) =>
  getPartyBalance(business, 'customer', customerId);

// What you owe the supplier, including their opening balance
export const getSupplierBalance = (business, supplierId) =>
  getPartyBalance(business, 'supplier', supplierId);

export const getTotalReceivables = (business) => {
  try {
    return (business.customers || []).reduce(
      (sum, c) => sum + Math.max(0, getCustomerBalance(business, c.id)), 0
    );
  } catch { return 0; }
};

export const getTotalPayables = (business) => {
  try {
    return (business.suppliers || []).reduce(
      (sum, s) => sum + Math.max(0, getSupplierBalance(business, s.id)), 0
    );
  } catch { return 0; }
};