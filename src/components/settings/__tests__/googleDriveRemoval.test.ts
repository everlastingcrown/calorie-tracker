import { Alert } from 'react-native';
import { confirmGoogleDriveRemoval } from '../googleDriveRemoval';

jest.spyOn(Alert, 'alert');

describe('confirmGoogleDriveRemoval', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('does nothing until the destructive confirmation is selected', () => {
    const onRemove = jest.fn();

    confirmGoogleDriveRemoval(onRemove);

    expect(Alert.alert).toHaveBeenCalledWith(
      'Remove synced data from Google Drive?',
      expect.stringMatching(
        /permanently deleted.*local app data will not be affected.*cannot be undone/i
      ),
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: onRemove },
      ]
    );
    expect(onRemove).not.toHaveBeenCalled();
  });

  it('runs removal only after the user confirms', () => {
    const onRemove = jest.fn();

    confirmGoogleDriveRemoval(onRemove);
    const buttons = (Alert.alert as jest.Mock).mock.calls[0][2];
    buttons[1].onPress();

    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});
