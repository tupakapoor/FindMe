import { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';

type Props = {
  active: boolean;
  onPress: () => void;
};

export function PowerButton({ active, onPress }: Props) {
  const pulse = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!active) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }

    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1400,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    );

    animation.start();
    return () => animation.stop();
  }, [active, pulse]);

  const ringScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.55],
  });

  const ringOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.45, 0],
  });

  const handlePressIn = () => {
    Animated.spring(scale, {
      toValue: 0.94,
      useNativeDriver: true,
      speed: 30,
      bounciness: 0,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 20,
      bounciness: 6,
    }).start();
  };

  const handlePress = () => {
    void Haptics.impactAsync(
      active ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Heavy,
    );
    onPress();
  };

  return (
    <View style={styles.wrapper}>
      {active && (
        <Animated.View
          style={[
            styles.pulseRing,
            {
              opacity: ringOpacity,
              transform: [{ scale: ringScale }],
            },
          ]}
        />
      )}

      <Animated.View style={{ transform: [{ scale }] }}>
        <Pressable
          onPress={handlePress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          accessibilityRole="button"
          accessibilityLabel={active ? 'Stop being visible' : 'Become visible to nearby users'}
          style={({ pressed }) => [styles.pressable, pressed && styles.pressed]}
        >
          <LinearGradient
            colors={
              active
                ? ['#34D399', '#059669', '#047857']
                : ['#374151', '#1F2937', '#111827']
            }
            start={{ x: 0.2, y: 0 }}
            end={{ x: 0.8, y: 1 }}
            style={[styles.button, active && styles.buttonActive]}
          >
            <View style={[styles.innerRing, active && styles.innerRingActive]} />
            <Text style={styles.icon}>{active ? '◉' : '○'}</Text>
          </LinearGradient>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const BUTTON_SIZE = 220;

const styles = StyleSheet.create({
  wrapper: {
    width: BUTTON_SIZE + 80,
    height: BUTTON_SIZE + 80,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    borderWidth: 2,
    borderColor: '#34D399',
  },
  pressable: {
    borderRadius: BUTTON_SIZE / 2,
    shadowColor: '#34D399',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 8,
  },
  pressed: {
    opacity: 0.95,
  },
  button: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#4B5563',
  },
  buttonActive: {
    borderColor: '#6EE7B7',
    shadowColor: '#34D399',
    shadowOpacity: 0.55,
    shadowRadius: 28,
  },
  innerRing: {
    position: 'absolute',
    width: BUTTON_SIZE - 36,
    height: BUTTON_SIZE - 36,
    borderRadius: (BUTTON_SIZE - 36) / 2,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  innerRingActive: {
    borderColor: 'rgba(255,255,255,0.25)',
  },
  icon: {
    fontSize: 52,
    color: '#F9FAFB',
    fontWeight: '300',
  },
});
