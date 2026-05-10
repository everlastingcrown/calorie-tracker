# Core Data Models Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver `src/models.ts` — Zod schemas and inferred TypeScript types for FoodItem, FoodEntry, DailyLog, and UserProfile.

**Architecture:** Single `src/models.ts` file exports Zod schemas and types inferred via `z.infer`. FoodItem is versioned and immutable — each edit creates a new `(id, version)` record. FoodEntry references a specific version by `(foodItemId, foodItemVersion)` with no embedded snapshot.

**Tech Stack:** TypeScript 5, Zod 3, Vitest 1 (test runner)

---

## File Map

| Action | Path                 | Responsibility                      |
| ------ | -------------------- | ----------------------------------- |
| Create | `package.json`       | Project metadata, deps, test script |
| Create | `tsconfig.json`      | TypeScript compiler config          |
| Create | `src/models.ts`      | All Zod schemas and inferred types  |
| Create | `src/models.test.ts` | Vitest tests for all schemas        |

---

## Task 1: Bootstrap TypeScript + Zod + Vitest

**Files:**

- Create: `package.json`
- Create: `tsconfig.json`

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "calorie-tracker",
  "version": "0.0.1",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "zod": "^3.23.0"
  },
  "devDependencies": {
    "typescript": "^5.4.0",
    "vitest": "^1.6.0"
  }
}
```

- [ ] **Step 2: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "skipLibCheck": true,
    "outDir": "dist"
  },
  "include": ["src"]
}
```

- [ ] **Step 3: Install dependencies**

Run: `npm install`

Expected: `node_modules/` created, `package-lock.json` generated, no errors.

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json tsconfig.json
git commit -m "chore: bootstrap typescript, zod, and vitest"
```

---

## Task 2: FoodItem schema (TDD)

**Files:**

- Create: `src/models.test.ts`
- Create: `src/models.ts`

- [ ] **Step 1: Create `src/models.test.ts` with FoodItem tests**

```typescript
import { describe, expect, it } from "vitest";
import {
  DailyLogSchema,
  FoodEntrySchema,
  FoodItemSchema,
  UserProfileSchema,
} from "./models.js";

const validFoodItem = {
  id: "123e4567-e89b-12d3-a456-426614174000",
  version: 1,
  name: "Chicken Breast",
  caloriesPer100g: 165,
  servingSize: 100,
  servingUnit: "g",
  macros: { proteinG: 31, carbsG: 0, fatG: 3.6 },
};

describe("FoodItemSchema", () => {
  it("parses a valid food item", () => {
    const result = FoodItemSchema.safeParse(validFoodItem);
    expect(result.success).toBe(true);
  });

  it("parses a food item with optional micros", () => {
    const result = FoodItemSchema.safeParse({
      ...validFoodItem,
      micros: { sodiumMg: 74, potassiumMg: 256 },
    });
    expect(result.success).toBe(true);
  });

  it("rejects a non-UUID id", () => {
    const result = FoodItemSchema.safeParse({
      ...validFoodItem,
      id: "not-a-uuid",
    });
    expect(result.success).toBe(false);
  });

  it("rejects version 0", () => {
    const result = FoodItemSchema.safeParse({ ...validFoodItem, version: 0 });
    expect(result.success).toBe(false);
  });

  it("rejects a non-integer version", () => {
    const result = FoodItemSchema.safeParse({ ...validFoodItem, version: 1.5 });
    expect(result.success).toBe(false);
  });

  it("rejects an empty name", () => {
    const result = FoodItemSchema.safeParse({ ...validFoodItem, name: "" });
    expect(result.success).toBe(false);
  });

  it("rejects negative caloriesPer100g", () => {
    const result = FoodItemSchema.safeParse({
      ...validFoodItem,
      caloriesPer100g: -1,
    });
    expect(result.success).toBe(false);
  });

  it("allows 0 caloriesPer100g", () => {
    const result = FoodItemSchema.safeParse({
      ...validFoodItem,
      caloriesPer100g: 0,
    });
    expect(result.success).toBe(true);
  });

  it("rejects non-positive servingSize", () => {
    const result = FoodItemSchema.safeParse({
      ...validFoodItem,
      servingSize: 0,
    });
    expect(result.success).toBe(false);
  });

  it("rejects an empty servingUnit", () => {
    const result = FoodItemSchema.safeParse({
      ...validFoodItem,
      servingUnit: "",
    });
    expect(result.success).toBe(false);
  });

  it("rejects negative macro values", () => {
    const result = FoodItemSchema.safeParse({
      ...validFoodItem,
      macros: { proteinG: -1, carbsG: 0, fatG: 0 },
    });
    expect(result.success).toBe(false);
  });

  it("rejects negative micro values", () => {
    const result = FoodItemSchema.safeParse({
      ...validFoodItem,
      micros: { sodiumMg: -10 },
    });
    expect(result.success).toBe(false);
  });
});
```

- [ ] **Step 2: Create `src/models.ts` with empty export to confirm test file loads**

```typescript
import { z } from "zod";

export const FoodItemSchema = z.object({});
export type FoodItem = z.infer<typeof FoodItemSchema>;
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npm test`

Expected: FAIL — multiple FoodItemSchema tests failing (missing fields, wrong validations).

- [ ] **Step 4: Implement `FoodItemSchema`**

Replace the contents of `src/models.ts` with:

```typescript
import { z } from "zod";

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
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npm test`

Expected: All FoodItemSchema tests PASS.

- [ ] **Step 6: Commit**

```bash
git add src/models.ts src/models.test.ts
git commit -m "feat: add FoodItem schema and type"
```

---

## Task 3: FoodEntry schema (TDD)

**Files:**

- Modify: `src/models.test.ts`
- Modify: `src/models.ts`

- [ ] **Step 1: Append FoodEntry tests to `src/models.test.ts`**

Add after the existing `FoodItemSchema` describe block:

```typescript
const validFoodEntry = {
  id: "223e4567-e89b-12d3-a456-426614174001",
  foodItemId: "123e4567-e89b-12d3-a456-426614174000",
  foodItemVersion: 1,
  quantity: 1.5,
  mealType: "lunch" as const,
  timestamp: "2026-04-08T12:30:00",
};

describe("FoodEntrySchema", () => {
  it("parses a valid food entry", () => {
    const result = FoodEntrySchema.safeParse(validFoodEntry);
    expect(result.success).toBe(true);
  });

  it("rejects a non-UUID id", () => {
    const result = FoodEntrySchema.safeParse({
      ...validFoodEntry,
      id: "not-a-uuid",
    });
    expect(result.success).toBe(false);
  });

  it("rejects a non-UUID foodItemId", () => {
    const result = FoodEntrySchema.safeParse({
      ...validFoodEntry,
      foodItemId: "bad",
    });
    expect(result.success).toBe(false);
  });

  it("rejects foodItemVersion 0", () => {
    const result = FoodEntrySchema.safeParse({
      ...validFoodEntry,
      foodItemVersion: 0,
    });
    expect(result.success).toBe(false);
  });

  it("rejects non-positive quantity", () => {
    const result = FoodEntrySchema.safeParse({
      ...validFoodEntry,
      quantity: 0,
    });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid mealType", () => {
    const result = FoodEntrySchema.safeParse({
      ...validFoodEntry,
      mealType: "brunch",
    });
    expect(result.success).toBe(false);
  });

  it("accepts all valid mealType values", () => {
    for (const mealType of ["breakfast", "lunch", "dinner", "snack"]) {
      const result = FoodEntrySchema.safeParse({ ...validFoodEntry, mealType });
      expect(result.success).toBe(true);
    }
  });

  it("rejects a timestamp without date and time", () => {
    const result = FoodEntrySchema.safeParse({
      ...validFoodEntry,
      timestamp: "2026-04-08",
    });
    expect(result.success).toBe(false);
  });

  it("rejects a malformed timestamp", () => {
    const result = FoodEntrySchema.safeParse({
      ...validFoodEntry,
      timestamp: "not-a-date",
    });
    expect(result.success).toBe(false);
  });
});
```

- [ ] **Step 2: Run tests to verify FoodEntry tests fail**

Run: `npm test`

Expected: FoodItemSchema tests PASS, FoodEntrySchema tests FAIL (import not found).

- [ ] **Step 3: Append `FoodEntrySchema` to `src/models.ts`**

Add after the `FoodItem` type export:

```typescript
export const FoodEntrySchema = z.object({
  id: z.string().uuid(),
  foodItemId: z.string().uuid(),
  foodItemVersion: z.number().int().positive(),
  quantity: z.number().positive(),
  mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  timestamp: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/),
});
export type FoodEntry = z.infer<typeof FoodEntrySchema>;
```

- [ ] **Step 4: Run tests to verify they all pass**

Run: `npm test`

Expected: All FoodItemSchema and FoodEntrySchema tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/models.ts src/models.test.ts
git commit -m "feat: add FoodEntry schema and type"
```

---

## Task 4: DailyLog schema (TDD)

**Files:**

- Modify: `src/models.test.ts`
- Modify: `src/models.ts`

- [ ] **Step 1: Append DailyLog tests to `src/models.test.ts`**

Add after the `FoodEntrySchema` describe block:

```typescript
const validDailyLog = {
  id: "323e4567-e89b-12d3-a456-426614174002",
  date: "2026-04-08",
  entryIds: ["223e4567-e89b-12d3-a456-426614174001"],
  calorieTarget: 2000,
};

describe("DailyLogSchema", () => {
  it("parses a valid daily log", () => {
    const result = DailyLogSchema.safeParse(validDailyLog);
    expect(result.success).toBe(true);
  });

  it("parses a daily log with optional notes", () => {
    const result = DailyLogSchema.safeParse({
      ...validDailyLog,
      notes: "Rest day",
    });
    expect(result.success).toBe(true);
  });

  it("parses a daily log with an empty entryIds array", () => {
    const result = DailyLogSchema.safeParse({ ...validDailyLog, entryIds: [] });
    expect(result.success).toBe(true);
  });

  it("rejects a non-UUID id", () => {
    const result = DailyLogSchema.safeParse({
      ...validDailyLog,
      id: "not-a-uuid",
    });
    expect(result.success).toBe(false);
  });

  it("rejects a date with a time component", () => {
    const result = DailyLogSchema.safeParse({
      ...validDailyLog,
      date: "2026-04-08T00:00:00",
    });
    expect(result.success).toBe(false);
  });

  it("rejects a malformed date", () => {
    const result = DailyLogSchema.safeParse({
      ...validDailyLog,
      date: "08-04-2026",
    });
    expect(result.success).toBe(false);
  });

  it("rejects non-positive calorieTarget", () => {
    const result = DailyLogSchema.safeParse({
      ...validDailyLog,
      calorieTarget: 0,
    });
    expect(result.success).toBe(false);
  });

  it("rejects entryIds containing non-UUIDs", () => {
    const result = DailyLogSchema.safeParse({
      ...validDailyLog,
      entryIds: ["not-a-uuid"],
    });
    expect(result.success).toBe(false);
  });
});
```

- [ ] **Step 2: Run tests to verify DailyLog tests fail**

Run: `npm test`

Expected: Prior tests PASS, DailyLogSchema tests FAIL (import not found).

- [ ] **Step 3: Append `DailyLogSchema` to `src/models.ts`**

Add after the `FoodEntry` type export:

```typescript
export const DailyLogSchema = z.object({
  id: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  entryIds: z.array(z.string().uuid()),
  calorieTarget: z.number().positive(),
  notes: z.string().optional(),
});
export type DailyLog = z.infer<typeof DailyLogSchema>;
```

- [ ] **Step 4: Run tests to verify they all pass**

Run: `npm test`

Expected: All FoodItemSchema, FoodEntrySchema, and DailyLogSchema tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/models.ts src/models.test.ts
git commit -m "feat: add DailyLog schema and type"
```

---

## Task 5: UserProfile schema (TDD)

**Files:**

- Modify: `src/models.test.ts`
- Modify: `src/models.ts`

- [ ] **Step 1: Append UserProfile tests to `src/models.test.ts`**

Add after the `DailyLogSchema` describe block:

```typescript
const validUserProfile = {
  id: "423e4567-e89b-12d3-a456-426614174003",
  calorieTarget: 2000,
  preferredUnits: "metric" as const,
};

describe("UserProfileSchema", () => {
  it("parses a valid user profile", () => {
    const result = UserProfileSchema.safeParse(validUserProfile);
    expect(result.success).toBe(true);
  });

  it("parses a profile with optional dietaryPreferences", () => {
    const result = UserProfileSchema.safeParse({
      ...validUserProfile,
      dietaryPreferences: ["vegetarian", "gluten-free"],
    });
    expect(result.success).toBe(true);
  });

  it("parses a profile with an empty dietaryPreferences array", () => {
    const result = UserProfileSchema.safeParse({
      ...validUserProfile,
      dietaryPreferences: [],
    });
    expect(result.success).toBe(true);
  });

  it("rejects a non-UUID id", () => {
    const result = UserProfileSchema.safeParse({
      ...validUserProfile,
      id: "not-a-uuid",
    });
    expect(result.success).toBe(false);
  });

  it("rejects non-positive calorieTarget", () => {
    const result = UserProfileSchema.safeParse({
      ...validUserProfile,
      calorieTarget: 0,
    });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid preferredUnits value", () => {
    const result = UserProfileSchema.safeParse({
      ...validUserProfile,
      preferredUnits: "cups",
    });
    expect(result.success).toBe(false);
  });

  it("accepts both metric and imperial", () => {
    for (const preferredUnits of ["metric", "imperial"]) {
      const result = UserProfileSchema.safeParse({
        ...validUserProfile,
        preferredUnits,
      });
      expect(result.success).toBe(true);
    }
  });
});
```

- [ ] **Step 2: Run tests to verify UserProfile tests fail**

Run: `npm test`

Expected: Prior tests PASS, UserProfileSchema tests FAIL (import not found).

- [ ] **Step 3: Append `UserProfileSchema` to `src/models.ts`**

Add after the `DailyLog` type export:

```typescript
export const UserProfileSchema = z.object({
  id: z.string().uuid(),
  calorieTarget: z.number().positive(),
  preferredUnits: z.enum(["metric", "imperial"]),
  dietaryPreferences: z.array(z.string()).optional(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;
```

- [ ] **Step 4: Run tests to verify all tests pass**

Run: `npm test`

Expected: All tests across all four schemas PASS.

- [ ] **Step 5: Commit**

```bash
git add src/models.ts src/models.test.ts
git commit -m "feat: add UserProfile schema and type"
```
