import { HELP_CATEGORIES } from '../HelpScreen';

const DOCUMENTED_FEATURES = [
  'food-logging',
  'quick-add-shortcuts',
  'saved-meals',
  'eat-again',
  'exercise',
  'diary-navigation',
  'food-search',
  'custom-foods',
  'branded-databases',
  'calorie-targets',
  'nutrition-summary',
  'history-trends',
  'health-connect',
  'cloud-sync',
  'json-backup',
  'csv-export',
  'display-preferences',
  'diary-flags',
  'meal-preferences',
  'android-widget',
  'local-privacy',
];

describe('HelpScreen', () => {
  it('maps every documented feature to a named category', () => {
    const categoriesByFeature = new Map(
      HELP_CATEGORIES.flatMap((category) =>
        category.entries.map((entry) => [entry.feature, category.title] as const)
      )
    );

    expect([...categoriesByFeature.keys()]).toEqual(DOCUMENTED_FEATURES);
    DOCUMENTED_FEATURES.forEach((feature) => {
      expect(categoriesByFeature.get(feature)).toEqual(expect.any(String));
    });
  });

  it('uses concise entries under named jump-list categories', () => {
    expect(HELP_CATEGORIES.map(({ title }) => title)).toEqual([
      'Diary',
      'Foods',
      'Goals & insights',
      'Sync & data',
      'Settings & privacy',
    ]);
    HELP_CATEGORIES.forEach((category) => {
      expect(category.summary.length).toBeLessThan(90);
      category.entries.forEach((entry) => {
        expect(entry.description.length).toBeLessThan(240);
      });
    });
  });

  it('provides relevant screen links for actionable topics', () => {
    const routes = HELP_CATEGORIES.flatMap((category) =>
      category.entries.flatMap((entry) => (entry.action ? [entry.action.route] : []))
    );

    expect(routes).toEqual(
      expect.arrayContaining([
        '/',
        '/history',
        '/settings',
        '/settings/data-sources',
        '/settings/diary-export',
      ])
    );
  });
});
