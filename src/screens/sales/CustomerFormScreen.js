import React from 'react';
import PartyForm from '../../components/PartyForm';

export default function CustomerFormScreen(props) {
  return <PartyForm type="customer" {...props} />;
}
