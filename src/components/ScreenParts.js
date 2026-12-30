import React, { useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, Modal, ScrollView, FlatList, TextInput, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';

// Building blocks shared by the main screens, so they all read the same way:
// one headline figure, what you can do, then the details in sections.
// Colour is only used for meaning: green is good, red needs attention.

// Whole numbers, with a proper minus sign
export const formatAmount = (n) => {
  const rounded = Math.round(n || 0);
  return (rounded < 0 ? '−' : '') + Math.abs(rounded).toLocaleString();
};

// For invoices, where every paisa matters: 1,500 or 1,500.50
export const formatExact = (n) => {
  const rounded = Math.round((n || 0) * 100) / 100;
  return (rounded < 0 ? '−' : '') + Math.abs(rounded).toLocaleString(undefined, {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  });
};

// ─── Navigation ───────────────────────────────────────────────────────────────

export const HeaderButton = ({ label, icon, onPress, primary, loading }) => (
  <TouchableOpacity
    style={[styles.headerBtn, primary && { backgroundColor: colors.primary }]}
    onPress={onPress}
    disabled={loading}
  >
    {icon ? <Ionicons name={icon} size={17} color={colors.primary} /> : null}
    {loading
      ? <ActivityIndicator size="small" color={primary ? '#fff' : colors.primary} />
      : <Text style={[styles.headerBtnText, primary && { color: '#fff' }]}>{label}</Text>}
  </TouchableOpacity>
);

// children go on the right, or pass one action: { label, icon, onPress, primary, loading }
export const ScreenHeader = ({ title, onBack, backIcon = 'arrow-back', action, children }) => (
  <View style={styles.header}>
    <TouchableOpacity style={styles.back} onPress={onBack} accessibilityLabel="Go back">
      <Ionicons name={backIcon} size={22} color={colors.textPrimary} />
    </TouchableOpacity>
    <Text style={styles.title} numberOfLines={1}>{title}</Text>
    {children}
    {action ? <HeaderButton {...action} /> : null}
  </View>
);

// For the screens in the bottom bar, which have nowhere to go back to
export const TabHeader = ({ title, children }) => (
  <View style={styles.header}>
    <Text style={[styles.title, styles.tabTitle]} numberOfLines={1}>{title}</Text>
    {children}
  </View>
);

export const Tabs = ({ tabs, active, onChange }) => {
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

// ─── Content ───────────────────────────────────────────────────────────

// The figure the screen is about, with up to three that explain it
export const Headline = ({ label, value, caption, stats = [] }) => (
  <View style={styles.headline}>
    <Text style={styles.headlineLabel}>{label}</Text>
    <Text style={styles.headlineValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    <Text style={styles.headlineCaption}>{caption}</Text>
    {stats.length ? (
      <View style={styles.stats}>
        {stats.map(stat => (
          <View key={stat.label} style={styles.stat}>
            <Text style={styles.statLabel}>{stat.label}</Text>
            <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>{stat.value}</Text>
          </View>
        ))}
      </View>
    ) : null}
  </View>
);

// Up to four things to do here. Skips empty entries.
export const ActionBar = ({ actions }) => (
  <View style={styles.actions}>
    {actions.filter(Boolean).map(action => (
      <TouchableOpacity key={action.label} style={styles.action} onPress={action.onPress}>
        <View style={styles.actionIcon}>
          <Ionicons name={action.icon} size={22} color={colors.primary} />
        </View>
        <Text style={styles.actionLabel}>{action.label}</Text>
      </TouchableOpacity>
    ))}
  </View>
);

// tone: good, warning, bad
export const Badge = ({ label, tone }) => {
  const [background, color] = {
    good:    [colors.successLight, colors.success],
    warning: [colors.warningLight, '#92400E'],
    bad:     [colors.dangerLight, colors.danger],
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: background }]}>
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
};

export const EmptyState = ({ icon, title, text }) => (
  <View style={styles.emptyState}>
    <Ionicons name={icon} size={48} color={colors.textTertiary} />
    <Text style={styles.emptyTitle}>{title}</Text>
    {text ? <Text style={styles.emptyText}>{text}</Text> : null}
  </View>
);

export const DeleteButton = ({ label, icon = 'trash-outline', onPress }) => (
  <TouchableOpacity style={styles.deleteBtn} onPress={onPress}>
    <Ionicons name={icon} size={18} color={colors.danger} />
    <Text style={styles.deleteText}>{label}</Text>
  </TouchableOpacity>
);

// One record in a list. children are shown below, for details or CardLinks.
export const ListCard = ({ title, sub, extra, extraBad, value, good, badge, note, onPress, children }) => (
  <TouchableOpacity style={styles.listCard} onPress={onPress} disabled={!onPress}>
    <View style={styles.listCardTop}>
      <View style={{ flex: 1 }}>
        <Text style={styles.listTitle} numberOfLines={1}>{title}</Text>
        {sub ? <Text style={styles.listSub}>{sub}</Text> : null}
        {extra ? (
          <Text style={[styles.listSub, extraBad && { color: colors.danger }]}>{extra}</Text>
        ) : null}
      </View>
      <View style={styles.listRight}>
        {value !== undefined ? (
          <Text style={[styles.listValue, good && { color: colors.success }]}>{value}</Text>
        ) : null}
        {badge ? <Badge {...badge} /> : null}
        {note ? <Text style={styles.listSub}>{note}</Text> : null}
      </View>
    </View>
    {children}
  </TouchableOpacity>
);

// Small actions at the bottom of a ListCard: [{ label, icon, onPress, danger }]
export const CardLinks = ({ links }) => (
  <View style={styles.cardLinks}>
    {links.map(link => (
      <TouchableOpacity key={link.label} style={styles.cardLink} onPress={link.onPress}>
        <Ionicons name={link.icon} size={16} color={link.danger ? colors.danger : colors.primary} />
        <Text style={[styles.cardLinkText, link.danger && { color: colors.danger }]}>{link.label}</Text>
      </TouchableOpacity>
    ))}
  </View>
);

// Floating button that adds a record. Lists need screen.listContent to clear it.
export const NewButton = ({ label, onPress }) => (
  <TouchableOpacity style={styles.newBtn} onPress={onPress}>
    <Ionicons name="add" size={24} color="#fff" />
    <Text style={styles.newText}>{label}</Text>
  </TouchableOpacity>
);

export const SearchBar = ({ value, onChange, placeholder }) => (
  <View style={styles.search}>
    <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
    <TextInput
      style={styles.searchInput}
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={colors.textSecondary}
      autoCorrect={false}
    />
    {value ? (
      <TouchableOpacity onPress={() => onChange('')} accessibilityLabel="Clear search">
        <Ionicons name="close-circle" size={18} color={colors.textTertiary} />
      </TouchableOpacity>
    ) : null}
  </View>
);

// Places to go: [{ label, sub, icon, onPress }]
export const Menu = ({ title, items }) => (
  <View style={styles.card}>
    {title ? <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>{title}</Text></View> : null}
    {items.map((item, i) => (
      <TouchableOpacity
        key={item.label}
        style={[styles.menuRow, (title || i > 0) && styles.menuDivider]}
        onPress={item.onPress}
      >
        <View style={styles.menuIcon}>
          <Ionicons name={item.icon} size={20} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.menuLabel}>{item.label}</Text>
          {item.sub ? <Text style={styles.rowSub}>{item.sub}</Text> : null}
        </View>
        {item.value ? <Text style={styles.rowAmount}>{item.value}</Text> : null}
        <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
      </TouchableOpacity>
    ))}
  </View>
);

// A long history shown as one card. Rows are only drawn as they come into view.
export const History = ({ title, header, entries, renderEntry, empty }) => (
  <FlatList
    data={entries}
    keyExtractor={entry => entry.id}
    contentContainerStyle={styles.history}
    ListHeaderComponent={
      <View style={styles.historyHeader}>
        {header}
        <View style={styles.historyTitle}>
          <Text style={styles.sectionTitle}>{title}</Text>
        </View>
      </View>
    }
    ListEmptyComponent={<View style={styles.historyRow}><Text style={styles.empty}>{empty}</Text></View>}
    ListFooterComponent={<View style={styles.historyEnd} />}
    renderItem={({ item }) => <View style={styles.historyRow}>{renderEntry(item)}</View>}
  />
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

// Shows a whole amount, or any text passed as value. share (0 to 1) draws a bar
// showing how much of the section this row is.
export const Row = ({ label, sub, amount, value, valueSub, share, good, onPress }) => (
  <TouchableOpacity style={styles.row} onPress={onPress} disabled={!onPress}>
    <View style={styles.rowLine}>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        {sub ? <Text style={styles.rowSub}>{sub}</Text> : null}
      </View>
      <View style={styles.rowRight}>
        <Text style={[styles.rowAmount, good && { color: colors.success }]}>
          {value ?? formatAmount(amount)}
        </Text>
        {valueSub ? <Text style={styles.rowSub}>{valueSub}</Text> : null}
      </View>
      {onPress ? <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} /> : null}
    </View>
    {share !== undefined ? (
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${Math.min(Math.max(share, 0), 1) * 100}%` }]} />
      </View>
    ) : null}
  </TouchableOpacity>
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

// Page layout used by every screen
export const screen = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 12, paddingBottom: 48 },
  listContent: { padding: 16, gap: 12, paddingBottom: 110 },
});

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 8, paddingVertical: 6, backgroundColor: '#fff',
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  tabTitle: { paddingHorizontal: 8, lineHeight: 44, fontSize: 22 },
  title: { flex: 1, fontSize: 20, fontWeight: '700', color: colors.textPrimary },
  headerBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    minHeight: 40, minWidth: 72, marginRight: 8,
    paddingHorizontal: 14, borderRadius: 20, backgroundColor: colors.primaryLight,
  },
  headerBtnText: { fontSize: 14, fontWeight: '700', color: colors.primary },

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

  actions: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 4 },
  action: { flex: 1, alignItems: 'center', gap: 6 },
  actionIcon: {
    width: 46, height: 46, borderRadius: 23, backgroundColor: colors.primaryLight,
    alignItems: 'center', justifyContent: 'center',
  },
  actionLabel: { fontSize: 12, fontWeight: '600', color: colors.textPrimary, textAlign: 'center' },

  listCard: { backgroundColor: '#fff', borderRadius: 16, padding: 16 },
  listCardTop: { flexDirection: 'row', gap: 12 },
  listTitle: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  listSub: { fontSize: 13, color: colors.textSecondary, marginTop: 3 },
  listRight: { alignItems: 'flex-end', gap: 4 },
  listValue: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  cardLinks: {
    flexDirection: 'row', gap: 24, marginTop: 12, paddingTop: 4, marginBottom: -8,
    borderTopWidth: 1, borderTopColor: colors.border,
  },
  cardLink: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 10 },
  cardLinkText: { fontSize: 14, fontWeight: '600', color: colors.primary },
  newBtn: {
    position: 'absolute', bottom: 28, right: 20,
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.primary, borderRadius: 28, height: 56, paddingLeft: 16, paddingRight: 20,
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 }, elevation: 6,
  },
  newText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 14, height: 46,
  },
  searchInput: { flex: 1, minWidth: 0, height: 46, fontSize: 15, color: colors.textPrimary },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  menuDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  menuIcon: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primaryLight,
    alignItems: 'center', justifyContent: 'center',
  },
  menuLabel: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  history: { padding: 16, paddingBottom: 48 },
  historyHeader: { gap: 12 },
  historyTitle: {
    backgroundColor: '#fff', paddingHorizontal: 16, paddingTop: 18, paddingBottom: 12,
    borderTopLeftRadius: 16, borderTopRightRadius: 16,
  },
  historyRow: { backgroundColor: '#fff', paddingHorizontal: 16 },
  historyEnd: {
    backgroundColor: '#fff', height: 8,
    borderBottomLeftRadius: 16, borderBottomRightRadius: 16,
  },

  badge: { borderRadius: 8, paddingHorizontal: 9, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  emptyState: { alignItems: 'center', gap: 8, paddingTop: 56, paddingHorizontal: 32 },
  emptyTitle: { fontSize: 17, fontWeight: '600', color: colors.textPrimary, textAlign: 'center' },
  emptyText: { fontSize: 14, lineHeight: 20, color: colors.textSecondary, textAlign: 'center' },
  deleteBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 50 },
  deleteText: { color: colors.danger, fontSize: 15, fontWeight: '600' },

  card: { backgroundColor: '#fff', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 6 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  sectionTotal: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  empty: { fontSize: 14, color: colors.textSecondary, paddingBottom: 14 },
  row: { paddingVertical: 11, borderTopWidth: 1, borderTopColor: colors.border },
  rowLine: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowLabel: { fontSize: 14, color: colors.textPrimary },
  rowSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  rowRight: { alignItems: 'flex-end' },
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
