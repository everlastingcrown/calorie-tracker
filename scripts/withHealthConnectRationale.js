const fs = require('node:fs/promises');
const path = require('node:path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');
const copy = require('../src/i18n/healthConnectDisclosure.en.json');

const ACTIVITY = '.HealthConnectRationaleActivity';
const RATIONALE_ACTION = 'androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE';

function configureRationaleManifest(manifest) {
  const application = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
  const mainActivity = AndroidConfig.Manifest.getMainActivityOrThrow(manifest);
  // expo-health-connect registers both entry points on MainActivity by default.
  mainActivity['intent-filter'] = (mainActivity['intent-filter'] ?? []).filter(
    (filter) => !filter.action?.some((action) => action.$['android:name'] === RATIONALE_ACTION)
  );
  application.activity = (application.activity ?? []).filter(
    (activity) => activity.$['android:name'] !== ACTIVITY
  );
  application.activity.push({
    $: { 'android:name': ACTIVITY, 'android:exported': 'true' },
    'intent-filter': [
      {
        action: [{ $: { 'android:name': RATIONALE_ACTION } }],
        category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
      },
    ],
  });
  const alias = application['activity-alias']?.find(
    (activity) => activity.$['android:name'] === 'ViewPermissionUsageActivity'
  );
  if (!alias)
    throw new Error(
      'Register withHealthConnectRationale before expo-health-connect (mods run in reverse)'
    );
  alias.$['android:targetActivity'] = ACTIVITY;
  return manifest;
}

function buildRationaleActivity(packageName) {
  // The native explanation and React pre-prompt use the same English catalog.
  // Escape Kotlin string interpolation as well as ordinary string literals.
  const text = JSON.stringify(Object.values(copy).join('\n\n')).replace(/\$/g, '\\$');
  return `package ${packageName}

import android.app.Activity
import android.content.res.Configuration
import android.graphics.Color
import android.os.Bundle
import android.os.Build
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

class HealthConnectRationaleActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    val dark = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    setTheme(if (dark) android.R.style.Theme_DeviceDefault_NoActionBar else android.R.style.Theme_DeviceDefault_Light_NoActionBar)
    super.onCreate(savedInstanceState)
    val foreground = if (dark) Color.WHITE else Color.rgb(31, 41, 55)
    val background = if (dark) Color.rgb(17, 24, 39) else Color.WHITE
    val padding = (24 * resources.displayMetrics.density).toInt()
    val content = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(padding, padding, padding, padding)
      setBackgroundColor(background)
    }
    content.setOnApplyWindowInsetsListener { view, insets ->
      view.setPadding(padding + insets.systemWindowInsetLeft, padding + insets.systemWindowInsetTop, padding + insets.systemWindowInsetRight, padding + insets.systemWindowInsetBottom)
      insets
    }
    content.addView(TextView(this).apply {
      text = "Why Calorie Tracker needs calorie access"
      textSize = 22f
      setTextColor(foreground)
      if (Build.VERSION.SDK_INT >= 28) setAccessibilityHeading(true)
      setPadding(0, 0, 0, padding)
    })
    val explanation = TextView(this).apply {
      text = ${text}
      textSize = 16f
      setTextColor(foreground)
    }
    content.addView(ScrollView(this).apply { addView(explanation) }, LinearLayout.LayoutParams(-1, 0, 1f))
    content.addView(Button(this).apply {
      text = "Back to Health Connect"
      setOnClickListener { finish() }
    })
    setContentView(content)
  }
}
`;
}

function withHealthConnectRationale(config) {
  config = withAndroidManifest(config, (mod) => {
    mod.modResults = configureRationaleManifest(mod.modResults);
    return mod;
  });
  return withDangerousMod(config, [
    'android',
    async (mod) => {
      const packageName = mod.android.package;
      const directory = path.join(
        mod.modRequest.platformProjectRoot,
        'app/src/main/java',
        ...packageName.split('.')
      );
      await fs.mkdir(directory, { recursive: true });
      await fs.writeFile(
        path.join(directory, 'HealthConnectRationaleActivity.kt'),
        buildRationaleActivity(packageName)
      );
      return mod;
    },
  ]);
}

module.exports = withHealthConnectRationale;
module.exports.configureRationaleManifest = configureRationaleManifest;
module.exports.buildRationaleActivity = buildRationaleActivity;
