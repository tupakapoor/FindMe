import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import type { RangingUpdate } from '../../modules/findme-ranging/src/FindmeRanging.types';

type PulseConfig = {
  intervalMs: number;
  style: Haptics.ImpactFeedbackStyle;
};

/** Pulses haptic feedback on an interval that speeds up as the peer gets closer. */
export function useProximityHaptics(enabled: boolean, target: RangingUpdate | null) {
  const targetRef = useRef(target);
  targetRef.current = target;

  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;

    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const pulse = async () => {
      if (cancelled) return;

      const config = getPulseConfig(
        targetRef.current?.distanceMeters ?? null,
        targetRef.current?.signalStrength ?? null,
      );

      if (!config) {
        timeoutId = setTimeout(pulse, 1200);
        return;
      }

      try {
        await Haptics.impactAsync(config.style);
      } catch {
        // Haptics unavailable on this device
      }

      if (!cancelled) {
        timeoutId = setTimeout(pulse, config.intervalMs);
      }
    };

    void pulse();

    return () => {
      cancelled = true;
      if (timeoutId != null) clearTimeout(timeoutId);
    };
  }, [enabled, target?.peerId]);
}

function getPulseConfig(
  distanceMeters: number | null,
  signalStrength: number | null,
): PulseConfig | null {
  const proximity = computeProximity(distanceMeters, signalStrength);
  if (proximity == null) return null;

  // Far ~1.4s between pulses → very close ~120ms
  const intervalMs = Math.round(1400 - proximity * 1280);

  const style =
    proximity >= 0.85
      ? Haptics.ImpactFeedbackStyle.Heavy
      : proximity >= 0.55
        ? Haptics.ImpactFeedbackStyle.Medium
        : Haptics.ImpactFeedbackStyle.Light;

  return { intervalMs, style };
}

function computeProximity(
  distanceMeters: number | null,
  signalStrength: number | null,
): number | null {
  if (distanceMeters != null) {
    // 0.5 m ≈ on top of them, 15 m ≈ edge of useful range
    return 1 - clamp((distanceMeters - 0.5) / 14.5, 0, 1);
  }

  if (signalStrength != null) {
    return clamp(signalStrength, 0, 1);
  }

  return null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
