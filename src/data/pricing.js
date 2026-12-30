// Discounts and sales tax on invoices, bills and quotes.
//
// The screens, PDFs, stock costs and reports all use getPricing(), so a
// document always shows the same figures everywhere. For each line:
//   quantity × rate − line discount − its share of the overall discount
// and then tax is added, or taken out if the rates already include it.

const number = (value) => parseFloat(value) || 0;
const clamp  = (n, max) => Math.min(Math.max(n, 0), max);
const sum    = (list, pick) => list.reduce((total, x) => total + pick(x), 0);

// The tiny addition stops 1.005 (stored as 1.00499…) rounding down
export const round2 = (n) => Math.round(n * 100 + 1e-6) / 100;

export const getPricing = (doc) => {
  const priced = (doc.lines || []).map(line => {
    const gross = number(line.qty) * number(line.rate);
    const lineDiscount = round2(gross * clamp(number(line.discount), 100) / 100);
    return { gross, lineDiscount, amount: gross - lineDiscount, taxRate: Math.max(number(line.taxRate), 0) };
  });

  const discountable = sum(priced, l => l.amount);
  const value = number(doc.discount?.value);
  const documentDiscount = round2(doc.discount?.type === 'amount'
    ? clamp(value, discountable)
    : discountable * clamp(value, 100) / 100);

  const lines = priced.map(l => {
    const share  = discountable > 0 ? l.amount / discountable : 0;
    const amount = l.amount - documentDiscount * share;
    const tax    = round2(doc.pricesIncludeTax
      ? amount * l.taxRate / (100 + l.taxRate)
      : amount * l.taxRate / 100);
    const net = doc.pricesIncludeTax ? amount - tax : amount;
    return {
      ...l, net, tax,
      // Tax that can't be claimed back is part of what the goods cost
      cost: doc.taxClaimable === false ? net + tax : net,
    };
  });

  const byRate = new Map();
  lines.filter(l => l.taxRate > 0).forEach(l => {
    const row = byRate.get(l.taxRate) || { rate: l.taxRate, net: 0, tax: 0 };
    row.net += l.net;
    row.tax += l.tax;
    byRate.set(l.taxRate, row);
  });

  return {
    lines,
    subtotal:     sum(priced, l => l.gross),
    lineDiscount: sum(priced, l => l.lineDiscount),
    documentDiscount,
    taxes:        [...byRate.values()].sort((a, b) => b.rate - a.rate),
    tax:          round2(sum(lines, l => l.tax)),
    total:        round2(sum(lines, l => l.net + l.tax)),
  };
};

// ─── Settings ─────────────────────────────────────────────────────────────────

export const getTaxSettings = (biz) => ({
  enabled:          false,
  name:             'GST',
  rates:            [],    // percentages; the first is the default
  number:           '',    // the business's tax registration number
  pricesIncludeTax: false,
  claimInputTax:    true,  // whether tax paid to suppliers can be claimed back
  ...biz?.settings?.tax,
});

// "18, 5" → [18, 5]. Returns null if any part isn't a percentage.
export const parseRates = (text) => {
  const rates = text.split(/[,\s]+/).filter(Boolean).map(part => Number(part.replace('%', '')));
  return rates.every(r => r > 0 && r <= 100) ? [...new Set(rates)] : null;
};

export const newLine = (biz, id) => {
  const { enabled, rates } = getTaxSettings(biz);
  return { id, description: '', qty: '1', rate: '', discount: '', taxRate: (enabled && rates[0]) || 0 };
};

// The parts of a document, besides its lines, that affect its price. Saved on
// each document so that changing the settings never changes old ones.
export const newTerms = (biz) => {
  const { pricesIncludeTax, claimInputTax } = getTaxSettings(biz);
  return { discount: { type: 'percent', value: '' }, pricesIncludeTax, taxClaimable: claimInputTax };
};

export const getTerms = (doc) => ({
  discount:         doc.discount || { type: 'percent', value: '' },
  pricesIncludeTax: !!doc.pricesIncludeTax,
  taxClaimable:     doc.taxClaimable !== false,
});

// Why the entered prices can't be saved, or null if they can
export const getPricingError = (lines, terms) => {
  if (lines.some(l => !(number(l.qty) > 0))) return 'Every line needs a quantity.';
  if (lines.some(l => number(l.rate) < 0)) return 'Rates can\'t be negative.';
  if (lines.some(l => number(l.discount) < 0 || number(l.discount) > 100)) {
    return 'Line discounts must be between 0 and 100%.';
  }
  const value = number(terms.discount.value);
  const { subtotal, lineDiscount, total } = getPricing({ lines, ...terms });
  if (value < 0 || value > (terms.discount.type === 'amount' ? subtotal - lineDiscount : 100)) {
    return 'The overall discount is more than the invoice, or less than zero.';
  }
  return total > 0 ? null : 'The total must be more than zero.';
};
