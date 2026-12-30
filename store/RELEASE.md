# Releasing SmartBiz

Run commands in the project folder, one at a time. Expo's servers do the building, so a Mac isn't needed.

## 1. Connect the project (once)

```
npx eas-cli@latest init
```

This creates the project in your Expo account and adds its ID to `app.json`. Commit that change.

## 2. Make an Android test version

```
npx eas-cli@latest build --platform android --profile preview
```

Say yes when it offers to create a keystore. Expo keeps it for you, and every later update needs the same one. When it finishes you get a link: open it on an Android phone and install the app.

The installed app starts empty, because Expo Go keeps its own data. Make a backup in Expo Go and restore it in the new app.

**Check on Android:** the lock after a minute away, fingerprint, making and restoring a backup, sharing a PDF, date pickers, typing with the keyboard open, the back button, and dark mode.

## 3. Turn on crash reports

1. Create a free account and a React Native project at sentry.io.
2. In the project's security and privacy settings, turn on **Prevent Storing of IP Addresses**.
3. Copy the DSN from **Client Keys** into `src/config.js`.

Nothing is sent while the DSN is empty, or while developing with Expo Go. What a report may contain is decided in `src/data/crashScrubber.js`. That covers errors in the app's own code. When the phone's system itself stops the app, Sentry makes the report without that filter; it holds technical details and no trail of what was tapped.

**Readable reports (recommended):** without this, reports show shortened code. Create an auth token in Sentry, then:

1. `npx eas-cli@latest env:create` and add `SENTRY_AUTH_TOKEN` as a secret. Never put the token in a file here.
2. In `app.json`, replace `"@sentry/react-native"` with `["@sentry/react-native", { "organization": "your-org", "project": "your-project" }]`.
3. Remove the `SENTRY_DISABLE_AUTO_UPLOAD` lines from `eas.json`.

## 4. Publish the privacy policy

Both stores need a public link to it. Put `privacy-policy.html` on any web page you control. A link to this repository stops working if you make it private.

To change the policy, edit `src/data/privacyPolicy.js`, then run `npm run privacy-page`.

## 5. Google Play

1. Create a developer account at play.google.com/console and an app called SmartBiz.
2. `npx eas-cli@latest build --platform android --profile production`
3. Upload the file yourself the first time, to **Internal testing**.
4. Fill in the listing and privacy answers from `listing.md`.

New personal accounts must run a **closed test with at least 12 people for 14 days in a row** before publishing to everyone. Start finding testers early: real shops are ideal.

## 6. App Store

1. Join the Apple Developer Program.
2. `npx eas-cli@latest build --platform ios --profile production`
3. `npx eas-cli@latest submit --platform ios`
4. Test it with TestFlight, then fill in the listing and send it for review.

## Every update

1. Run `npm test`.
2. Raise `version` in `app.json`, such as `1.0.0` to `1.0.1`. Build numbers go up by themselves.
3. Build and submit again.

`com.daniyaldata.smartbiz` is the app's permanent ID. **It can't be changed after the first upload.**
