import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';

import FindmeRanging from '../../modules/findme-ranging/src/FindmeRangingModule';
import type {
  RangingCapabilities,
  RangingUpdate,
} from '../../modules/findme-ranging/src/FindmeRanging.types';
import { useBleDirection } from './useBleDirection';
import { useProximityHaptics } from './useProximityHaptics';

export type FindMeStatus = 'idle' | 'searching' | 'connected';

export function useFindMe() {
  const [isVisible, setIsVisible] = useState(false);
  const [status, setStatus] = useState<FindMeStatus>('idle');
  const [statusMessage, setStatusMessage] = useState('Tap the button to be found');
  const [capabilities, setCapabilities] = useState<RangingCapabilities | null>(null);
  const [rawTarget, setRawTarget] = useState<RangingUpdate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const peersRef = useRef<Map<string, RangingUpdate>>(new Map());

  useEffect(() => {
    FindmeRanging.getCapabilities()
      .then(setCapabilities)
      .catch(() =>
        setCapabilities({
          supportsCrossPlatform: true,
          supportsDirection: true,
          platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web',
        }),
      );
  }, []);

  useEffect(() => {
    const statusSub = FindmeRanging.addListener('onStatusChange', (event) => {
      setStatus(event.status);
      setStatusMessage(event.message);
    });

    const foundSub = FindmeRanging.addListener('onPeerFound', () => {
      setError(null);
    });

    const lostSub = FindmeRanging.addListener('onPeerLost', ({ peerId }) => {
      peersRef.current.delete(peerId);
      const closest = pickClosest(peersRef.current);
      setRawTarget(closest);
    });

    const rangingSub = FindmeRanging.addListener('onRangingUpdate', (update) => {
      peersRef.current.set(update.peerId, update);
      setRawTarget(pickClosest(peersRef.current));
    });

    const errorSub = FindmeRanging.addListener('onError', (event) => {
      setError(event.message);
    });

    return () => {
      statusSub.remove();
      foundSub.remove();
      lostSub.remove();
      rangingSub.remove();
      errorSub.remove();
    };
  }, []);

  const { azimuthDegrees, directionConfidence, calibrating } = useBleDirection(
    isVisible && rawTarget != null,
    rawTarget?.peerId ?? null,
    rawTarget?.signalStrength ?? null,
  );

  const target = useMemo<RangingUpdate | null>(() => {
    if (!rawTarget) return null;
    return {
      ...rawTarget,
      azimuthDegrees,
      directionConfidence,
    };
  }, [rawTarget, azimuthDegrees, directionConfidence]);

  useProximityHaptics(isVisible && target != null, target);

  const requestPermissions = useCallback(async () => {
    if (Platform.OS === 'android') {
      const permissions = [
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_ADVERTISE,
      ];

      if (Platform.Version < 31) {
        permissions.push(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
      }

      const results = await PermissionsAndroid.requestMultiple(permissions);
      if (
        !Object.values(results).every(
          (result) => result === PermissionsAndroid.RESULTS.GRANTED,
        )
      ) {
        return false;
      }
    }

    return true;
  }, []);

  const toggleVisible = useCallback(async () => {
    setError(null);

    if (isVisible) {
      await FindmeRanging.stopVisible();
      peersRef.current.clear();
      setRawTarget(null);
      setIsVisible(false);
      setStatus('idle');
      setStatusMessage('Tap the button to be found');
      return;
    }

    const granted = await requestPermissions();
    if (!granted) {
      setError('Bluetooth permissions are required to find nearby users.');
      return;
    }

    try {
      await FindmeRanging.startVisible();
      setIsVisible(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start finding.');
    }
  }, [isVisible, requestPermissions]);

  return {
    isVisible,
    status,
    statusMessage,
    capabilities,
    target,
    calibrating,
    error,
    toggleVisible,
  };
}

function pickClosest(peers: Map<string, RangingUpdate>): RangingUpdate | null {
  let best: RangingUpdate | null = null;

  for (const update of peers.values()) {
    if (update.distanceMeters == null) {
      if (!best) best = update;
      continue;
    }
    if (!best || best.distanceMeters == null || update.distanceMeters < best.distanceMeters) {
      best = update;
    }
  }

  return best;
}
