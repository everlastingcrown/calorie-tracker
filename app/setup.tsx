import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import {
  BrandedFoodDatabaseService,
  isBrandedFoodDatabaseInstallCancelledError,
  type BrandedFoodDatabaseManifestItem,
  type BrandedFoodDatabaseProgress,
} from '@/services/food-database';
import { useFoodStore } from '@/stores/foodStore';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { useTargetsStore } from '@/stores/targetsStore';
import {
  formatInstallProgressLabel,
  progressPercent,
  showInstallActivityIndicator,
} from '@/utils/brandedFoodDatabaseProgress';
import { localDateString } from '@/utils/date';
import {
  calculateGoalTargetCalories,
  inchesToCm,
  poundsToKg,
  type TargetCalculatorActivity,
  type TargetCalculatorGoal,
  type TargetCalculatorResult,
  type TargetCalculatorSex,
} from '@/utils/calorieTargets';
import { ACTIVITY_OPTIONS, SEX_OPTIONS } from '@/components/settings/settingsOptions';
import type { Target } from '@/types';

const GOAL_OPTIONS: Array<{ value: TargetCalculatorGoal; label: string }> = [
  { value: 'maintain', label: 'Maintain' },
  { value: 'lose', label: 'Lose' },
  { value: 'gain', label: 'Gain' },
];

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function SmoothProgressFill({ percent }: { percent: number }) {
  const [animatedPercent] = useState(() => new Animated.Value(percent));

  useEffect(() => {
    Animated.timing(animatedPercent, {
      toValue: percent,
      duration: 100,
      useNativeDriver: false,
    }).start();
  }, [animatedPercent, percent]);

  return (
    <Animated.View
      className="h-2 rounded-full"
      style={{
        backgroundColor: '#10b981',
        width: animatedPercent.interpolate({
          inputRange: [0, 100],
          outputRange: ['0%', '100%'],
        }),
      }}
    />
  );
}

function normaliseCountryCode(countryCode: string | null | undefined): string | null {
  const normalised = countryCode?.trim().toUpperCase();
  return normalised && /^[A-Z]{2}$/.test(normalised) ? normalised : null;
}

export function findSuggestedBrandedDatabase(
  databases: BrandedFoodDatabaseManifestItem[],
  countryCode: string | null | undefined
): BrandedFoodDatabaseManifestItem | null {
  const normalisedCountryCode = normaliseCountryCode(countryCode);
  if (!normalisedCountryCode) return null;
  return (
    databases.find(
      (database) => normaliseCountryCode(database.countryCode) === normalisedCountryCode
    ) ?? null
  );
}

export function formatSetupDatabaseSize(sizeBytes?: number | null): string | null {
  if (!sizeBytes || sizeBytes <= 0) return null;
  if (sizeBytes < 1024) return `${sizeBytes} B`;
  const kb = sizeBytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 10 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 10 ? 0 : 1)} MB`;
}

export default function SetupScreen() {
  const { isDark } = useResolvedTheme();
  const brandedDatabaseService = useMemo(() => new BrandedFoodDatabaseService(), []);
  const completeOnboarding = useOnboardingStore((state) => state.completeOnboarding);
  const saveTarget = useTargetsStore((state) => state.saveTarget);
  const preferences = usePreferencesStore((state) => state.preferences);
  const countryCode = preferences.countryCode;
  const [targetInput, setTargetInput] = useState('2000');
  const [calculatorWeight, setCalculatorWeight] = useState('');
  const [calculatorHeightCm, setCalculatorHeightCm] = useState('');
  const [calculatorHeightFt, setCalculatorHeightFt] = useState('');
  const [calculatorHeightIn, setCalculatorHeightIn] = useState('');
  const [calculatorAge, setCalculatorAge] = useState('');
  const [calculatorSex, setCalculatorSex] = useState<TargetCalculatorSex>('female');
  const [calculatorActivity, setCalculatorActivity] =
    useState<TargetCalculatorActivity>('moderate');
  const [calculatorGoal, setCalculatorGoal] = useState<TargetCalculatorGoal>('maintain');
  const [calculatorResult, setCalculatorResult] = useState<TargetCalculatorResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [suggestedDatabase, setSuggestedDatabase] =
    useState<BrandedFoodDatabaseManifestItem | null>(null);
  const [databaseStatus, setDatabaseStatus] = useState<
    'idle' | 'loading' | 'ready' | 'unavailable' | 'skipped' | 'installed' | 'error'
  >('idle');
  const [databaseError, setDatabaseError] = useState<string | null>(null);
  const [databaseRequestKey, setDatabaseRequestKey] = useState(0);
  const [installingDatabase, setInstallingDatabase] = useState(false);
  const [installProgress, setInstallProgress] = useState<BrandedFoodDatabaseProgress | null>(null);
  const installAbortController = useRef<AbortController | null>(null);

  const backgroundColor = isDark ? '#111827' : '#f9fafb';
  const cardStyle = {
    backgroundColor: isDark ? '#1f2937' : '#ffffff',
    borderColor: isDark ? '#374151' : '#e5e7eb',
  };
  const titleColor = isDark ? '#f9fafb' : '#111827';
  const labelColor = isDark ? '#d1d5db' : '#4b5563';
  const mutedColor = isDark ? '#9ca3af' : '#6b7280';
  const suggestedDatabaseSize = formatSetupDatabaseSize(suggestedDatabase?.sizeBytes);
  const suggestedDatabaseFoodCount =
    suggestedDatabase?.foodCount === undefined
      ? 'packaged foods'
      : `${suggestedDatabase.foodCount.toLocaleString()} packaged foods`;
  const installPercent = installingDatabase ? progressPercent(installProgress) : null;
  const installProgressLabel = formatInstallProgressLabel(installProgress);
  const isExtracting = installProgress?.stage === 'extracting';
  const showInstallActivity = installingDatabase && showInstallActivityIndicator(installProgress);
  const usesMetricBodyUnits = preferences.measurementSystem === 'metric';
  const inputStyle = {
    color: titleColor,
    borderColor: cardStyle.borderColor,
    backgroundColor: isDark ? '#111827' : '#f9fafb',
  };

  useEffect(() => {
    let isMounted = true;
    const normalisedCountryCode = normaliseCountryCode(countryCode);

    void Promise.resolve().then(() => {
      if (!isMounted) return;

      if (!normalisedCountryCode) {
        setDatabaseStatus('unavailable');
        setSuggestedDatabase(null);
        return;
      }

      setDatabaseStatus('loading');
      setDatabaseError(null);
      setSuggestedDatabase(null);
      void brandedDatabaseService
        .fetchManifest()
        .then((manifest) => {
          if (!isMounted) return;
          const database = findSuggestedBrandedDatabase(manifest.databases, normalisedCountryCode);
          setSuggestedDatabase(database);
          setDatabaseStatus(database ? 'ready' : 'unavailable');
        })
        .catch((error) => {
          if (!isMounted) return;
          setDatabaseError(
            error instanceof Error ? error.message : 'Could not load branded food database.'
          );
          setDatabaseStatus('error');
        });
    });

    return () => {
      isMounted = false;
    };
  }, [brandedDatabaseService, countryCode, databaseRequestKey]);

  async function downloadSuggestedDatabase() {
    if (!suggestedDatabase) return;

    const abortController = new AbortController();
    installAbortController.current = abortController;
    setInstallingDatabase(true);
    setDatabaseError(null);
    setInstallProgress(null);
    try {
      await brandedDatabaseService.install(suggestedDatabase, setInstallProgress, {
        signal: abortController.signal,
      });
      // Search reads the newly installed rows directly from SQLite. Avoid loading the entire food
      // table into JS while the large install payload is still being released from memory.
      useFoodStore.getState().loadFrequentAndRecent();
      setDatabaseStatus('installed');
    } catch (error) {
      if (isBrandedFoodDatabaseInstallCancelledError(error)) {
        setDatabaseStatus('ready');
        return;
      }
      setDatabaseError(error instanceof Error ? error.message : 'Could not install database.');
      setDatabaseStatus('error');
    } finally {
      if (installAbortController.current === abortController) {
        installAbortController.current = null;
      }
      setInstallingDatabase(false);
      setInstallProgress(null);
    }
  }

  function cancelDatabaseInstall() {
    installAbortController.current?.abort();
  }

  function updateCalculatorInput(setValue: (value: string) => void, value: string) {
    setValue(value);
    setCalculatorResult(null);
  }

  function calculateSuggestedTarget() {
    const weight = Number.parseFloat(calculatorWeight.trim());
    const age = Number.parseFloat(calculatorAge.trim());
    const heightCmInput = Number.parseFloat(calculatorHeightCm.trim());
    const heightFt = Number.parseFloat(calculatorHeightFt.trim() || '0');
    const heightIn = Number.parseFloat(calculatorHeightIn.trim() || '0');
    const heightCm = usesMetricBodyUnits
      ? heightCmInput
      : Number.isFinite(heightFt) && Number.isFinite(heightIn) && heightFt >= 0 && heightIn >= 0
        ? inchesToCm(heightFt * 12 + heightIn)
        : Number.NaN;

    if (
      !Number.isFinite(weight) ||
      weight <= 0 ||
      !Number.isFinite(heightCm) ||
      heightCm <= 0 ||
      !Number.isFinite(age) ||
      age < 13 ||
      age > 120
    ) {
      Alert.alert(
        'Invalid estimator values',
        'Enter a valid weight and height, and an age between 13 and 120.'
      );
      return;
    }

    const result = calculateGoalTargetCalories({
      weightKg: usesMetricBodyUnits ? weight : poundsToKg(weight),
      heightCm,
      age,
      sex: calculatorSex,
      activity: calculatorActivity,
      goal: calculatorGoal,
    });
    setCalculatorResult(result);
    setTargetInput(result.targetCalories.toString());
  }

  async function finishSetup() {
    const calories = parseInt(targetInput, 10);
    if (!Number.isFinite(calories) || calories <= 0) {
      Alert.alert('Invalid value', 'Enter a daily calorie target greater than 0.');
      return;
    }

    setSaving(true);
    try {
      const target: Target = {
        id: generateId(),
        calories,
        proteinG: null,
        carbsG: null,
        fatG: null,
        maintenanceCalories: calculatorResult?.tdee ?? null,
        effectiveFrom: localDateString(),
      };
      saveTarget(target);
      await completeOnboarding();
      router.replace('/(tabs)');
    } catch {
      Alert.alert('Setup not saved', 'Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView
      className="flex-1"
      style={{ backgroundColor }}
      accessibilityLabel="First run onboarding"
    >
      <ScrollView className="flex-1" contentContainerClassName="px-6 pt-8 pb-10">
        <Text className="text-xs font-semibold text-emerald-600 uppercase">Welcome</Text>
        <Text className="text-4xl font-bold mt-2" style={{ color: titleColor }}>
          Calorie Tracker
        </Text>
        <Text className="text-base mt-3" style={{ color: mutedColor }}>
          Set the basics once, then start logging meals without an account or network dependency.
        </Text>

        <View className="mt-7 rounded-lg border px-4 py-4" style={cardStyle}>
          <Text className="text-xs font-semibold text-emerald-600 uppercase">Step 1</Text>
          <Text className="text-xl font-bold mt-1" style={{ color: titleColor }}>
            Choose your daily target
          </Text>
          <Text className="text-sm mt-2" style={{ color: labelColor }}>
            This becomes the calorie goal shown in your diary. You can change it later in Settings.
          </Text>
          <TextInput
            value={targetInput}
            onChangeText={setTargetInput}
            keyboardType="numeric"
            className="mt-4 rounded-lg border px-4 py-3 text-lg"
            style={inputStyle}
            accessibilityLabel="Onboarding daily calorie target input"
          />
          <View className="mt-5 border-t pt-4" style={{ borderColor: cardStyle.borderColor }}>
            <Text className="text-base font-semibold" style={{ color: titleColor }}>
              Estimate from body metrics (optional)
            </Text>
            <Text className="text-sm mt-1 mb-3" style={{ color: mutedColor }}>
              Uses Mifflin-St Jeor. Nothing entered here leaves this device.
            </Text>
            <View className="flex-row mb-3">
              <View className="flex-1 mr-1">
                <Text className="text-xs mb-1" style={{ color: mutedColor }}>
                  Weight ({usesMetricBodyUnits ? 'kg' : 'lb'})
                </Text>
                <TextInput
                  value={calculatorWeight}
                  onChangeText={(value) => updateCalculatorInput(setCalculatorWeight, value)}
                  keyboardType="numeric"
                  className="rounded-lg border px-3 py-3"
                  style={inputStyle}
                  accessibilityLabel="Onboarding calculator weight input"
                />
              </View>
              <View className="flex-1 ml-1">
                <Text className="text-xs mb-1" style={{ color: mutedColor }}>
                  Age
                </Text>
                <TextInput
                  value={calculatorAge}
                  onChangeText={(value) => updateCalculatorInput(setCalculatorAge, value)}
                  keyboardType="numeric"
                  className="rounded-lg border px-3 py-3"
                  style={inputStyle}
                  accessibilityLabel="Onboarding calculator age input"
                />
              </View>
            </View>
            {usesMetricBodyUnits ? (
              <View className="mb-3">
                <Text className="text-xs mb-1" style={{ color: mutedColor }}>
                  Height (cm)
                </Text>
                <TextInput
                  value={calculatorHeightCm}
                  onChangeText={(value) => updateCalculatorInput(setCalculatorHeightCm, value)}
                  keyboardType="numeric"
                  className="rounded-lg border px-3 py-3"
                  style={inputStyle}
                  accessibilityLabel="Onboarding calculator height centimeters input"
                />
              </View>
            ) : (
              <View className="flex-row mb-3">
                <View className="flex-1 mr-1">
                  <Text className="text-xs mb-1" style={{ color: mutedColor }}>
                    Height (ft)
                  </Text>
                  <TextInput
                    value={calculatorHeightFt}
                    onChangeText={(value) => updateCalculatorInput(setCalculatorHeightFt, value)}
                    keyboardType="numeric"
                    className="rounded-lg border px-3 py-3"
                    style={inputStyle}
                    accessibilityLabel="Onboarding calculator height feet input"
                  />
                </View>
                <View className="flex-1 ml-1">
                  <Text className="text-xs mb-1" style={{ color: mutedColor }}>
                    Height (in)
                  </Text>
                  <TextInput
                    value={calculatorHeightIn}
                    onChangeText={(value) => updateCalculatorInput(setCalculatorHeightIn, value)}
                    keyboardType="numeric"
                    className="rounded-lg border px-3 py-3"
                    style={inputStyle}
                    accessibilityLabel="Onboarding calculator height inches input"
                  />
                </View>
              </View>
            )}
            <Text className="text-xs mb-1" style={{ color: mutedColor }}>
              Sex used by the equation
            </Text>
            <View className="flex-row mb-3">
              {SEX_OPTIONS.map((option) => (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    setCalculatorSex(option.value);
                    setCalculatorResult(null);
                  }}
                  className={`flex-1 rounded-lg border px-3 py-2 ${option.value === 'male' ? 'mr-1' : 'ml-1'}`}
                  style={{
                    backgroundColor:
                      calculatorSex === option.value ? '#059669' : inputStyle.backgroundColor,
                    borderColor: calculatorSex === option.value ? '#059669' : cardStyle.borderColor,
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Onboarding calculator sex ${option.label}`}
                >
                  <Text
                    className="font-semibold text-center"
                    style={{ color: calculatorSex === option.value ? '#ffffff' : titleColor }}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text className="text-xs mb-1" style={{ color: mutedColor }}>
              Activity level
            </Text>
            <View className="flex-row flex-wrap mb-2">
              {ACTIVITY_OPTIONS.map((option) => (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    setCalculatorActivity(option.value);
                    setCalculatorResult(null);
                  }}
                  className="rounded-lg border px-3 py-2 mr-2 mb-2"
                  style={{
                    backgroundColor:
                      calculatorActivity === option.value ? '#059669' : inputStyle.backgroundColor,
                    borderColor:
                      calculatorActivity === option.value ? '#059669' : cardStyle.borderColor,
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Onboarding calculator activity ${option.label}`}
                >
                  <Text
                    className="font-semibold"
                    style={{ color: calculatorActivity === option.value ? '#ffffff' : titleColor }}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text className="text-xs mb-1" style={{ color: mutedColor }}>
              Goal
            </Text>
            <View className="flex-row mb-3">
              {GOAL_OPTIONS.map((option, index) => (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    setCalculatorGoal(option.value);
                    setCalculatorResult(null);
                  }}
                  className={`flex-1 rounded-lg border px-2 py-2 ${index > 0 ? 'ml-2' : ''}`}
                  style={{
                    backgroundColor:
                      calculatorGoal === option.value ? '#059669' : inputStyle.backgroundColor,
                    borderColor:
                      calculatorGoal === option.value ? '#059669' : cardStyle.borderColor,
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Onboarding goal ${option.label} weight`}
                >
                  <Text
                    className="font-semibold text-center"
                    style={{ color: calculatorGoal === option.value ? '#ffffff' : titleColor }}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              onPress={calculateSuggestedTarget}
              className="rounded-lg px-4 py-3 items-center"
              style={{ backgroundColor: '#059669' }}
              accessibilityRole="button"
              accessibilityLabel="Estimate onboarding calorie target"
            >
              <Text className="text-white font-semibold">Estimate target</Text>
            </Pressable>
            {calculatorResult ? (
              <View className="mt-3 rounded-lg border px-3 py-3" style={inputStyle}>
                <Text className="font-semibold" style={{ color: titleColor }}>
                  Suggested target: {calculatorResult.targetCalories} kcal/day
                </Text>
                <Text className="text-xs mt-1" style={{ color: mutedColor }}>
                  Maintenance {calculatorResult.tdee} kcal/day · Adjustment{' '}
                  {calculatorResult.dailyAdjustment > 0 ? '+' : ''}
                  {calculatorResult.dailyAdjustment} kcal/day
                </Text>
                <Text className="text-xs mt-1" style={{ color: mutedColor }}>
                  Applied above. You can edit the daily target before continuing.
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <View className="mt-4 rounded-lg border px-4 py-4" style={cardStyle}>
          <Text className="text-xs font-semibold text-emerald-600 uppercase">Step 2</Text>
          <Text className="text-xl font-bold mt-1" style={{ color: titleColor }}>
            Add branded foods for packaged items
          </Text>
          {databaseStatus === 'loading' ? (
            <Text className="text-sm mt-2" style={{ color: labelColor }}>
              Checking for the recommended branded database...
            </Text>
          ) : null}
          {suggestedDatabase && (databaseStatus === 'ready' || installingDatabase) ? (
            <View>
              <Text className="text-sm mt-2" style={{ color: labelColor }}>
                Download the {suggestedDatabase.countryName} branded database now for faster
                packaged-food lookup. It adds {suggestedDatabaseFoodCount}
                {suggestedDatabaseSize ? ` and is ${suggestedDatabaseSize}` : ''}.
              </Text>
              {installingDatabase ? (
                <View className="mt-4">
                  {showInstallActivity ? (
                    <View className="flex-row items-center mb-3">
                      <ActivityIndicator
                        size="small"
                        color="#10b981"
                        accessibilityLabel="Onboarding database install active"
                      />
                      <Text className="text-sm ml-2" style={{ color: labelColor }}>
                        Still working - this can take a moment.
                      </Text>
                    </View>
                  ) : null}
                  {isExtracting ? (
                    <View className="mb-3">
                      <Text className="text-sm font-semibold mb-2" style={{ color: titleColor }}>
                        Download complete
                      </Text>
                      <View
                        className="h-2 rounded-full overflow-hidden"
                        style={{ backgroundColor: isDark ? '#374151' : '#e5e7eb' }}
                        accessibilityRole="progressbar"
                        accessibilityLabel={`${suggestedDatabase.countryName} onboarding database download progress`}
                        accessibilityValue={{
                          min: 0,
                          max: 100,
                          now: 100,
                          text: 'Download complete',
                        }}
                        testID={`onboarding-download-progress-${suggestedDatabase.id}`}
                      >
                        <View
                          className="h-2 rounded-full"
                          style={{ backgroundColor: '#10b981', width: '100%' }}
                        />
                      </View>
                    </View>
                  ) : null}
                  <Text className="text-sm font-semibold mb-2" style={{ color: titleColor }}>
                    {installProgressLabel}
                  </Text>
                  {installPercent !== null ? (
                    <View
                      className="h-2 rounded-full overflow-hidden"
                      style={{ backgroundColor: isDark ? '#374151' : '#e5e7eb' }}
                      accessibilityRole="progressbar"
                      accessibilityLabel={`${suggestedDatabase.countryName} onboarding database ${
                        isExtracting ? 'extraction' : 'download'
                      } progress`}
                      accessibilityValue={{
                        min: 0,
                        max: 100,
                        now: installPercent,
                        text: installProgressLabel,
                      }}
                      testID={`onboarding-${isExtracting ? 'extraction' : 'download'}-progress-${
                        suggestedDatabase.id
                      }`}
                    >
                      <SmoothProgressFill
                        key={isExtracting ? 'extraction' : 'download'}
                        percent={installPercent}
                      />
                    </View>
                  ) : null}
                  <Pressable
                    onPress={cancelDatabaseInstall}
                    className="mt-4 rounded-lg border px-4 py-3 items-center"
                    style={{ borderColor: cardStyle.borderColor }}
                    accessibilityRole="button"
                    accessibilityLabel="Cancel onboarding branded database install"
                  >
                    <Text className="font-semibold text-sm" style={{ color: labelColor }}>
                      Cancel
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <View className="mt-4 flex-row">
                  <Pressable
                    onPress={() => void downloadSuggestedDatabase()}
                    className="rounded-lg px-4 py-3 items-center flex-1 mr-2"
                    style={{ backgroundColor: '#059669' }}
                    accessibilityRole="button"
                    accessibilityLabel={`Download ${suggestedDatabase.countryName} branded food database now`}
                  >
                    <Text className="text-white font-semibold text-sm">Download now</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setDatabaseStatus('skipped')}
                    className="rounded-lg border px-4 py-3 items-center flex-1 ml-2"
                    style={{ borderColor: cardStyle.borderColor }}
                    accessibilityRole="button"
                    accessibilityLabel="Skip branded database download"
                  >
                    <Text className="font-semibold text-sm" style={{ color: labelColor }}>
                      Skip for now
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          ) : null}
          {databaseStatus === 'installed' ? (
            <Text className="text-sm mt-2" style={{ color: labelColor }}>
              {suggestedDatabase?.countryName} branded foods are installed and ready for offline
              search.
            </Text>
          ) : null}
          {databaseStatus === 'skipped' || databaseStatus === 'unavailable' ? (
            <Text className="text-sm mt-2" style={{ color: labelColor }}>
              The bundled foods work offline. You can download branded databases later from
              Settings, under Food Database.
            </Text>
          ) : null}
          {databaseStatus === 'error' ? (
            <View>
              <Text className="text-sm mt-2" style={{ color: labelColor }}>
                The bundled foods work offline. You can retry branded database downloads later from
                Settings, under Food Database.
              </Text>
              {databaseError ? (
                <Text className="text-xs mt-2" style={{ color: '#dc2626' }}>
                  {databaseError}
                </Text>
              ) : null}
              <Pressable
                onPress={() =>
                  suggestedDatabase
                    ? void downloadSuggestedDatabase()
                    : setDatabaseRequestKey((key) => key + 1)
                }
                className="mt-3 rounded-lg border px-4 py-3 items-center self-start"
                style={{ borderColor: cardStyle.borderColor }}
                accessibilityRole="button"
                accessibilityLabel={
                  suggestedDatabase
                    ? 'Retry onboarding branded database install'
                    : 'Retry onboarding branded database load'
                }
              >
                <Text className="font-semibold text-sm" style={{ color: labelColor }}>
                  {suggestedDatabase ? 'Retry download' : 'Retry'}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        <View className="mt-4 rounded-lg border px-4 py-4" style={cardStyle}>
          <Text className="text-xs font-semibold text-emerald-600 uppercase">Step 3</Text>
          <Text className="text-xl font-bold mt-1" style={{ color: titleColor }}>
            Start with your diary
          </Text>
          <Text className="text-sm mt-2" style={{ color: labelColor }}>
            Meals are grouped into Breakfast, Lunch, Dinner, and Snacks so logging stays fast.
          </Text>
        </View>

        <Pressable
          onPress={() => void finishSetup()}
          disabled={saving || installingDatabase}
          className="mt-7 rounded-lg px-4 py-4 items-center"
          style={{ backgroundColor: saving || installingDatabase ? '#9ca3af' : '#059669' }}
          accessibilityRole="button"
          accessibilityLabel="Finish onboarding"
        >
          <Text className="text-white font-semibold text-base">
            {saving ? 'Saving...' : 'Start tracking'}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
