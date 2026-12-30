import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createStackNavigator } from '@react-navigation/stack';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';

import BusinessListScreen from '../screens/BusinessListScreen';
import DashboardScreen from '../screens/DashboardScreen';
import MoneyScreen from '../screens/MoneyScreen';
import SalesScreen from '../screens/SalesScreen';
import PurchasesScreen from '../screens/PurchasesScreen';
import MoreScreen from '../screens/MoreScreen';

import CustomersScreen from '../screens/sales/CustomersScreen';
import CustomerFormScreen from '../screens/sales/CustomerFormScreen';
import CustomerLedgerScreen from '../screens/sales/CustomerLedgerScreen';
import StatementScreen from '../screens/StatementScreen';
import SalesInvoicesScreen from '../screens/sales/SalesInvoicesScreen';
import SalesInvoiceFormScreen from '../screens/sales/SalesInvoiceFormScreen';
import SalesInvoiceViewScreen from '../screens/sales/SalesInvoiceViewScreen';
import SalesQuotesScreen from '../screens/sales/SalesQuotesScreen';
import SalesQuoteFormScreen from '../screens/sales/SalesQuoteFormScreen';
import SalesQuoteViewScreen from '../screens/sales/SalesQuoteViewScreen';

import SuppliersScreen from '../screens/purchases/SuppliersScreen';
import SupplierFormScreen from '../screens/purchases/SupplierFormScreen';
import SupplierLedgerScreen from '../screens/purchases/SupplierLedgerScreen';
import PurchaseInvoicesScreen from '../screens/purchases/PurchaseInvoicesScreen';
import PurchaseInvoiceFormScreen from '../screens/purchases/PurchaseInvoiceFormScreen';
import PurchaseInvoiceViewScreen from '../screens/purchases/PurchaseInvoiceViewScreen';
import PurchaseQuotesScreen from '../screens/purchases/PurchaseQuotesScreen';
import PurchaseQuoteFormScreen from '../screens/purchases/PurchaseQuoteFormScreen';
import PurchaseQuoteViewScreen from '../screens/purchases/PurchaseQuoteViewScreen';

import ReturnsScreen from '../screens/returns/ReturnsScreen';
import ReturnFormScreen from '../screens/returns/ReturnFormScreen';
import ReturnViewScreen from '../screens/returns/ReturnViewScreen';

import AccountsScreen from '../screens/money/AccountsScreen';
import AccountLedgerScreen from '../screens/money/AccountLedgerScreen';
import ReceiptsScreen from '../screens/money/ReceiptsScreen';
import PaymentsScreen from '../screens/money/PaymentsScreen';
import TransfersScreen from '../screens/money/TransfersScreen';
import TransactionFormScreen from '../screens/money/TransactionFormScreen';

import InventoryScreen from '../screens/more/InventoryScreen';
import InventoryLedgerScreen from '../screens/more/InventoryLedgerScreen';
import ItemFormScreen from '../screens/more/ItemFormScreen';
import SettingsScreen from '../screens/more/SettingsScreen';
import BackupRestoreScreen from '../screens/more/BackupRestoreScreen';
import PrivacyScreen from '../screens/more/PrivacyScreen';
import AccountsManagerScreen from '../screens/more/AccountsManagerScreen';
import InventoryWriteOffScreen from '../screens/more/InventoryWriteOffScreen';
import JournalEntriesScreen from '../screens/more/JournalEntriesScreen';
import StatisticsScreen from '../screens/more/StatisticsScreen';

const Tab = createBottomTabNavigator();
const Stack = createStackNavigator();

const tabs = [
  { name: 'Dashboard', component: DashboardScreen, icon: 'grid-outline', iconFocused: 'grid' },
  { name: 'Money', component: MoneyScreen, icon: 'wallet-outline', iconFocused: 'wallet' },
  { name: 'Sales', component: SalesScreen, icon: 'trending-up-outline', iconFocused: 'trending-up' },
  { name: 'Purchases', component: PurchasesScreen, icon: 'cart-outline', iconFocused: 'cart' },
  { name: 'More', component: MoreScreen, icon: 'menu-outline', iconFocused: 'menu' },
];

function TabNavigator({ route }) {
  const businessParams = route?.params;
  return (
    <Tab.Navigator
      screenOptions={({ route: r }) => {
        const tab = tabs.find(t => t.name === r.name);
        return {
          headerShown: false,
          tabBarActiveTintColor: colors.tabActive,
          tabBarInactiveTintColor: colors.tabInactive,
          tabBarStyle: {
            backgroundColor: '#fff',
            borderTopWidth: 1,
            borderTopColor: colors.border,
            height: 62,
            paddingBottom: 8,
            paddingTop: 6,
          },
          tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
          tabBarIcon: ({ focused, color }) => (
            <Ionicons
              name={focused ? tab.iconFocused : tab.icon}
              size={23}
              color={color}
            />
          ),
        };
      }}
    >
      {tabs.map(tab => (
        <Tab.Screen
          key={tab.name}
          name={tab.name}
          component={tab.component}
          initialParams={businessParams}
        />
      ))}
    </Tab.Navigator>
  );
}

export default function AppNavigator({ route }) {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Tabs" component={TabNavigator} initialParams={route?.params} />

      <Stack.Screen name="Customers" component={CustomersScreen} />
      <Stack.Screen name="CustomerForm" component={CustomerFormScreen} />
      <Stack.Screen name="CustomerLedger" component={CustomerLedgerScreen} />
      <Stack.Screen name="SalesInvoices" component={SalesInvoicesScreen} />
      <Stack.Screen name="SalesInvoiceForm" component={SalesInvoiceFormScreen} />
      <Stack.Screen name="SalesInvoiceView" component={SalesInvoiceViewScreen} />
      <Stack.Screen name="SalesQuotes" component={SalesQuotesScreen} />
      <Stack.Screen name="SalesQuoteForm" component={SalesQuoteFormScreen} />
      <Stack.Screen name="SalesQuoteView" component={SalesQuoteViewScreen} />

      <Stack.Screen name="Suppliers" component={SuppliersScreen} />
      <Stack.Screen name="SupplierForm" component={SupplierFormScreen} />
      <Stack.Screen name="SupplierLedger" component={SupplierLedgerScreen} />
      <Stack.Screen name="PurchaseInvoices" component={PurchaseInvoicesScreen} />
      <Stack.Screen name="PurchaseInvoiceForm" component={PurchaseInvoiceFormScreen} />
      <Stack.Screen name="PurchaseInvoiceView" component={PurchaseInvoiceViewScreen} />
      <Stack.Screen name="PurchaseQuotes" component={PurchaseQuotesScreen} />
      <Stack.Screen name="PurchaseQuoteForm" component={PurchaseQuoteFormScreen} />
      <Stack.Screen name="PurchaseQuoteView" component={PurchaseQuoteViewScreen} />

      <Stack.Screen name="SalesReturns" component={ReturnsScreen} initialParams={{ type: 'sales' }} />
      <Stack.Screen name="PurchaseReturns" component={ReturnsScreen} initialParams={{ type: 'purchase' }} />
      <Stack.Screen name="ReturnForm" component={ReturnFormScreen} />
      <Stack.Screen name="ReturnView" component={ReturnViewScreen} />

      <Stack.Screen name="Statement" component={StatementScreen} />

      <Stack.Screen name="Accounts" component={AccountsScreen} />
      <Stack.Screen name="AccountLedger" component={AccountLedgerScreen} />
      <Stack.Screen name="Receipts" component={ReceiptsScreen} />
      <Stack.Screen name="Payments" component={PaymentsScreen} />
      <Stack.Screen name="Transfers" component={TransfersScreen} />
      <Stack.Screen name="TransactionForm" component={TransactionFormScreen} />

      <Stack.Screen name="Inventory" component={InventoryScreen} />
      <Stack.Screen name="InventoryLedger" component={InventoryLedgerScreen} />
      <Stack.Screen name="ItemForm" component={ItemFormScreen} />
      <Stack.Screen name="Settings" component={SettingsScreen} />
      <Stack.Screen name="BackupRestore" component={BackupRestoreScreen} />
      <Stack.Screen name="Privacy" component={PrivacyScreen} />
      <Stack.Screen name="AccountsManager" component={AccountsManagerScreen} />
      <Stack.Screen name="InventoryWriteOff" component={InventoryWriteOffScreen} />
      <Stack.Screen name="JournalEntries" component={JournalEntriesScreen} />
      <Stack.Screen name="Statistics" component={StatisticsScreen} />
      <Stack.Screen name="BusinessList" component={BusinessListScreen} />
    </Stack.Navigator>
  );
}