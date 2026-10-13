import { getLocales } from 'expo-localization';

const en = {
  introduction: 'Allow Calorie Tracker to read two kinds of calorie data from Health Connect:',
  activeCalories:
    'Active calories burned (ActiveCaloriesBurned)\nCalories from walking, exercise, and other movement, excluding calories burned at rest. Your Diary shows these in a synced exercise entry so you can see how much you burned through activity.',
  totalCalories:
    'Total calories burned (TotalCaloriesBurned)\nCalories from activity plus calories burned at rest. Your Diary uses this total to adjust your remaining calorie target so it reflects your daily burn.',
  calculation:
    'We use both together. Tap a synced exercise entry in your Diary to see active and total calories side by side and how your calorie target adjustment is calculated.',
  sync: 'While the app is active, it checks today’s calories about every ten minutes and when you return to the app.',
  storage:
    'Imported entries and source details stay on this device unless you choose a JSON export or an optional backup in Settings.',
};

const catalogs = { en } as const;

export function getHealthConnectDisclosureStrings(): typeof en {
  try {
    const languageCode = getLocales()[0]?.languageCode?.toLowerCase();
    return catalogs[languageCode as keyof typeof catalogs] ?? en;
  } catch {
    return en;
  }
}
