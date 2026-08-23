const DEMO_TIME_ZONE = 'Australia/Brisbane';
const DEMO_FILENAME = 'calorie-tracker-play-store-demo-v6.json';
const BRANDED_DEMO_FILENAME = 'calorie-tracker-play-store-branded-demo-v3.json';

function currentDemoDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: DEMO_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const values = Object.fromEntries(
    parts.filter((part) => part.type !== 'literal').map((part) => [part.type, part.value])
  );
  return `${values.year}-${values.month}-${values.day}`;
}

function dateOffset(date, days) {
  const [year, month, day] = date.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day));
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

const DEMO_DATE = currentDemoDate();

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
  createdAt: null,
}));

const dayDetails = [
  [[1.4, 1.2, 1.8], 260],
  [[1.5, 1.3, 1.8], 380],
  [[1.4, 1.3, 1.9], 290],
  [[1.5, 1.4, 1.8], 410],
  [[1.6, 1.2, 1.9], 340],
  [[1.4, 1.4, 1.8], 275],
  // A realistic in-progress day: substantial breakfast and lunch, with dinner still to come.
  [[1.5, 2], 320],
];

function createFixture(demoDate = DEMO_DATE) {
  const days = dayDetails.map(([quantities, caloriesBurned], index) => [
    dateOffset(demoDate, index - (dayDetails.length - 1)),
    quantities,
    caloriesBurned,
  ]);
  const firstDate = days[0][0];
  const fixtureFoods = foods.map((food) => ({
    ...food,
    createdAt: `${firstDate}T06:00:00+10:00`,
  }));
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
    exportedAt: `${demoDate}T20:05:00+10:00`,
    foods: fixtureFoods,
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
        effectiveFrom: firstDate,
      },
    ],
    userProfile: null,
    mealCombos: [],
    mealComboItems: [],
    appPreferences: {
      units: 'imperial',
      measurementSystem: 'metric',
      theme: 'light',
      countryCode: 'AU',
      collapsedDiarySections: JSON.stringify(['saved_meals', 'quick_add_foods']),
      hiddenDiarySections: JSON.stringify(['dinner', 'snack']),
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

// Version 3 backups may contain external food rows. Keep these fictional products in a separate,
// screenshot-only merge fixture: current version 6 backups correctly reference installed database
// foods instead of copying them between devices.
function createBrandedFixture(demoDate = DEMO_DATE) {
  const createdAt = `${dateOffset(demoDate, -6)}T06:00:00+10:00`;
  const products = [
    ['berry-granola', 'Granola berry almond', 'Harbour Pantry', 438, 11, 61, 17, 45],
    ['honey-granola', 'Granola honey oat', 'Sunrise Table', 421, 9, 68, 13, 40],
    ['coconut-granola', 'Granola coconut seed', 'Banksia Kitchen', 465, 12, 54, 22, 45],
  ];

  return {
    version: 3,
    exportedAt: `${demoDate}T20:06:00+10:00`,
    foods: products.map(([id, name, brandName, calories, protein, carbs, fat, servingSizeG]) => ({
      id: `demo-branded-${id}`,
      name,
      caloriesPer100g: calories,
      proteinPer100g: protein,
      carbsPer100g: carbs,
      fatPer100g: fat,
      quality: 'high',
      servingSizeG,
      servingQuantity: 1,
      servingUnit: 'serving',
      servingDescription: `${servingSizeG} g serving`,
      servingWeightsG: { serving: servingSizeG },
      servingSizes: [
        {
          grams: servingSizeG,
          quantity: 1,
          unit: 'serving',
          description: `${servingSizeG} g serving`,
          source: 'package label',
          quality: 'high',
          confidence: 1,
        },
      ],
      barcode: null,
      source: 'branded_database',
      countryCode: 'AU',
      brandName,
      imageUrl: null,
      license: 'Fictional screenshot fixture',
      sourceUpdatedAt: `${demoDate}T05:00:00+10:00`,
      createdAt,
    })),
    diaryEntries: [],
    burnEntries: [],
    targets: [],
    userProfile: null,
    mealCombos: [],
    mealComboItems: [],
    appPreferences: null,
  };
}

module.exports = {
  BRANDED_DEMO_FILENAME,
  createBrandedFixture,
  createFixture,
  currentDemoDate,
  dateOffset,
  DEMO_DATE,
  DEMO_FILENAME,
  DEMO_TIME_ZONE,
};
