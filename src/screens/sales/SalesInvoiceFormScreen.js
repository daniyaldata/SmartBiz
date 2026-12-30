import React from 'react';
import InvoiceForm from '../../components/InvoiceForm';

export default function SalesInvoiceFormScreen(props) {
  return <InvoiceForm type="sales" {...props} />;
}
