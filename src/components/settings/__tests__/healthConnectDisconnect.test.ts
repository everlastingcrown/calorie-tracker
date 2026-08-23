import { disconnectHealthConnect } from '../healthConnectDisconnect';

describe('disconnectHealthConnect', () => {
  it('revokes permissions before clearing the local connection', async () => {
    const calls: string[] = [];
    const service = {
      disconnect: jest.fn(async () => {
        calls.push('revoke');
      }),
    };
    const clearConnection = jest.fn(async () => {
      calls.push('clear');
    });

    await disconnectHealthConnect(service, clearConnection);

    expect(service.disconnect).toHaveBeenCalledTimes(1);
    expect(clearConnection).toHaveBeenCalledTimes(1);
    expect(calls).toEqual(['revoke', 'clear']);
  });

  it('keeps the local connection when permission revocation fails', async () => {
    const service = {
      disconnect: jest.fn().mockRejectedValue(new Error('revocation failed')),
    };
    const clearConnection = jest.fn();

    await expect(disconnectHealthConnect(service, clearConnection)).rejects.toThrow(
      'revocation failed'
    );

    expect(clearConnection).not.toHaveBeenCalled();
  });
});
