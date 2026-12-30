import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getPricing, getPricingError, getTaxSettings, newLine, newTerms, parseRates } from '../src/data/pricing.js';

const line = (qty, rate, extra = {}) => ({ description: 'x', qty: String(qty), rate: String(rate), ...extra });
const totals = (doc) => {
  const { subtotal, lineDiscount, documentDiscount, tax, total } = getPricing(doc);
  return { subtotal, lineDiscount, documentDiscount, tax, total };
};

test('an invoice without tax or discounts is just quantity times rate', () => {
  assert.deepEqual(totals({ lines: [line(2, 50), line(1, 25.5)] }),
    { subtotal: 125.5, lineDiscount: 0, documentDiscount: 0, tax: 0, total: 125.5 });
});

test('tax is added after discounts', () => {
  assert.deepEqual(totals({
    lines: [line(10, 100, { discount: '10', taxRate: 18 })], discount: { type: 'amount', value: '100' },
  }), { subtotal: 1000, lineDiscount: 100, documentDiscount: 100, tax: 144, total: 944 });
});

test('tax is taken out when prices include it', () => {
  const { lines, tax, total } = getPricing({ lines: [line(1, 118, { taxRate: 18 })], pricesIncludeTax: true });
  assert.equal(tax, 18);
  assert.equal(total, 118);
  assert.equal(lines[0].net, 100);
});

test('an overall discount is shared between lines with different tax', () => {
  const { taxes, total } = getPricing({
    lines: [line(1, 300, { taxRate: 18 }), line(1, 100)], discount: { type: 'percent', value: '50' },
  });
  assert.deepEqual(taxes, [{ rate: 18, net: 150, tax: 27 }]);
  assert.equal(total, 227);
});

test('half a paisa rounds up', () => {
  assert.equal(getPricing({ lines: [line(1, 100.5, { taxRate: 1 })] }).tax, 1.01);
});

test('wrong prices are refused', () => {
  const terms = newTerms({});
  assert.equal(getPricingError([line(1, 10)], terms), null);
  assert.match(getPricingError([line(0, 10)], terms), /quantity/);
  assert.match(getPricingError([line(1, 10, { discount: '101' })], terms), /between 0 and 100/);
  assert.match(getPricingError([line(1, 10)], { ...terms, discount: { type: 'amount', value: '11' } }), /overall discount/);
  assert.match(getPricingError([line(1, 10)], { ...terms, discount: { type: 'percent', value: '100' } }), /more than zero/);
});

test('tax is off until the business turns it on', () => {
  assert.equal(getTaxSettings({}).enabled, false);
  assert.equal(newLine({}, 'a').taxRate, 0);
  assert.equal(newLine({ settings: { tax: { enabled: true, rates: [18, 5] } } }, 'a').taxRate, 18);
});

test('tax rates are read from text', () => {
  assert.deepEqual(parseRates('18, 5% 5'), [18, 5]);
  assert.deepEqual(parseRates(''), []);
  assert.equal(parseRates('18, abc'), null);
  assert.equal(parseRates('-5'), null);
});
