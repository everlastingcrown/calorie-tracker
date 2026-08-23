import type { IHealthService } from '@/services/health';

export async function disconnectHealthConnect(
  service: Pick<IHealthService, 'disconnect'>,
  clearConnection: () => Promise<void>
): Promise<void> {
  await service.disconnect();
  await clearConnection();
}
