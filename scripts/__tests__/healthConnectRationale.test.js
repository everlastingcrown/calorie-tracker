const { describe, it, expect } = require('@jest/globals');
const {
  configureRationaleManifest,
  buildRationaleActivity,
} = require('../withHealthConnectRationale');
const copy = require('../../src/i18n/healthConnectDisclosure.en.json');
const config = require('../../app.json');

function fixture() {
  return {
    manifest: {
      application: [
        {
          $: { 'android:name': '.MainApplication' },
          activity: [
            {
              $: { 'android:name': '.MainActivity' },
              'intent-filter': [
                {
                  action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
                  category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
                },
                {
                  action: [
                    { $: { 'android:name': 'androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE' } },
                  ],
                },
              ],
            },
          ],
          'activity-alias': [
            {
              $: {
                'android:name': 'ViewPermissionUsageActivity',
                'android:targetActivity': '.MainActivity',
                'android:exported': 'true',
                'android:permission': 'android.permission.START_VIEW_PERMISSION_USAGE',
              },
              'intent-filter': [
                {
                  action: [
                    { $: { 'android:name': 'android.intent.action.VIEW_PERMISSION_USAGE' } },
                  ],
                  category: [
                    { $: { 'android:name': 'android.intent.category.HEALTH_PERMISSIONS' } },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

describe('Android Health Connect rationale', () => {
  it('routes both Android rationale entry points to the explanation, preserving the launcher and protected alias', () => {
    const manifest = configureRationaleManifest(fixture());
    configureRationaleManifest(manifest);
    const application = manifest.manifest.application[0];
    expect(application.activity).toHaveLength(2);
    expect(application.activity[0]['intent-filter']).toHaveLength(1);
    expect(application.activity[0]['intent-filter'][0].action[0].$['android:name']).toBe(
      'android.intent.action.MAIN'
    );
    expect(application.activity[1]['intent-filter'][0].action[0].$['android:name']).toBe(
      'androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE'
    );
    expect(application['activity-alias'][0].$).toMatchObject({
      'android:targetActivity': '.HealthConnectRationaleActivity',
      'android:permission': 'android.permission.START_VIEW_PERMISSION_USAGE',
    });
    expect(config.expo.plugins.indexOf('./scripts/withHealthConnectRationale')).toBeLessThan(
      config.expo.plugins.indexOf('expo-health-connect')
    );
  });

  it('builds the native rationale from every paragraph of the pre-prompt catalog', () => {
    const source = buildRationaleActivity('com.example.calorietracker');
    const literal = source.match(/text = ("Allow Calorie Tracker.*")/)[1];
    expect(JSON.parse(literal)).toBe(Object.values(copy).join('\n\n'));
    expect(copy.activeCalories).toMatch(/ActiveCaloriesBurned.*\n.+Your Diary.+so you can see/);
    expect(copy.totalCalories).toMatch(/TotalCaloriesBurned.*\n.+Your Diary.+so it reflects/);
    expect(copy.calculation).toContain('active and total calories side by side');
    expect(copy.calculation).toContain('how your calorie target adjustment is calculated');
    expect(source).toContain('setOnClickListener { finish() }');
  });
});
