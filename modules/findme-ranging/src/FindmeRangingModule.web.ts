import { NativeModule, registerWebModule } from 'expo';

import type {
  FindmeRangingModuleEvents,
  RangingCapabilities,
} from './FindmeRanging.types';

class FindmeRangingModule extends NativeModule<FindmeRangingModuleEvents> {
  async getCapabilities(): Promise<RangingCapabilities> {
    return {
      supportsCrossPlatform: false,
      supportsDirection: false,
      platform: 'web',
    };
  }

  async startVisible(_displayName?: string): Promise<void> {
    throw new Error('FindMe ranging is only available on iOS and Android devices.');
  }

  async stopVisible(): Promise<void> {}

  isVisible(): boolean {
    return false;
  }
}

export default registerWebModule(FindmeRangingModule, 'FindmeRanging');
