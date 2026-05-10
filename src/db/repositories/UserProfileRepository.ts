import type { SQLiteDatabase } from "expo-sqlite";
import type { UserProfile } from "@/types";

interface UserProfileRow {
  id: string;
  calorie_target: number;
  preferred_units: string;
  dietary_preferences: string;
  created_at: string;
  updated_at: string;
}

function rowToProfile(row: UserProfileRow): UserProfile {
  return {
    id: row.id,
    calorieTarget: row.calorie_target,
    preferredUnits: row.preferred_units as UserProfile["preferredUnits"],
    dietaryPreferences: JSON.parse(row.dietary_preferences),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class UserProfileRepository {
  constructor(private db: SQLiteDatabase) {}

  save(profile: UserProfile): void {
    this.db.runSync(
      `INSERT INTO user_profiles
        (id, calorie_target, preferred_units, dietary_preferences, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
        calorie_target = excluded.calorie_target,
        preferred_units = excluded.preferred_units,
        dietary_preferences = excluded.dietary_preferences,
        updated_at = excluded.updated_at`,
      [
        profile.id,
        profile.calorieTarget,
        profile.preferredUnits,
        JSON.stringify(profile.dietaryPreferences),
        profile.createdAt,
        profile.updatedAt,
      ],
    );
  }

  find(): UserProfile | null {
    const row = this.db.getFirstSync<UserProfileRow>(
      "SELECT * FROM user_profiles LIMIT 1",
    );
    return row ? rowToProfile(row) : null;
  }
}
