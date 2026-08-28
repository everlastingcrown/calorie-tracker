import { ActivityIndicator, Pressable, Text, View } from 'react-native';

interface GoogleDriveRemovalButtonProps {
  driveRemoving: boolean;
  driveSyncing: boolean;
  remoteBackupExists: boolean | null | undefined;
  onRemove: () => void;
}

export function GoogleDriveRemovalButton({
  driveRemoving,
  driveSyncing,
  remoteBackupExists,
  onRemove,
}: GoogleDriveRemovalButtonProps) {
  const hasRemoteBackup = remoteBackupExists === true;
  const disabled = !hasRemoteBackup || driveSyncing || driveRemoving;

  return (
    <>
      <Pressable
        onPress={onRemove}
        disabled={disabled}
        className={
          hasRemoteBackup
            ? 'border border-red-600 rounded-xl py-3 px-5 items-center mb-3 disabled:opacity-50'
            : 'border border-gray-300 dark:border-gray-700 rounded-xl py-3 px-5 items-center mb-2 bg-gray-100 dark:bg-gray-800'
        }
        accessibilityRole="button"
        accessibilityLabel="Remove synced data from Google Drive"
        accessibilityState={{ disabled }}
      >
        <View className="flex-row items-center justify-center">
          {driveRemoving ? (
            <ActivityIndicator size="small" color="#dc2626" style={{ marginRight: 8 }} />
          ) : null}
          <Text
            className={
              hasRemoteBackup
                ? 'text-red-600 dark:text-red-400 font-semibold text-base'
                : 'text-gray-400 dark:text-gray-500 font-semibold text-base'
            }
          >
            {driveRemoving ? 'Removing...' : 'Remove synced data from Google Drive'}
          </Text>
        </View>
      </Pressable>
      {!hasRemoteBackup ? (
        <Text className="text-xs text-gray-400 mb-3">
          {remoteBackupExists === false
            ? 'No data on Drive to remove.'
            : 'Checking Google Drive for synced data…'}
        </Text>
      ) : null}
    </>
  );
}
