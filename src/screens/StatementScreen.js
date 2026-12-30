import React, { useState, useCallback } from 'react';
import { View, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  EmptyState, Headline, History, Row, ScreenHeader, formatExact, screen,
} from '../components/ScreenParts';
import { Choices, PrimaryButton } from '../components/FormParts';
import { loadBusiness } from '../data/BusinessStore';
import { formatDay, getDateRange } from '../data/dates';
import { PARTY_TYPES } from '../data/partyTypes';
import { generateStatementPdf } from '../data/PdfGenerator';
import { getSharedStatement } from '../data/statements';

const PERIODS = [
  { id: 'all', label: 'Everything' },
  { id: 'month', label: 'This month' },
  { id: 'lastMonth', label: 'Last month' },
  { id: 'year', label: 'This year' },
];

// A customer's or supplier's account, shown as they will receive it
export default function StatementScreen({ route, navigation }) {
  const { businessId, type, partyId } = route?.params || {};
  const kind = PARTY_TYPES[type];
  const [biz, setBiz]         = useState(null);
  const [period, setPeriod]   = useState('all');
  const [sharing, setSharing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  if (!biz) return <View style={screen.container} />;

  const party = biz[kind.list]?.find(p => p.id === partyId);
  if (!party) {
    return (
      <SafeAreaView style={screen.container}>
        <ScreenHeader title="Statement" onBack={() => navigation.goBack()} />
        <EmptyState icon="person-outline" title={`This ${kind.noun} no longer exists`} />
      </SafeAreaView>
    );
  }

  const range     = period === 'all' ? {} : getDateRange(period);
  const dates     = range.startDate ? `${formatDay(range.startDate)} to ${formatDay(range.endDate)}` : 'All records';
  const statement = getSharedStatement(biz, type, partyId, range);
  const { opening, rows, charged, settled, closing } = statement;

  const handleShare = async () => {
    setSharing(true);
    try {
      await generateStatementPdf({ biz, type, party, statement, dates });
    } catch (e) {
      Alert.alert('Error', 'Could not generate PDF: ' + e.message);
    } finally {
      setSharing(false);
    }
  };

  return (
    <SafeAreaView style={screen.container}>
      <ScreenHeader title="Statement" onBack={() => navigation.goBack()} />
      <History
        title={dates}
        empty="Nothing in this period."
        entries={rows}
        header={
          <>
            <Headline
              label={party.displayName}
              value={`${biz.meta?.currency || 'PKR'} ${formatExact(Math.abs(closing))}`}
              caption={closing > 0 ? kind.owed : closing < 0 ? kind.credit : 'Settled'}
              stats={[
                { label: 'Before', value: formatExact(opening) },
                { label: 'Added', value: formatExact(charged) },
                { label: 'Paid', value: formatExact(settled) },
              ]}
            />
            <Choices options={PERIODS} selected={period} onSelect={setPeriod} />
            <PrimaryButton label="Share PDF" icon="share-outline" onPress={handleShare} disabled={sharing} />
          </>
        }
        renderEntry={entry => (
          <Row
            label={entry.title}
            sub={[entry.date && formatDay(entry.date), entry.detail].filter(Boolean).join(' · ')}
            value={(entry.change > 0 ? '+' : '') + formatExact(entry.change)}
            valueSub={`Balance ${formatExact(entry.balance)}`}
          />
        )}
      />
    </SafeAreaView>
  );
}
