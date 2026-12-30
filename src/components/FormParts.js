import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, FlatList, TextInput, TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SearchBar, Tabs, screen } from './ScreenParts';
import ModalSheet from './ModalSheet';
import { colors } from '../theme/colors';

// Building blocks for every form

// Scrolls out of the keyboard's way, and dragging closes the keyboard
export const FormScroll = ({ children }) => (
  <ScrollView
    contentContainerStyle={screen.content}
    keyboardShouldPersistTaps="handled"
    keyboardDismissMode="on-drag"
    automaticallyAdjustKeyboardInsets
  >
    {children}
  </ScrollView>
);

export const FormCard = ({ title, hint, children }) => (
  <View style={styles.card}>
    {title ? <Text style={styles.cardTitle}>{title}</Text> : null}
    {hint ? <Text style={styles.cardHint}>{hint}</Text> : null}
    {children}
  </View>
);

// Fields next to each other, or stacked on very small phones
export const SideBySide = ({ children }) => (
  <View style={styles.side}>
    {React.Children.toArray(children).map((child, i) => (
      <View key={i} style={styles.sideItem}>{child}</View>
    ))}
  </View>
);

export const Field = ({ label, hint, multiline, large, ...input }) => (
  <View>
    <Text style={styles.label}>{label}</Text>
    <TextInput
      style={[styles.input, multiline && styles.multiline, large && styles.large]}
      placeholderTextColor={colors.textTertiary}
      multiline={multiline}
      {...input}
    />
    {hint ? <Text style={styles.hint}>{hint}</Text> : null}
  </View>
);

export const SelectField = ({ label, value, placeholder, onPress }) => (
  <View>
    <Text style={styles.label}>{label}</Text>
    <TouchableOpacity style={styles.select} onPress={onPress}>
      <Text style={[styles.selectText, !value && { color: colors.textSecondary }]} numberOfLines={1}>
        {value || placeholder}
      </Text>
      <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
    </TouchableOpacity>
  </View>
);

// Pick one of a few: [{ id, label }]
export const Choices = ({ label, options, selected, onSelect }) => (
  <View>
    {label ? <Text style={styles.label}>{label}</Text> : null}
    <View style={styles.choices}>
      {options.map(option => (
        <TouchableOpacity
          key={option.id}
          style={[styles.choice, option.id === selected && styles.choiceActive]}
          onPress={() => onSelect(option.id)}
          accessibilityState={{ selected: option.id === selected }}
        >
          <Text style={[styles.choiceText, option.id === selected && { color: colors.primary }]}>
            {option.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  </View>
);

export const PrimaryButton = ({ label, icon, onPress, disabled }) => (
  <TouchableOpacity
    style={[styles.primary, disabled && { opacity: 0.5 }]}
    onPress={onPress}
    disabled={disabled}
  >
    {icon ? <Ionicons name={icon} size={20} color="#fff" /> : null}
    <Text style={styles.primaryText}>{label}</Text>
  </TouchableOpacity>
);

// ─── Choosing from a list ─────────────────────────────────────────────────────

const SEARCH_FROM = 8; // shorter lists don't need a search box

// options: [{ id, label, sub, group }]. Groups become tabs. Pass onText to let
// the user use what they typed when nothing in the list fits.
export const SelectList = ({ options, onSelect, onText, empty = 'Nothing to choose from yet.' }) => {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('All');
  const groups = [...new Set(options.map(o => o.group).filter(Boolean))];
  const text   = query.trim().toLowerCase();
  const shown  = options.filter(o =>
    (group === 'All' || o.group === group) &&
    (!text || `${o.label} ${o.sub || ''}`.toLowerCase().includes(text)));

  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      {groups.length > 1 ? (
        <Tabs
          tabs={['All', ...groups].map(name => ({ id: name, label: name }))}
          active={group}
          onChange={setGroup}
        />
      ) : null}
      {options.length > SEARCH_FROM || onText ? (
        <View style={styles.searchArea}>
          <SearchBar value={query} onChange={setQuery} placeholder={onText ? 'Search or type a name' : 'Search'} />
        </View>
      ) : null}
      <FlatList
        data={shown}
        keyExtractor={o => `${o.group || ''}${o.id}`}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 32 }}
        ListHeaderComponent={onText && query.trim() ? (
          <TouchableOpacity style={styles.option} onPress={() => onText(query.trim())}>
            <Text style={[styles.optionLabel, { color: colors.primary }]}>Use “{query.trim()}”</Text>
          </TouchableOpacity>
        ) : null}
        ListEmptyComponent={<Text style={styles.optionEmpty}>{text ? 'No matches.' : empty}</Text>}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.option} onPress={() => onSelect(item)}>
            <Text style={styles.optionLabel}>{item.label}</Text>
            {item.sub ? <Text style={styles.optionSub}>{item.sub}</Text> : null}
          </TouchableOpacity>
        )}
      />
    </View>
  );
};

export const SelectSheet = ({ visible, title, onClose, ...list }) => (
  <ModalSheet visible={visible} onClose={onClose} title={title}>
    <SelectList {...list} />
  </ModalSheet>
);

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, gap: 14 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  cardHint: { fontSize: 13, lineHeight: 19, color: colors.textSecondary, marginTop: -8 },
  side: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 14 },
  sideItem: { flexGrow: 1, flexBasis: 125 },
  label: { fontSize: 13, fontWeight: '600', color: colors.textSecondary, marginBottom: 6 },
  input: {
    borderWidth: 1.5, borderColor: colors.border, borderRadius: 11,
    paddingHorizontal: 12, height: 46, minWidth: 0, fontSize: 15, color: colors.textPrimary,
  },
  multiline: { height: 84, paddingTop: 12, textAlignVertical: 'top' },
  large: { height: 62, fontSize: 28, fontWeight: '700' },
  hint: { fontSize: 13, lineHeight: 19, color: colors.textSecondary, marginTop: 6 },
  select: {
    flexDirection: 'row', alignItems: 'center', gap: 8, height: 46,
    borderWidth: 1.5, borderColor: colors.border, borderRadius: 11, paddingHorizontal: 12,
  },
  selectText: { flex: 1, fontSize: 15, color: colors.textPrimary },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    paddingHorizontal: 16, height: 42, justifyContent: 'center', borderRadius: 11,
    borderWidth: 1.5, borderColor: colors.border,
  },
  choiceActive: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  choiceText: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  primary: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    height: 52, borderRadius: 14, backgroundColor: colors.primary,
  },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  searchArea: { padding: 12, backgroundColor: colors.background },
  option: { paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
  optionLabel: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  optionSub: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  optionEmpty: { textAlign: 'center', color: colors.textSecondary, padding: 40, fontSize: 14, lineHeight: 22 },
});
