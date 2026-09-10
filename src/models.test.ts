import {
  BurnEntrySchema,
  DailyLogSchema,
  FoodEntrySchema,
  FoodItemSchema,
  UserProfileSchema,
} from './models';

const validFoodItem = {
  id: '123e4567-e89b-12d3-a456-426614174000',
  version: 1,
  name: 'Chicken Breast',
  caloriesPer100g: 165,
  servingSize: 100,
  servingUnit: 'g',
  macros: { proteinG: 31, carbsG: 0, fatG: 3.6 },
};

describe('FoodItemSchema', () => {
  it('parses a valid food item', () => {
    const result = FoodItemSchema.safeParse(validFoodItem);
    expect(result.success).toBe(true);
  });

  it('parses a food item with optional micros', () => {
    const result = FoodItemSchema.safeParse({
      ...validFoodItem,
      micros: { sodiumMg: 74, potassiumMg: 256 },
    });
    expect(result.success).toBe(true);
  });

  it('accepts only known food quality values or an explicit missing value', () => {
    expect(FoodItemSchema.safeParse({ ...validFoodItem, quality: 'high' }).success).toBe(true);
    expect(FoodItemSchema.safeParse({ ...validFoodItem, quality: null }).success).toBe(true);
    expect(FoodItemSchema.safeParse({ ...validFoodItem, quality: 'excellent' }).success).toBe(
      false
    );
  });

  it('rejects a non-UUID id', () => {
    const result = FoodItemSchema.safeParse({
      ...validFoodItem,
      id: 'not-a-uuid',
    });
    expect(result.success).toBe(false);
  });

  it('rejects version 0', () => {
    const result = FoodItemSchema.safeParse({ ...validFoodItem, version: 0 });
    expect(result.success).toBe(false);
  });

  it('rejects a non-integer version', () => {
    const result = FoodItemSchema.safeParse({ ...validFoodItem, version: 1.5 });
    expect(result.success).toBe(false);
  });

  it('rejects an empty name', () => {
    const result = FoodItemSchema.safeParse({ ...validFoodItem, name: '' });
    expect(result.success).toBe(false);
  });

  it('rejects negative caloriesPer100g', () => {
    const result = FoodItemSchema.safeParse({
      ...validFoodItem,
      caloriesPer100g: -1,
    });
    expect(result.success).toBe(false);
  });

  it('allows 0 caloriesPer100g', () => {
    const result = FoodItemSchema.safeParse({
      ...validFoodItem,
      caloriesPer100g: 0,
    });
    expect(result.success).toBe(true);
  });

  it('rejects non-positive servingSize', () => {
    const result = FoodItemSchema.safeParse({
      ...validFoodItem,
      servingSize: 0,
    });
    expect(result.success).toBe(false);
  });

  it('rejects an empty servingUnit', () => {
    const result = FoodItemSchema.safeParse({
      ...validFoodItem,
      servingUnit: '',
    });
    expect(result.success).toBe(false);
  });

  it('rejects negative macro values', () => {
    const result = FoodItemSchema.safeParse({
      ...validFoodItem,
      macros: { proteinG: -1, carbsG: 0, fatG: 0 },
    });
    expect(result.success).toBe(false);
  });

  it('rejects negative micro values', () => {
    const result = FoodItemSchema.safeParse({
      ...validFoodItem,
      micros: { sodiumMg: -10 },
    });
    expect(result.success).toBe(false);
  });
});

const validFoodEntry = {
  id: '223e4567-e89b-12d3-a456-426614174001',
  foodItemId: '123e4567-e89b-12d3-a456-426614174000',
  foodItemVersion: 1,
  quantity: 1.5,
  mealType: 'lunch' as const,
  timestamp: '2026-04-08T12:30:00',
};

describe('FoodEntrySchema', () => {
  it('parses a valid food entry', () => {
    const result = FoodEntrySchema.safeParse(validFoodEntry);
    expect(result.success).toBe(true);
  });

  it('rejects a non-UUID id', () => {
    const result = FoodEntrySchema.safeParse({
      ...validFoodEntry,
      id: 'not-a-uuid',
    });
    expect(result.success).toBe(false);
  });

  it('rejects a non-UUID foodItemId', () => {
    const result = FoodEntrySchema.safeParse({
      ...validFoodEntry,
      foodItemId: 'bad',
    });
    expect(result.success).toBe(false);
  });

  it('rejects foodItemVersion 0', () => {
    const result = FoodEntrySchema.safeParse({
      ...validFoodEntry,
      foodItemVersion: 0,
    });
    expect(result.success).toBe(false);
  });

  it('rejects non-positive quantity', () => {
    const result = FoodEntrySchema.safeParse({
      ...validFoodEntry,
      quantity: 0,
    });
    expect(result.success).toBe(false);
  });

  it('rejects an invalid mealType', () => {
    const result = FoodEntrySchema.safeParse({
      ...validFoodEntry,
      mealType: 'brunch',
    });
    expect(result.success).toBe(false);
  });

  it('accepts all valid mealType values', () => {
    for (const mealType of ['breakfast', 'lunch', 'dinner', 'snack']) {
      const result = FoodEntrySchema.safeParse({ ...validFoodEntry, mealType });
      expect(result.success).toBe(true);
    }
  });

  it('rejects a timestamp without date and time', () => {
    const result = FoodEntrySchema.safeParse({
      ...validFoodEntry,
      timestamp: '2026-04-08',
    });
    expect(result.success).toBe(false);
  });

  it('rejects a malformed timestamp', () => {
    const result = FoodEntrySchema.safeParse({
      ...validFoodEntry,
      timestamp: 'not-a-date',
    });
    expect(result.success).toBe(false);
  });

  it('rejects a timestamp with trailing garbage', () => {
    const result = FoodEntrySchema.safeParse({
      ...validFoodEntry,
      timestamp: '2026-04-08T12:30:00GARBAGE',
    });
    expect(result.success).toBe(false);
  });

  it('rejects a non-integer foodItemVersion', () => {
    const result = FoodEntrySchema.safeParse({
      ...validFoodEntry,
      foodItemVersion: 1.5,
    });
    expect(result.success).toBe(false);
  });
});

const validBurnEntry = {
  id: '423e4567-e89b-12d3-a456-426614174003',
  name: 'Running',
  date: '2026-04-08',
  durationMinutes: 30,
  caloriesBurned: 295,
  timestamp: '2026-04-08T12:30:00',
};

describe('BurnEntrySchema', () => {
  it('parses a valid burn entry', () => {
    const result = BurnEntrySchema.safeParse(validBurnEntry);
    expect(result.success).toBe(true);
  });

  it('rejects an empty exercise name', () => {
    const result = BurnEntrySchema.safeParse({ ...validBurnEntry, name: '' });
    expect(result.success).toBe(false);
  });

  it('rejects non-positive duration', () => {
    const result = BurnEntrySchema.safeParse({ ...validBurnEntry, durationMinutes: 0 });
    expect(result.success).toBe(false);
  });

  it('accepts a negative health calorie offset', () => {
    expect(BurnEntrySchema.safeParse({ ...validBurnEntry, caloriesBurned: -295 }).success).toBe(
      true
    );
  });

  it('rejects zero calories burned', () => {
    const result = BurnEntrySchema.safeParse({ ...validBurnEntry, caloriesBurned: 0 });
    expect(result.success).toBe(false);
  });
});

const validDailyLog = {
  id: '323e4567-e89b-12d3-a456-426614174002',
  date: '2026-04-08',
  entryIds: ['223e4567-e89b-12d3-a456-426614174001'],
};

describe('DailyLogSchema', () => {
  it('parses a valid daily log', () => {
    const result = DailyLogSchema.safeParse(validDailyLog);
    expect(result.success).toBe(true);
  });

  it('parses a daily log with optional notes', () => {
    const result = DailyLogSchema.safeParse({
      ...validDailyLog,
      notes: 'Rest day',
    });
    expect(result.success).toBe(true);
  });

  it('parses a daily log with an empty entryIds array', () => {
    const result = DailyLogSchema.safeParse({ ...validDailyLog, entryIds: [] });
    expect(result.success).toBe(true);
  });

  it('rejects a non-UUID id', () => {
    const result = DailyLogSchema.safeParse({
      ...validDailyLog,
      id: 'not-a-uuid',
    });
    expect(result.success).toBe(false);
  });

  it('rejects a date with a time component', () => {
    const result = DailyLogSchema.safeParse({
      ...validDailyLog,
      date: '2026-04-08T00:00:00',
    });
    expect(result.success).toBe(false);
  });

  it('rejects a malformed date', () => {
    const result = DailyLogSchema.safeParse({
      ...validDailyLog,
      date: '08-04-2026',
    });
    expect(result.success).toBe(false);
  });

  it('rejects non-positive calorieTarget', () => {
    const result = DailyLogSchema.safeParse({
      ...validDailyLog,
      calorieTarget: 0,
    });
    expect(result.success).toBe(false);
  });

  it('rejects entryIds containing non-UUIDs', () => {
    const result = DailyLogSchema.safeParse({
      ...validDailyLog,
      entryIds: ['not-a-uuid'],
    });
    expect(result.success).toBe(false);
  });

  it('rejects an out-of-range date (Feb 30)', () => {
    const result = DailyLogSchema.safeParse({
      ...validDailyLog,
      date: '2026-02-30',
    });
    expect(result.success).toBe(false);
  });

  it('rejects an invalid month (month 13)', () => {
    const result = DailyLogSchema.safeParse({
      ...validDailyLog,
      date: '2026-13-01',
    });
    expect(result.success).toBe(false);
  });

  it('parses a daily log with an explicit calorieTarget override', () => {
    const result = DailyLogSchema.safeParse({
      ...validDailyLog,
      calorieTarget: 1800,
    });
    expect(result.success).toBe(true);
  });
});

const validUserProfile = {
  id: '423e4567-e89b-12d3-a456-426614174003',
  preferredUnits: 'metric' as const,
};

describe('UserProfileSchema', () => {
  it('parses a valid user profile', () => {
    const result = UserProfileSchema.safeParse(validUserProfile);
    expect(result.success).toBe(true);
  });

  it('parses a profile with optional dietaryPreferences', () => {
    const result = UserProfileSchema.safeParse({
      ...validUserProfile,
      dietaryPreferences: ['vegetarian', 'gluten-free'],
    });
    expect(result.success).toBe(true);
  });

  it('parses a profile with an empty dietaryPreferences array', () => {
    const result = UserProfileSchema.safeParse({
      ...validUserProfile,
      dietaryPreferences: [],
    });
    expect(result.success).toBe(true);
  });

  it('rejects a non-UUID id', () => {
    const result = UserProfileSchema.safeParse({
      ...validUserProfile,
      id: 'not-a-uuid',
    });
    expect(result.success).toBe(false);
  });

  it('does not expose legacy calorieTarget data', () => {
    const result = UserProfileSchema.safeParse({
      ...validUserProfile,
      calorieTarget: 2000,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).not.toHaveProperty('calorieTarget');
    }
  });

  it('rejects an invalid preferredUnits value', () => {
    const result = UserProfileSchema.safeParse({
      ...validUserProfile,
      preferredUnits: 'cups',
    });
    expect(result.success).toBe(false);
  });

  it('accepts both metric and imperial', () => {
    for (const preferredUnits of ['metric', 'imperial']) {
      const result = UserProfileSchema.safeParse({
        ...validUserProfile,
        preferredUnits,
      });
      expect(result.success).toBe(true);
    }
  });
});
