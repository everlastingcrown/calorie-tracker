import { formatHealthSyncDateTime, formatHealthSyncStatus } from '../healthSyncStatus';

describe('health sync status formatting', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('formats last sync with locale date and hour-minute time', () => {
    const toLocaleString = jest
      .spyOn(Date.prototype, 'toLocaleString')
      .mockReturnValue('Jun 8, 2026, 9:45 AM');

    expect(formatHealthSyncDateTime('2026-06-08T09:45:12.000Z')).toBe('Jun 8, 2026, 9:45 AM');
    expect(toLocaleString).toHaveBeenCalledWith(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  });

  it('shows connected sync statuses with date and time', () => {
    jest.spyOn(Date.prototype, 'toLocaleString').mockReturnValue('Jun 8, 2026, 9:45 AM');

    expect(formatHealthSyncStatus(true, '2026-06-08T09:45:12.000Z', null)).toBe(
      'Synced Jun 8, 2026, 9:45 AM.'
    );
  });

  it('keeps error and disconnected statuses unchanged', () => {
    expect(formatHealthSyncStatus(true, '2026-06-08T09:45:12.000Z', 'Unable to sync.')).toBe(
      'Unable to sync.'
    );
    expect(formatHealthSyncStatus(false, '2026-06-08T09:45:12.000Z', null)).toBe('Not connected.');
    expect(formatHealthSyncStatus(true, null, null)).toBe('Ready to sync.');
  });
});
