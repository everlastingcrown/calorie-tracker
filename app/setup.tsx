/* eslint-disable react-hooks/static-components, react-hooks/set-state-in-effect */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { UnifiedTargetCalculator } from '@/components/UnifiedTargetCalculator';
import { useMacroTargetEditor } from '@/hooks/useMacroTargetEditor';
import { HealthDisclaimer } from '@/components/HealthDisclaimer';
import { FoodCountryPickerModal } from '@/components/settings/FoodCountryPickerModal';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { useSlowInstallMessage } from '@/hooks/useSlowInstallMessage';
import { getOnboardingStrings } from '@/i18n/onboarding';
import {
  BrandedFoodDatabaseService,
  isBrandedFoodDatabaseInstallCancelledError,
  type BrandedFoodDatabaseManifestItem,
  type BrandedFoodDatabaseProgress,
} from '@/services/food-database';
import { useFoodStore } from '@/stores/foodStore';
import { useOnboardingStore } from '@/stores/onboardingStore';
import {
  energyUnitLabel,
  formatEnergy,
  formatEnergyInputValue,
  preferredEnergyInputToKcal,
  usePreferencesStore,
} from '@/stores/preferencesStore';
import { useTargetsStore } from '@/stores/targetsStore';
import {
  createEmptyCalorieTargetCalculatorDraft,
  useCalorieTargetCalculatorStore,
} from '@/stores/calorieTargetCalculatorStore';
import type { CalorieTargetCalculatorDraft } from '@/utils/calorieTargetCalculatorDraft';
import { useUserProfileStore } from '@/stores/userProfileStore';
import {
  formatInstallProgressDetail,
  formatInstallProgressLabel,
  isDownloadComplete,
  progressPercent,
  showInstallActivityIndicator,
} from '@/utils/brandedFoodDatabaseProgress';
import { localDateString } from '@/utils/date';
import { saveUnifiedTarget } from '@/utils/saveUnifiedTarget';
import { finalMacroGrams, finalTargetCalories } from '@/utils/finalMacros';
import { isMacroPercentageSplitValid } from '@/utils/macroProfiles';
import { getFoodCountryPreferenceLabel } from '@/utils/foodCountryPreferences';
import {
  CALORIE_TARGET_GUARDRAILS,
  isCalorieTargetInRange,
  getMaximumWeightChangeRateKgPerWeek,
  poundsToKg,
  type TargetCalculatorResult,
} from '@/utils/calorieTargets';
import type { Target } from '@/types';

const STEP_COUNT = 5;

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

interface FinishSetupOptions {
  target: Target | null;
  saveTarget: (target: Target) => void;
  completeOnboarding: () => Promise<void>;
  replace: (href: '/(tabs)') => void;
}

export async function finishSetup(options: FinishSetupOptions): Promise<void> {
  if (options.target) options.saveTarget(options.target);
  await options.completeOnboarding();
  options.replace('/(tabs)');
}

function SmoothProgressFill({ percent }: { percent: number }) {
  const [value] = useState(() => new Animated.Value(percent));
  useEffect(() => {
    Animated.timing(value, { toValue: percent, duration: 100, useNativeDriver: false }).start();
  }, [percent, value]);
  return (
    <Animated.View
      className="h-2 rounded-full"
      style={{
        backgroundColor: '#10b981',
        width: value.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }),
      }}
    />
  );
}

function normaliseCountryCode(countryCode: string | null | undefined): string | null {
  const value = countryCode?.trim().toUpperCase();
  return value && /^[A-Z]{2}$/.test(value) ? value : null;
}

export function findSuggestedBrandedDatabase(
  databases: BrandedFoodDatabaseManifestItem[],
  countryCode: string | null | undefined
): BrandedFoodDatabaseManifestItem | null {
  const value = normaliseCountryCode(countryCode);
  if (!value) return null;
  return databases.find((item) => normaliseCountryCode(item.countryCode) === value) ?? null;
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
  const strings = getOnboardingStrings();
  const { isDark } = useResolvedTheme();
  const service = useMemo(() => new BrandedFoodDatabaseService(), []);
  const scrollRef = useRef<ScrollView>(null);
  const installAbortController = useRef<AbortController | null>(null);
  const completeOnboarding = useOnboardingStore((state) => state.completeOnboarding);
  const saveTarget = useTargetsStore((state) => state.saveTarget);
  const preferences = usePreferencesStore((state) => state.preferences);
  const profileBodyWeightKg = useUserProfileStore((state) => state.profile?.bodyWeightKg ?? null);
  const loadProfile = useUserProfileStore((state) => state.loadProfile);
  const setProfileBodyWeightKg = useUserProfileStore((state) => state.setBodyWeightKg);
  const storedCalculatorDraft = useCalorieTargetCalculatorStore((state) => state.draft);
  const loadCalculatorDraft = useCalorieTargetCalculatorStore((state) => state.loadDraft);
  const [calculatorDraft, setCalculatorDraft] = useState<CalorieTargetCalculatorDraft>(
    createEmptyCalorieTargetCalculatorDraft
  );
  const [openedCalculatorDraft, setOpenedCalculatorDraft] = useState<CalorieTargetCalculatorDraft>(
    createEmptyCalorieTargetCalculatorDraft
  );
  const setCountryCodePreference = usePreferencesStore((state) => state.setCountryCodePreference);
  const [step, setStep] = useState(1);
  const targetEditor = useMacroTargetEditor(
    '',
    null,
    (value) => String(preferredEnergyInputToKcal(Number(value), preferences.units)),
    (value) => formatEnergyInputValue(Number(value), preferences.units),
    undefined,
    profileBodyWeightKg,
    (value) =>
      setCalculatorDraft((draft) => ({ ...draft, metric: { ...draft.metric, weight: value } }))
  );
  const [target, setTarget] = useState<Target | null>(null);
  const [calculatorResult, setCalculatorResult] = useState<TargetCalculatorResult | null>(null);
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [suggestedDatabase, setSuggestedDatabase] =
    useState<BrandedFoodDatabaseManifestItem | null>(null);
  const [databaseStatus, setDatabaseStatus] = useState<
    'idle' | 'loading' | 'ready' | 'unavailable' | 'skipped' | 'installed' | 'error'
  >('idle');
  const [databaseError, setDatabaseError] = useState<string | null>(null);
  const [databaseRequestKey, setDatabaseRequestKey] = useState(0);
  const [installingDatabase, setInstallingDatabase] = useState(false);
  const [installProgress, setInstallProgress] = useState<BrandedFoodDatabaseProgress | null>(null);

  const backgroundColor = isDark ? '#111827' : '#f9fafb';
  const cardStyle = {
    backgroundColor: isDark ? '#1f2937' : '#ffffff',
    borderColor: isDark ? '#374151' : '#e5e7eb',
  };
  const titleColor = isDark ? '#f9fafb' : '#111827';
  const labelColor = isDark ? '#d1d5db' : '#4b5563';
  const mutedColor = isDark ? '#9ca3af' : '#6b7280';
  const inputStyle = {
    color: titleColor,
    borderColor: cardStyle.borderColor,
    backgroundColor: isDark ? '#111827' : '#f9fafb',
  };
  const databaseSize = formatSetupDatabaseSize(suggestedDatabase?.sizeBytes);
  const foodCount =
    suggestedDatabase?.foodCount === undefined
      ? 'packaged foods'
      : `${suggestedDatabase.foodCount.toLocaleString()} packaged food${
          suggestedDatabase.foodCount === 1 ? '' : 's'
        }`;
  const installPercent = installingDatabase ? progressPercent(installProgress) : null;
  const installLabel = formatInstallProgressLabel(installProgress);
  const installDetail = formatInstallProgressDetail(installProgress);
  const showSlowInstallMessage = useSlowInstallMessage(installingDatabase, installProgress?.stage);
  const baseCalories = Math.round(
    preferredEnergyInputToKcal(Number(targetEditor.calories.trim()), preferences.units)
  );
  const parsedRate = Number(calculatorDraft[preferences.measurementSystem].weeklyRate);
  const weeklyRateKg =
    calculatorDraft.goal === 'maintain' || !Number.isFinite(parsedRate) || parsedRate <= 0
      ? null
      : preferences.measurementSystem === 'metric'
        ? parsedRate
        : poundsToKg(parsedRate);
  const weeklyRateInvalid =
    calculatorDraft.goal !== 'maintain' &&
    (weeklyRateKg === null ||
      weeklyRateKg > getMaximumWeightChangeRateKgPerWeek(calculatorDraft.goal));
  const finalCalculation = finalTargetCalories(
    baseCalories,
    calculatorDraft.activity,
    calculatorDraft.goal,
    weeklyRateKg
  );
  const parsedTargetCalories = finalCalculation.calories;
  const previewFinalMacros = finalMacroGrams({
    id: 'preview',
    calories: parsedTargetCalories,
    baseCalories,
    proteinG: Number(targetEditor.macros.protein) || null,
    carbsG: Number(targetEditor.macros.carbs) || null,
    fatG: Number(targetEditor.macros.fat) || null,
    effectiveFrom: localDateString(),
  });
  const targetCaloriesAreValid =
    targetEditor.calories.trim() !== '' && isCalorieTargetInRange(parsedTargetCalories);
  const macroPercentageIsValid =
    targetEditor.approach !== 'percentage' || isMacroPercentageSplitValid(targetEditor.percentages);
  const targetIsValid = targetCaloriesAreValid && macroPercentageIsValid && !weeklyRateInvalid;
  const targetValidationMessage = targetCaloriesAreValid
    ? null
    : strings.invalidTargetBody(
        formatEnergy(CALORIE_TARGET_GUARDRAILS.minimumTargetCalories, preferences.units),
        formatEnergy(CALORIE_TARGET_GUARDRAILS.maximumTargetCalories, preferences.units)
      );
  const macroValidationMessage = macroPercentageIsValid
    ? null
    : 'Macro percentages must each be greater than 0 and total 100%.';

  useEffect(() => {
    loadProfile();
    loadCalculatorDraft();
  }, [loadProfile, loadCalculatorDraft]);

  useEffect(() => {
    const stored = storedCalculatorDraft ?? createEmptyCalorieTargetCalculatorDraft();
    const snapshot =
      profileBodyWeightKg != null && !stored.metric.weight
        ? { ...stored, metric: { ...stored.metric, weight: String(profileBodyWeightKg) } }
        : stored;
    setCalculatorDraft(snapshot);
    setOpenedCalculatorDraft(snapshot);
  }, [storedCalculatorDraft, profileBodyWeightKg]);

  useEffect(() => {
    if (profileBodyWeightKg != null && targetEditor.bodyWeight !== String(profileBodyWeightKg)) {
      targetEditor.syncBodyWeight(String(profileBodyWeightKg));
    }
    // Synchronize only when the persisted profile value changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileBodyWeightKg]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [step]);

  useEffect(() => {
    let mounted = true;
    const country = normaliseCountryCode(preferences.countryCode);
    if (!country) {
      void Promise.resolve().then(() => {
        if (!mounted) return;
        setDatabaseStatus('unavailable');
        setSuggestedDatabase(null);
      });
      return () => {
        mounted = false;
      };
    }
    setDatabaseStatus('loading');
    setDatabaseError(null);
    setSuggestedDatabase(null);
    void service
      .fetchManifest()
      .then((manifest) => {
        if (!mounted) return;
        const database = findSuggestedBrandedDatabase(manifest.databases, country);
        setSuggestedDatabase(database);
        setDatabaseStatus(database ? 'ready' : 'unavailable');
      })
      .catch((error) => {
        if (!mounted) return;
        setDatabaseError(error instanceof Error ? error.message : 'Could not load database.');
        setDatabaseStatus('error');
      });
    return () => {
      mounted = false;
    };
  }, [databaseRequestKey, preferences.countryCode, service]);

  async function downloadDatabase() {
    if (!suggestedDatabase || installAbortController.current) return;
    const controller = new AbortController();
    installAbortController.current = controller;
    setInstallingDatabase(true);
    setInstallProgress(null);
    setDatabaseError(null);
    try {
      await service.install(suggestedDatabase, setInstallProgress, {
        signal: controller.signal,
        finalizeAfterCommit: () => useFoodStore.getState().loadFrequentAndRecent(),
      });
      setDatabaseStatus('installed');
    } catch (error) {
      if (isBrandedFoodDatabaseInstallCancelledError(error)) {
        setDatabaseStatus('ready');
      } else {
        setDatabaseError(error instanceof Error ? error.message : 'Could not install database.');
        setDatabaseStatus('error');
      }
    } finally {
      if (installAbortController.current === controller) installAbortController.current = null;
      setInstallingDatabase(false);
      setInstallProgress(null);
    }
  }

  function continueFromTarget() {
    const calories = parsedTargetCalories;
    if (!isCalorieTargetInRange(calories)) {
      Alert.alert(
        strings.invalidTargetTitle,
        targetValidationMessage ?? 'Enter a valid calorie target.'
      );
      return;
    }
    if (!macroPercentageIsValid) {
      Alert.alert('Invalid value', 'Macro percentages must each be greater than 0 and total 100%.');
      return;
    }
    if (weeklyRateInvalid) {
      Alert.alert('Invalid value', 'Enter a gradual weekly rate greater than zero.');
      return;
    }
    const bodyWeightKg =
      targetEditor.approach === 'bodyweight' ? Number(targetEditor.bodyWeight.trim()) : null;
    if (
      targetEditor.approach === 'bodyweight' &&
      (!Number.isFinite(bodyWeightKg) || Number(bodyWeightKg) <= 0)
    ) {
      Alert.alert(
        strings.invalidTargetTitle,
        'Please enter a valid bodyweight greater than 0 kg for the bodyweight approach.'
      );
      return;
    }
    const nextTarget: Target = {
      id: generateId(),
      calories,
      baseCalories,
      activityLevel: calculatorDraft.activity,
      weightGoal: calculatorDraft.goal,
      weeklyRateKg,
      macroTargetMode: targetEditor.approach === 'percentage' ? 'percentage' : 'grams',
      macroApproach: targetEditor.approach,
      bodyWeightKg,
      proteinGPerKg:
        targetEditor.approach === 'bodyweight' && targetEditor.profile === 'custom'
          ? Number(targetEditor.bodyweightMacros.protein) || null
          : null,
      carbsGPerKg:
        targetEditor.approach === 'bodyweight' && targetEditor.profile === 'custom'
          ? Number(targetEditor.bodyweightMacros.carbs) || null
          : null,
      fatGPerKg:
        targetEditor.approach === 'bodyweight' && targetEditor.profile === 'custom'
          ? Number(targetEditor.bodyweightMacros.fat) || null
          : null,
      macroProfile: targetEditor.profile,
      proteinG:
        targetEditor.approach === 'none' ? null : Number(targetEditor.macros.protein) || null,
      carbsG: targetEditor.approach === 'none' ? null : Number(targetEditor.macros.carbs) || null,
      fatG: targetEditor.approach === 'none' ? null : Number(targetEditor.macros.fat) || null,
      proteinPercent:
        targetEditor.approach === 'percentage' ? (targetEditor.percentages?.protein ?? null) : null,
      carbsPercent:
        targetEditor.approach === 'percentage' ? (targetEditor.percentages?.carbs ?? null) : null,
      fatPercent:
        targetEditor.approach === 'percentage' ? (targetEditor.percentages?.fat ?? null) : null,
      maintenanceCalories: calculatorResult?.tdee ?? null,
      goalAdjustmentCalories: finalCalculation.goalAdjustmentCalories,
      effectiveFrom: localDateString(),
    };
    const weight = Number(targetEditor.bodyWeight);
    saveUnifiedTarget(
      nextTarget,
      calculatorDraft,
      targetEditor.bodyWeight.trim() && Number.isFinite(weight) && weight > 0 ? weight : null,
      preferences.measurementSystem
    );
    setTarget(null);
    setOpenedCalculatorDraft(calculatorDraft);
    setStep(3);
  }

  async function handleFinish() {
    if (!disclaimerAccepted) return;
    setSaving(true);
    setSetupError(null);
    try {
      await finishSetup({ target, saveTarget, completeOnboarding, replace: router.replace });
    } catch (error) {
      console.error('Failed to finish onboarding setup.', error);
      setSetupError(strings.setupError);
    } finally {
      setSaving(false);
    }
  }

  const Intro = ({ eyebrow, title, body }: { eyebrow: string; title: string; body?: string }) => (
    <View>
      <Text className="text-xs font-semibold text-emerald-600 uppercase">{eyebrow}</Text>
      <Text
        className="text-3xl font-bold mt-2"
        style={{ color: titleColor }}
        accessibilityRole="header"
      >
        {title}
      </Text>
      {body ? (
        <Text className="text-base mt-3 leading-6" style={{ color: labelColor }}>
          {body}
        </Text>
      ) : null}
    </View>
  );

  const PrimaryButton = ({
    label,
    onPress,
    accessibilityLabel,
    disabled = false,
  }: {
    label: string;
    onPress: () => void;
    accessibilityLabel?: string;
    disabled?: boolean;
  }) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className="mt-6 rounded-xl px-4 py-4 items-center"
      style={{ backgroundColor: disabled ? '#9ca3af' : '#059669' }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
    >
      <Text className="text-white font-semibold text-base">{label}</Text>
    </Pressable>
  );

  const SkipButton = ({
    onPress,
    hint,
    accessibilityLabel,
    disabled = false,
  }: {
    onPress: () => void;
    hint: string;
    accessibilityLabel?: string;
    disabled?: boolean;
  }) => (
    <View className="mt-4 items-center">
      <Pressable
        onPress={onPress}
        disabled={disabled}
        className="px-4 py-2"
        style={{ opacity: disabled ? 0.45 : 1 }}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? strings.skipForNow}
      >
        <Text className="font-semibold text-base" style={{ color: labelColor }}>
          {strings.skipForNow}
        </Text>
      </Pressable>
      <Text className="text-xs text-center mt-1" style={{ color: mutedColor }}>
        {hint}
      </Text>
    </View>
  );

  return (
    <SafeAreaView
      className="flex-1"
      style={{ backgroundColor }}
      accessibilityLabel={strings.rootLabel}
    >
      <ScrollView
        ref={scrollRef}
        className="flex-1"
        contentContainerClassName="px-6 pt-6 pb-10"
        keyboardShouldPersistTaps="handled"
      >
        <View className="mb-7">
          <View className="flex-row items-center justify-between">
            <Text className="text-sm font-semibold" style={{ color: mutedColor }}>
              {strings.progress(step, STEP_COUNT)}
            </Text>
            <Text className="text-sm font-bold text-emerald-600">{strings.appName}</Text>
          </View>
          <View
            className="mt-3 flex-row"
            accessibilityRole="progressbar"
            accessibilityLabel={strings.progressLabel(step, STEP_COUNT)}
            accessibilityValue={{ min: 1, max: STEP_COUNT, now: step }}
          >
            {Array.from({ length: STEP_COUNT }, (_, index) => (
              <View
                key={index}
                className="h-1.5 rounded-full flex-1"
                style={{
                  backgroundColor: index < step ? '#10b981' : isDark ? '#374151' : '#d1d5db',
                  marginLeft: index ? 6 : 0,
                }}
              />
            ))}
          </View>
        </View>

        {step === 1 ? (
          <View accessibilityLabel="Welcome screen">
            <Intro
              eyebrow={strings.welcomeLabel}
              title={strings.welcomeTitle}
              body={strings.welcomeBody}
            />
            <View className="mt-10 rounded-2xl border px-5 py-6" style={cardStyle}>
              <Text className="text-5xl">◎</Text>
              <Text className="text-lg font-semibold mt-4" style={{ color: titleColor }}>
                {strings.appName}
              </Text>
              <Text className="text-sm mt-2" style={{ color: mutedColor }}>
                Local-first calorie tracking with no account required.
              </Text>
            </View>
            <PrimaryButton label={strings.getStarted} onPress={() => setStep(2)} />
          </View>
        ) : null}

        {step === 2 ? (
          <View accessibilityLabel="Daily calorie target screen">
            <Intro
              eyebrow={strings.targetLabel}
              title={strings.targetTitle}
              body={strings.targetBody}
            />
            <View className="mt-7 rounded-2xl border px-4 py-5" style={cardStyle}>
              <UnifiedTargetCalculator
                editor={targetEditor}
                draft={calculatorDraft}
                onDraftChange={(next) => {
                  setCalculatorDraft(next);
                  if (
                    next.metric.weight !== calculatorDraft.metric.weight &&
                    next.metric.weight.trim()
                  ) {
                    targetEditor.syncBodyWeight(next.metric.weight);
                  }
                }}
                onResultChange={(result) => {
                  setCalculatorResult(result);
                  const sourceInputsChanged =
                    calculatorDraft.age !== openedCalculatorDraft.age ||
                    calculatorDraft.sex !== openedCalculatorDraft.sex ||
                    (['metric', 'imperial'] as const).some((system) =>
                      (['weight', 'heightCm', 'heightFt', 'heightIn'] as const).some(
                        (field) =>
                          calculatorDraft[system][field] !== openedCalculatorDraft[system][field]
                      )
                    );
                  if (
                    result &&
                    (!targetEditor.calories.trim() ||
                      (sourceInputsChanged && result.bmr !== calculatorResult?.bmr))
                  ) {
                    targetEditor.setCalories(
                      formatEnergyInputValue(Math.round(result.bmr * 1.55), preferences.units)
                    );
                  }
                }}
                onSave={continueFromTarget}
                onReset={() => {
                  targetEditor.reset('', null, profileBodyWeightKg);
                  setCalculatorDraft(openedCalculatorDraft);
                  setCalculatorResult(null);
                }}
                saveDisabled={!targetIsValid}
                energyUnit={energyUnitLabel(preferences.units)}
                calorieAccessibilityLabel={strings.targetInputLabel(
                  energyUnitLabel(preferences.units)
                )}
                inputStyle={inputStyle}
                labelColor={labelColor}
                mutedColor={mutedColor}
                calorieValidationMessage={targetValidationMessage}
                macroValidationMessage={macroValidationMessage}
              />
              {targetIsValid ? (
                <Text
                  className="mt-3 text-sm text-gray-700 dark:text-gray-200"
                  testID="onboarding-final-macros"
                >
                  Final macros: P {previewFinalMacros.protein ?? '—'}g · C{' '}
                  {previewFinalMacros.carbs ?? '—'}g · F {previewFinalMacros.fat ?? '—'}g ·{' '}
                  {formatEnergy(parsedTargetCalories, preferences.units)}/day
                </Text>
              ) : null}
            </View>
            <SkipButton
              onPress={() => {
                setTarget(null);
                setStep(3);
              }}
              hint={strings.targetSkipHint}
            />
          </View>
        ) : null}

        {step === 3 ? (
          <View accessibilityLabel="Branded database screen">
            <Intro
              eyebrow={strings.databaseLabel}
              title={strings.databaseTitle}
              body={strings.databaseBody}
            />
            <View className="mt-7 rounded-2xl border px-4 py-5" style={cardStyle}>
              <View className="flex-row items-center justify-between">
                <View className="flex-1 mr-3">
                  <Text className="text-xs" style={{ color: mutedColor }}>
                    {strings.foodCountry}
                  </Text>
                  <Text className="text-base font-semibold mt-1" style={{ color: titleColor }}>
                    {getFoodCountryPreferenceLabel(preferences.countryCode)}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setCountryPickerOpen(true)}
                  className="rounded-lg border px-3 py-2"
                  style={{ borderColor: cardStyle.borderColor }}
                  accessibilityRole="button"
                  accessibilityLabel={strings.changeCountry}
                >
                  <Text className="font-semibold text-emerald-600">{strings.changeCountry}</Text>
                </Pressable>
              </View>
              {databaseStatus === 'loading' ? (
                <Text className="text-sm mt-5" style={{ color: labelColor }}>
                  {strings.checkingDatabase}
                </Text>
              ) : null}
              {suggestedDatabase && (databaseStatus === 'ready' || installingDatabase) ? (
                <View>
                  <Text className="text-sm mt-5 leading-5" style={{ color: labelColor }}>
                    {strings.databaseDescription(
                      suggestedDatabase.countryName,
                      foodCount,
                      databaseSize
                    )}
                  </Text>
                  {installingDatabase ? (
                    <View className="mt-4">
                      <Text className="text-sm font-semibold mb-2" style={{ color: titleColor }}>
                        {installLabel}
                      </Text>
                      {showInstallActivityIndicator(installProgress) ? (
                        <ActivityIndicator size="small" color="#10b981" />
                      ) : null}
                      {installPercent !== null ? (
                        <View
                          className="h-2 rounded-full overflow-hidden mt-2"
                          style={{ backgroundColor: isDark ? '#374151' : '#e5e7eb' }}
                          accessibilityRole="progressbar"
                          accessibilityValue={{ min: 0, max: 100, now: installPercent }}
                          testID={`onboarding-install-progress-${suggestedDatabase.id}`}
                        >
                          <SmoothProgressFill percent={installPercent} />
                        </View>
                      ) : null}
                      {installDetail ? (
                        <Text className="text-xs mt-2" style={{ color: labelColor }}>
                          {installDetail}
                        </Text>
                      ) : null}
                      {isDownloadComplete(installProgress) ? (
                        <Text className="text-xs mt-2" style={{ color: mutedColor }}>
                          ✓ {strings.downloadComplete}
                        </Text>
                      ) : null}
                      {showSlowInstallMessage ? (
                        <Text className="text-xs mt-2" style={{ color: mutedColor }}>
                          {strings.largeDatabase}
                        </Text>
                      ) : null}
                      <Pressable
                        onPress={() => {
                          setInstallProgress({ stage: 'cancelling' });
                          installAbortController.current?.abort();
                        }}
                        className="mt-4 rounded-lg border px-4 py-3 items-center"
                        style={{ borderColor: cardStyle.borderColor }}
                        accessibilityRole="button"
                        accessibilityLabel="Cancel onboarding branded database install"
                      >
                        <Text className="font-semibold text-sm" style={{ color: labelColor }}>
                          {installProgress?.stage === 'cancelling'
                            ? strings.cancelling
                            : strings.cancel}
                        </Text>
                      </Pressable>
                    </View>
                  ) : (
                    <PrimaryButton
                      label={strings.downloadNow}
                      accessibilityLabel={strings.downloadDatabaseLabel(
                        suggestedDatabase.countryName
                      )}
                      onPress={() => void downloadDatabase()}
                    />
                  )}
                </View>
              ) : null}
              {databaseStatus === 'installed' && suggestedDatabase ? (
                <Text className="text-sm mt-5" style={{ color: labelColor }}>
                  {strings.databaseInstalled(suggestedDatabase.countryName)}
                </Text>
              ) : null}
              {databaseStatus === 'unavailable' ? (
                <Text className="text-sm mt-5" style={{ color: labelColor }}>
                  {strings.databaseUnavailable}
                </Text>
              ) : null}
              {databaseStatus === 'error' ? (
                <View className="mt-5">
                  <Text className="text-sm" style={{ color: labelColor }}>
                    {strings.retryLaterHint}
                  </Text>
                  {databaseError ? (
                    <Text className="text-xs mt-2 text-red-600">{databaseError}</Text>
                  ) : null}
                  <Pressable
                    onPress={() =>
                      suggestedDatabase
                        ? void downloadDatabase()
                        : setDatabaseRequestKey((key) => key + 1)
                    }
                    className="mt-3 rounded-lg border px-4 py-3 items-center"
                    style={{ borderColor: cardStyle.borderColor }}
                    accessibilityRole="button"
                  >
                    <Text className="font-semibold text-sm" style={{ color: labelColor }}>
                      {suggestedDatabase ? strings.retryDownload : strings.retry}
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
            {databaseStatus === 'installed' || databaseStatus === 'unavailable' ? (
              <PrimaryButton label={strings.continue} onPress={() => setStep(4)} />
            ) : null}
            <SkipButton
              onPress={() => {
                setDatabaseStatus('skipped');
                setStep(4);
              }}
              hint={strings.databaseSkipHint}
              accessibilityLabel={strings.skipDatabaseLabel}
              disabled={installingDatabase}
            />
          </View>
        ) : null}

        {step === 4 ? (
          <View accessibilityLabel="Optional integrations screen">
            <Intro
              eyebrow={strings.integrationsLabel}
              title={strings.integrationsTitle}
              body={strings.integrationsBody}
            />
            {(Platform.OS === 'ios'
              ? [[strings.appleHealth, strings.appleHealthBody]]
              : [
                  [strings.healthConnect, strings.healthConnectBody],
                  [strings.googleDrive, strings.googleDriveBody],
                ]
            ).map(([title, body]) => (
              <View key={title} className="mt-4 rounded-2xl border px-4 py-4" style={cardStyle}>
                <Text className="text-lg font-semibold" style={{ color: titleColor }}>
                  {title}
                </Text>
                <Text className="text-sm mt-2 leading-5" style={{ color: labelColor }}>
                  {body}
                </Text>
                <Text className="text-xs font-semibold text-emerald-600 mt-3">
                  {strings.integrationLater}
                </Text>
              </View>
            ))}
            <PrimaryButton label={strings.continue} onPress={() => setStep(5)} />
            <SkipButton onPress={() => setStep(5)} hint={strings.integrationsSkipHint} />
          </View>
        ) : null}

        {step === 5 ? (
          <View accessibilityLabel="Health disclaimer screen">
            <Intro eyebrow={strings.disclaimerLabel} title={strings.disclaimerTitle} />
            <View
              className="mt-7 rounded-2xl border px-4 py-5"
              style={cardStyle}
              testID="onboarding-health-disclaimer-card"
            >
              <HealthDisclaimer
                accepted={disclaimerAccepted}
                acceptanceAccessibilityHint={strings.acceptDisclaimerHint}
                acceptanceAccessibilityLabel={strings.acceptDisclaimerLabel}
                acceptanceText={strings.acceptDisclaimerBody}
                accessibilityLabel={strings.disclaimerAccessibilityLabel}
                body={strings.disclaimerBody}
                isDark={isDark}
                onAcceptedChange={setDisclaimerAccepted}
                title={strings.disclaimerAccessibilityLabel}
              />
            </View>
            {setupError ? (
              <View
                className="mt-5 rounded-lg border px-4 py-3"
                style={{ backgroundColor: isDark ? '#450a0a' : '#fef2f2', borderColor: '#f87171' }}
                accessibilityRole="alert"
                testID="onboarding-setup-error"
              >
                <Text className="font-semibold" style={{ color: isDark ? '#fecaca' : '#991b1b' }}>
                  {strings.setupNotSaved}
                </Text>
                <Text className="text-sm mt-1" style={{ color: isDark ? '#fecaca' : '#991b1b' }}>
                  {setupError}
                </Text>
              </View>
            ) : null}
            <PrimaryButton
              label={saving ? strings.saving : strings.finish}
              accessibilityLabel={strings.finishLabel}
              disabled={saving || !disclaimerAccepted}
              onPress={() => void handleFinish()}
            />
          </View>
        ) : null}
      </ScrollView>
      <FoodCountryPickerModal
        cardStyle={cardStyle}
        cardTitleStyle={{ color: titleColor }}
        countryCode={preferences.countryCode}
        isDark={isDark}
        onClose={() => setCountryPickerOpen(false)}
        onSelect={(country) => {
          setCountryCodePreference(country);
          setCountryPickerOpen(false);
        }}
        visible={countryPickerOpen}
      />
    </SafeAreaView>
  );
}
