import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getItemLedger, getCostOfGoodsSold } from '../src/data/inventoryCost.js';
import { getReports } from '../src/data/ledger.js';

let nextId = 0;
const invoice = (date, qty, rate, name = 'Pen') => ({
  id: `inv-${++nextId}`, date, total: qty * rate,
  // The forms store qty and rate as text
  lines: [{ description: name, qty: String(qty), rate: String(rate) }],
});
const journal = (date, line) => ({
  id: `je-${++nextId}`, date, description: 'test',
  lines: [{ accountCategory: 'inventory', accountId: 'pen', ...line }],
});
const business = ({ item, ...rest } = {}) => ({
  items: [{ id: 'pen', name: 'Pen', stock: 0, ...item }],
  purchaseInvoices: [], salesInvoices: [],
  inventoryWriteOffs: [], journalEntries: [],
  ...rest,
});
const cogs = (biz, start = '2026-01-01', end = '2026-12-31') =>
  getCostOfGoodsSold(biz, start, end).total;
const stock = (biz) =>
  getReports(biz, { startDate: '2026-01-01', endDate: '2026-12-31' }).balanceSheet;
const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 0.001, `expected ${expected}, got ${actual}`);

test('pen example: buy 10 at 100, sell 5 at 150 the same day gives profit 250', () => {
  const sale = invoice('2026-12-30', 5, 150);
  const biz = business({
    item: { stock: 5 },
    purchaseInvoices: [invoice('2026-12-30', 10, 100)],
    salesInvoices: [sale],
  });
  near(cogs(biz), 500);
  near(sale.total - cogs(biz), 250);
  near(stock(biz).inventoryValue, 500);
});

test('a sale after the purchase date uses the purchase cost', () => {
  near(cogs(business({
    purchaseInvoices: [invoice('2026-12-01', 10, 100)],
    salesInvoices: [invoice('2026-12-30', 5, 150)],
  })), 500);
});

test('a sale dated before the purchase takes its cost from that purchase', () => {
  near(cogs(business({
    purchaseInvoices: [invoice('2026-12-30', 10, 100)],
    salesInvoices: [invoice('2026-12-29', 5, 150)],
  })), 500);
});

test('stock already sold no longer affects the average', () => {
  const biz = business({
    item: { stock: 10 },
    purchaseInvoices: [invoice('2026-01-01', 10, 100), invoice('2026-01-03', 10, 200)],
    salesInvoices: [invoice('2026-01-02', 10, 150)],
  });
  near(cogs(biz), 1000);
  near(stock(biz).inventoryBreakdown[0].avgCost, 200);
  near(stock(biz).inventoryValue, 2000);
});

test('stock still held is averaged with new purchases', () => {
  const biz = business({
    purchaseInvoices: [invoice('2026-01-01', 10, 100), invoice('2026-01-02', 10, 200)],
    salesInvoices: [invoice('2026-01-03', 4, 300)],
  });
  near(cogs(biz), 600);
});

test('a later purchase does not change the cost of an earlier sale', () => {
  const biz = business({
    purchaseInvoices: [invoice('2026-03-01', 10, 500), invoice('2026-01-01', 10, 100)],
    salesInvoices: [invoice('2026-02-01', 5, 150)],
  });
  near(cogs(biz), 500);
});

test('opening stock is used as the first cost', () => {
  const biz = business({
    item: { openingStock: 10, openingStockRate: 80, createdAt: '2026-06-01T10:00:00.000Z' },
    salesInvoices: [invoice('2026-05-01', 3, 150)],
  });
  near(cogs(biz), 240);
});

test('only sales inside the period are counted', () => {
  const biz = business({
    purchaseInvoices: [invoice('2026-01-01', 10, 100)],
    salesInvoices: [
      invoice('2026-01-31', 1, 150), invoice('2026-02-01', 2, 150),
      invoice('2026-02-28', 3, 150), invoice('2026-03-01', 4, 150),
    ],
  });
  near(cogs(biz, '2026-02-01', '2026-02-28'), 500);
});

test('an oversold sale is part stock cost, part next purchase cost', () => {
  const biz = business({
    purchaseInvoices: [invoice('2026-01-01', 2, 100), invoice('2026-01-03', 10, 130)],
    salesInvoices: [invoice('2026-01-02', 5, 200)],
    item: { stock: 7 },
  });
  near(cogs(biz), 2 * 100 + 3 * 130);
  near(stock(biz).inventoryValue, 7 * 130);
});

test('an item sold but never purchased uses its default purchase price', () => {
  near(cogs(business({
    item: { purchasePrice: 90, stock: -2 },
    salesInvoices: [invoice('2026-01-01', 2, 150)],
  })), 180);
});

test('a cost adjustment raises the cost of the stock held', () => {
  near(cogs(business({
    purchaseInvoices: [invoice('2026-01-01', 10, 100)],
    journalEntries: [journal('2026-01-01', { qty: 0, debit: 200 })],
    salesInvoices: [invoice('2026-01-02', 5, 200)],
  })), 600);
});

test('write-offs and journal stock movements are included', () => {
  const biz = business({
    item: { stock: 10 },
    purchaseInvoices: [invoice('2026-01-01', 10, 100)],
    inventoryWriteOffs: [{ id: 'w1', itemId: 'pen', date: '2026-01-02', qty: 5 }],
    journalEntries: [
      journal('2026-01-03', { qty: 10, debit: 1600 }),
      journal('2026-01-04', { qty: 5, credit: 700 }),
    ],
  });
  near(getItemLedger(biz, biz.items[0]).avgCost, 140);
  near(stock(biz).inventoryValue, 1400);
});

test('the average on a date ignores later movements', () => {
  const biz = business({
    purchaseInvoices: [invoice('2026-01-01', 10, 100), invoice('2026-02-01', 10, 300)],
  });
  near(getItemLedger(biz, biz.items[0], '2026-01-15').avgCost, 100);
  near(getItemLedger(biz, biz.items[0]).avgCost, 200);
});

test('cost of sales plus stock left equals everything purchased', () => {
  const biz = business({
    item: { stock: 8 },
    purchaseInvoices: [
      invoice('2026-01-01', 7, 33), invoice('2026-01-05', 9, 47), invoice('2026-01-09', 6, 58),
    ],
    salesInvoices: [invoice('2026-01-03', 4, 90), invoice('2026-01-07', 10, 90)],
  });
  near(cogs(biz) + stock(biz).inventoryValue, 7 * 33 + 9 * 47 + 6 * 58);
});
