import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, StyleSheet, Text, View } from 'react-native';

import { DirectionFinder } from './src/components/DirectionFinder';
import { PowerButton } from './src/components/PowerButton';
import { useFindMe } from './src/hooks/useFindMe';

export default function App() {
  const {
    isVisible,
    status,
    statusMessage,
    target,
    calibrating,
    error,
    toggleVisible,
  } = useFindMe();

  const showFinder = isVisible && target != null;

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="light" />

      <View style={styles.header}>
        <Text style={styles.title}>FindMe</Text>
        <Text style={styles.subtitle}>Works across iPhone and Android</Text>
      </View>

      <View style={styles.body}>
        {showFinder ? (
          <DirectionFinder target={target} calibrating={calibrating} />
        ) : (
          <View style={styles.prompt}>
            <Text style={styles.promptTitle}>
              {isVisible ? 'Scanning the room…' : 'Ready when you are'}
            </Text>
            <Text style={styles.promptText}>{statusMessage}</Text>
          </View>
        )}
      </View>

      <View style={styles.footer}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {!showFinder && isVisible ? (
          <Text style={styles.scanning}>Both people need FindMe open and visible</Text>
        ) : null}
        <PowerButton active={isVisible} onPress={toggleVisible} />
        <Text style={styles.footerHint}>
          {isVisible ? 'Tap to go invisible' : 'Tap to let others find you'}
        </Text>
        {status === 'connected' && !showFinder ? (
          <Text style={styles.connected}>Peer found — estimating distance…</Text>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#0A0A0F',
  },
  header: {
    paddingTop: 16,
    paddingHorizontal: 24,
    alignItems: 'center',
    gap: 4,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#F9FAFB',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 14,
    color: '#6B7280',
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prompt: {
    alignItems: 'center',
    paddingHorizontal: 32,
    gap: 10,
  },
  promptTitle: {
    fontSize: 22,
    fontWeight: '600',
    color: '#E5E7EB',
    textAlign: 'center',
  },
  promptText: {
    fontSize: 16,
    color: '#9CA3AF',
    textAlign: 'center',
    lineHeight: 24,
  },
  footer: {
    alignItems: 'center',
    paddingBottom: 28,
    gap: 8,
  },
  footerHint: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 4,
  },
  scanning: {
    fontSize: 13,
    color: '#9CA3AF',
    textAlign: 'center',
    paddingHorizontal: 32,
    marginBottom: 4,
  },
  connected: {
    fontSize: 13,
    color: '#34D399',
  },
  error: {
    fontSize: 14,
    color: '#F87171',
    textAlign: 'center',
    paddingHorizontal: 24,
    marginBottom: 4,
  },
});
