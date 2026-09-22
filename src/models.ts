import { z } from 'zod';

export const FoodQualitySchema = z.enum(['high', 'medium', 'low']);

export const FoodItemSchema = z.object({
  id: z.string().uuid(),
  version: z.number().int().positive(),
  name: z.string().min(1),
  caloriesPer100g: z.number().nonnegative(),
  servingSize: z.number().positive(),
  servingUnit: z.string().min(1),
  quality: FoodQualitySchema.nullish(),
  macros: z.object({
    proteinG: z.number().nonnegative(),
    carbsG: z.number().nonnegative(),
    fatG: z.number().nonnegative(),
  }),
  micros: z.record(z.number().nonnegative()).optional(),
});
export type FoodItem = z.infer<typeof FoodItemSchema>;

export const FoodEntrySchema = z.object({
  id: z.string().uuid(),
  foodItemId: z.string().uuid(),
  foodItemVersion: z.number().int().positive(),
  quantity: z.number().positive(),
  mealType: z.enum(['breakfast', 'lunch', 'dinner', 'snack']),
  timestamp: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/),
});
export type FoodEntry = z.infer<typeof FoodEntrySchema>;

export const BurnEntrySchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  durationMinutes: z.number().positive(),
  // Health integrations persist calorie offsets as negative values; zero still
  // carries no useful exercise information.
  caloriesBurned: z.number().refine((value) => value !== 0),
  timestamp: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/),
});
export type BurnEntry = z.infer<typeof BurnEntrySchema>;

export const DailyLogSchema = z.object({
  id: z.string().uuid(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(
      (val) => {
        const d = new Date(val + 'T00:00:00');
        if (isNaN(d.getTime())) return false;
        const [y, m, day] = val.split('-').map(Number);
        return d.getFullYear() === y && d.getMonth() + 1 === m && d.getDate() === day;
      },
      { message: 'Invalid calendar date' }
    ),
  entryIds: z.array(z.string().uuid()),
  calorieTarget: z.number().positive().optional(),
  notes: z.string().optional(),
});
export type DailyLog = z.infer<typeof DailyLogSchema>;

export const UserProfileSchema = z.object({
  id: z.string().uuid(),
  preferredUnits: z.enum(['metric', 'imperial']),
  dietaryPreferences: z.array(z.string()).optional(),
  bodyWeightKg: z.number().positive().nullable().optional(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;
