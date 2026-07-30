# Project Scaffold Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scaffold the Calorie Tracker as a working Expo project with the layered architecture defined in ADR 0001, producing a runnable app shell with the correct folder structure and dependency wiring.

**Architecture:** React Native + Expo Router app with a strict four-layer architecture (screens → stores → repositories → SQLite). External integrations (health services, food search) sit behind TypeScript interfaces with platform-specific implementations resolved at runtime. No layer may skip a layer beneath it.

**Tech Stack:** React Native, Expo SDK 52, Expo Router, expo-sqlite, Zustand, NativeWind, TypeScript, Jest + jest-expo + @testing-library/react-native.

---

## File Map

### Root config (created/modified)

- Create: `package.json`
- Create: `app.json` — Expo app config
- Create: `tsconfig.json`
- Create: `babel.config.js` — NativeWind transformer
- Create: `tailwind.config.js`
- Create: `metro.config.js` — NativeWind Metro plugin
- Create: `jest.config.js`
- Modify: `.gitignore` — add Expo/Node ignores
- Modify: `scripts/setup.sh` — add `npm install`

### App shell (Expo Router)

- Create: `app/_layout.tsx` — root layout, DB initialisation
- Create: `app/(tabs)/_layout.tsx` — bottom tab navigator
- Create: `app/(tabs)/index.tsx` — Diary tab (placeholder)
- Create: `app/(tabs)/search.tsx` — Search tab (placeholder)
- Create: `app/(tabs)/settings.tsx` — Settings tab (placeholder)

### Types

- Create: `src/types/index.ts` — Food, DiaryEntry, Target, HealthReading interfaces

### Database layer

- Create: `src/db/database.ts` — SQLite instance singleton
- Create: `src/db/schema.ts` — schema creation + migrations
- Create: `src/db/repositories/FoodRepository.ts`
- Create: `src/db/repositories/DiaryRepository.ts`
- Create: `src/db/repositories/TargetsRepository.ts`
- Create: `src/db/__tests__/FoodRepository.test.ts`
- Create: `src/db/__tests__/DiaryRepository.test.ts`
- Create: `src/db/__tests__/TargetsRepository.test.ts`

### Services

- Create: `src/services/health/HealthService.ts` — interface
- Create: `src/services/health/AppleHealthService.ts` — iOS stub
- Create: `src/services/health/GoogleHealthService.ts` — Android stub
- Create: `src/services/health/index.ts` — platform resolver
- Create: `src/services/health/__tests__/healthResolver.test.ts`
- Create: `src/services/food-search/FoodSearchService.ts` — interface
- Create: `src/services/food-search/OpenFoodFactsService.ts` — stub
- Create: `src/services/food-search/index.ts` — resolver
- Create: `src/services/food-search/__tests__/foodSearchResolver.test.ts`

### Stores

- Create: `src/stores/foodStore.ts`
- Create: `src/stores/diaryStore.ts`
- Create: `src/stores/targetsStore.ts`

---

## Task 1: Initialise Expo project

**Files:**

- Create: `package.json`
- Create: `app.json`
- Create: `tsconfig.json`
- Modify: `.gitignore`

- [ ] **Step 1: Create package.json**

```json
{
  "name": "calorie-tracker",
  "version": "1.0.0",
  "main": "expo-router/entry",
  "scripts": {
    "start": "expo start",
    "android": "expo run:android",
    "ios": "expo run:ios",
    "web": "expo start --web",
    "test": "jest --watchAll=false",
    "test:watch": "jest --watchAll"
  },
  "dependencies": {
    "expo": "~52.0.0",
    "expo-router": "~4.0.0",
    "expo-sqlite": "~15.0.0",
    "expo-status-bar": "~2.0.0",
    "nativewind": "^4.0.0",
    "react": "18.3.2",
    "react-native": "0.76.5",
    "react-native-safe-area-context": "4.12.0",
    "react-native-screens": "~4.4.0",
    "zustand": "^5.0.0"
  },
  "devDependencies": {
    "@babel/core": "^7.25.0",
    "@testing-library/react-native": "^12.8.0",
    "@types/react": "~18.3.12",
    "jest": "^29.7.0",
    "jest-expo": "~52.0.0",
    "tailwindcss": "^3.4.0",
    "typescript": "^5.3.0"
  }
}
```

- [ ] **Step 2: Create app.json**

```json
{
  "expo": {
    "name": "Calorie Tracker",
    "slug": "calorie-tracker",
    "version": "1.0.0",
    "orientation": "portrait",
    "scheme": "calorie-tracker",
    "userInterfaceStyle": "automatic",
    "ios": {
      "supportsTablet": false,
      "bundleIdentifier": "com.github.everlastingcrown.calorietracker"
    },
    "android": {
      "adaptiveIcon": {
        "backgroundColor": "#ffffff"
      },
      "package": "com.github.everlastingcrown.calorietracker"
    },
    "web": {
      "bundler": "metro",
      "output": "static"
    },
    "plugins": ["expo-router", "expo-sqlite"],
    "experiments": {
      "typedRoutes": true
    }
  }
}
```

- [ ] **Step 3: Create tsconfig.json**

```json
{
  "extends": "expo/tsconfig.base",
  "compilerOptions": {
    "strict": true,
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["**/*.ts", "**/*.tsx", ".expo/types/**/*.d.ts", "expo-env.d.ts"]
}
```

- [ ] **Step 4: Update .gitignore**

Replace the entire `.gitignore` with:

```gitignore
# Ignore local user settings
.claude/settings.local.json

# Node
node_modules/
npm-debug.log*

# Expo
.expo/
dist/
web-build/
expo-env.d.ts

# Native
android/
ios/

# macOS
.DS_Store
```

Note: `android/` and `ios/` are generated by `expo run:android` / `expo run:ios` and should not be committed in early development. Add them back once the native projects are stable.

- [ ] **Step 5: Install dependencies**

```bash
npm install
```

Expected: `node_modules/` created, no errors.

- [ ] **Step 6: Commit**

```bash
git add package.json app.json tsconfig.json .gitignore
git commit -m "chore: initialise Expo project"
```

---

## Task 2: Configure Babel, Metro, Tailwind, and Jest

**Files:**

- Create: `babel.config.js`
- Create: `tailwind.config.js`
- Create: `metro.config.js`
- Create: `jest.config.js`
- Create: `jest-setup.ts`

- [ ] **Step 1: Create babel.config.js**

```js
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [['babel-preset-expo', { jsxImportSource: 'nativewind' }]],
    plugins: ['nativewind/babel'],
  };
};
```

- [ ] **Step 2: Create tailwind.config.js**

```js
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {},
  },
  plugins: [],
};
```

- [ ] **Step 3: Create metro.config.js**

```js
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

module.exports = withNativeWind(config, { input: './global.css' });
```

- [ ] **Step 4: Create global.css**

```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

- [ ] **Step 5: Create jest.config.js**

```js
module.exports = {
  preset: 'jest-expo',
  setupFilesAfterFramework: ['./jest-setup.ts'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg)',
  ],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
};
```

- [ ] **Step 6: Create jest-setup.ts**

```ts
import '@testing-library/react-native/extend-expect';
```

- [ ] **Step 7: Run the test suite to confirm it finds no tests (not an error)**

```bash
npm test
```

Expected output includes: `No tests found` or `Test Suites: 0 passed`.

- [ ] **Step 8: Commit**

```bash
git add babel.config.js tailwind.config.js metro.config.js global.css jest.config.js jest-setup.ts
git commit -m "chore: configure NativeWind, Metro, and Jest"
```

---

## Task 3: Create the app shell with Expo Router

**Files:**

- Create: `app/_layout.tsx`
- Create: `app/(tabs)/_layout.tsx`
- Create: `app/(tabs)/index.tsx`
- Create: `app/(tabs)/search.tsx`
- Create: `app/(tabs)/settings.tsx`

- [ ] **Step 1: Create the root layout**

```tsx
// app/_layout.tsx
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import '../global.css';

export default function RootLayout() {
  return (
    <>
      <Stack screenOptions={{ headerShown: false }} />
      <StatusBar style="auto" />
    </>
  );
}
```

- [ ] **Step 2: Create the tab layout**

```tsx
// app/(tabs)/_layout.tsx
import { Tabs } from 'expo-router';

export default function TabLayout() {
  return (
    <Tabs>
      <Tabs.Screen name="index" options={{ title: 'Diary' }} />
      <Tabs.Screen name="search" options={{ title: 'Search' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}
```

- [ ] **Step 3: Create the Diary screen placeholder**

```tsx
// app/(tabs)/index.tsx
import { Text, View } from 'react-native';

export default function DiaryScreen() {
  return (
    <View className="flex-1 items-center justify-center bg-white">
      <Text className="text-lg font-semibold">Diary</Text>
    </View>
  );
}
```

- [ ] **Step 4: Create the Search screen placeholder**

```tsx
// app/(tabs)/search.tsx
import { Text, View } from 'react-native';

export default function SearchScreen() {
  return (
    <View className="flex-1 items-center justify-center bg-white">
      <Text className="text-lg font-semibold">Search</Text>
    </View>
  );
}
```

- [ ] **Step 5: Create the Settings screen placeholder**

```tsx
// app/(tabs)/settings.tsx
import { Text, View } from 'react-native';

export default function SettingsScreen() {
  return (
    <View className="flex-1 items-center justify-center bg-white">
      <Text className="text-lg font-semibold">Settings</Text>
    </View>
  );
}
```

- [ ] **Step 6: Verify the app starts on web**

```bash
npx expo start --web --no-dev
```

Expected: Browser opens showing three tabs (Diary, Search, Settings). Stop with Ctrl+C.

- [ ] **Step 7: Commit**

```bash
git add app/
git commit -m "feat: add Expo Router shell with three-tab navigation"
```

---

## Task 4: Define shared TypeScript types

**Files:**

- Create: `src/types/index.ts`

These are the contracts used by every layer. Issue #3 will expand the schema, but repositories and stores need stable interfaces now.

- [ ] **Step 1: Write the type definitions**

```ts
// src/types/index.ts

export interface Food {
  id: string;
  name: string;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  servingSizeG: number | null;
  barcode: string | null;
  source: 'user' | 'openfoodfacts' | 'usda';
  createdAt: string; // ISO 8601
}

export interface DiaryEntry {
  id: string;
  foodId: string;
  date: string; // YYYY-MM-DD
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  quantityG: number;
  createdAt: string; // ISO 8601
}

export interface Target {
  id: string;
  calories: number;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  effectiveFrom: string; // YYYY-MM-DD
}

export interface HealthReading {
  type: 'active_calories' | 'resting_calories' | 'steps';
  value: number;
  date: string; // YYYY-MM-DD
  source: string;
}
```

- [ ] **Step 2: Confirm TypeScript compiles with no errors**

```bash
npx tsc --noEmit
```

Expected: No output (no errors).

- [ ] **Step 3: Commit**

```bash
git add src/types/index.ts
git commit -m "feat: add shared TypeScript interfaces"
```

---

## Task 5: Set up SQLite database and schema

**Files:**

- Create: `src/db/database.ts`
- Create: `src/db/schema.ts`

- [ ] **Step 1: Create the database singleton**

```ts
// src/db/database.ts
import * as SQLite from 'expo-sqlite';

let db: SQLite.SQLiteDatabase | null = null;

export function getDatabase(): SQLite.SQLiteDatabase {
  if (!db) {
    db = SQLite.openDatabaseSync('calorie_tracker.db');
  }
  return db;
}

// For use in tests only — resets the singleton
export function _resetDatabaseForTesting(): void {
  db = null;
}
```

- [ ] **Step 2: Create the schema initialiser**

```ts
// src/db/schema.ts
import { getDatabase } from './database';

export function initialiseSchema(): void {
  const db = getDatabase();

  db.execSync(`
    CREATE TABLE IF NOT EXISTS foods (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      calories_per_100g REAL NOT NULL,
      protein_per_100g REAL NOT NULL,
      carbs_per_100g REAL NOT NULL,
      fat_per_100g REAL NOT NULL,
      serving_size_g REAL,
      barcode TEXT,
      source TEXT NOT NULL DEFAULT 'user',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS diary_entries (
      id TEXT PRIMARY KEY NOT NULL,
      food_id TEXT NOT NULL REFERENCES foods(id),
      date TEXT NOT NULL,
      meal_type TEXT NOT NULL,
      quantity_g REAL NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS targets (
      id TEXT PRIMARY KEY NOT NULL,
      calories REAL NOT NULL,
      protein_g REAL,
      carbs_g REAL,
      fat_g REAL,
      effective_from TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_diary_date ON diary_entries(date);
  `);
}
```

- [ ] **Step 3: Call initialiseSchema in the root layout**

Update `app/_layout.tsx`:

```tsx
// app/_layout.tsx
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { initialiseSchema } from '@/db/schema';
import '../global.css';

export default function RootLayout() {
  useEffect(() => {
    initialiseSchema();
  }, []);

  return (
    <>
      <Stack screenOptions={{ headerShown: false }} />
      <StatusBar style="auto" />
    </>
  );
}
```

- [ ] **Step 4: Confirm TypeScript compiles**

```bash
npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 5: Commit**

```bash
git add src/db/database.ts src/db/schema.ts app/_layout.tsx
git commit -m "feat: add SQLite database setup and schema"
```

---

## Task 6: Implement FoodRepository

**Files:**

- Create: `src/db/repositories/FoodRepository.ts`
- Create: `src/db/__tests__/FoodRepository.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// src/db/__tests__/FoodRepository.test.ts
import { FoodRepository } from '../repositories/FoodRepository';
import type { Food } from '@/types';

jest.mock('expo-sqlite', () => ({
  openDatabaseSync: () => ({
    execSync: jest.fn(),
    getFirstSync: jest.fn(),
    getAllSync: jest.fn(),
    runSync: jest.fn(),
  }),
}));

const mockFood: Food = {
  id: 'food-1',
  name: 'Chicken Breast',
  caloriesPer100g: 165,
  proteinPer100g: 31,
  carbsPer100g: 0,
  fatPer100g: 3.6,
  servingSizeG: 100,
  barcode: null,
  source: 'user',
  createdAt: '2026-04-08T00:00:00.000Z',
};

describe('FoodRepository', () => {
  let repo: FoodRepository;
  let mockDb: ReturnType<typeof import('expo-sqlite').openDatabaseSync>;

  beforeEach(() => {
    jest.clearAllMocks();
    const { getDatabase } = require('../database');
    mockDb = getDatabase();
    repo = new FoodRepository(mockDb);
  });

  describe('create', () => {
    it('inserts a food record into the database', () => {
      repo.create(mockFood);
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO foods'),
        expect.arrayContaining([mockFood.id, mockFood.name])
      );
    });
  });

  describe('findById', () => {
    it('returns null when food is not found', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue(null);
      const result = repo.findById('nonexistent');
      expect(result).toBeNull();
    });

    it('returns a Food object when found', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue({
        id: mockFood.id,
        name: mockFood.name,
        calories_per_100g: mockFood.caloriesPer100g,
        protein_per_100g: mockFood.proteinPer100g,
        carbs_per_100g: mockFood.carbsPer100g,
        fat_per_100g: mockFood.fatPer100g,
        serving_size_g: mockFood.servingSizeG,
        barcode: mockFood.barcode,
        source: mockFood.source,
        created_at: mockFood.createdAt,
      });
      const result = repo.findById(mockFood.id);
      expect(result).toEqual(mockFood);
    });
  });

  describe('findAll', () => {
    it('returns all food records mapped to Food objects', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([
        {
          id: mockFood.id,
          name: mockFood.name,
          calories_per_100g: mockFood.caloriesPer100g,
          protein_per_100g: mockFood.proteinPer100g,
          carbs_per_100g: mockFood.carbsPer100g,
          fat_per_100g: mockFood.fatPer100g,
          serving_size_g: mockFood.servingSizeG,
          barcode: mockFood.barcode,
          source: mockFood.source,
          created_at: mockFood.createdAt,
        },
      ]);
      const results = repo.findAll();
      expect(results).toHaveLength(1);
      expect(results[0]).toEqual(mockFood);
    });
  });

  describe('delete', () => {
    it('deletes a food record by id', () => {
      repo.delete(mockFood.id);
      expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM foods'), [
        mockFood.id,
      ]);
    });
  });
});
```

- [ ] **Step 2: Run the test and confirm it fails**

```bash
npm test -- FoodRepository
```

Expected: FAIL — `Cannot find module '../repositories/FoodRepository'`

- [ ] **Step 3: Implement FoodRepository**

```ts
// src/db/repositories/FoodRepository.ts
import type { SQLiteDatabase } from 'expo-sqlite';
import type { Food } from '@/types';

interface FoodRow {
  id: string;
  name: string;
  calories_per_100g: number;
  protein_per_100g: number;
  carbs_per_100g: number;
  fat_per_100g: number;
  serving_size_g: number | null;
  barcode: string | null;
  source: string;
  created_at: string;
}

function rowToFood(row: FoodRow): Food {
  return {
    id: row.id,
    name: row.name,
    caloriesPer100g: row.calories_per_100g,
    proteinPer100g: row.protein_per_100g,
    carbsPer100g: row.carbs_per_100g,
    fatPer100g: row.fat_per_100g,
    servingSizeG: row.serving_size_g,
    barcode: row.barcode,
    source: row.source as Food['source'],
    createdAt: row.created_at,
  };
}

export class FoodRepository {
  constructor(private db: SQLiteDatabase) {}

  create(food: Food): void {
    this.db.runSync(
      `INSERT INTO foods
        (id, name, calories_per_100g, protein_per_100g, carbs_per_100g,
         fat_per_100g, serving_size_g, barcode, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        food.id,
        food.name,
        food.caloriesPer100g,
        food.proteinPer100g,
        food.carbsPer100g,
        food.fatPer100g,
        food.servingSizeG,
        food.barcode,
        food.source,
        food.createdAt,
      ]
    );
  }

  findById(id: string): Food | null {
    const row = this.db.getFirstSync<FoodRow>('SELECT * FROM foods WHERE id = ?', [id]);
    return row ? rowToFood(row) : null;
  }

  findAll(): Food[] {
    const rows = this.db.getAllSync<FoodRow>('SELECT * FROM foods ORDER BY name ASC');
    return rows.map(rowToFood);
  }

  delete(id: string): void {
    this.db.runSync('DELETE FROM foods WHERE id = ?', [id]);
  }
}
```

- [ ] **Step 4: Run the test and confirm it passes**

```bash
npm test -- FoodRepository
```

Expected: PASS — 4 tests passing.

- [ ] **Step 5: Commit**

```bash
git add src/db/repositories/FoodRepository.ts src/db/__tests__/FoodRepository.test.ts
git commit -m "feat: add FoodRepository with SQLite CRUD operations"
```

---

## Task 7: Implement DiaryRepository

**Files:**

- Create: `src/db/repositories/DiaryRepository.ts`
- Create: `src/db/__tests__/DiaryRepository.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// src/db/__tests__/DiaryRepository.test.ts
import { DiaryRepository } from '../repositories/DiaryRepository';
import type { DiaryEntry } from '@/types';

jest.mock('expo-sqlite', () => ({
  openDatabaseSync: () => ({
    execSync: jest.fn(),
    getFirstSync: jest.fn(),
    getAllSync: jest.fn(),
    runSync: jest.fn(),
  }),
}));

const mockEntry: DiaryEntry = {
  id: 'entry-1',
  foodId: 'food-1',
  date: '2026-04-08',
  mealType: 'lunch',
  quantityG: 150,
  createdAt: '2026-04-08T12:00:00.000Z',
};

describe('DiaryRepository', () => {
  let repo: DiaryRepository;
  let mockDb: ReturnType<typeof import('expo-sqlite').openDatabaseSync>;

  beforeEach(() => {
    jest.clearAllMocks();
    const { getDatabase } = require('../database');
    mockDb = getDatabase();
    repo = new DiaryRepository(mockDb);
  });

  describe('create', () => {
    it('inserts a diary entry into the database', () => {
      repo.create(mockEntry);
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO diary_entries'),
        expect.arrayContaining([mockEntry.id, mockEntry.foodId, mockEntry.date])
      );
    });
  });

  describe('findByDate', () => {
    it('returns all entries for a given date', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([
        {
          id: mockEntry.id,
          food_id: mockEntry.foodId,
          date: mockEntry.date,
          meal_type: mockEntry.mealType,
          quantity_g: mockEntry.quantityG,
          created_at: mockEntry.createdAt,
        },
      ]);
      const results = repo.findByDate('2026-04-08');
      expect(results).toHaveLength(1);
      expect(results[0]).toEqual(mockEntry);
    });

    it('returns an empty array when no entries exist for the date', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([]);
      const results = repo.findByDate('2026-01-01');
      expect(results).toHaveLength(0);
    });
  });

  describe('delete', () => {
    it('deletes a diary entry by id', () => {
      repo.delete(mockEntry.id);
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM diary_entries'),
        [mockEntry.id]
      );
    });
  });
});
```

- [ ] **Step 2: Run the test and confirm it fails**

```bash
npm test -- DiaryRepository
```

Expected: FAIL — `Cannot find module '../repositories/DiaryRepository'`

- [ ] **Step 3: Implement DiaryRepository**

```ts
// src/db/repositories/DiaryRepository.ts
import type { SQLiteDatabase } from 'expo-sqlite';
import type { DiaryEntry } from '@/types';

interface DiaryRow {
  id: string;
  food_id: string;
  date: string;
  meal_type: string;
  quantity_g: number;
  created_at: string;
}

function rowToEntry(row: DiaryRow): DiaryEntry {
  return {
    id: row.id,
    foodId: row.food_id,
    date: row.date,
    mealType: row.meal_type as DiaryEntry['mealType'],
    quantityG: row.quantity_g,
    createdAt: row.created_at,
  };
}

export class DiaryRepository {
  constructor(private db: SQLiteDatabase) {}

  create(entry: DiaryEntry): void {
    this.db.runSync(
      `INSERT INTO diary_entries
        (id, food_id, date, meal_type, quantity_g, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [entry.id, entry.foodId, entry.date, entry.mealType, entry.quantityG, entry.createdAt]
    );
  }

  findByDate(date: string): DiaryEntry[] {
    const rows = this.db.getAllSync<DiaryRow>(
      'SELECT * FROM diary_entries WHERE date = ? ORDER BY created_at ASC',
      [date]
    );
    return rows.map(rowToEntry);
  }

  delete(id: string): void {
    this.db.runSync('DELETE FROM diary_entries WHERE id = ?', [id]);
  }
}
```

- [ ] **Step 4: Run the test and confirm it passes**

```bash
npm test -- DiaryRepository
```

Expected: PASS — 3 tests passing.

- [ ] **Step 5: Commit**

```bash
git add src/db/repositories/DiaryRepository.ts src/db/__tests__/DiaryRepository.test.ts
git commit -m "feat: add DiaryRepository with date-based lookup"
```

---

## Task 8: Implement TargetsRepository

**Files:**

- Create: `src/db/repositories/TargetsRepository.ts`
- Create: `src/db/__tests__/TargetsRepository.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// src/db/__tests__/TargetsRepository.test.ts
import { TargetsRepository } from '../repositories/TargetsRepository';
import type { Target } from '@/types';

jest.mock('expo-sqlite', () => ({
  openDatabaseSync: () => ({
    execSync: jest.fn(),
    getFirstSync: jest.fn(),
    getAllSync: jest.fn(),
    runSync: jest.fn(),
  }),
}));

const mockTarget: Target = {
  id: 'target-1',
  calories: 2000,
  proteinG: 150,
  carbsG: 200,
  fatG: 65,
  effectiveFrom: '2026-04-01',
};

describe('TargetsRepository', () => {
  let repo: TargetsRepository;
  let mockDb: ReturnType<typeof import('expo-sqlite').openDatabaseSync>;

  beforeEach(() => {
    jest.clearAllMocks();
    const { getDatabase } = require('../database');
    mockDb = getDatabase();
    repo = new TargetsRepository(mockDb);
  });

  describe('save', () => {
    it('inserts a target into the database', () => {
      repo.save(mockTarget);
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO targets'),
        expect.arrayContaining([mockTarget.id, mockTarget.calories])
      );
    });
  });

  describe('findCurrent', () => {
    it('returns the most recent target effective on or before today', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue({
        id: mockTarget.id,
        calories: mockTarget.calories,
        protein_g: mockTarget.proteinG,
        carbs_g: mockTarget.carbsG,
        fat_g: mockTarget.fatG,
        effective_from: mockTarget.effectiveFrom,
      });
      const result = repo.findCurrent('2026-04-08');
      expect(result).toEqual(mockTarget);
    });

    it('returns null when no target exists', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue(null);
      const result = repo.findCurrent('2026-04-08');
      expect(result).toBeNull();
    });
  });
});
```

- [ ] **Step 2: Run the test and confirm it fails**

```bash
npm test -- TargetsRepository
```

Expected: FAIL — `Cannot find module '../repositories/TargetsRepository'`

- [ ] **Step 3: Implement TargetsRepository**

```ts
// src/db/repositories/TargetsRepository.ts
import type { SQLiteDatabase } from 'expo-sqlite';
import type { Target } from '@/types';

interface TargetRow {
  id: string;
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  effective_from: string;
}

function rowToTarget(row: TargetRow): Target {
  return {
    id: row.id,
    calories: row.calories,
    proteinG: row.protein_g,
    carbsG: row.carbs_g,
    fatG: row.fat_g,
    effectiveFrom: row.effective_from,
  };
}

export class TargetsRepository {
  constructor(private db: SQLiteDatabase) {}

  save(target: Target): void {
    this.db.runSync(
      `INSERT INTO targets
        (id, calories, protein_g, carbs_g, fat_g, effective_from)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        target.id,
        target.calories,
        target.proteinG,
        target.carbsG,
        target.fatG,
        target.effectiveFrom,
      ]
    );
  }

  findCurrent(date: string): Target | null {
    const row = this.db.getFirstSync<TargetRow>(
      `SELECT * FROM targets
       WHERE effective_from <= ?
       ORDER BY effective_from DESC
       LIMIT 1`,
      [date]
    );
    return row ? rowToTarget(row) : null;
  }
}
```

- [ ] **Step 4: Run the test and confirm it passes**

```bash
npm test -- TargetsRepository
```

Expected: PASS — 2 tests passing.

- [ ] **Step 5: Commit**

```bash
git add src/db/repositories/TargetsRepository.ts src/db/__tests__/TargetsRepository.test.ts
git commit -m "feat: add TargetsRepository"
```

---

## Task 9: Create HealthService abstraction

**Files:**

- Create: `src/services/health/HealthService.ts`
- Create: `src/services/health/AppleHealthService.ts`
- Create: `src/services/health/GoogleHealthService.ts`
- Create: `src/services/health/index.ts`
- Create: `src/services/health/__tests__/healthResolver.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// src/services/health/__tests__/healthResolver.test.ts
import { resolveHealthService } from '../index';
import { AppleHealthService } from '../AppleHealthService';
import { GoogleHealthService } from '../GoogleHealthService';

describe('resolveHealthService', () => {
  it('returns an AppleHealthService instance for ios', () => {
    const service = resolveHealthService('ios');
    expect(service).toBeInstanceOf(AppleHealthService);
  });

  it('returns a GoogleHealthService instance for android', () => {
    const service = resolveHealthService('android');
    expect(service).toBeInstanceOf(GoogleHealthService);
  });

  it('returns null for web', () => {
    const service = resolveHealthService('web');
    expect(service).toBeNull();
  });
});
```

- [ ] **Step 2: Run the test and confirm it fails**

```bash
npm test -- healthResolver
```

Expected: FAIL — `Cannot find module '../index'`

- [ ] **Step 3: Create the HealthService interface**

```ts
// src/services/health/HealthService.ts
import type { HealthReading } from '@/types';

export interface IHealthService {
  isAvailable(): Promise<boolean>;
  requestPermissions(): Promise<boolean>;
  getCaloriesBurned(date: string): Promise<HealthReading[]>;
}
```

- [ ] **Step 4: Create the AppleHealthService stub**

```ts
// src/services/health/AppleHealthService.ts
import type { IHealthService } from './HealthService';
import type { HealthReading } from '@/types';

export class AppleHealthService implements IHealthService {
  async isAvailable(): Promise<boolean> {
    // TODO (issue: fitness integration): implement via react-native-health
    return false;
  }

  async requestPermissions(): Promise<boolean> {
    // TODO (issue: fitness integration): implement via react-native-health
    return false;
  }

  async getCaloriesBurned(_date: string): Promise<HealthReading[]> {
    // TODO (issue: fitness integration): implement via react-native-health
    return [];
  }
}
```

- [ ] **Step 5: Create the GoogleHealthService stub**

```ts
// src/services/health/GoogleHealthService.ts
import type { IHealthService } from './HealthService';
import type { HealthReading } from '@/types';

export class GoogleHealthService implements IHealthService {
  async isAvailable(): Promise<boolean> {
    // TODO (issue: fitness integration): implement via react-native-health-connect
    return false;
  }

  async requestPermissions(): Promise<boolean> {
    // TODO (issue: fitness integration): implement via react-native-health-connect
    return false;
  }

  async getCaloriesBurned(_date: string): Promise<HealthReading[]> {
    // TODO (issue: fitness integration): implement via react-native-health-connect
    return [];
  }
}
```

- [ ] **Step 6: Create the platform resolver**

```ts
// src/services/health/index.ts
import { Platform } from 'react-native';
import { AppleHealthService } from './AppleHealthService';
import { GoogleHealthService } from './GoogleHealthService';
import type { IHealthService } from './HealthService';

export function resolveHealthService(platform: string): IHealthService | null {
  if (platform === 'ios') return new AppleHealthService();
  if (platform === 'android') return new GoogleHealthService();
  return null; // web — no health integration
}

export const healthService: IHealthService | null = resolveHealthService(Platform.OS);
export type { IHealthService };
```

- [ ] **Step 7: Run the test and confirm it passes**

```bash
npm test -- healthResolver
```

Expected: PASS — 3 tests passing.

- [ ] **Step 8: Commit**

```bash
git add src/services/health/
git commit -m "feat: add HealthService interface with iOS/Android platform resolver"
```

---

## Task 10: Create FoodSearchService abstraction

**Files:**

- Create: `src/services/food-search/FoodSearchService.ts`
- Create: `src/services/food-search/OpenFoodFactsService.ts`
- Create: `src/services/food-search/index.ts`
- Create: `src/services/food-search/__tests__/foodSearchResolver.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// src/services/food-search/__tests__/foodSearchResolver.test.ts
import { foodSearchService } from '../index';

describe('FoodSearchService', () => {
  it('exports a non-null food search service', () => {
    expect(foodSearchService).not.toBeNull();
  });

  it('exposes a search method', () => {
    expect(typeof foodSearchService.search).toBe('function');
  });
});
```

- [ ] **Step 2: Run the test and confirm it fails**

```bash
npm test -- foodSearchResolver
```

Expected: FAIL — `Cannot find module '../index'`

- [ ] **Step 3: Create the FoodSearchService interface**

```ts
// src/services/food-search/FoodSearchService.ts
import type { Food } from '@/types';

export interface IFoodSearchService {
  search(query: string): Promise<Food[]>;
  findByBarcode(barcode: string): Promise<Food | null>;
}
```

- [ ] **Step 4: Create the OpenFoodFactsService stub**

```ts
// src/services/food-search/OpenFoodFactsService.ts
import type { IFoodSearchService } from './FoodSearchService';
import type { Food } from '@/types';

export class OpenFoodFactsService implements IFoodSearchService {
  async search(_query: string): Promise<Food[]> {
    // TODO (issue: food search): implement Open Food Facts API integration
    return [];
  }

  async findByBarcode(_barcode: string): Promise<Food | null> {
    // TODO (issue: food search): implement barcode lookup via Open Food Facts
    return null;
  }
}
```

- [ ] **Step 5: Create the resolver**

```ts
// src/services/food-search/index.ts
import { OpenFoodFactsService } from './OpenFoodFactsService';
import type { IFoodSearchService } from './FoodSearchService';

export const foodSearchService: IFoodSearchService = new OpenFoodFactsService();
export type { IFoodSearchService };
```

- [ ] **Step 6: Run the test and confirm it passes**

```bash
npm test -- foodSearchResolver
```

Expected: PASS — 2 tests passing.

- [ ] **Step 7: Commit**

```bash
git add src/services/food-search/
git commit -m "feat: add FoodSearchService interface with Open Food Facts stub"
```

---

## Task 11: Create Zustand stores

**Files:**

- Create: `src/stores/foodStore.ts`
- Create: `src/stores/diaryStore.ts`
- Create: `src/stores/targetsStore.ts`

These stores hold UI state only. They call repositories for persistence.

- [ ] **Step 1: Create foodStore**

```ts
// src/stores/foodStore.ts
import { create } from 'zustand';
import { FoodRepository } from '@/db/repositories/FoodRepository';
import { getDatabase } from '@/db/database';
import type { Food } from '@/types';

interface FoodState {
  foods: Food[];
  loadFoods: () => void;
  addFood: (food: Food) => void;
  removeFood: (id: string) => void;
}

export const useFoodStore = create<FoodState>((set) => ({
  foods: [],
  loadFoods: () => {
    const repo = new FoodRepository(getDatabase());
    set({ foods: repo.findAll() });
  },
  addFood: (food) => {
    const repo = new FoodRepository(getDatabase());
    repo.create(food);
    set((state) => ({ foods: [...state.foods, food] }));
  },
  removeFood: (id) => {
    const repo = new FoodRepository(getDatabase());
    repo.delete(id);
    set((state) => ({ foods: state.foods.filter((f) => f.id !== id) }));
  },
}));
```

- [ ] **Step 2: Create diaryStore**

```ts
// src/stores/diaryStore.ts
import { create } from 'zustand';
import { DiaryRepository } from '@/db/repositories/DiaryRepository';
import { getDatabase } from '@/db/database';
import type { DiaryEntry } from '@/types';

interface DiaryState {
  entries: DiaryEntry[];
  selectedDate: string;
  loadEntriesForDate: (date: string) => void;
  addEntry: (entry: DiaryEntry) => void;
  removeEntry: (id: string) => void;
}

export const useDiaryStore = create<DiaryState>((set, get) => ({
  entries: [],
  selectedDate: new Date().toISOString().split('T')[0],
  loadEntriesForDate: (date) => {
    const repo = new DiaryRepository(getDatabase());
    set({ entries: repo.findByDate(date), selectedDate: date });
  },
  addEntry: (entry) => {
    const repo = new DiaryRepository(getDatabase());
    repo.create(entry);
    if (entry.date === get().selectedDate) {
      set((state) => ({ entries: [...state.entries, entry] }));
    }
  },
  removeEntry: (id) => {
    const repo = new DiaryRepository(getDatabase());
    repo.delete(id);
    set((state) => ({ entries: state.entries.filter((e) => e.id !== id) }));
  },
}));
```

- [ ] **Step 3: Create targetsStore**

```ts
// src/stores/targetsStore.ts
import { create } from 'zustand';
import { TargetsRepository } from '@/db/repositories/TargetsRepository';
import { getDatabase } from '@/db/database';
import type { Target } from '@/types';

interface TargetsState {
  currentTarget: Target | null;
  loadCurrentTarget: (date: string) => void;
  saveTarget: (target: Target) => void;
}

export const useTargetsStore = create<TargetsState>((set) => ({
  currentTarget: null,
  loadCurrentTarget: (date) => {
    const repo = new TargetsRepository(getDatabase());
    set({ currentTarget: repo.findCurrent(date) });
  },
  saveTarget: (target) => {
    const repo = new TargetsRepository(getDatabase());
    repo.save(target);
    set({ currentTarget: target });
  },
}));
```

- [ ] **Step 4: Confirm TypeScript compiles**

```bash
npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 5: Commit**

```bash
git add src/stores/
git commit -m "feat: add Zustand stores for food, diary, and targets"
```

---

## Task 12: Update setup.sh and run the full test suite

**Files:**

- Modify: `scripts/setup.sh`

- [ ] **Step 1: Update setup.sh to install dependencies on worktree creation**

```bash
#!/usr/bin/env bash
set -euo pipefail

echo "=== Environment Setup ==="
echo ""

npm install

echo ""
echo "=== Setup complete! ==="
```

- [ ] **Step 2: Run the full test suite**

```bash
npm test
```

Expected: All tests pass. Output should include:

```
Test Suites: 5 passed, 5 total
Tests:       X passed, X total
```

- [ ] **Step 3: Commit**

```bash
git add scripts/setup.sh
git commit -m "chore: add npm install to setup.sh"
```

---

## Task 13: Update CLAUDE.md with build commands

**Files:**

- Modify: `.claude/CLAUDE.md`

- [ ] **Step 1: Replace the Commands section**

In `.claude/CLAUDE.md`, replace:

```markdown
## Commands

No build/test/lint commands exist yet. Once the tech stack is chosen (#1) and the project is scaffolded (#2), update this section with:

- Install dependencies
- Run dev server
- Run tests (all and single)
- Lint and format
- Build for production
- Build Android APK
```

With:

```markdown
## Commands

- **Install dependencies**: `npm install`
- **Dev server (web)**: `npx expo start --web`
- **Dev server (all platforms)**: `npx expo start`
- **Run on Android**: `npx expo run:android`
- **Run on iOS**: `npx expo run:ios`
- **Run all tests**: `npm test`
- **Run a single test file**: `npm test -- <filename>`
- **Type check**: `npx tsc --noEmit`
- **Build Android APK (local)**: `eas build --platform android --local`
```

- [ ] **Step 2: Commit**

```bash
git add .claude/CLAUDE.md
git commit -m "docs: update CLAUDE.md with build and test commands"
```

---

_End of plan. This produces a running Expo app shell with the full layered architecture in place — repositories, service interfaces, and Zustand stores — ready for feature work in subsequent issues._
