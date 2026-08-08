import { Alert } from 'react-native';

export function confirmGoogleDriveRemoval(onRemove: () => void): void {
  Alert.alert(
    'Remove synced data from Google Drive?',
    'Your synced data on Google Drive will be permanently deleted. Your local app data will not be affected. This action cannot be undone. A future sync can create a new backup.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: onRemove },
    ]
  );
}
