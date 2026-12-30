import { Alert } from 'react-native';
import { reportError } from '../data/crashReports';

// Wraps something that saves, so that a failure is never silent. A save that
// fails changes nothing.
export const orAlert = (action) => async (...args) => {
  try {
    await action(...args);
  } catch (e) {
    reportError(e, 'Could not save');
    Alert.alert('Not saved', 'Nothing was changed. Check that your phone has free space, then try again.');
  }
};
