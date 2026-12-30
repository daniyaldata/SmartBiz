import React from 'react';
import QuoteList from '../../components/QuoteList';

export default function PurchaseQuotesScreen(props) {
  return <QuoteList type="purchase" {...props} />;
}
