import { Magnetometer } from 'expo-sensors';
import { useEffect, useRef, useState } from 'react';

const BIN_COUNT = 36;
const BIN_SIZE_DEG = 360 / BIN_COUNT;
const MIN_CONFIDENCE = 0.15;

/** Estimate peer direction by correlating compass heading with BLE signal strength while the user rotates. */
export function useBleDirection(
  enabled: boolean,
  peerId: string | null,
  signalStrength: number | null,
) {
  const [currentHeading, setCurrentHeading] = useState<number | null>(null);
  const binsRef = useRef<Float64Array>(new Float64Array(BIN_COUNT));
  const sampleCountRef = useRef(0);
  const lastPeerRef = useRef<string | null>(null);

  useEffect(() => {
    if (peerId !== lastPeerRef.current) {
      binsRef.current = new Float64Array(BIN_COUNT);
      sampleCountRef.current = 0;
      lastPeerRef.current = peerId;
    }
  }, [peerId]);

  useEffect(() => {
    if (!enabled) {
      binsRef.current = new Float64Array(BIN_COUNT);
      sampleCountRef.current = 0;
      setCurrentHeading(null);
      return;
    }

    Magnetometer.setUpdateInterval(100);
    const subscription = Magnetometer.addListener(({ x, y }) => {
      const angle = (Math.atan2(-y, x) * 180) / Math.PI;
      setCurrentHeading((angle + 360) % 360);
    });

    return () => subscription.remove();
  }, [enabled]);

  useEffect(() => {
    if (!enabled || currentHeading == null || signalStrength == null) return;

    const weight = signalStrength * 100;
    if (weight < 5) return;

    const bin =
      Math.floor((((currentHeading % 360) + 360) % 360) / BIN_SIZE_DEG) % BIN_COUNT;
    binsRef.current[bin] = binsRef.current[bin] * 0.92 + weight * 0.08;
    sampleCountRef.current += 1;
  }, [enabled, currentHeading, signalStrength]);

  const estimate = estimateFromBins(binsRef.current, sampleCountRef.current);

  const azimuthDegrees =
    estimate != null && currentHeading != null
      ? normalizeAngle(estimate.peerWorldHeading - currentHeading)
      : null;

  return {
    azimuthDegrees,
    directionConfidence: estimate?.confidence ?? 0,
    calibrating: enabled && (estimate?.confidence ?? 0) < MIN_CONFIDENCE,
  };
}

function estimateFromBins(
  bins: Float64Array,
  sampleCount: number,
): { peerWorldHeading: number; confidence: number } | null {
  if (sampleCount < 20) return null;

  let maxValue = 0;
  let maxBin = 0;
  let total = 0;

  for (let i = 0; i < BIN_COUNT; i++) {
    total += bins[i];
    if (bins[i] > maxValue) {
      maxValue = bins[i];
      maxBin = i;
    }
  }

  if (total <= 0 || maxValue <= 0) return null;

  const confidence = Math.min(1, maxValue / (total / BIN_COUNT + 1));
  if (confidence < MIN_CONFIDENCE) return null;

  const peerWorldHeading = maxBin * BIN_SIZE_DEG + BIN_SIZE_DEG / 2;
  return { peerWorldHeading, confidence };
}

function normalizeAngle(degrees: number): number {
  let value = degrees % 360;
  if (value > 180) value -= 360;
  if (value <= -180) value += 360;
  return value;
}
