import { Alert } from 'react-native';

export function confirmGoogleDriveRemoval(onRemove: () => void): void {
  Alert.alert(
    'Remove synced data from Google Drive?',
    'This permanently deletes your Google Drive backup. Data on this device is not affected.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: onRemove },
    ]
  );
}
