import { Alert } from 'react-native';

export function confirmGoogleDriveDisconnect(onDisconnect: () => void): void {
  Alert.alert(
    'Disconnect Drive sync?',
    'Your data on Google Drive will not be deleted. This device will forget the connected Google account.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Disconnect', style: 'destructive', onPress: onDisconnect },
    ]
  );
}
