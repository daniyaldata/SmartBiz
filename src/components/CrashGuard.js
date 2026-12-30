import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from './FormParts';
import { reportError } from '../data/crashReports';
import { colors } from '../theme/colors';

// Shown instead of the app closing when a screen fails
export default class CrashGuard extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    reportError(error, 'A screen failed');
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Something went wrong</Text>
        <Text style={styles.text}>
          Everything you saved is still on this phone. Anything you were typing may need to be entered again.
        </Text>
        <PrimaryButton label="Start again" onPress={() => this.setState({ failed: false })} />
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 32, gap: 12, backgroundColor: '#fff' },
  title: { fontSize: 20, fontWeight: '700', color: colors.textPrimary, textAlign: 'center' },
  text: { fontSize: 15, lineHeight: 22, color: colors.textSecondary, textAlign: 'center', marginBottom: 12 },
});
