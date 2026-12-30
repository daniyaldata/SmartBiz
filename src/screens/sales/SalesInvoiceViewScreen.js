import React from 'react';
import InvoiceDetail from '../../components/InvoiceDetail';

export default function SalesInvoiceViewScreen(props) {
  return <InvoiceDetail type="sales" {...props} />;
}
