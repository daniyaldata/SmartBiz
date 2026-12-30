import React from 'react';
import InvoiceDetail from '../../components/InvoiceDetail';

export default function PurchaseInvoiceViewScreen(props) {
  return <InvoiceDetail type="purchase" {...props} />;
}
