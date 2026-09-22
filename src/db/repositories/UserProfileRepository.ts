import type { SQLiteDatabase } from 'expo-sqlite';
import { withDatabaseErrorHandling } from '@/db/errors';
import type { UserProfile } from '@/types';

interface UserProfileRow {
  id: string;
  preferred_units: string;
  dietary_preferences: string;
  body_weight_kg?: number | null;
  created_at: string;
  updated_at: string;
}

function rowToProfile(row: UserProfileRow): UserProfile {
  return {
    id: row.id,
    preferredUnits: row.preferred_units as UserProfile['preferredUnits'],
    dietaryPreferences: JSON.parse(row.dietary_preferences),
    bodyWeightKg: row.body_weight_kg ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class UserProfileRepository {
  constructor(private db: SQLiteDatabase) {}

  save(profile: UserProfile): void {
    withDatabaseErrorHandling('save profile', () => {
      this.db.runSync(
        `INSERT INTO user_profiles
        (id, preferred_units, dietary_preferences, body_weight_kg, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
        preferred_units = excluded.preferred_units,
        dietary_preferences = excluded.dietary_preferences,
        body_weight_kg = excluded.body_weight_kg,
        updated_at = excluded.updated_at`,
        [
          profile.id,
          profile.preferredUnits,
          JSON.stringify(profile.dietaryPreferences),
          profile.bodyWeightKg ?? null,
          profile.createdAt,
          profile.updatedAt,
        ]
      );
    });
  }

  find(): UserProfile | null {
    return withDatabaseErrorHandling('load profile', () => {
      const row = this.db.getFirstSync<UserProfileRow>('SELECT * FROM user_profiles LIMIT 1');
      return row ? rowToProfile(row) : null;
    });
  }
}
