import { Alert } from 'react-native';

export function confirmGoogleDriveDisconnect(onDisconnect: () => void): void {
  Alert.alert(
    'Disconnect Drive sync?',
    'Disconnect the Google account on this device? Your Drive backup will not be deleted.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Disconnect', style: 'destructive', onPress: onDisconnect },
    ]
  );
}
