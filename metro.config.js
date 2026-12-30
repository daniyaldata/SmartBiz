const { getSentryExpoConfig } = require('@sentry/react-native/metro');

// Expo's usual settings, plus ids that let crash reports point to the right line
module.exports = getSentryExpoConfig(__dirname, { includeWebReplay: false });
