import React, { useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, Modal, ScrollView, TouchableOpacity,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';

// Building blocks shared by every report, so they all read the same way:
// one headline figure, then sections that each show their own total.
// Colour is only used for results: green is good, red needs attention.

// Whole numbers, with a proper minus sign
export const formatAmount = (n) => {
  const rounded = Math.round(n || 0);
  return (rounded < 0 ? '−' : '') + Math.abs(rounded).toLocaleString();
};

// ─── Navigation ───────────────────────────────────────────────────────────────

export const ReportTabs = ({ tabs, active, onChange }) => {
  const scroller  = useRef(null);
  const positions = useRef({});

  // Bring the chosen tab fully into view, with part of the one before it
  useEffect(() => {
    const x = positions.current[active];
    if (x !== undefined) scroller.current?.scrollTo({ x: Math.max(0, x - 80), animated: true });
  }, [active]);

  return (
    <View style={styles.tabBar}>
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabs}
      >
        {tabs.map(tab => (
          <TouchableOpacity
            key={tab.id}
            style={[styles.tab, active === tab.id && styles.tabActive]}
            onPress={() => onChange(tab.id)}
            onLayout={e => { positions.current[tab.id] = e.nativeEvent.layout.x; }}
            accessibilityRole="tab"
            accessibilityState={{ selected: active === tab.id }}
          >
            <Text style={[styles.tabText, active === tab.id && styles.tabTextActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
};

// options: [{ id, label, dates }]
export const PeriodSheet = ({ visible, options, selected, onSelect, onClose }) => {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity
        style={styles.backdrop}
        activeOpacity={1}
        onPress={onClose}
        accessibilityLabel="Close"
      />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <Text style={styles.sheetTitle}>Show reports for</Text>
        {options.map(option => (
          <TouchableOpacity
            key={option.id}
            style={styles.option}
            onPress={() => onSelect(option.id)}
            accessibilityState={{ selected: option.id === selected }}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.optionLabel, option.id === selected && { color: colors.primary }]}>
                {option.label}
              </Text>
              <Text style={styles.optionDates}>{option.dates}</Text>
            </View>
            {option.id === selected ? (
              <Ionicons name="checkmark" size={22} color={colors.primary} />
            ) : null}
          </TouchableOpacity>
        ))}
      </View>
    </Modal>
  );
};

// ─── Report content ───────────────────────────────────────────────────────────

// The figure the report is about, with up to three that explain it
export const Headline = ({ label, value, caption, stats }) => (
  <View style={styles.headline}>
    <Text style={styles.headlineLabel}>{label}</Text>
    <Text style={styles.headlineValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    <Text style={styles.headlineCaption}>{caption}</Text>
    <View style={styles.stats}>
      {stats.map(stat => (
        <View key={stat.label} style={styles.stat}>
          <Text style={styles.statLabel}>{stat.label}</Text>
          <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>{stat.value}</Text>
        </View>
      ))}
    </View>
  </View>
);

export const Section = ({ title, hint, total, empty, children }) => {
  const hasRows = React.Children.toArray(children).length > 0;
  return (
    <View style={styles.card}>
      <View style={styles.sectionHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>{title}</Text>
          {hint ? <Text style={styles.rowSub}>{hint}</Text> : null}
        </View>
        {total !== undefined ? <Text style={styles.sectionTotal}>{formatAmount(total)}</Text> : null}
      </View>
      {hasRows ? children : <Text style={styles.empty}>{empty}</Text>}
    </View>
  );
};

// share (0 to 1) draws a bar showing how much of the section this row is
export const Row = ({ label, sub, amount, share }) => (
  <View style={styles.row}>
    <View style={styles.rowLine}>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        {sub ? <Text style={styles.rowSub}>{sub}</Text> : null}
      </View>
      <Text style={styles.rowAmount}>{formatAmount(amount)}</Text>
    </View>
    {share !== undefined ? (
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${Math.min(Math.max(share, 0), 1) * 100}%` }]} />
      </View>
    ) : null}
  </View>
);

// An important result, such as gross profit
export const Result = ({ label, sub, value, good }) => (
  <View style={[styles.result, { backgroundColor: good ? colors.successLight : colors.dangerLight }]}>
    <View style={{ flex: 1 }}>
      <Text style={styles.resultLabel}>{label}</Text>
      {sub ? <Text style={styles.resultSub}>{sub}</Text> : null}
    </View>
    <Text style={[styles.resultValue, { color: good ? colors.success : colors.danger }]}>{value}</Text>
  </View>
);

export const BalanceCheck = ({ ok, okText, failText }) => (
  <View style={styles.check}>
    <Ionicons
      name={ok ? 'checkmark-circle' : 'alert-circle'}
      size={18}
      color={ok ? colors.success : colors.danger}
    />
    <Text style={[styles.checkText, { color: ok ? colors.success : colors.danger }]}>
      {ok ? okText : failText}
    </Text>
  </View>
);

export const Note = ({ children }) => <Text style={styles.note}>{children}</Text>;

export const TrialTable = ({ rows, totalDebit, totalCredit }) => {
  const line = (key, name, debit, credit, style) => (
    <View key={key} style={[styles.trialRow, style && styles.trialRowStrong]}>
      <Text style={[styles.trialName, style]}>{name}</Text>
      <Text style={[styles.trialAmount, style]}>{debit}</Text>
      <Text style={[styles.trialAmount, style]}>{credit}</Text>
    </View>
  );
  return (
    <View style={styles.card}>
      {line('head', 'Account', 'Debit', 'Credit', styles.trialHead)}
      {rows.map((r, i) => line(
        i, r.name, r.debit ? formatAmount(r.debit) : '', r.credit ? formatAmount(r.credit) : ''
      ))}
      {line('total', 'Total', formatAmount(totalDebit), formatAmount(totalCredit), styles.trialTotal)}
    </View>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  tabBar: { backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: colors.border },
  tabs: { paddingHorizontal: 8 },
  tab: {
    paddingHorizontal: 12, paddingVertical: 13,
    borderBottomWidth: 3, borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: colors.primary },
  tabText: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  tabTextActive: { color: colors.primary },

  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: '#fff', paddingHorizontal: 20, paddingTop: 20,
    borderTopLeftRadius: 20, borderTopRightRadius: 20,
  },
  sheetTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary, marginBottom: 8 },
  option: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11 },
  optionLabel: { fontSize: 16, fontWeight: '600', color: colors.textPrimary },
  optionDates: { fontSize: 13, color: colors.textSecondary, marginTop: 1 },

  headline: { backgroundColor: colors.primary, borderRadius: 18, padding: 20 },
  headlineLabel: { fontSize: 14, fontWeight: '600', color: 'rgba(255,255,255,0.9)' },
  headlineValue: { fontSize: 32, fontWeight: '700', color: '#fff', marginTop: 4 },
  headlineCaption: { fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 4 },
  stats: {
    flexDirection: 'row', gap: 12, marginTop: 16, paddingTop: 14,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.25)',
  },
  stat: { flex: 1 },
  statLabel: { fontSize: 12, color: 'rgba(255,255,255,0.85)' },
  statValue: { fontSize: 16, fontWeight: '700', color: '#fff', marginTop: 2 },

  card: { backgroundColor: '#fff', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 6 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  sectionTotal: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  empty: { fontSize: 14, color: colors.textSecondary, paddingBottom: 14 },
  row: { paddingVertical: 11, borderTopWidth: 1, borderTopColor: colors.border },
  rowLine: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowLabel: { fontSize: 14, color: colors.textPrimary },
  rowSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  rowAmount: { fontSize: 14, fontWeight: '500', color: colors.textPrimary },
  barTrack: { height: 4, borderRadius: 2, backgroundColor: colors.surfaceSecondary, marginTop: 8 },
  barFill: { height: 4, borderRadius: 2, backgroundColor: colors.primary },

  result: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14,
  },
  resultLabel: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  resultSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  resultValue: { fontSize: 18, fontWeight: '700' },

  check: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 4 },
  checkText: { flexShrink: 1, fontSize: 13, fontWeight: '600' },
  note: { fontSize: 13, lineHeight: 19, color: colors.textSecondary, textAlign: 'center', paddingHorizontal: 12 },

  trialRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  trialRowStrong: { borderBottomWidth: 0 },
  trialName: { flex: 1, fontSize: 14, color: colors.textPrimary },
  trialAmount: { width: 88, fontSize: 14, textAlign: 'right', color: colors.textPrimary },
  trialHead: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  trialTotal: { fontWeight: '700' },
});
