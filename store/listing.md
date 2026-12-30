# Store text

Copy these into App Store Connect and the Play Console. Limits are in brackets.

## Names

- **App name** (30): `SmartBiz: Accounting & Stock`
- **App Store subtitle** (30): `Invoices, stock and profit`
- **Play short description** (80): `Invoices, payments, stock and profit for small businesses. Works offline.`
- **App Store keywords** (100): `bookkeeping,invoice,ledger,inventory,khata,expense,sales,tax,balance sheet,business,offline,receipt`
- **Category:** Business (App Store secondary: Finance)

Search both stores for the name first. The App Store refuses a name that is already taken.

## Description

SmartBiz keeps the books for shops, traders and small businesses, on your phone and without internet.

**Sell and buy**
• Invoices, bills and quotes, shared as PDF
• Sales tax and discounts
• Returns that correct your stock and profit for you

**Know where your money is**
• Cash, bank and mobile wallet accounts
• What each customer owes you, and what you owe suppliers
• Payment reminders on WhatsApp, and statements to share
• Receipts, payments and transfers

**Know what you really earn**
• Stock levels and costs worked out from your purchases
• Profit and loss, balance sheet, cash flow, trial balance and tax reports
• Full double-entry accounting underneath

**Private**
• No account needed and no adverts
• Your records stay on your phone
• Lock the app with a PIN, Face ID or fingerprint
• Encrypted backups that only your password opens

SmartBiz helps you keep records. It doesn't file taxes or send invoices to a tax authority. Ask your accountant which taxes apply to you.

## Pictures

- `play-icon-512.png` and `play-feature-1024x500.png` in this folder are ready for the Play Console.
- **Screenshots** have to come from the real app, filled with made-up data. Suggested: Dashboard, an invoice, customers, stock, profit and loss, tax report. The consoles show the sizes they accept.

## Privacy questions

These match the app once crash reports are on. If you release without them, answer that no data is collected.

**Google Play, Data safety**

| Question | Answer |
|---|---|
| Collects or shares user data? | Yes, collects |
| Types | App info and performance: Crash logs, Diagnostics |
| Shared with others? | No (Sentry handles it for you as a service provider) |
| Purpose | App functionality |
| Required or optional | Required |
| Encrypted in transit | Yes |
| Can users ask for deletion? | No (reports don't identify anyone) |
| Financial features | None. It is bookkeeping, with no loans, payments or banking |

**App Store, App Privacy**

| Question | Answer |
|---|---|
| Data collected | Diagnostics: Crash Data |
| Linked to the user? | No |
| Used for tracking? | No |

**Encryption (App Store):** `app.json` says the app uses only exempt encryption, because backups use the standard encryption built into the phone. This is a legal statement made in your name, so read Apple's question and check that you agree.
