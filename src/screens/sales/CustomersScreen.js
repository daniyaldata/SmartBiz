import React from 'react';
import PartyList from '../../components/PartyList';

export default function CustomersScreen(props) {
  return <PartyList type="customer" {...props} />;
}
