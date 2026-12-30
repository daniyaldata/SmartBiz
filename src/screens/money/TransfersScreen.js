import React from 'react';
import TransactionList from '../../components/TransactionList';

export default function TransfersScreen(props) {
  return <TransactionList type="transfer" {...props} />;
}
