import { todayString } from './dates.js';

// What is still to be paid; 0 once settled
export const getInvoiceBalance = (invoice) => {
  const balance = Math.round(((invoice.total || 0) - (invoice.amountPaid || 0)) * 100) / 100;
  return Math.max(0, balance);
};

export const isOverdue = (invoice) =>
  !!invoice.dueDate && invoice.dueDate < todayString() && getInvoiceBalance(invoice) > 0;

// "INV-0001"
export const getInvoiceRef = (type, invoice) =>
  `${INVOICE_TYPES[type].prefix}-${invoice.number || invoice.id.slice(-4)}`;

// "QUO-0001"
export const getQuoteRef = (type, quote) =>
  `${QUOTE_TYPES[type].prefix}-${quote.number || quote.id.slice(-4)}`;

export const isExpired = (quote) =>
  !quote.convertedToInvoiceId && !!quote.expiryDate && quote.expiryDate < todayString();

export const getQuoteBadge = (quote) => {
  if (quote.convertedToInvoiceId) return { label: 'Invoiced', tone: 'good' };
  return isExpired(quote) ? { label: 'Expired', tone: 'bad' } : { label: 'Open', tone: 'warning' };
};

// What differs between a sales invoice and a purchase bill. The list, view and
// form are shared.
export const INVOICE_TYPES = {
  sales: {
    idParam: 'invoiceId', dueKey: 'dueDate', dueLabel: 'Due date',
    list: 'salesInvoices', parties: 'customers',
    partyId: 'customerId', partyName: 'customerName', partyLabel: 'Customer',
    prefix: 'INV', noun: 'invoice', title: 'Sales Invoices',
    viewRoute: 'SalesInvoiceView', formRoute: 'SalesInvoiceForm',
    owedLabel: 'Customers owe you', payLabel: 'Add receipt', moneyType: 'receipt',
    prefillParty: 'prefillCustomerId', noParties: 'No customers. Add one from Sales → Customers.',
    priceLabel: 'Sale price', getPrice: (item) => item.salePrice || 0,
  },
  purchase: {
    idParam: 'invoiceId', dueKey: 'dueDate', dueLabel: 'Due date',
    list: 'purchaseInvoices', parties: 'suppliers',
    partyId: 'supplierId', partyName: 'supplierName', partyLabel: 'Supplier',
    prefix: 'BILL', noun: 'bill', title: 'Purchase Bills',
    viewRoute: 'PurchaseInvoiceView', formRoute: 'PurchaseInvoiceForm',
    owedLabel: 'You owe suppliers', payLabel: 'Add payment', moneyType: 'payment',
    prefillParty: 'prefillSupplierId', noParties: 'No suppliers. Add one from Purchases → Suppliers.',
    priceLabel: 'Purchase price', getPrice: (item) => item.purchasePrice || item.costPrice || 0,
  },
};

const quoteOf = (invoice, changes) => ({
  ...invoice, noun: 'quote', idParam: 'quoteId', dueKey: 'expiryDate', dueLabel: 'Valid until', ...changes,
});

// Quotes share the invoice form
export const QUOTE_TYPES = {
  sales: quoteOf(INVOICE_TYPES.sales, {
    list: 'salesQuotes', prefix: 'QUO', title: 'Sales Quotes',
    viewRoute: 'SalesQuoteView', formRoute: 'SalesQuoteForm',
  }),
  purchase: quoteOf(INVOICE_TYPES.purchase, {
    list: 'purchaseQuotes', prefix: 'PQUO', title: 'Purchase Quotes',
    viewRoute: 'PurchaseQuoteView', formRoute: 'PurchaseQuoteForm',
  }),
};
