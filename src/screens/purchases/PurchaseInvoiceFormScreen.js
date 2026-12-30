import React from 'react';
import InvoiceForm from '../../components/InvoiceForm';

export default function PurchaseInvoiceFormScreen(props) {
  return <InvoiceForm type="purchase" {...props} />;
}
