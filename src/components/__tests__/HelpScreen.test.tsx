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
  'health-sync-refresh',
  'cloud-sync',
  'json-backup',
  'backup-food-review',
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

  it('describes cloud sync without unrelated platform backup details', () => {
    const cloudSync = HELP_CATEGORIES.flatMap(({ entries }) => entries).find(
      ({ feature }) => feature === 'cloud-sync'
    );

    expect(cloudSync?.description).toContain('Google Drive on supported devices');
    expect(cloudSync?.description).toContain('warns you before replacing a changed backup');
    expect(cloudSync?.description).not.toContain('iOS v1');
    expect(cloudSync?.description).not.toContain('manual JSON export');
    expect(cloudSync?.description).not.toContain('iCloud Drive');
    expect(cloudSync?.description).not.toContain('OneDrive');
  });

  it('provides relevant screen links for actionable topics', () => {
    const routes = HELP_CATEGORIES.flatMap((category) =>
      category.entries.flatMap((entry) => (entry.action ? [entry.action.route] : []))
    );

    expect(routes).toEqual(
      expect.arrayContaining([
        '/',
        '/history',
        '/settings/display',
        '/settings/goals',
        '/settings/diary',
        '/settings/sync',
        '/settings/integrations',
        '/settings/about',
        '/settings/data-sources',
      ])
    );
  });
  it('targets the focused settings routes for settings help actions', () => {
    const routesByFeature = new Map(
      HELP_CATEGORIES.flatMap((category) =>
        category.entries.map((entry) => [entry.feature, entry.action?.route] as const)
      )
    );

    expect(routesByFeature.get('calorie-targets')).toBe('/settings/goals');
    expect(routesByFeature.get('health-connect')).toBe('/settings/integrations');
    expect(routesByFeature.get('health-sync-refresh')).toBe('/settings/health-sync-help');
    expect(routesByFeature.get('cloud-sync')).toBe('/settings/sync');
    expect(routesByFeature.get('json-backup')).toBe('/settings/sync');
    expect(routesByFeature.get('display-preferences')).toBe('/settings/display');
    expect(routesByFeature.get('diary-flags')).toBe('/settings/diary');
    expect(routesByFeature.get('meal-preferences')).toBe('/settings/diary');
    expect(routesByFeature.get('local-privacy')).toBe('/settings/about');
  });
});
