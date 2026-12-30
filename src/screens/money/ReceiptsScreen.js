import React from 'react';
import TransactionList from '../../components/TransactionList';

export default function ReceiptsScreen(props) {
  return <TransactionList type="receipt" {...props} />;
}
