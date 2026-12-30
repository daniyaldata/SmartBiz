import * as Sentry from '@sentry/react-native';
import { SENTRY_DSN } from '../config';
import { scrubReport } from './crashScrubber';

const enabled = !!SENTRY_DSN && !__DEV__;

export const startCrashReports = () => {
  if (!enabled) return;
  Sentry.init({
    dsn: SENTRY_DSN,
    beforeSend: scrubReport,
    // No trail of what the user did, no usage tracking and no pictures
    sendDefaultPii: false,
    maxBreadcrumbs: 0,
    enableAutoBreadcrumbTracking: false,
    enableNetworkBreadcrumbs: false,
    enableAutoSessionTracking: false,
    enableCaptureFailedRequests: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
  });
};

// For problems the app recovers from but that should still be known about.
// `where` is a fixed description, never something from the user's records.
export const reportError = (error, where) => {
  console.log(`${where}:`, error);
  if (enabled) Sentry.captureException(error, { tags: { where } });
};
