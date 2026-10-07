import { getLocales } from 'expo-localization';

const en = {
  quickAdd: 'Quick',
  quickAddMeal: 'Recent',
  templates: 'Meals',
  scan: 'Scan',
  exercise: 'Exercise',
  quickAddAccessibility: 'Quick add calories',
  quickAddMealAccessibility: 'Recent meals',
  templatesAccessibility: 'Saved meals',
  scanAccessibility: 'Scan product barcode',
  exerciseAccessibility: 'Add exercise burn',
};

const catalogs = { en } as const;

export function getAddRadialMenuStrings(): typeof en {
  try {
    const languageCode = getLocales()[0]?.languageCode?.toLowerCase();
    return catalogs[languageCode as keyof typeof catalogs] ?? en;
  } catch {
    return en;
  }
}
