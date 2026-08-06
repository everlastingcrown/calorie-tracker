import { Alert } from 'react-native';
import { confirmGoogleDriveDisconnect } from '../googleDriveDisconnect';

jest.spyOn(Alert, 'alert');

describe('confirmGoogleDriveDisconnect', () => {
  it('requires confirmation and explains that Drive data is retained', () => {
    const onDisconnect = jest.fn();

    confirmGoogleDriveDisconnect(onDisconnect);

    expect(Alert.alert).toHaveBeenCalledWith(
      'Disconnect Drive sync?',
      expect.stringContaining('will not be deleted'),
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Disconnect', style: 'destructive', onPress: onDisconnect },
      ]
    );
    expect(onDisconnect).not.toHaveBeenCalled();
  });
});
