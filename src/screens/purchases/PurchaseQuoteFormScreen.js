import React from 'react';
import InvoiceForm from '../../components/InvoiceForm';

export default function PurchaseQuoteFormScreen(props) {
  return <InvoiceForm type="purchase" quote {...props} />;
}
