// Sales returns (credit notes) and purchase returns (debit notes).
//
// A return always comes from an invoice, so it uses the price, discount and tax
// the goods were really sold or bought at. Those amounts are saved on the return.

import { getPricing, round2 } from './pricing.js';
import { createItemFinder } from './inventoryCost.js';

export const RETURN_TYPES = {
  sales: {
    list: 'salesReturns', invoices: 'salesInvoices',
    partyId: 'customerId', partyName: 'customerName', partyLabel: 'Customer',
    prefix: 'CN', invoicePrefix: 'INV', title: 'Sales Return', note: 'Credit Note',
  },
  purchase: {
    list: 'purchaseReturns', invoices: 'purchaseInvoices',
    partyId: 'supplierId', partyName: 'supplierName', partyLabel: 'Supplier',
    prefix: 'DN', invoicePrefix: 'BILL', title: 'Purchase Return', note: 'Debit Note',
  },
};

const sum = (list, pick) => list.reduce((total, x) => total + pick(x), 0);

export const getInvoiceReturns = (biz, type, invoiceId) =>
  (biz[RETURN_TYPES[type].list] || []).filter(r => r.invoiceId === invoiceId);

// Each invoice line with how much of it can still be returned
export const getReturnableLines = (biz, type, invoice) => {
  const returnedLines = getInvoiceReturns(biz, type, invoice.id).flatMap(r => r.lines);
  const priced = getPricing(invoice).lines;
  return (invoice.lines || []).map((line, lineIndex) => {
    const earlier  = returnedLines.filter(l => l.lineIndex === lineIndex);
    const qty      = parseFloat(line.qty) || 0;
    const returned = sum(earlier, l => l.qty);
    return {
      lineIndex, qty, returned,
      left:        Math.max(0, Number((qty - returned).toFixed(6))),
      description: line.description,
      itemId:      line.itemId || null,
      taxRate:     priced[lineIndex].taxRate,
      net:         priced[lineIndex].net,
      tax:         priced[lineIndex].tax,
      returnedNet: sum(earlier, l => l.net),
      returnedTax: sum(earlier, l => l.tax),
    };
  });
};

// Prices a return. quantities: { [lineIndex]: quantity }
export const priceReturn = (biz, type, invoice, quantities) => {
  const lines = getReturnableLines(biz, type, invoice)
    .map(line => ({ ...line, qtyNow: parseFloat(quantities[line.lineIndex]) || 0 }))
    .filter(line => line.qtyNow > 0)
    .map(line => {
      // Work out the value of everything returned so far, then subtract earlier
      // returns, so that several part returns add up to exactly the full amount
      const all  = line.returned + line.qtyNow >= line.qty - 1e-6;
      const part = (line.returned + line.qtyNow) / line.qty;
      const upTo = (full) => (all ? full : round2(full * part));
      return {
        lineIndex:   line.lineIndex,
        description: line.description,
        itemId:      line.itemId,
        qty:         line.qtyNow,
        taxRate:     line.taxRate,
        net:         upTo(line.net) - line.returnedNet,
        tax:         round2(upTo(line.tax) - line.returnedTax),
      };
    });
  return {
    lines,
    tax:   round2(sum(lines, l => l.tax)),
    total: round2(sum(lines, l => l.net + l.tax)),
  };
};

// Why this return can't be saved, or null if it can
export const getReturnError = (biz, type, invoice, { quantities, date }) => {
  const returnable = getReturnableLines(biz, type, invoice);
  const chosen = returnable
    .map(line => ({ ...line, qtyNow: Number(quantities[line.lineIndex] || 0) }))
    .filter(line => line.qtyNow !== 0);

  if (!chosen.length) return 'Enter a quantity for at least one item.';
  const wrong = chosen.find(l => !(l.qtyNow > 0) || l.qtyNow > l.left + 1e-6);
  if (wrong) return `${wrong.description}: enter a quantity from 0 to ${wrong.left}.`;
  if (!date || date < invoice.date) return 'The return can\'t be dated before the invoice.';

  if (type === 'purchase') {
    const findItem = createItemFinder(biz);
    const needed   = new Map();
    chosen.forEach(l => {
      const item = findItem(l);
      if (item) needed.set(item, (needed.get(item) || 0) + l.qtyNow);
    });
    for (const [item, qty] of needed) {
      if (qty > (item.stock || 0) + 1e-6) return `Only ${item.stock || 0} ${item.name} in stock to send back.`;
    }
  }
  return null;
};
