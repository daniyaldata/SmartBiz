import React from 'react';
import InvoiceList from '../../components/InvoiceList';

export default function SalesInvoicesScreen(props) {
  return <InvoiceList type="sales" {...props} />;
}
