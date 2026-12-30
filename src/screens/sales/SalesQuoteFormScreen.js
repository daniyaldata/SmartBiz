import React from 'react';
import InvoiceForm from '../../components/InvoiceForm';

export default function SalesQuoteFormScreen(props) {
  return <InvoiceForm type="sales" quote {...props} />;
}
