import { z } from 'zod';

export const FoodItemSchema = z.object({
  id: z.string().uuid(),
  version: z.number().int().positive(),
  name: z.string().min(1),
  caloriesPer100g: z.number().nonnegative(),
  servingSize: z.number().positive(),
  servingUnit: z.string().min(1),
  macros: z.object({
    proteinG: z.number().nonnegative(),
    carbsG: z.number().nonnegative(),
    fatG: z.number().nonnegative(),
  }),
  micros: z.record(z.number().nonnegative()).optional(),
});
export type FoodItem = z.infer<typeof FoodItemSchema>;

export const FoodEntrySchema = z.object({});
export const DailyLogSchema = z.object({});
export const UserProfileSchema = z.object({});
