import { describe, expect, it } from 'vitest';
import { DailyLogSchema, FoodEntrySchema, FoodItemSchema, UserProfileSchema } from './models.js';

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

  it('rejects a non-UUID id', () => {
    const result = FoodItemSchema.safeParse({ ...validFoodItem, id: 'not-a-uuid' });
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
    const result = FoodItemSchema.safeParse({ ...validFoodItem, caloriesPer100g: -1 });
    expect(result.success).toBe(false);
  });

  it('allows 0 caloriesPer100g', () => {
    const result = FoodItemSchema.safeParse({ ...validFoodItem, caloriesPer100g: 0 });
    expect(result.success).toBe(true);
  });

  it('rejects non-positive servingSize', () => {
    const result = FoodItemSchema.safeParse({ ...validFoodItem, servingSize: 0 });
    expect(result.success).toBe(false);
  });

  it('rejects an empty servingUnit', () => {
    const result = FoodItemSchema.safeParse({ ...validFoodItem, servingUnit: '' });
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
    const result = FoodEntrySchema.safeParse({ ...validFoodEntry, id: 'not-a-uuid' });
    expect(result.success).toBe(false);
  });

  it('rejects a non-UUID foodItemId', () => {
    const result = FoodEntrySchema.safeParse({ ...validFoodEntry, foodItemId: 'bad' });
    expect(result.success).toBe(false);
  });

  it('rejects foodItemVersion 0', () => {
    const result = FoodEntrySchema.safeParse({ ...validFoodEntry, foodItemVersion: 0 });
    expect(result.success).toBe(false);
  });

  it('rejects non-positive quantity', () => {
    const result = FoodEntrySchema.safeParse({ ...validFoodEntry, quantity: 0 });
    expect(result.success).toBe(false);
  });

  it('rejects an invalid mealType', () => {
    const result = FoodEntrySchema.safeParse({ ...validFoodEntry, mealType: 'brunch' });
    expect(result.success).toBe(false);
  });

  it('accepts all valid mealType values', () => {
    for (const mealType of ['breakfast', 'lunch', 'dinner', 'snack']) {
      const result = FoodEntrySchema.safeParse({ ...validFoodEntry, mealType });
      expect(result.success).toBe(true);
    }
  });

  it('rejects a timestamp without date and time', () => {
    const result = FoodEntrySchema.safeParse({ ...validFoodEntry, timestamp: '2026-04-08' });
    expect(result.success).toBe(false);
  });

  it('rejects a malformed timestamp', () => {
    const result = FoodEntrySchema.safeParse({ ...validFoodEntry, timestamp: 'not-a-date' });
    expect(result.success).toBe(false);
  });

  it('rejects a timestamp with trailing garbage', () => {
    const result = FoodEntrySchema.safeParse({ ...validFoodEntry, timestamp: '2026-04-08T12:30:00GARBAGE' });
    expect(result.success).toBe(false);
  });

  it('rejects a non-integer foodItemVersion', () => {
    const result = FoodEntrySchema.safeParse({ ...validFoodEntry, foodItemVersion: 1.5 });
    expect(result.success).toBe(false);
  });
});
