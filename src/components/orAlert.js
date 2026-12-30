import { Alert } from 'react-native';

// Wraps something that saves, so that a failure is never silent. A save that
// fails changes nothing.
export const orAlert = (action) => async (...args) => {
  try {
    await action(...args);
  } catch (e) {
    console.log('Could not save:', e);
    Alert.alert('Not saved', 'Nothing was changed. Check that your phone has free space, then try again.');
  }
};
