# Core Data Models Design

**Date:** 2026-04-08
**Issue:** [#3 — Define core data models](https://github.com/everlastingcrown/calorie-tracker/issues/3)

## Overview

Type definitions and Zod validation schemas for the core data models, delivered as a single `src/models.ts` file. TypeScript types are inferred from Zod schemas to keep them in sync.

## Key Decisions

- **Option A approach:** TypeScript types inferred from Zod schemas (`z.infer<typeof Schema>`). Schemas are the single source of truth; no separate interface declarations.
- **FoodItem versioning:** Each edit creates a new immutable version record (keyed by `id` + `version`). Old versions are never mutated or deleted.
- **FoodEntry references, no snapshot:** Because all FoodItem versions are retained, `FoodEntry` references `(foodItemId, foodItemVersion)` — no embedded snapshot needed.
- **`caloriesPer100g` as canonical value:** Consistent basis for quantity math regardless of serving size.
- **No cross-model validation in schemas:** Referential integrity (e.g. "does this `foodItemId` exist?") belongs in application logic, not schema definitions.

## Models

### FoodItem

Represents a food product. Versioned and immutable — edits create a new version record.

```ts
const FoodItemSchema = z.object({
  id: z.string().uuid(),
  version: z.number().int().positive(),
  name: z.string().min(1),
  caloriesPer100g: z.number().nonnegative(),
  servingSize: z.number().positive(),
  servingUnit: z.string().min(1),  // e.g. "g", "ml", "oz"
  macros: z.object({
    proteinG: z.number().nonnegative(),
    carbsG: z.number().nonnegative(),
    fatG: z.number().nonnegative(),
  }),
  micros: z.record(z.number().nonnegative()).optional(),  // e.g. { sodiumMg: 200 }
});
type FoodItem = z.infer<typeof FoodItemSchema>;
```

- `id` is stable across versions — the same food item across all its versions shares one `id`
- `micros` is a flexible map to avoid schema churn as nutrition tracking expands
- `servingUnit` is a free string (not an enum) — food unit diversity makes a fixed enum impractical

### FoodEntry

Represents a single logged meal item. Pins to an exact `FoodItem` version.

```ts
const FoodEntrySchema = z.object({
  id: z.string().uuid(),
  foodItemId: z.string().uuid(),
  foodItemVersion: z.number().int().positive(),
  quantity: z.number().positive(),  // multiplier of FoodItem.servingSize
  mealType: z.enum(['breakfast', 'lunch', 'dinner', 'snack']),
  timestamp: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/),  // ISO 8601
});
type FoodEntry = z.infer<typeof FoodEntrySchema>;
```

- `quantity` is a multiplier of `servingSize` (e.g. `2` = 2 servings), not raw grams
- Historical accuracy is guaranteed by `(foodItemId, foodItemVersion)` — no snapshot duplication

### DailyLog

Represents a single calendar day of food logging.

```ts
const DailyLogSchema = z.object({
  id: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),  // ISO 8601 date, e.g. "2026-04-08"
  entryIds: z.array(z.string().uuid()),
  calorieTarget: z.number().positive(),
  notes: z.string().optional(),
});
type DailyLog = z.infer<typeof DailyLogSchema>;
```

- `entryIds` references `FoodEntry` records — entries are first-class records, not embedded
- `calorieTarget` on `DailyLog` allows per-day overrides (e.g. rest day vs training day); `UserProfile.calorieTarget` is the default

### UserProfile

Represents the user's preferences and defaults. Single profile, local-first.

```ts
const UserProfileSchema = z.object({
  id: z.string().uuid(),
  calorieTarget: z.number().positive(),
  preferredUnits: z.enum(['metric', 'imperial']),
  dietaryPreferences: z.array(z.string()).optional(),  // e.g. ["vegetarian", "gluten-free"]
});
type UserProfile = z.infer<typeof UserProfileSchema>;
```

- `calorieTarget` is the app-wide default; `DailyLog.calorieTarget` overrides per day
- `dietaryPreferences` is a free string array — flexible tagging without rigid enum maintenance

## File Location

`src/models.ts` — single file placeholder until the tech stack and project scaffolding (issue #2) establish a formal package structure.

## Out of Scope

- Cross-model referential integrity validation (application logic concern)
- FoodItem version history pruning/GC (future concern)
- Multi-user support
- Calorie calculation helpers (application logic concern)
