const { createFixture, createBrandedFixture } = require('../store-screenshots/fixture');

const DEMO_FILENAME = 'calorie-tracker-app-store-demo-v8.json';
const BRANDED_DEMO_FILENAME = 'calorie-tracker-app-store-branded-demo-v8.json';

function createIosFixture(date) {
  const fixture = createFixture(date);
  fixture.burnEntries = fixture.burnEntries.map((entry) => ({
    ...entry,
    name: 'Evening walk',
    sourceType: 'manual',
    syncedAt: null,
    sourceName: null,
    syncDetails: [],
  }));
  return fixture;
}

module.exports = { createIosFixture, createBrandedFixture, DEMO_FILENAME, BRANDED_DEMO_FILENAME };
