import { resolveHealthService } from '../index';
import { AppleHealthService } from '../AppleHealthService';
import { GoogleHealthService } from '../GoogleHealthService';

describe('resolveHealthService', () => {
  it('returns an AppleHealthService instance for ios', () => {
    const service = resolveHealthService('ios');
    expect(service).toBeInstanceOf(AppleHealthService);
  });

  it('returns a GoogleHealthService instance for android', () => {
    const service = resolveHealthService('android');
    expect(service).toBeInstanceOf(GoogleHealthService);
  });

  it('returns null for web', () => {
    const service = resolveHealthService('web');
    expect(service).toBeNull();
  });
});
