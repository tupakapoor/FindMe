export type RangingCapabilities = {
  supportsCrossPlatform: boolean;
  supportsDirection: boolean;
  platform: 'ios' | 'android' | 'web';
};

export type PeerInfo = {
  id: string;
  displayName: string;
};

export type RangingUpdate = {
  peerId: string;
  displayName: string;
  /** Distance in meters, null if unknown */
  distanceMeters: number | null;
  /** Relative bearing in degrees (0 = ahead, clockwise). Computed via BLE + compass. */
  azimuthDegrees: number | null;
  /** Signal quality 0–1 */
  signalStrength: number | null;
  /** Direction confidence 0–1 when azimuth is estimated */
  directionConfidence?: number | null;
  source: 'ble';
};

export type FindmeRangingModuleEvents = {
  onStatusChange: (event: { status: 'idle' | 'searching' | 'connected'; message: string }) => void;
  onPeerFound: (event: PeerInfo) => void;
  onPeerLost: (event: { peerId: string }) => void;
  onRangingUpdate: (event: RangingUpdate) => void;
  onError: (event: { message: string }) => void;
};
