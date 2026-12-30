import React, { useState, useCallback, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { loadBusiness } from '../../data/BusinessStore';
import { getDateRange } from '../../data/dates';
import { getReports } from '../../data/ledger';
import { getTaxSettings } from '../../data/pricing';
import { colors } from '../../theme/colors';

// ─── Constants ────────────────────────────────────────────────────────────────

const TABS = [
  { id: 'pnl',      label: 'P&L Report' },
  { id: 'balance',  label: 'Balance Sheet' },
  { id: 'cashflow', label: 'Cash Flow' },
  { id: 'trial',    label: 'Trial Bal.' },
  { id: 'tax',      label: 'Sales Tax' },
];

const PERIODS = [
  { id: 'today',     label: 'Today' },
  { id: 'week',      label: 'This week' },
  { id: 'month',     label: 'This month' },
  { id: 'lastMonth', label: 'Last month' },
  { id: 'year',      label: 'This year' },
  { id: 'lastYear',  label: 'Last year' },
];

const EXPENSE_COLORS = [
  '#EF4444', '#F97316', '#EAB308',
  '#8B5CF6', '#3B82F6', '#10B981', '#6B7280',
];

// ─── Formatting ───────────────────────────────────────────────────────────────

const fmt = (n) =>
  !n && n !== 0 ? '0' : Math.round(n).toLocaleString();

// ─── Reusable row components ──────────────────────────────────────────────────

const SectionLabel = ({ title }) => (
  <Text style={styles.sectionLabel}>{title}</Text>
);

const PnlRow = ({ label, value, valueColor, indent = false, bold = false, highlight }) => (
  <View style={[
    styles.pnlRow,
    highlight === 'green' && styles.pnlRowGreen,
    highlight === 'red'   && styles.pnlRowRed,
    highlight === 'gray'  && styles.pnlRowGray,
  ]}>
    <Text style={[
      styles.pnlLabel,
      indent && styles.pnlLabelIndent,
      bold   && styles.pnlLabelBold,
    ]}>
      {label}
    </Text>
    <Text style={[
      styles.pnlValue,
      bold && styles.pnlValueBold,
      { color: valueColor || colors.textPrimary },
    ]}>
      {value}
    </Text>
  </View>
);

const BsRow = ({ label, value, valueColor, sub, borderBottom = true, bold = false }) => (
  <View style={[styles.bsRow, !borderBottom && { borderBottomWidth: 0 }]}>
    <View style={{ flex: 1 }}>
      <Text style={[styles.bsLabel, bold && { fontWeight: '700' }]}>{label}</Text>
      {sub ? <Text style={styles.bsSub}>{sub}</Text> : null}
    </View>
    <Text style={[
      styles.bsValue,
      bold && styles.bsValueBold,
      { color: valueColor || colors.textPrimary },
    ]}>
      {value}
    </Text>
  </View>
);

const TrialRow = ({ name, debit, credit, bold = false }) => (
  <View style={[styles.pnlRow, bold && styles.pnlRowGray]}>
    <Text style={[styles.pnlLabel, bold && styles.pnlLabelBold]}>{name}</Text>
    <Text style={[styles.trialAmount, bold && styles.pnlValueBold]}>{debit}</Text>
    <Text style={[styles.trialAmount, bold && styles.pnlValueBold]}>{credit}</Text>
  </View>
);

const BalanceCheck = ({ ok, okText, failText }) => (
  <View style={[styles.checkCard, { backgroundColor: ok ? '#F0FDF4' : '#FEF2F2' }]}>
    <Ionicons
      name={ok ? 'checkmark-circle' : 'alert-circle'}
      size={18}
      color={ok ? '#16A34A' : '#EF4444'}
    />
    <Text style={[styles.checkText, { color: ok ? '#16A34A' : '#EF4444' }]}>
      {ok ? okText : failText}
    </Text>
  </View>
);

// ─── Main screen ──────────────────────────────────────────────────────────────

export default function StatisticsScreen({ route, navigation }) {
  const businessId = route?.params?.businessId;

  const [biz, setBiz]       = useState(null);
  const [period, setPeriod] = useState('month');
  const [tab, setTab]       = useState('pnl');

  const cur = biz?.meta?.currency || 'PKR';

  const reports = useMemo(
    () => (biz ? getReports(biz, getDateRange(period)) : null),
    [biz, period]
  );
  const stats = reports?.pnl;
  const bs    = reports?.balanceSheet;
  const flow  = reports?.cashFlow;
  const trial = reports?.trialBalance;
  const tax   = reports?.tax;
  const taxSettings = getTaxSettings(biz);
  const tabs  = TABS.filter(t =>
    t.id !== 'tax' || taxSettings.enabled || tax?.rows.some(row => row.rate > 0));

  const formatDay = (ymd) => {
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
      day: 'numeric', month: 'short', year: 'numeric',
    });
  };
  const getPeriodLabel = () => {
    const { startDate, endDate } = getDateRange(period);
    return startDate === endDate
      ? formatDay(startDate) : `${formatDay(startDate)} – ${formatDay(endDate)}`;
  };
  const money = (n) => (Math.round(n) < 0 ? '- ' : '') + cur + ' ' + fmt(Math.abs(n));

  useFocusEffect(
    useCallback(() => {
      loadBusiness(businessId).then(b => setBiz(b));
    }, [businessId])
  );

  const maxExpense = stats?.expenseBreakdown?.[0]?.amount || 1;
  const maxCashOut = flow?.outRows[0]?.amount || 1;
  const maxCashIn  = flow?.inRows[0]?.amount || 1;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Statistics</Text>
        <View style={{ width: 22 }} />
      </View>

      {/* Tabs */}
      <View style={styles.tabBar}>
        {tabs.map(t => (
          <TouchableOpacity
            key={t.id}
            style={[
              styles.tabBtn,
              tabs.length > 4 && { flexBasis: '30%' }, // two rows
              tab === t.id && styles.tabBtnActive,
            ]}
            onPress={() => setTab(t.id)}
          >
            <Text style={[styles.tabBtnText, tab === t.id && styles.tabBtnTextActive]}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Period bar */}
      <View style={styles.periodBar}>
        {PERIODS.map(p => (
          <TouchableOpacity
            key={p.id}
            style={[styles.periodBtn, period === p.id && styles.periodBtnActive]}
            onPress={() => setPeriod(p.id)}
          >
            <Text style={[styles.periodBtnText, period === p.id && styles.periodBtnTextActive]}>
              {p.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {!reports ? (
        <View style={styles.emptyBox}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

          {/* ── P&L REPORT ────────────────────────────────────────────────── */}
          {tab === 'pnl' ? (
            <>
              <View style={styles.heroCard}>
                <Text style={styles.heroLabel}>Net Profit</Text>
                <Text style={[styles.heroAmount, { color: stats.netProfit >= 0 ? '#fff' : '#FCA5A5' }]}>
                  {stats.netProfit < 0 ? '- ' : ''}{cur}{' '}{fmt(Math.abs(stats.netProfit))}
                </Text>
                <Text style={styles.heroPeriod}>
                  {getPeriodLabel()}{' · Weighted avg cost'}
                </Text>
                <View style={styles.heroRow}>
                  <View style={styles.heroStat}>
                    <Text style={styles.heroStatLabel}>Revenue</Text>
                    <Text style={styles.heroStatVal}>{fmt(stats.totalSales)}</Text>
                  </View>
                  <View style={styles.heroStatDivider} />
                  <View style={styles.heroStat}>
                    <Text style={styles.heroStatLabel}>COGS</Text>
                    <Text style={styles.heroStatVal}>{fmt(stats.totalCOGS)}</Text>
                  </View>
                  <View style={styles.heroStatDivider} />
                  <View style={styles.heroStat}>
                    <Text style={styles.heroStatLabel}>Expenses</Text>
                    <Text style={styles.heroStatVal}>{fmt(stats.totalExpenses)}</Text>
                  </View>
                  <View style={styles.heroStatDivider} />
                  <View style={styles.heroStat}>
                    <Text style={styles.heroStatLabel}>Margin</Text>
                    <Text style={styles.heroStatVal}>{stats.netMargin}{'%'}</Text>
                  </View>
                </View>
              </View>

              <SectionLabel title="Income" />
              <View style={styles.card}>
                <PnlRow
                  label={'Sales revenue (' + String(stats.invoiceCount) + (stats.invoiceCount !== 1 ? ' invoices)' : ' invoice)')}
                  value={money(stats.totalSales + stats.salesReturns)}
                  valueColor="#10B981"
                />
                {stats.salesReturns ? (
                  <PnlRow label="Less: sales returns" value={money(-stats.salesReturns)} valueColor="#EF4444" />
                ) : null}
                {stats.incomeRows.map(row => (
                  <PnlRow key={row.id} label={row.name} value={money(row.amount)} valueColor="#10B981" />
                ))}
                <PnlRow
                  label="Total Revenue"
                  value={money(stats.totalSales + stats.otherIncome)}
                  valueColor="#10B981"
                  bold highlight="gray"
                />
              </View>

              <SectionLabel title="Cost of Goods Sold" />
              <View style={styles.card}>
                <Text style={styles.cogsNote}>
                  Each item valued at its weighted average cost at time of sale
                </Text>
                {stats.cogsBreakdown.length + stats.otherCostRows.length === 0 ? (
                  <PnlRow
                    label="No cost of sales this period"
                    value={cur + ' 0'}
                    valueColor={colors.textTertiary}
                    indent
                  />
                ) : (
                  stats.cogsBreakdown.map(item => (
                    <PnlRow
                      key={item.name}
                      label={item.name + ' (' + String(item.qtySold) + ' units × ' + cur + ' ' + fmt(item.avgCost) + ')'}
                      value={money(item.cogs)}
                      valueColor="#D97706"
                      indent
                    />
                  ))
                )}
                {stats.otherCostRows.map(row => (
                  <PnlRow key={row.id} label={row.name} value={money(row.amount)} valueColor="#D97706" indent />
                ))}
                <PnlRow
                  label="Total COGS"
                  value={money(stats.totalCOGS)}
                  valueColor="#EF4444"
                  bold highlight="gray"
                />
                <PnlRow
                  label="Gross Profit"
                  value={money(stats.grossProfit)}
                  valueColor={stats.grossProfit >= 0 ? '#16A34A' : '#EF4444'}
                  bold
                  highlight={stats.grossProfit >= 0 ? 'green' : 'red'}
                />
              </View>

              <SectionLabel title="Operating Expenses" />
              <View style={styles.card}>
                {stats.expenseBreakdown.length === 0 ? (
                  <PnlRow
                    label="No expenses this period"
                    value={cur + ' 0'}
                    valueColor={colors.textTertiary}
                    indent
                  />
                ) : (
                  stats.expenseBreakdown.map(item => (
                    <PnlRow
                      key={item.id}
                      label={item.name}
                      value={money(item.amount)}
                      valueColor="#EF4444"
                      indent
                    />
                  ))
                )}
                <PnlRow
                  label="Total Expenses"
                  value={cur + ' ' + fmt(stats.totalExpenses)}
                  valueColor="#EF4444"
                  bold highlight="gray"
                />
                <PnlRow
                  label="Net Profit"
                  value={(stats.netProfit < 0 ? '- ' : '') + cur + ' ' + fmt(Math.abs(stats.netProfit))}
                  valueColor={stats.netProfit >= 0 ? '#16A34A' : '#EF4444'}
                  bold
                  highlight={stats.netProfit >= 0 ? 'green' : 'red'}
                />
              </View>

              {stats.expenseBreakdown.length > 0 ? (
                <>
                  <SectionLabel title="Expense Breakdown" />
                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>Where your money went</Text>
                    {stats.expenseBreakdown.map((item, idx) => {
                      const barWidth = maxExpense > 0 ? Math.max(0, (item.amount / maxExpense) * 100) : 0;
                      const pct = stats.totalExpenses > 0
                        ? ((item.amount / stats.totalExpenses) * 100).toFixed(0) : '0';
                      return (
                        <View key={item.id} style={styles.barRow}>
                          <View style={styles.barLabelWrap}>
                            <Text style={styles.barName} numberOfLines={1}>{item.name}</Text>
                            <Text style={styles.barPct}>{pct + '%'}</Text>
                          </View>
                          <View style={styles.barTrack}>
                            <View style={[styles.barFill, {
                              width: barWidth + '%',
                              backgroundColor: EXPENSE_COLORS[idx % EXPENSE_COLORS.length],
                            }]} />
                          </View>
                          <Text style={styles.barAmt}>{cur + ' ' + fmt(item.amount)}</Text>
                        </View>
                      );
                    })}
                  </View>
                </>
              ) : null}
            </>
          ) : null}

          {/* ── BALANCE SHEET ─────────────────────────────────────────────── */}
          {tab === 'balance' ? (
            <>
              <Text style={styles.bsNote}>Position at the end of {formatDay(bs.asOf)}</Text>

              <SectionLabel title="Assets — What you own" />
              <View style={styles.card}>
                <BsRow label="Cash on Hand" sub="Physical cash" value={money(bs.cashOnHand)} valueColor="#10B981" />
                <BsRow label="Bank & Mobile Accounts" value={money(bs.bankBalance)} valueColor="#3B82F6" />
                <BsRow label="Accounts Receivable" sub="Customers owe you" value={money(bs.receivables)} valueColor="#D97706" />
                {bs.supplierAdvances ? (
                  <BsRow label="Supplier Advances" sub="Paid to suppliers in advance" value={money(bs.supplierAdvances)} valueColor="#D97706" />
                ) : null}
                <BsRow label="Inventory" sub="Stock at weighted average cost" value={money(bs.inventoryValue)} valueColor="#8B5CF6" />
                {bs.otherAssets.map(row => (
                  <BsRow key={row.name} label={row.name} value={money(row.amount)} valueColor="#3B82F6" />
                ))}
                <BsRow label="Total Assets" value={money(bs.totalAssets)} valueColor="#10B981" bold borderBottom={false} />
              </View>

              <SectionLabel title="Liabilities — What you owe" />
              <View style={styles.card}>
                <BsRow label="Accounts Payable" sub="You owe suppliers" value={money(bs.payables)} valueColor="#EF4444" />
                {bs.customerAdvances ? (
                  <BsRow label="Customer Advances" sub="Received from customers in advance" value={money(bs.customerAdvances)} valueColor="#EF4444" />
                ) : null}
                {bs.oversoldStock ? (
                  <BsRow label="Oversold Stock" sub="Estimated cost of stock sold before it was bought" value={money(bs.oversoldStock)} valueColor="#EF4444" />
                ) : null}
                {bs.otherLiabilities.map(row => (
                  <BsRow key={row.name} label={row.name} value={money(row.amount)} valueColor="#EF4444" />
                ))}
                <BsRow label="Total Liabilities" value={money(bs.totalLiabilities)} valueColor="#EF4444" bold borderBottom={false} />
              </View>

              <SectionLabel title="Equity — Owner's share" />
              <View style={styles.card}>
                <BsRow label="Opening Balances" sub="Your position when you started using SmartBiz" value={money(bs.openingEquity)} valueColor="#6B7280" />
                {bs.equityRows.map(row => (
                  <BsRow key={row.name} label={row.name} value={money(row.amount)} valueColor="#6B7280" />
                ))}
                <BsRow
                  label="Profit to date" sub="All profit since you started, less losses"
                  value={money(bs.retainedProfit)}
                  valueColor={bs.retainedProfit >= 0 ? '#10B981' : '#EF4444'}
                />
                <BsRow label="Total Equity" value={money(bs.totalEquity)} valueColor="#10B981" bold borderBottom={false} />
              </View>

              <BalanceCheck
                ok={Math.abs(bs.difference) < 1}
                okText="Assets = Liabilities + Equity ✓"
                failText={'Balance sheet difference: ' + money(bs.difference)}
              />

              {/* Inventory breakdown */}
              {bs.inventoryBreakdown.length > 0 ? (
                <>
                  <SectionLabel title="Inventory Breakdown" />
                  <View style={[styles.card, { marginBottom: 8 }]}>
                    <Text style={styles.cardTitle}>Closing stock at weighted avg cost</Text>
                    {bs.inventoryBreakdown.map((item, idx, arr) => (
                      <BsRow
                        key={item.name}
                        label={item.name}
                        sub={String(item.stock) + ' ' + item.unit + ' × ' + cur + ' ' + fmt(item.avgCost)}
                        value={cur + ' ' + fmt(item.value)}
                        valueColor="#8B5CF6"
                        borderBottom={idx < arr.length - 1}
                      />
                    ))}
                  </View>
                </>
              ) : null}
            </>
          ) : null}

          {/* ── CASH FLOW ─────────────────────────────────────────────────── */}
          {tab === 'cashflow' ? (
            <>
              <View style={[styles.heroCard, { backgroundColor: flow.net >= 0 ? '#10B981' : '#EF4444' }]}>
                <Text style={styles.heroLabel}>Net Cash Flow</Text>
                <Text style={styles.heroAmount}>
                  {money(flow.net)}
                </Text>
                <Text style={styles.heroPeriod}>{getPeriodLabel()}</Text>
                <View style={styles.heroRow}>
                  <View style={styles.heroStat}>
                    <Text style={styles.heroStatLabel}>Cash In</Text>
                    <Text style={styles.heroStatVal}>{fmt(flow.totalIn)}</Text>
                  </View>
                  <View style={styles.heroStatDivider} />
                  <View style={styles.heroStat}>
                    <Text style={styles.heroStatLabel}>Cash Out</Text>
                    <Text style={styles.heroStatVal}>{fmt(flow.totalOut)}</Text>
                  </View>
                  <View style={styles.heroStatDivider} />
                  <View style={styles.heroStat}>
                    <Text style={styles.heroStatLabel}>Opening</Text>
                    <Text style={styles.heroStatVal}>{fmt(flow.opening)}</Text>
                  </View>
                  <View style={styles.heroStatDivider} />
                  <View style={styles.heroStat}>
                    <Text style={styles.heroStatLabel}>Closing</Text>
                    <Text style={styles.heroStatVal}>{fmt(flow.closing)}</Text>
                  </View>
                </View>
              </View>

              <SectionLabel title="Cash In" />
              <View style={styles.card}>
                {flow.inRows.length === 0 ? (
                  <PnlRow label="No receipts this period" value={cur + ' 0'} valueColor={colors.textTertiary} indent />
                ) : (
                  flow.inRows.map(({ name, amount }) => {
                    const barWidth = maxCashIn > 0 ? (amount / maxCashIn) * 100 : 0;
                    return (
                      <View key={name} style={styles.barRow}>
                        <View style={styles.barLabelWrap}>
                          <Text style={styles.barName} numberOfLines={1}>{name}</Text>
                        </View>
                        <View style={styles.barTrack}>
                          <View style={[styles.barFill, { width: barWidth + '%', backgroundColor: '#10B981' }]} />
                        </View>
                        <Text style={styles.barAmt}>{cur + ' ' + fmt(amount)}</Text>
                      </View>
                    );
                  })
                )}
                <PnlRow
                  label="Total Cash In"
                  value={cur + ' ' + fmt(flow.totalIn)}
                  valueColor="#10B981" bold highlight="gray"
                />
              </View>

              <SectionLabel title="Cash Out" />
              <View style={styles.card}>
                {flow.outRows.length === 0 ? (
                  <PnlRow label="No cash payments this period" value={cur + ' 0'} valueColor={colors.textTertiary} indent />
                ) : (
                  flow.outRows.map((item, idx) => {
                    const barWidth = maxCashOut > 0 ? (item.amount / maxCashOut) * 100 : 0;
                    return (
                      <View key={item.name} style={styles.barRow}>
                        <View style={styles.barLabelWrap}>
                          <Text style={styles.barName} numberOfLines={1}>{item.name}</Text>
                        </View>
                        <View style={styles.barTrack}>
                          <View style={[styles.barFill, {
                            width: barWidth + '%',
                            backgroundColor: EXPENSE_COLORS[idx % EXPENSE_COLORS.length],
                          }]} />
                        </View>
                        <Text style={styles.barAmt}>{cur + ' ' + fmt(item.amount)}</Text>
                      </View>
                    );
                  })
                )}
                <PnlRow
                  label="Total Cash Out"
                  value={cur + ' ' + fmt(flow.totalOut)}
                  valueColor="#EF4444" bold highlight="gray"
                />
              </View>

              <SectionLabel title="Account Balances Now" />
              <View style={[styles.card, { marginBottom: 32 }]}>
                {(biz?.bankAccounts || []).length === 0 ? (
                  <View style={{ padding: 16 }}>
                    <Text style={{ fontSize: 13, color: colors.textTertiary, textAlign: 'center' }}>
                      No accounts set up
                    </Text>
                  </View>
                ) : (
                  (biz?.bankAccounts || []).map((acc, idx, arr) => (
                    <BsRow
                      key={acc.id}
                      label={acc.name}
                      sub={{ cash: 'Cash', mobile: 'Mobile wallet' }[acc.type] || 'Bank'}
                      value={money(acc.balance || 0)}
                      valueColor={(acc.balance || 0) >= 0 ? '#10B981' : '#EF4444'}
                      borderBottom={idx < arr.length - 1}
                    />
                  ))
                )}
              </View>
            </>
          ) : null}

          {/* ── TRIAL BALANCE ─────────────────────────────────────────────── */}
          {tab === 'trial' ? (
            <>
              <Text style={styles.bsNote}>All accounts at the end of {formatDay(bs.asOf)}</Text>
              <View style={styles.card}>
                <TrialRow name="Account" debit="Debit" credit="Credit" bold />
                {trial.rows.map(row => (
                  <TrialRow
                    key={row.name}
                    name={row.name}
                    debit={row.debit ? fmt(row.debit) : ''}
                    credit={row.credit ? fmt(row.credit) : ''}
                  />
                ))}
                <TrialRow name={'Total (' + cur + ')'} debit={fmt(trial.totalDebit)} credit={fmt(trial.totalCredit)} bold />
              </View>
              <BalanceCheck
                ok={Math.abs(trial.totalDebit - trial.totalCredit) < 1}
                okText="Debits = Credits ✓"
                failText={'Difference: ' + money(trial.totalDebit - trial.totalCredit)}
              />
            </>
          ) : null}

          {/* ── SALES TAX ─────────────────────────────────────────────────── */}
          {tab === 'tax' ? (
            <>
              <Text style={styles.bsNote}>{getPeriodLabel()}</Text>
              {tax.rows.map(row => (
                <View key={row.rate}>
                  <SectionLabel title={row.rate ? taxSettings.name + ' at ' + row.rate + '%' : 'No tax'} />
                  <View style={styles.card}>
                    <PnlRow label="Sales before tax" value={money(row.salesNet)} />
                    {row.rate ? <PnlRow label="Tax charged" value={money(row.outputTax)} valueColor="#EF4444" /> : null}
                    <PnlRow label="Purchases before tax" value={money(row.purchasesNet)} />
                    {row.rate ? <PnlRow label="Tax you can claim back" value={money(row.inputTax)} valueColor="#10B981" /> : null}
                  </View>
                </View>
              ))}
              <SectionLabel title="This period" />
              <View style={styles.card}>
                <PnlRow label="Total tax charged" value={money(tax.outputTax)} valueColor="#EF4444" />
                <PnlRow label="Total tax to claim back" value={money(tax.inputTax)} valueColor="#10B981" />
                <PnlRow
                  label={tax.payable >= 0 ? 'Tax to pay' : 'Tax to get back'}
                  value={money(Math.abs(tax.payable))}
                  valueColor={tax.payable >= 0 ? '#EF4444' : '#10B981'}
                  bold highlight="gray"
                />
              </View>
              <Text style={styles.bsNote}>
                After returns. When you pay the tax office, record a payment and choose Sales Tax Payable.
              </Text>
            </>
          ) : null}

        </ScrollView>
      )}
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 14,
    backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
  tabBar: {
    flexDirection: 'row', flexWrap: 'wrap', backgroundColor: '#fff',
    paddingHorizontal: 12, paddingVertical: 10, gap: 6,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  tabBtn: {
    flex: 1, paddingVertical: 8, borderRadius: 10,
    alignItems: 'center', backgroundColor: '#F3F4F6',
  },
  tabBtnActive:     { backgroundColor: colors.primary },
  tabBtnText:       { fontSize: 12, fontWeight: '600', color: '#6B7280' },
  tabBtnTextActive: { color: '#fff' },
  periodBar: {
    flexDirection: 'row', flexWrap: 'wrap', backgroundColor: '#fff',
    paddingHorizontal: 12, paddingVertical: 8, gap: 6,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  periodBtn: {
    flexGrow: 1, flexBasis: '30%', paddingVertical: 6, borderRadius: 20,
    alignItems: 'center', backgroundColor: '#F3F4F6',
  },
  periodBtnActive:     { backgroundColor: colors.primary },
  periodBtnText:       { fontSize: 11, fontWeight: '600', color: '#6B7280' },
  periodBtnTextActive: { color: '#fff' },
  content: { padding: 14, paddingBottom: 48 },
  sectionLabel: {
    fontSize: 11, fontWeight: '700', color: colors.textSecondary,
    textTransform: 'uppercase', letterSpacing: 0.6,
    marginBottom: 6, marginTop: 14, marginLeft: 2,
  },
  heroCard: {
    backgroundColor: colors.primary, borderRadius: 18,
    padding: 18, marginBottom: 8,
  },
  heroLabel:  { fontSize: 12, color: 'rgba(255,255,255,0.7)', marginBottom: 3 },
  heroAmount: { fontSize: 28, fontWeight: '700', color: '#fff' },
  heroPeriod: { fontSize: 11, color: 'rgba(255,255,255,0.6)', marginTop: 2, marginBottom: 12 },
  heroRow: {
    flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.13)',
    borderRadius: 10, padding: 10,
  },
  heroStat:        { flex: 1, alignItems: 'center' },
  heroStatDivider: { width: 1, height: 26, backgroundColor: 'rgba(255,255,255,0.2)' },
  heroStatLabel:   { fontSize: 9, color: 'rgba(255,255,255,0.65)', marginBottom: 2 },
  heroStatVal:     { fontSize: 12, fontWeight: '700', color: '#fff' },
  card: {
    backgroundColor: '#fff', borderRadius: 14, marginBottom: 8,
    shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6,
    elevation: 1, overflow: 'hidden',
  },
  cardTitle: {
    fontSize: 13, fontWeight: '700', color: colors.textPrimary,
    padding: 12, paddingBottom: 8,
  },
  cogsNote: {
    fontSize: 11, color: colors.textTertiary, fontStyle: 'italic',
    paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4,
  },
  pnlRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10,
    borderTopWidth: 1, borderTopColor: colors.border,
  },
  trialAmount: { width: 92, fontSize: 12, textAlign: 'right', color: colors.textPrimary },
  pnlRowGreen: { backgroundColor: '#F0FDF4' },
  pnlRowRed:   { backgroundColor: '#FEF2F2' },
  pnlRowGray:  { backgroundColor: '#F9FAFB' },
  pnlLabel:       { fontSize: 13, color: colors.textSecondary, flex: 1, paddingRight: 8 },
  pnlLabelIndent: { paddingLeft: 12, fontSize: 12, color: colors.textTertiary },
  pnlLabelBold:   { fontWeight: '700', color: colors.textPrimary, fontSize: 13 },
  pnlValue:     { fontSize: 13, fontWeight: '600' },
  pnlValueBold: { fontSize: 14, fontWeight: '700' },
  bsRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingHorizontal: 14, paddingVertical: 11,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  bsLabel:     { fontSize: 14, color: colors.textPrimary },
  bsSub:       { fontSize: 11, color: colors.textTertiary, marginTop: 2 },
  bsValue:     { fontSize: 14, fontWeight: '600' },
  bsValueBold: { fontSize: 15, fontWeight: '700' },
  bsNote: {
    fontSize: 12, color: colors.textTertiary, fontStyle: 'italic',
    textAlign: 'center', paddingVertical: 8,
  },
  checkCard: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    borderRadius: 12, padding: 12, marginBottom: 8,
  },
  checkText: { fontSize: 13, fontWeight: '600', flex: 1 },
  barRow: {
    flexDirection: 'row', alignItems: 'center',
    gap: 8, paddingHorizontal: 14, marginBottom: 10,
  },
  barLabelWrap: { width: 85, flexShrink: 0 },
  barName: { fontSize: 12, color: colors.textPrimary, fontWeight: '500' },
  barPct:  { fontSize: 10, color: colors.textTertiary },
  barTrack: {
    flex: 1, height: 7, backgroundColor: '#F3F4F6',
    borderRadius: 4, overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 4 },
  barAmt:  { fontSize: 11, color: colors.textSecondary, width: 68, textAlign: 'right' },
  emptyBox: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    gap: 10, paddingHorizontal: 40,
  },
  emptyTitle: { fontSize: 17, fontWeight: '600', color: colors.textSecondary },
  emptySub:   { fontSize: 13, color: colors.textTertiary, textAlign: 'center', lineHeight: 20 },
});