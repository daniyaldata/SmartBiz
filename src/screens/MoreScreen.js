import React from 'react';
import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Menu, TabHeader, screen } from '../components/ScreenParts';

const SECTIONS = [
  {
    title: 'Stock',
    items: [
      { label: 'Stock items', sub: 'What you have and what it cost', icon: 'cube-outline', route: 'Inventory' },
      { label: 'Write-offs', sub: 'Damaged, expired or lost stock', icon: 'alert-circle-outline', route: 'InventoryWriteOff' },
    ],
  },
  {
    title: 'Accounting',
    items: [
      { label: 'Reports', sub: 'Profit, balance sheet, cash flow and tax', icon: 'bar-chart-outline', route: 'Statistics' },
      { label: 'Chart of accounts', sub: 'Income, expenses, capital and loans', icon: 'list-outline', route: 'AccountsManager' },
      { label: 'Journal entries', sub: 'Adjustments such as depreciation', icon: 'book-outline', route: 'JournalEntries' },
    ],
  },
  {
    title: 'Business',
    items: [
      { label: 'Settings', sub: 'Name, currency, sales tax and PIN', icon: 'settings-outline', route: 'Settings' },
      { label: 'Backup and restore', sub: 'Keep a safe copy of your data', icon: 'cloud-outline', route: 'BackupRestore' },
      { label: 'Privacy policy', sub: 'What stays on your phone', icon: 'shield-checkmark-outline', route: 'Privacy' },
    ],
  },
];

export default function MoreScreen({ route, navigation }) {
  const businessId = route?.params?.businessId;
  return (
    <SafeAreaView style={screen.container}>
      <TabHeader title="More" />
      <ScrollView contentContainerStyle={screen.content}>
        {SECTIONS.map(section => (
          <Menu
            key={section.title}
            title={section.title}
            items={section.items.map(item => ({
              ...item, onPress: () => navigation.navigate(item.route, { businessId }),
            }))}
          />
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
