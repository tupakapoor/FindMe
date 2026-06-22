import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Polygon, Stop } from 'react-native-svg';

import type { RangingUpdate } from '../../modules/findme-ranging/src/FindmeRanging.types';

type Props = {
  target: RangingUpdate;
  calibrating?: boolean;
};

const COMPASS_SIZE = 280;

export function DirectionFinder({ target, calibrating }: Props) {
  const confidence = target.directionConfidence ?? 0;
  const hasDirection = target.azimuthDegrees != null && confidence >= 0.15;
  const rotation = hasDirection ? target.azimuthDegrees! : 0;
  const distanceLabel = formatDistance(target.distanceMeters);
  const proximity = proximityLabel(target.distanceMeters);

  return (
    <View style={styles.container}>
      <View style={styles.compass}>
        <Svg width={COMPASS_SIZE} height={COMPASS_SIZE}>
          <Defs>
            <LinearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#1F2937" />
              <Stop offset="100%" stopColor="#111827" />
            </LinearGradient>
          </Defs>

          <Circle
            cx={COMPASS_SIZE / 2}
            cy={COMPASS_SIZE / 2}
            r={COMPASS_SIZE / 2 - 4}
            fill="url(#ring)"
            stroke="#374151"
            strokeWidth={2}
          />

          {[0, 90, 180, 270].map((angle) => {
            const rad = ((angle - 90) * Math.PI) / 180;
            const cx = COMPASS_SIZE / 2;
            const cy = COMPASS_SIZE / 2;
            const inner = COMPASS_SIZE / 2 - 28;
            const outer = COMPASS_SIZE / 2 - 12;
            return (
              <Line
                key={angle}
                x1={cx + inner * Math.cos(rad)}
                y1={cy + inner * Math.sin(rad)}
                x2={cx + outer * Math.cos(rad)}
                y2={cy + outer * Math.sin(rad)}
                stroke="#6B7280"
                strokeWidth={2}
                strokeLinecap="round"
              />
            );
          })}

          <G origin={`${COMPASS_SIZE / 2}, ${COMPASS_SIZE / 2}`} rotation={rotation}>
            <Polygon
              points={`${COMPASS_SIZE / 2},${COMPASS_SIZE / 2 - 88} ${COMPASS_SIZE / 2 - 18},${COMPASS_SIZE / 2 + 36} ${COMPASS_SIZE / 2 + 18},${COMPASS_SIZE / 2 + 36}`}
              fill={hasDirection ? '#34D399' : '#6B7280'}
              opacity={hasDirection ? 1 : 0.45}
            />
          </G>

          <Circle
            cx={COMPASS_SIZE / 2}
            cy={COMPASS_SIZE / 2}
            r={10}
            fill="#111827"
            stroke="#34D399"
            strokeWidth={3}
          />
        </Svg>
      </View>

      <Text style={styles.distance}>{distanceLabel}</Text>
      <Text style={styles.proximity}>{proximity}</Text>
      <Text style={styles.name}>{target.displayName}</Text>
      <Text style={styles.hint}>
        {calibrating
          ? 'Slowly turn in a circle to lock direction…'
          : hasDirection
            ? 'Walk toward the arrow — pulses speed up as you get closer'
            : 'Move closer — pulses speed up as the signal strengthens'}
      </Text>
    </View>
  );
}

function formatDistance(meters: number | null): string {
  if (meters == null) return 'Searching…';

  if (meters < 1) {
    return `${Math.round(meters * 100)} cm`;
  }

  if (meters < 10) {
    return `${meters.toFixed(1)} m`;
  }

  return `${Math.round(meters)} m`;
}

function proximityLabel(meters: number | null): string {
  if (meters == null) return 'Locating';
  if (meters < 1) return 'Very close';
  if (meters < 3) return 'Nearby';
  if (meters < 8) return 'In the room';
  return 'Farther away';
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingHorizontal: 24,
    gap: 6,
  },
  compass: {
    marginBottom: 8,
  },
  distance: {
    fontSize: 48,
    fontWeight: '700',
    color: '#F9FAFB',
    letterSpacing: -1,
  },
  proximity: {
    fontSize: 16,
    fontWeight: '600',
    color: '#34D399',
    textTransform: 'uppercase',
    letterSpacing: 1.2,
  },
  name: {
    fontSize: 18,
    color: '#D1D5DB',
    marginTop: 4,
  },
  hint: {
    fontSize: 14,
    color: '#9CA3AF',
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 8,
    maxWidth: 300,
  },
});
