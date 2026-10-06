import * as SQLite from 'expo-sqlite';

let stagingDatabase: SQLite.SQLiteDatabase | null = null;

/** A separate file: streaming an install must never lock or transact on user data. */
export function getBrandedInstallDatabase(): SQLite.SQLiteDatabase {
  // Retain this connection for the process lifetime. Expo SDK 55's Android temporary-connection
  // close path previously crashed after imports; do not close/reopen it per installation.
  stagingDatabase ??= SQLite.openDatabaseSync('calorie_tracker_branded_install.db');
  return stagingDatabase;
}
