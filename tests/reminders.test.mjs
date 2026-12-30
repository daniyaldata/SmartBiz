import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getPartyBalance, recalculate } from '../src/data/accounting.js';
import { getReminderText, toWhatsAppNumber } from '../src/data/reminders.js';
import { getSharedStatement } from '../src/data/statements.js';

const invoice = (n, date, total, extra) => ({
  id: `i${n}`, number: `000${n}`, customerId: 'c', customerName: 'Ali', date, total,
  lines: [{ description: 'Service', qty: 1, rate: total }], ...extra,
});
const receipt = (id, date, amount, extra) => ({
  id, transactionType: 'receipt', partyType: 'customer', partyId: 'c', date, amount,
  accountId: 'cash', accountName: 'HBL secret account', ...extra,
});
const business = (parts) => recalculate({
  id: '1', meta: { name: 'Khan Traders', currency: 'PKR' },
  bankAccounts: [{ id: 'cash', name: 'HBL secret account', openingBalance: 0 }],
  customers: [{ id: 'c', displayName: 'Ali', openingBalance: 0 }],
  suppliers: [], items: [], salesInvoices: [], transactions: [], journalEntries: [], ...parts,
});

test('phone numbers get the right country code', () => {
  for (const phone of ['0300-1234567', '3001234567', '923001234567', '+92 300 1234567', '0092 300 1234567',
    '+92 0300 1234567', '+92 (0)300 1234567', '۰۳۰۰۱۲۳۴۵۶۷']) {
    assert.equal(toWhatsAppNumber(phone, 'PKR'), '923001234567', phone);
  }
  assert.equal(toWhatsAppNumber('07911 123456', 'GBP'), '447911123456');
  assert.equal(toWhatsAppNumber('050 123 4567', 'AED'), '971501234567');
  assert.equal(toWhatsAppNumber('(212) 555-0123', 'USD'), '12125550123');
  assert.equal(toWhatsAppNumber('+49 1512 3456789', 'PKR'), '4915123456789');
});

test('a number that is not certain is never guessed', () => {
  for (const phone of ['', undefined, 'none', '0300', '042-35761999', '0300-1234567 / 0301-7654321', '+92']) {
    assert.equal(toWhatsAppNumber(phone, 'PKR'), null, String(phone));
  }
  assert.equal(toWhatsAppNumber('01512 3456789', 'EUR'), null);
});

test('a reminder asks for exactly what is owed', () => {
  const biz = business({
    customers: [{ id: 'c', displayName: 'Ali', openingBalance: 500 }],
    salesInvoices: [
      invoice(1, '2026-01-05', 1000, { dueDate: '2026-01-20' }),
      invoice(2, '2026-02-05', 2000.5, { dueDate: '2999-01-01' }),
    ],
    transactions: [receipt('t', '2026-02-10', 400, { linkedInvoiceId: 'i1' })],
  });
  const text = getReminderText(biz, 'c');
  assert.match(text, /^Hello Ali,/);
  assert.match(text, /from Khan Traders\. Your balance is PKR 3,100\.50\./);
  assert.match(text, /INV-0001 \(5 Jan 2026\): PKR 600, was due 20 Jan 2026/);
  assert.match(text, /INV-0002 \(5 Feb 2026\): PKR 2,000\.50, due 1 Jan 2999/);
  assert.match(text, /Other balance: PKR 500\n/);
});

test('no reminder for someone who owes nothing, or has paid ahead', () => {
  assert.equal(getReminderText(business({}), 'c'), null);
  assert.equal(getReminderText(business({ transactions: [receipt('t', '2026-01-01', 50)] }), 'c'), null);
  assert.equal(getReminderText(business({}), 'gone'), null);
});

test('the invoices are left out when they do not add up to the balance', () => {
  const biz = business({ customers: [{ id: 'c', displayName: 'Ali', openingBalance: -300 }],
    salesInvoices: [invoice(1, '2026-01-05', 1000)] });
  const listed = getReminderText(biz, 'c');
  assert.match(listed, /Your balance is PKR 700\./);
  assert.ok(!listed.includes('PKR 1,000'));
});

test('many invoices are summed up', () => {
  const biz = business({ salesInvoices: Array.from({ length: 8 }, (_, i) => invoice(i + 1, `2026-01-0${i + 1}`, 100)) });
  const text = getReminderText(biz, 'c');
  assert.match(text, /INV-0005.*\n3 more: PKR 300/);
  assert.ok(!text.includes('INV-0006'));
});

const history = () => business({
  customers: [{ id: 'c', displayName: 'Ali', openingBalance: 500 }],
  incomeAccounts: [], expenseAccounts: [{ id: 'e', name: 'Discount', type: 'expense' }],
  salesInvoices: [invoice(1, '2026-01-05', 1000), invoice(2, '2026-02-05', 2000), invoice(3, '2026-03-05', 50)],
  transactions: [receipt('t', '2026-02-10', 700, { reference: 'CHQ 9' })],
  journalEntries: [{ id: 'j', date: '2026-02-20', description: 'Private: bad payer', lines: [
    { accountCategory: 'expense', accountId: 'e', debit: 100, credit: 0 },
    { accountCategory: 'customer', accountId: 'c', debit: 0, credit: 100 }] }],
});

test('a full statement ends at the balance shown in the app', () => {
  const biz = history();
  const all = getSharedStatement(biz, 'customer', 'c');
  assert.equal(all.opening, 500);
  assert.equal(all.closing, getPartyBalance(biz, 'customer', 'c'));
  assert.equal(all.opening + all.charged - all.settled, all.closing);
  assert.equal(all.rows.length, 5);
});

test('a statement for one month brings the earlier balance forward', () => {
  const feb = getSharedStatement(history(), 'customer', 'c', { startDate: '2026-02-01', endDate: '2026-02-28' });
  assert.deepEqual([feb.opening, feb.charged, feb.settled, feb.closing], [1500, 2000, 800, 2700]);
  const later = getSharedStatement(history(), 'customer', 'c', { startDate: '2026-04-01', endDate: '2026-04-30' });
  assert.deepEqual([later.opening, later.rows.length, later.closing], [2750, 0, 2750]);
});

test('a shared statement has no private notes or account names', () => {
  const text = JSON.stringify(getSharedStatement(history(), 'customer', 'c'));
  assert.ok(!text.includes('Private') && !text.includes('secret'));
  assert.ok(text.includes('Adjustment') && text.includes('Ref CHQ 9') && text.includes('INV-0001'));
});
