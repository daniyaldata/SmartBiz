import React from 'react';
import QuoteList from '../../components/QuoteList';

export default function SalesQuotesScreen(props) {
  return <QuoteList type="sales" {...props} />;
}
