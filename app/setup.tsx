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
import { CalorieTargetCalculator } from '@/components/CalorieTargetCalculator';
import { HealthDisclaimer } from '@/components/HealthDisclaimer';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { useSlowInstallMessage } from '@/hooks/useSlowInstallMessage';
import {
  BrandedFoodDatabaseService,
  isBrandedFoodDatabaseInstallCancelledError,
  type BrandedFoodDatabaseManifestItem,
  type BrandedFoodDatabaseProgress,
} from '@/services/food-database';
import { useFoodStore } from '@/stores/foodStore';
import { useOnboardingStore } from '@/stores/onboardingStore';
import {
  convertEnergyInputValue,
  energyUnitLabel,
  formatEnergyInputValue,
  preferredEnergyInputToKcal,
  type UnitPreference,
  usePreferencesStore,
} from '@/stores/preferencesStore';
import { useTargetsStore } from '@/stores/targetsStore';
import {
  formatInstallProgressDetail,
  formatInstallProgressLabel,
  isDownloadComplete,
  progressPercent,
  showInstallActivityIndicator,
} from '@/utils/brandedFoodDatabaseProgress';
import { localDateString } from '@/utils/date';
import type { TargetCalculatorResult } from '@/utils/calorieTargets';
import type { Target } from '@/types';

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

interface FinishSetupOptions {
  target: Target;
  saveTarget: (target: Target) => void;
  completeOnboarding: () => Promise<void>;
  replace: (href: '/(tabs)') => void;
}

export async function finishSetup({
  target,
  saveTarget,
  completeOnboarding,
  replace,
}: FinishSetupOptions): Promise<void> {
  saveTarget(target);
  await completeOnboarding();
  replace('/(tabs)');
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
  const [targetInput, setTargetInput] = useState<{ value: string; units: UnitPreference }>(() => ({
    value: formatEnergyInputValue(2000, preferences.units),
    units: preferences.units,
  }));
  const [calculatorExpanded, setCalculatorExpanded] = useState(false);
  const [calculatorResult, setCalculatorResult] = useState<TargetCalculatorResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false);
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
      : `${suggestedDatabase.foodCount.toLocaleString()} packaged food${
          suggestedDatabase.foodCount === 1 ? '' : 's'
        }`;
  const installPercent = installingDatabase ? progressPercent(installProgress) : null;
  const installProgressLabel = formatInstallProgressLabel(installProgress);
  const installProgressDetail = formatInstallProgressDetail(installProgress);
  const downloadComplete = isDownloadComplete(installProgress);
  const isCancellingInstall = installProgress?.stage === 'cancelling';
  const showInstallActivity = installingDatabase && showInstallActivityIndicator(installProgress);
  const showSlowInstallMessage = useSlowInstallMessage(installingDatabase, installProgress?.stage);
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
    if (!suggestedDatabase || installAbortController.current) return;

    const abortController = new AbortController();
    installAbortController.current = abortController;
    setInstallingDatabase(true);
    setDatabaseError(null);
    setInstallProgress(null);
    try {
      await brandedDatabaseService.install(suggestedDatabase, setInstallProgress, {
        signal: abortController.signal,
        finalizeAfterCommit: () => useFoodStore.getState().loadFrequentAndRecent(),
      });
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
    if (!installAbortController.current) return;
    setInstallProgress({ stage: 'cancelling' });
    installAbortController.current?.abort();
  }

  async function handleFinishSetup() {
    if (!disclaimerAccepted) {
      Alert.alert('Disclaimer required', 'Read and accept the health disclaimer to continue.');
      return;
    }
    const displayedTargetInput = convertEnergyInputValue(
      targetInput.value,
      targetInput.units,
      preferences.units
    );
    const enteredEnergy = Number(displayedTargetInput.trim());
    const calories = Math.round(preferredEnergyInputToKcal(enteredEnergy, preferences.units));
    if (!Number.isFinite(calories) || calories <= 0) {
      Alert.alert('Invalid value', 'Enter a daily calorie target greater than 0.');
      return;
    }

    setSaving(true);
    setSetupError(null);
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
      await finishSetup({ target, saveTarget, completeOnboarding, replace: router.replace });
    } catch (error) {
      console.error('Failed to finish onboarding setup.', error);
      setSetupError('Your setup could not be saved. Please try again.');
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
          <Text className="text-sm font-medium mt-4" style={{ color: labelColor }}>
            Daily target ({energyUnitLabel(preferences.units)})
          </Text>
          <TextInput
            value={convertEnergyInputValue(targetInput.value, targetInput.units, preferences.units)}
            onChangeText={(value) => setTargetInput({ value, units: preferences.units })}
            keyboardType="numeric"
            className="mt-2 rounded-lg border px-4 py-3 text-lg"
            style={inputStyle}
            accessibilityLabel={`Onboarding daily calorie target input (${energyUnitLabel(preferences.units)})`}
          />
          <View className="mt-5 border-t pt-3" style={{ borderColor: cardStyle.borderColor }}>
            <Pressable
              onPress={() => setCalculatorExpanded((expanded) => !expanded)}
              className="flex-row items-center justify-between py-1"
              accessibilityRole="button"
              accessibilityLabel={`${calculatorExpanded ? 'Hide' : 'Estimate from'} body calculator`}
              accessibilityState={{ expanded: calculatorExpanded }}
            >
              <Text className="text-base font-semibold" style={{ color: titleColor }}>
                Estimate from body calculator
              </Text>
              <Text className="text-sm font-semibold ml-3" style={{ color: '#10b981' }}>
                {calculatorExpanded ? 'Hide' : 'Show'}
              </Text>
            </Pressable>
            {calculatorExpanded ? (
              <View className="mt-3">
                <Text className="text-xs mb-3" style={{ color: mutedColor }}>
                  Uses Mifflin-St Jeor. Nothing entered here leaves this device.
                </Text>
                <CalorieTargetCalculator
                  onResultChange={(result) => {
                    setCalculatorResult(result);
                    if (result) {
                      setTargetInput({
                        value: formatEnergyInputValue(result.targetCalories, preferences.units),
                        units: preferences.units,
                      });
                    }
                  }}
                  resultHint="Applied above. You can edit the daily target before continuing."
                />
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
                  <Text
                    className="text-sm font-semibold mb-2"
                    style={{ color: titleColor }}
                    accessibilityRole="header"
                    accessibilityLiveRegion="polite"
                  >
                    {installProgressLabel}
                  </Text>
                  {showInstallActivity ? (
                    <View className="flex-row items-center mb-2">
                      <ActivityIndicator
                        size="small"
                        color="#10b981"
                        accessibilityLabel={`${installProgressLabel}, in progress`}
                      />
                    </View>
                  ) : null}
                  {installPercent !== null ? (
                    <View
                      className="h-2 rounded-full overflow-hidden"
                      style={{ backgroundColor: isDark ? '#374151' : '#e5e7eb' }}
                      accessibilityRole="progressbar"
                      accessibilityLabel={`${suggestedDatabase.countryName} ${installProgressLabel.toLowerCase()} progress`}
                      accessibilityValue={{
                        min: 0,
                        max: 100,
                        ...(showInstallActivity ? {} : { now: installPercent }),
                        text: showInstallActivity
                          ? `${installProgressLabel}, in progress`
                          : (installProgressDetail ?? installProgressLabel),
                      }}
                      testID={`onboarding-install-progress-${suggestedDatabase.id}`}
                    >
                      <SmoothProgressFill percent={installPercent} />
                    </View>
                  ) : null}
                  {installProgressDetail ? (
                    <Text className="text-xs mt-2" style={{ color: labelColor }}>
                      {installProgressDetail}
                    </Text>
                  ) : null}
                  {downloadComplete ? (
                    <Text
                      className="text-xs mt-2"
                      style={{ color: mutedColor }}
                      accessibilityLabel="Download complete"
                    >
                      ✓ Download complete
                    </Text>
                  ) : null}
                  {showSlowInstallMessage ? (
                    <Text className="text-xs mt-2" style={{ color: mutedColor }}>
                      Large databases can take a few minutes.
                    </Text>
                  ) : null}
                  <Pressable
                    onPress={cancelDatabaseInstall}
                    className="mt-4 rounded-lg border px-4 py-3 items-center"
                    style={{ borderColor: cardStyle.borderColor }}
                    accessibilityRole="button"
                    accessibilityLabel={
                      isCancellingInstall
                        ? 'Cancelling onboarding branded database install'
                        : 'Cancel onboarding branded database install'
                    }
                  >
                    <Text className="font-semibold text-sm" style={{ color: labelColor }}>
                      {isCancellingInstall ? 'Cancelling...' : 'Cancel'}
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

        <View
          className="mt-4 rounded-lg border px-4 py-4"
          style={cardStyle}
          testID="onboarding-health-disclaimer-card"
        >
          <Text className="text-xs font-semibold text-emerald-600 uppercase mb-1">Step 4</Text>
          <HealthDisclaimer
            accepted={disclaimerAccepted}
            isDark={isDark}
            onAcceptedChange={setDisclaimerAccepted}
          />
        </View>

        {setupError ? (
          <View
            className="mt-5 rounded-lg border px-4 py-3"
            style={{
              backgroundColor: isDark ? '#450a0a' : '#fef2f2',
              borderColor: isDark ? '#f87171' : '#fecaca',
            }}
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive"
            testID="onboarding-setup-error"
          >
            <Text className="font-semibold" style={{ color: isDark ? '#fecaca' : '#991b1b' }}>
              Setup not saved
            </Text>
            <Text className="text-sm mt-1" style={{ color: isDark ? '#fecaca' : '#991b1b' }}>
              {setupError}
            </Text>
          </View>
        ) : null}

        <Pressable
          onPress={() => void handleFinishSetup()}
          disabled={saving || installingDatabase || !disclaimerAccepted}
          className="mt-7 rounded-lg px-4 py-4 items-center"
          style={{
            backgroundColor:
              saving || installingDatabase || !disclaimerAccepted ? '#9ca3af' : '#059669',
          }}
          accessibilityRole="button"
          accessibilityLabel="Finish onboarding"
          accessibilityHint={
            disclaimerAccepted ? undefined : 'Accept the health disclaimer before continuing'
          }
        >
          <Text className="text-white font-semibold text-base">
            {saving ? 'Saving...' : 'Start tracking'}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
