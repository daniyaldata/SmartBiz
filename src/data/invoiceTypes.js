// "INV-0001"
export const getInvoiceRef = (type, invoice) =>
  `${INVOICE_TYPES[type].prefix}-${invoice.number || invoice.id.slice(-4)}`;

// What differs between a sales invoice and a purchase bill. The list, view and
// form are shared.
export const INVOICE_TYPES = {
  sales: {
    list: 'salesInvoices', parties: 'customers',
    partyId: 'customerId', partyName: 'customerName', partyLabel: 'Customer',
    prefix: 'INV', noun: 'invoice', title: 'Sales Invoices',
    viewRoute: 'SalesInvoiceView', formRoute: 'SalesInvoiceForm',
    owedLabel: 'Customers owe you', payLabel: 'Add receipt', moneyType: 'receipt',
    prefillParty: 'prefillCustomerId', noParties: 'No customers. Add one from Sales → Customers.',
    priceLabel: 'Sale price', getPrice: (item) => item.salePrice || 0,
  },
  purchase: {
    list: 'purchaseInvoices', parties: 'suppliers',
    partyId: 'supplierId', partyName: 'supplierName', partyLabel: 'Supplier',
    prefix: 'BILL', noun: 'bill', title: 'Purchase Bills',
    viewRoute: 'PurchaseInvoiceView', formRoute: 'PurchaseInvoiceForm',
    owedLabel: 'You owe suppliers', payLabel: 'Add payment', moneyType: 'payment',
    prefillParty: 'prefillSupplierId', noParties: 'No suppliers. Add one from Purchases → Suppliers.',
    priceLabel: 'Purchase price', getPrice: (item) => item.purchasePrice || item.costPrice || 0,
  },
};
