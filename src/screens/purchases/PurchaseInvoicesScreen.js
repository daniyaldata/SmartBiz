import React from 'react';
import InvoiceList from '../../components/InvoiceList';

export default function PurchaseInvoicesScreen(props) {
  return <InvoiceList type="purchase" {...props} />;
}
