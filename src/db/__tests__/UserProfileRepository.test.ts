import type { SQLiteDatabase } from "expo-sqlite";
import { UserProfileRepository } from "../repositories/UserProfileRepository";
import type { UserProfile } from "@/types";

const mockProfile: UserProfile = {
  id: "profile-1",
  calorieTarget: 2000,
  preferredUnits: "metric",
  dietaryPreferences: ["vegetarian"],
  createdAt: "2026-05-01T00:00:00.000Z",
  updatedAt: "2026-05-01T00:00:00.000Z",
};

const mockDb = {
  execSync: jest.fn(),
  getFirstSync: jest.fn(),
  getAllSync: jest.fn(),
  runSync: jest.fn(),
} as unknown as SQLiteDatabase;

describe("UserProfileRepository", () => {
  let repo: UserProfileRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    repo = new UserProfileRepository(mockDb);
  });

  describe("save", () => {
    it("inserts a user profile into the database", () => {
      repo.save(mockProfile);
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO user_profiles"),
        [
          mockProfile.id,
          mockProfile.calorieTarget,
          mockProfile.preferredUnits,
          JSON.stringify(mockProfile.dietaryPreferences),
          mockProfile.createdAt,
          mockProfile.updatedAt,
        ],
      );
    });

    it("upserts an existing profile on conflict", () => {
      repo.save(mockProfile);
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining("ON CONFLICT(id) DO UPDATE SET"),
        expect.any(Array),
      );
    });
  });

  describe("find", () => {
    it("returns null when no profile exists", () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue(null);
      const result = repo.find();
      expect(result).toBeNull();
    });

    it("returns a UserProfile when found", () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue({
        id: mockProfile.id,
        calorie_target: mockProfile.calorieTarget,
        preferred_units: mockProfile.preferredUnits,
        dietary_preferences: JSON.stringify(mockProfile.dietaryPreferences),
        created_at: mockProfile.createdAt,
        updated_at: mockProfile.updatedAt,
      });
      const result = repo.find();
      expect(result).toEqual(mockProfile);
    });

    it("correctly parses dietary_preferences JSON array", () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue({
        id: mockProfile.id,
        calorie_target: mockProfile.calorieTarget,
        preferred_units: mockProfile.preferredUnits,
        dietary_preferences: '["vegan","gluten-free"]',
        created_at: mockProfile.createdAt,
        updated_at: mockProfile.updatedAt,
      });
      const result = repo.find();
      expect(result?.dietaryPreferences).toEqual(["vegan", "gluten-free"]);
    });
  });
});
