import React, { useState, useCallback, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import {
  BalanceCheck, Headline, Note, PeriodSheet, ReportTabs, Result, Row, Section,
  TrialTable, formatAmount,
} from '../../components/ReportParts';
import { loadBusiness } from '../../data/BusinessStore';
import { getDateRange } from '../../data/dates';
import { getReports } from '../../data/ledger';
import { getTaxSettings } from '../../data/pricing';
import { colors } from '../../theme/colors';

const TABS = [
  { id: 'pnl',      label: 'Profit' },
  { id: 'balance',  label: 'Balance Sheet' },
  { id: 'cashflow', label: 'Cash Flow' },
  { id: 'tax',      label: 'Sales Tax' },
  { id: 'trial',    label: 'Trial Balance' },
];

const PERIODS = [
  { id: 'today',     label: 'Today' },
  { id: 'week',      label: 'This week' },
  { id: 'month',     label: 'This month' },
  { id: 'lastMonth', label: 'Last month' },
  { id: 'year',      label: 'This year' },
  { id: 'lastYear',  label: 'Last year' },
];

const formatDay = (ymd) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
};

const formatRange = ({ startDate, endDate }) => (startDate === endDate
  ? formatDay(startDate) : `${formatDay(startDate)} – ${formatDay(endDate)}`);

const isZero = (amount) => Math.abs(amount) < 0.5;

// ─── Reports ──────────────────────────────────────────────────────────────────

const ProfitReport = ({ report, money, dates }) => {
  const sales = report.totalSales + report.salesReturns;
  const topExpense = report.expenseBreakdown[0]?.amount || 1;
  return (
    <>
      <Headline
        label={report.netProfit >= 0 ? 'Net profit' : 'Net loss'}
        value={money(Math.abs(report.netProfit))}
        caption={dates}
        stats={[
          { label: 'Income', value: formatAmount(report.totalSales + report.otherIncome) },
          { label: 'Cost of goods', value: formatAmount(report.totalCOGS) },
          { label: 'Expenses', value: formatAmount(report.totalExpenses) },
        ]}
      />
      <Section title="Income" total={report.totalSales + report.otherIncome} empty="No sales in this period">
        {sales ? (
          <Row
            label="Sales"
            sub={`${report.invoiceCount} ${report.invoiceCount === 1 ? 'invoice' : 'invoices'}`}
            amount={sales}
          />
        ) : null}
        {report.salesReturns ? <Row label="Sales returns" amount={-report.salesReturns} /> : null}
        {report.incomeRows.map(row => <Row key={row.id} label={row.name} amount={row.amount} />)}
      </Section>
      <Section
        title="Cost of goods sold"
        hint="At weighted average cost"
        total={report.totalCOGS}
        empty="No goods sold in this period"
      >
        {report.cogsBreakdown.map((item, i) => (
          <Row
            key={i}
            label={item.name}
            sub={`${item.qtySold} × ${formatAmount(item.avgCost)}`}
            amount={item.cogs}
          />
        ))}
        {report.otherCostRows.map(row => <Row key={row.id} label={row.name} amount={row.amount} />)}
      </Section>
      <Result
        label="Gross profit"
        sub={report.totalSales > 0 ? `${report.grossMargin}% of sales` : null}
        value={formatAmount(report.grossProfit)}
        good={report.grossProfit >= 0}
      />
      <Section title="Expenses" total={report.totalExpenses} empty="No expenses in this period">
        {report.expenseBreakdown.map(row => (
          <Row key={row.id} label={row.name} amount={row.amount} share={row.amount / topExpense} />
        ))}
      </Section>
      <Result
        label={report.netProfit >= 0 ? 'Net profit' : 'Net loss'}
        sub={report.totalSales > 0 && report.netProfit > 0 ? `${report.netMargin}% of sales` : null}
        value={formatAmount(Math.abs(report.netProfit))}
        good={report.netProfit >= 0}
      />
    </>
  );
};

const BalanceReport = ({ report, money, asOf }) => {
  const rows = (list) => list
    .filter(([, amount]) => !isZero(amount))
    .map(([label, amount, sub]) => <Row key={label} label={label} sub={sub} amount={amount} />);
  const named = (list) => list.map(r => [r.name, r.amount]);
  return (
    <>
      <Headline
        label="What the business is worth"
        value={money(report.totalEquity)}
        caption={asOf}
        stats={[
          { label: 'You own', value: formatAmount(report.totalAssets) },
          { label: 'You owe', value: formatAmount(report.totalLiabilities) },
        ]}
      />
      <BalanceCheck
        ok={Math.abs(report.difference) < 1}
        okText="Balanced: assets = liabilities + equity"
        failText={`Out of balance by ${money(report.difference)}`}
      />
      <Section title="Assets" hint="What you own" total={report.totalAssets} empty="Nothing yet">
        {rows([
          ['Cash on hand', report.cashOnHand],
          ['Bank and mobile accounts', report.bankBalance],
          ['Accounts receivable', report.receivables, 'Customers owe you'],
          ['Supplier advances', report.supplierAdvances, 'Paid to suppliers in advance'],
          ['Inventory', report.inventoryValue, 'Stock at weighted average cost'],
          ...named(report.otherAssets),
        ])}
      </Section>
      <Section title="Liabilities" hint="What you owe" total={report.totalLiabilities} empty="You don't owe anything">
        {rows([
          ['Accounts payable', report.payables, 'You owe suppliers'],
          ['Customer advances', report.customerAdvances, 'Received from customers in advance'],
          ['Oversold stock', report.oversoldStock, 'Estimated cost of stock sold before it was bought'],
          ...named(report.otherLiabilities),
        ])}
      </Section>
      <Section title="Equity" hint="The owner's share" total={report.totalEquity} empty="Nothing yet">
        {rows([
          ['Opening balances', report.openingEquity, 'When you started using SmartBiz'],
          ...named(report.equityRows),
          ['Profit to date', report.retainedProfit, 'All profit since you started, less losses'],
        ])}
      </Section>
      {report.inventoryBreakdown.length > 0 ? (
        <Section title="Stock items" total={report.inventoryValue}>
          {report.inventoryBreakdown.map((item, i) => (
            <Row
              key={i}
              label={item.name}
              sub={`${item.stock} ${item.unit} × ${formatAmount(item.avgCost)}`}
              amount={item.value}
            />
          ))}
        </Section>
      ) : null}
    </>
  );
};

const CashReport = ({ report, money, dates, accounts }) => {
  const flowRows = (rows) => rows.map(row => (
    <Row key={row.name} label={row.name} amount={row.amount} share={row.amount / rows[0].amount} />
  ));
  return (
    <>
      <Headline
        label="Net cash flow"
        value={money(report.net)}
        caption={dates}
        stats={[
          { label: 'Money in', value: formatAmount(report.totalIn) },
          { label: 'Money out', value: formatAmount(report.totalOut) },
        ]}
      />
      <Section title="Money in" total={report.totalIn} empty="No money received in this period">
        {flowRows(report.inRows)}
      </Section>
      <Section title="Money out" total={report.totalOut} empty="No money paid in this period">
        {flowRows(report.outRows)}
      </Section>
      <Section title="Cash position">
        <Row label="At the start" amount={report.opening} />
        <Row label="Net cash flow" amount={report.net} />
        <Row label="At the end" amount={report.closing} />
      </Section>
      <Section title="Your accounts today" empty="No accounts set up">
        {accounts.map(account => (
          <Row
            key={account.id}
            label={account.name}
            sub={{ cash: 'Cash', mobile: 'Mobile wallet' }[account.type] || 'Bank'}
            amount={account.balance}
          />
        ))}
      </Section>
    </>
  );
};

const TaxReport = ({ report, money, dates, taxName }) => (
  <>
    <Headline
      label={report.payable >= 0 ? `${taxName} to pay` : `${taxName} to get back`}
      value={money(Math.abs(report.payable))}
      caption={dates}
      stats={[
        { label: 'Charged to customers', value: formatAmount(report.outputTax) },
        { label: 'Claim back', value: formatAmount(report.inputTax) },
      ]}
    />
    {report.rows.map(row => (
      <Section key={row.rate} title={row.rate ? `${taxName} at ${row.rate}%` : 'No tax'}>
        <Row label="Sales before tax" amount={row.salesNet} />
        {row.rate ? <Row label={`${taxName} charged`} amount={row.outputTax} /> : null}
        <Row label="Purchases before tax" amount={row.purchasesNet} />
        {row.rate ? <Row label={`${taxName} to claim back`} amount={row.inputTax} /> : null}
      </Section>
    ))}
    <Note>
      Returns are already taken off. When you pay the tax office, record a payment and choose Sales Tax Payable.
    </Note>
  </>
);

const TrialReport = ({ report, money, asOf }) => (
  <>
    <Note>{asOf}</Note>
    <BalanceCheck
      ok={Math.abs(report.totalDebit - report.totalCredit) < 1}
      okText="Balanced: debits = credits"
      failText={`Out of balance by ${money(report.totalDebit - report.totalCredit)}`}
    />
    <TrialTable {...report} />
  </>
);

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function StatisticsScreen({ route, navigation }) {
  const businessId = route?.params?.businessId;

  const [biz, setBiz]       = useState(null);
  const [period, setPeriod] = useState('month');
  const [tab, setTab]       = useState('pnl');
  const [choosingPeriod, setChoosingPeriod] = useState(false);

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(setBiz);
    }, [businessId])
  );

  const reports = useMemo(
    () => (biz ? getReports(biz, getDateRange(period)) : null),
    [biz, period]
  );

  const range       = getDateRange(period);
  const taxSettings = getTaxSettings(biz);
  const tabs = TABS.filter(t =>
    t.id !== 'tax' || taxSettings.enabled || reports?.tax.rows.some(row => row.rate > 0));
  // The tax tab can disappear when the period changes
  const active = tabs.some(t => t.id === tab) ? tab : 'pnl';

  const shared = {
    money: (n) => {
      const amount = formatAmount(Math.abs(n));
      return `${Math.round(n) < 0 ? '−' : ''}${biz?.meta?.currency || 'PKR'} ${amount}`;
    },
    dates: formatRange(range),
    asOf:  `As at ${formatDay(range.endDate)}`,
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.back}
          onPress={() => navigation.goBack()}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Reports</Text>
        <TouchableOpacity
          style={styles.periodBtn}
          onPress={() => setChoosingPeriod(true)}
          accessibilityRole="button"
        >
          <Ionicons name="calendar-outline" size={16} color={colors.primary} />
          <Text style={styles.periodText}>{PERIODS.find(p => p.id === period).label}</Text>
          <Ionicons name="chevron-down" size={14} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <ReportTabs tabs={tabs} active={active} onChange={setTab} />

      {reports ? (
        // The key starts each report at the top
        <ScrollView key={active} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {active === 'pnl' ? <ProfitReport report={reports.pnl} {...shared} /> : null}
          {active === 'balance' ? <BalanceReport report={reports.balanceSheet} {...shared} /> : null}
          {active === 'cashflow' ? (
            <CashReport report={reports.cashFlow} accounts={biz.bankAccounts || []} {...shared} />
          ) : null}
          {active === 'tax' ? <TaxReport report={reports.tax} taxName={taxSettings.name} {...shared} /> : null}
          {active === 'trial' ? <TrialReport report={reports.trialBalance} {...shared} /> : null}
        </ScrollView>
      ) : (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      )}

      <PeriodSheet
        visible={choosingPeriod}
        options={PERIODS.map(p => ({ ...p, dates: formatRange(getDateRange(p.id)) }))}
        selected={period}
        onSelect={(id) => { setPeriod(id); setChoosingPeriod(false); }}
        onClose={() => setChoosingPeriod(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 8, paddingVertical: 6, backgroundColor: '#fff',
  },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 20, fontWeight: '700', color: colors.textPrimary },
  periodBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, marginRight: 8,
    paddingHorizontal: 14, borderRadius: 20, backgroundColor: colors.primaryLight,
  },
  periodText: { fontSize: 14, fontWeight: '600', color: colors.primary },
  content: { padding: 16, gap: 12, paddingBottom: 48 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
