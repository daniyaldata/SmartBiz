import React from 'react';
import TransactionList from '../../components/TransactionList';

export default function PaymentsScreen(props) {
  return <TransactionList type="payment" {...props} />;
}
