import { NativeModule, requireNativeModule } from 'expo';

import type {
  FindmeRangingModuleEvents,
  RangingCapabilities,
} from './FindmeRanging.types';

declare class FindmeRangingModule extends NativeModule<FindmeRangingModuleEvents> {
  getCapabilities(): Promise<RangingCapabilities>;
  startVisible(displayName?: string): Promise<void>;
  stopVisible(): Promise<void>;
  isVisible(): boolean;
}

export default requireNativeModule<FindmeRangingModule>('FindmeRanging');
