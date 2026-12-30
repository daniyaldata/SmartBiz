// Payment reminders for customers. These go to other people, so a wrong balance
// or a wrong number is worse than none.

import { getPartyBalance } from './accounting.js';
import { formatDay } from './dates.js';
import { formatExact } from './format.js';
import { getInvoiceBalance, getInvoiceRef, isOverdue } from './invoiceTypes.js';

const MOST_INVOICES = 5;

// Country code, and what a mobile number looks like after it
const HOME_COUNTRY = {
  PKR: ['92', /^3\d{9}$/],
  INR: ['91', /^[6-9]\d{9}$/],
  GBP: ['44', /^7\d{9}$/],
  AED: ['971', /^5\d{8}$/],
  SAR: ['966', /^5\d{8}$/],
  USD: ['1', /^[2-9]\d{9}$/],
};

const toLatinDigits = (text) => text
  .replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x0660)
  .replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x06F0);

// The full number WhatsApp needs, such as 923001234567 for 0300-1234567. Null
// when the country isn't certain, so a balance is never sent to a stranger.
export const toWhatsAppNumber = (phone, currency) => {
  const text   = toLatinDigits(String(phone || '')).trim().replace('(0)', '');
  const digits = text.replace(/\D/g, '').replace(/^00/, '');

  const asMobile = ([code, mobile], rest) => {
    const number = rest.replace(/^0/, '');
    return mobile.test(number) ? code + number : null;
  };
  const withCode = (country) =>
    (digits.startsWith(country[0]) ? asMobile(country, digits.slice(country[0].length)) : null);

  if (/^\s*(\+|00)/.test(text)) {
    // Also corrects +92 0300 1234567, which has a 0 too many
    const known = Object.values(HOME_COUNTRY).map(withCode).find(Boolean);
    return known || (/^[1-9]\d{7,14}$/.test(digits) ? digits : null);
  }
  const home = HOME_COUNTRY[currency];
  return home ? withCode(home) || asMobile(home, digits) : null;
};

// Null when the customer owes nothing
export const getReminderText = (biz, customerId) => {
  const customer = (biz.customers || []).find(c => c.id === customerId);
  const balance  = customer ? getPartyBalance(biz, 'customer', customerId) : 0;
  if (balance < 0.005) return null;

  const money  = (n) => `${biz.meta?.currency || 'PKR'} ${formatExact(n)}`;
  const unpaid = (biz.salesInvoices || [])
    .filter(i => i.customerId === customerId && getInvoiceBalance(i) > 0)
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  // An opening balance, for example, isn't on any invoice
  const other = Math.round((balance - unpaid.reduce((sum, i) => sum + getInvoiceBalance(i), 0)) * 100) / 100;

  const lines = unpaid.slice(0, MOST_INVOICES).map((i) => {
    const due = i.dueDate ? `, ${isOverdue(i) ? 'was due' : 'due'} ${formatDay(i.dueDate)}` : '';
    return `${getInvoiceRef('sales', i)} (${formatDay(i.date)}): ${money(getInvoiceBalance(i))}${due}`;
  });
  if (unpaid.length > MOST_INVOICES) {
    const rest = unpaid.slice(MOST_INVOICES);
    lines.push(`${rest.length} more: ${money(rest.reduce((sum, i) => sum + getInvoiceBalance(i), 0))}`);
  }
  if (other > 0) lines.push(`Other balance: ${money(other)}`);

  return [
    `Hello ${customer.displayName},`,
    `This is a friendly reminder from ${biz.meta?.name || 'us'}. Your balance is ${money(balance)}.`,
    // Left out if it wouldn't add up to the balance, after an advance for example
    unpaid.length && other >= 0 ? lines.join('\n') : null,
    'If you have already paid, please ignore this message. Thank you.',
  ].filter(Boolean).join('\n\n');
};
