const DEMO_DATE = '2026-08-20';
const DEMO_FILENAME = 'calorie-tracker-play-store-demo-v6.json';

const foods = [
  ['rolled-oats-bowl', 'Rolled oats bowl', 350, 14, 58, 8],
  ['chicken-salad', 'Chicken salad', 450, 42, 28, 18],
  ['vegetable-pasta', 'Vegetable pasta', 550, 22, 78, 17],
  ['grilled-chicken', 'Grilled chicken breast', 165, 31, 0, 3.6],
  ['chicken-rice-bowl', 'Chicken rice bowl', 520, 38, 62, 13],
  ['yoghurt-fruit', 'Yoghurt with fruit', 280, 17, 40, 6],
].map(([id, name, calories, protein, carbs, fat]) => ({
  id: `demo-${id}`,
  name,
  caloriesPer100g: calories,
  proteinPer100g: protein,
  carbsPer100g: carbs,
  fatPer100g: fat,
  quality: 'high',
  servingSizeG: 100,
  servingQuantity: 1,
  servingUnit: 'serving',
  servingDescription: '1 serving',
  servingWeightsG: { serving: 100 },
  servingSizes: [
    {
      grams: 100,
      quantity: 1,
      unit: 'serving',
      description: '1 serving',
      source: 'recipe estimate',
      quality: 'high',
      confidence: 1,
    },
  ],
  barcode: null,
  source: 'user',
  countryCode: null,
  brandName: null,
  imageUrl: null,
  license: null,
  sourceUpdatedAt: null,
  createdAt: '2026-08-14T06:00:00+10:00',
}));

const days = [
  ['2026-08-14', [0.9, 0.9, 0.95], 260],
  ['2026-08-15', [1.05, 0.95, 1], 380],
  ['2026-08-16', [1, 1.1, 0.9], 290],
  ['2026-08-17', [0.95, 1, 1.05], 410],
  ['2026-08-18', [1.1, 0.9, 1], 340],
  ['2026-08-19', [1, 1.05, 0.95], 275],
  [DEMO_DATE, [1, 1, 1], 320],
];

function createFixture() {
  const mealTypes = ['breakfast', 'lunch', 'dinner'];
  const diaryEntries = days.flatMap(([date, quantities]) =>
    quantities.map((quantity, index) => ({
      id: `demo-entry-${date}-${mealTypes[index]}`,
      foodId: foods[index].id,
      date,
      mealType: mealTypes[index],
      quantityG: quantity * 100,
      servingQuantity: quantity,
      servingUnit: 'serving',
      createdAt: `${date}T${['07:30:00', '12:20:00', '18:40:00'][index]}+10:00`,
    }))
  );
  const burnEntries = days.map(([date, , caloriesBurned]) => ({
    id: `demo-burn-${date}`,
    name: date === DEMO_DATE ? 'Health Connect active calories' : 'Active calories',
    date,
    durationMinutes: 45,
    caloriesBurned,
    createdAt: `${date}T19:30:00+10:00`,
    sourceType: 'synced_active_calories',
    syncedAt: `${date}T20:00:00+10:00`,
    sourceName: 'Health Connect',
    syncDetails: [
      {
        recordType: 'ActiveCaloriesBurnedRecord',
        startTime: `${date}T18:45:00+10:00`,
        endTime: `${date}T19:30:00+10:00`,
        calories: caloriesBurned,
        source: 'Health Connect',
        modifiedAt: `${date}T20:00:00+10:00`,
        usedInImport: true,
      },
    ],
  }));

  return {
    version: 6,
    exportedAt: '2026-08-20T20:05:00+10:00',
    foods,
    foodReferences: [],
    diaryEntries,
    burnEntries,
    deletedHealthBurnEntries: [],
    targets: [
      {
        id: 'demo-target-2100',
        calories: 2100,
        maintenanceCalories: null,
        macroTargetMode: 'grams',
        proteinG: 125,
        carbsG: 240,
        fatG: 70,
        proteinPercent: null,
        carbsPercent: null,
        fatPercent: null,
        effectiveFrom: '2026-08-14',
      },
    ],
    userProfile: null,
    mealCombos: [],
    mealComboItems: [],
    appPreferences: {
      units: 'metric',
      measurementSystem: 'metric',
      theme: 'light',
      countryCode: 'AU',
      collapsedDiarySections: JSON.stringify(['saved_meals', 'quick_add']),
      hiddenDiarySections: JSON.stringify(['snack']),
      showEatAgainSuggestions: 'false',
      mealReminderEnabled: 'false',
      mealReminderTime: '20:00',
      preferredHealthSource: null,
      mealTypeTimeBuckets: JSON.stringify([
        { startTime: '00:00', endTime: '10:00', mealType: 'breakfast' },
        { startTime: '10:00', endTime: '14:00', mealType: 'lunch' },
        { startTime: '17:00', endTime: '21:00', mealType: 'dinner' },
      ]),
      favoriteFoodIds: JSON.stringify([]),
      hiddenRecentFoodIds: JSON.stringify([]),
    },
  };
}

module.exports = { createFixture, DEMO_DATE, DEMO_FILENAME };
