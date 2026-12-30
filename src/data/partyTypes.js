// What differs between customers and suppliers. Their screens are shared.
export const PARTY_TYPES = {
  customer: {
    list: 'customers', idParam: 'customerId', noun: 'customer', title: 'Customers',
    ledgerRoute: 'CustomerLedger', formRoute: 'CustomerForm', example: 'e.g. Ali Khan',
    owedTotal: 'Customers owe you', owed: 'Owes you', credit: 'You owe them',
    invoiceType: 'sales',
  },
  supplier: {
    list: 'suppliers', idParam: 'supplierId', noun: 'supplier', title: 'Suppliers',
    ledgerRoute: 'SupplierLedger', formRoute: 'SupplierForm', example: 'e.g. Ali Traders',
    owedTotal: 'You owe suppliers', owed: 'You owe them', credit: 'Owes you',
    invoiceType: 'purchase',
  },
};
