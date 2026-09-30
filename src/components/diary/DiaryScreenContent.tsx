import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Pressable,
  TextInput,
  Modal,
  Alert,
  Keyboard,
  Platform,
  InteractionManager,
  ActivityIndicator,
  LayoutAnimation,
  PanResponder,
  useWindowDimensions,
  type ViewProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { getAddRadialMenuStrings } from '@/i18n/addRadialMenu';
import { useBurnStore } from '@/stores/burnStore';
import { ClearableSearchInput } from '@/components/ClearableSearchInput';
import { DiaryDatePicker } from '@/components/DiaryDatePicker';
import {
  ModalKeyboardView,
  modalKeyboardBackdropStyle,
  modalKeyboardSheetStyle,
} from '@/components/ModalKeyboardView';
import { FoodSourceReveal } from '@/components/FoodSourceReveal';
import { FoodQualityIndicator } from '@/components/FoodQualityIndicator';
import { FoodNameText } from '@/components/FoodNameText';
import { FoodSearchResultRow } from '@/components/diary/FoodSearchResultRow';
import { EatAgainFoodList } from '@/components/diary/EatAgainFoodList';
import { FoodLongPressHintBanner } from '@/components/FoodLongPressHintBanner';
import { CalorieTargetProgressBar } from '@/components/diary/CalorieTargetProgressBar';
import { MacroTargetSummary } from '@/components/diary/MacroTargetSummary';
import { AddFoodHoldIndicator } from '@/components/diary/AddFoodHoldIndicator';
import { ServingQualityIndicator } from '@/components/ServingQualityIndicator';
import { AdjustableMealItemList } from '@/components/AdjustableMealItemList';
import { useDiaryStore } from '@/stores/diaryStore';
import { useFavoriteFoodStore } from '@/stores/favoriteFoodStore';
import { useFoodStore } from '@/stores/foodStore';
import { useMealComboStore } from '@/stores/mealComboStore';
import { useTargetsStore } from '@/stores/targetsStore';
import { useSuggestionStore } from '@/stores/suggestionStore';
import { useAddFoodTooltipStore } from '@/stores/addFoodTooltipStore';
import { useFoodLongPressHintStore } from '@/stores/foodLongPressHintStore';
import { useDiaryTutorialStore } from '@/stores/diaryTutorialStore';
import {
  energyUnitLabel,
  formatEnergy,
  formatEnergyInputValue,
  formatEnergyPer100g,
  formatSignedEnergy,
  preferredEnergyInputToKcal,
  type DiarySectionPreference,
  usePreferencesStore,
} from '@/stores/preferencesStore';
import { SuggestionChip } from '@/components/SuggestionChip';
import { formatDatabaseErrorMessage } from '@/db/errors';
import {
  getCalorieTargetProgress,
  getExerciseAdjustedCalorieTargetProgress,
  summarizeDiaryWeek,
} from '@/utils/calorieTargets';
import {
  getBurnCalorieAdjustment,
  getBurnTargetAdjustment,
  getBurnDisplayDetails,
  getGoalExcludedTargetCalories,
  type BurnDisplayDetails,
} from '@/utils/tdeeOffset';
import { isSyncedBurnChild, orderBurnEntriesWithSyncedChildren } from '@/utils/burnEntries';
import { brandedFoodDisplayBrand } from '@/utils/foodBrand';
import { promotedRecentAndFrequentFoods } from '@/utils/promotedFoods';
import {
  FOOD_LIBRARY_CATEGORIES,
  foodMatchesLibraryFilters,
  sortLibraryFoods,
  type FoodLibraryCategory,
  type FoodLibrarySort,
} from '@/utils/libraryFoodFilters';
import {
  EXERCISE_PRESETS,
  estimateExerciseCalories,
  type ExercisePreset,
} from '@/utils/exerciseBurn';
import { getExerciseDetailsBreakdownMaxHeight } from '@/utils/exerciseDetailsSheetLayout';
import {
  ADD_RADIAL_OPTIONS,
  ADD_RADIAL_PRESS_RETENTION_OFFSET,
  ADD_RADIAL_QUICK_ADD_ICON_NAME,
  type AddRadialAction,
} from '@/utils/addRadialMenu';
import {
  hasValidMealTemplateItemQuantities,
  isValidMealTemplateServingCount,
} from '@/mealTemplateServings';
import {
  unifiedFoodSearchService,
  type FoodSearchSection,
} from '@/services/food-search/UnifiedFoodSearchService';
import { BrandedFoodDatabaseService } from '@/services/food-database';

import { scanBarcodeImage } from '@/services/barcode/BarcodeImageScanner';
import { findSavedFoodMatch } from '@/utils/foodDeduplication';
import { FOOD_SEARCH_EMPTY_MESSAGE, FOOD_SEARCH_EMPTY_TITLE } from '@/utils/foodSearchMessages';
import { formatLibraryMealActionLabel } from '@/utils/mealActionLabels';
import {
  libraryFoodActiveFilterStripContentStyle,
  libraryFoodActiveFilterStripStyle,
  libraryFoodFilterStripContentStyle,
  libraryFoodFilterStripStyle,
  libraryFoodFilterToggleLabel,
  libraryFoodModalSheetStyle,
} from '@/utils/libraryFoodModalLayout';
import { rankSimilarFoods } from '@/utils/similarFoods';
import { dateOffset, localDateString } from '@/utils/date';
import { buildQuickAddFoods } from '@/utils/quickAddFoods';
import { mealTypeForTime } from '@/utils/mealTypeTimeBuckets';
import { getEntryMacroTotals, getMacroSummaryForEntries } from '@/utils/nutritionBreakdown';
import type { BurnEntry, DiaryEntry, Food, ServingUnit } from '@/types';
import {
  EAT_AGAIN_GROUP_LIMIT,
  MEAL_TYPES,
  recentMealGroups as buildRecentMealGroups,
  selectGroupToRepeat as buildGroupToRepeatSelection,
  handleConfirmEatAgain as buildEatAgainEntries,
  type EatAgainItem,
  type MealType,
} from '@/eatAgain';
import {
  applyAdjustableMealItemQuantityDrafts,
  adjustableMealItemFromFood,
  adjustableMealItemToGrams,
  convertAdjustableMealItemUnit,
  type AdjustableMealItem,
} from '@/adjustableMealItems';
import {
  SERVING_UNIT_OPTIONS,
  availableServingUnitOptions,
  convertServingQuantityInputForUnit,
  defaultServingInputString,
  defaultServingQuantity,
  defaultServingQuantityForUnit,
  defaultServingQuantityG,
  defaultServingUnit,
  formatServingAmount,
  formatServingQuantity,
  foodSearchServing,
  servingQuantityFromGrams,
  servingQuantityToGrams,
  servingUnitDisplayLabel,
  servingUnitLabel,
  type ServingUnitOption,
} from '@/foodServing';
import {
  BARCODE_SCANNER_TYPES,
  DELETE_UNDO_MS,
  DIARY_SUMMARY_HEIGHT,
  DIARY_SUMMARY_PAGES,
  DIARY_SUMMARY_SWIPE_DISTANCE,
  DIARY_SUMMARY_SWIPE_RATIO,
  EAT_AGAIN_FILTER_TYPES,
  EDIT_FOOD_SEARCH_DEBOUNCE_MS,
  EDIT_SIMILAR_FOOD_CANDIDATE_LIMIT,
  EDIT_SIMILAR_FOOD_LIMIT,
  FOOD_LIBRARY_SORT_LABELS,
  FOOD_SEARCH_DEBOUNCE_MS,
  FOOD_SEARCH_PAGE_SIZE,
  FOOD_SEARCH_SECTION_PAGE_SIZE,
  MEAL_LABELS,
  TARGET_STATUS_STYLES,
  type DiarySummaryPage,
  type EatAgainFilterType,
} from './diaryScreenConstants';
import {
  burnEntrySubtitle,
  foodSearchNutritionSummary,
  formatFoodMacrosForGrams,
  formatDateLabel,
  formatMacroLine,
  formatMacroValue,
  generateId,
  showDatabaseError,
} from './diaryScreenHelpers';
import {
  scaleAdjustableMealItems,
  type AddForm,
  type ComboStep,
  type DeletedDiaryEntryUndo,
  type EnrichedCombo,
  type EnrichedEntryWithMacros,
  type ExerciseForm,
  type QuickAddForm,
  type RecentMealGroup,
} from './diaryScreenTypes';
import {
  CAMERA_PERMISSION_REQUIRED_MESSAGE,
  CAMERA_UNAVAILABLE_MESSAGE,
  getBarcodeCameraPermissionError,
} from './barcodeScannerPermission';
import { useAddFoodMenu } from './useAddFoodMenu';
import { useBarcodeScannerModalTransition } from './useBarcodeScannerModalTransition';
import { createBarcodeAutoScanGate } from './barcodeAutoScanGate';
import {
  barcodeLookupFailure,
  barcodeScanFailure,
  type BarcodeScannerPopup,
} from './barcodeScannerError';
import { ExerciseModals } from './ExerciseModals';
import {
  DiaryTutorialOverlay,
  type DiaryTutorialStep,
  type TutorialTarget,
} from './DiaryTutorialOverlay';

function DiarySection({
  section,
  hiddenSections,
  ...viewProps
}: ViewProps & {
  section: DiarySectionPreference;
  hiddenSections: DiarySectionPreference[];
}) {
  return hiddenSections.includes(section) ? null : <View {...viewProps} />;
}

export function DiaryScreenContent() {
  const router = useRouter();
  const { isDark } = useResolvedTheme();
  const radialStrings = getAddRadialMenuStrings();
  const { height: windowHeight } = useWindowDimensions();
  const exerciseDetailsBreakdownMaxHeight = getExerciseDetailsBreakdownMaxHeight(windowHeight);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const params = useLocalSearchParams<{ widgetAction?: string; tutorial?: string }>();
  const {
    entries: burnEntries,
    weeklyEntries: weeklyBurnEntries,
    loadEntriesForDate: loadBurnEntriesForDate,
    prefetchEntriesForDate: prefetchBurnEntriesForDate,
    loadWeeklyData: loadWeeklyBurnData,
    prefetchWeeklyData: prefetchWeeklyBurnData,
    addEntry: addBurnEntry,
    updateEntry: updateBurnEntry,
    removeEntry: removeBurnEntry,
  } = useBurnStore();
  const {
    entries,
    selectedDate,
    weeklyEntries,
    loadEntriesForDate,
    prefetchEntriesForDate,
    addEntry,
    removeEntry,
    updateEntry,
    loadWeeklyData,
    prefetchWeeklyData,
    getLastServingForFood,
  } = useDiaryStore();
  const {
    foods,
    allFoods,
    frequentFoods,
    recentFoods,
    hiddenRecentFoodIds,
    usageStats,
    loadFoodsByIds,
    findFoodByBarcode,
    searchFoods,
    addFood,
    updateFood,
    loadFrequentAndRecent,
    hideRecentFood,
    removeFoodFromState,
    refreshUsageForFood,
  } = useFoodStore();
  const { favoriteFoodIds, loadFavorites, toggleFavoriteFood } = useFavoriteFoodStore();
  const { combos, comboItems, loadCombos, createCombo, updateCombo, deleteCombo } =
    useMealComboStore();
  const { currentTarget, loadCurrentTarget, prefetchCurrentTarget, getTargetForDate } =
    useTargetsStore();
  const {
    activeMealType: suggestionMealType,
    suggestions,
    loadSuggestionsForMeal,
    dismissSuggestion,
    clearSuggestions,
  } = useSuggestionStore();
  const countryCode = usePreferencesStore((state) => state.preferences.countryCode);
  const units = usePreferencesStore((state) => state.preferences.units);
  const calorieSummaryMode = usePreferencesStore((state) => state.preferences.calorieSummaryMode);
  const increaseTargetForPositiveExercise = usePreferencesStore(
    (state) => state.preferences.increaseTargetForPositiveExercise
  );
  const reduceTargetForNegativeExercise = usePreferencesStore(
    (state) => state.preferences.reduceTargetForNegativeExercise
  );
  const setCalorieSummaryModePreference = usePreferencesStore(
    (state) => state.setCalorieSummaryModePreference
  );
  const collapsedDiarySections = usePreferencesStore(
    (state) => state.preferences.collapsedDiarySections
  );
  const hiddenDiarySections = usePreferencesStore((state) => state.preferences.hiddenDiarySections);
  const showEatAgainSuggestions = usePreferencesStore(
    (state) => state.preferences.showEatAgainSuggestions
  );
  const mealTypeTimeBuckets = usePreferencesStore((state) => state.preferences.mealTypeTimeBuckets);
  const setDiarySectionCollapsed = usePreferencesStore((state) => state.setDiarySectionCollapsed);
  const addFoodTooltipDismissed = useAddFoodTooltipStore((state) => state.dismissed);
  const addFoodTooltipHydrated = useAddFoodTooltipStore((state) => state.hydrated);
  const loadAddFoodTooltipStatus = useAddFoodTooltipStore((state) => state.loadDismissedStatus);
  const dismissAddFoodTooltip = useAddFoodTooltipStore((state) => state.dismiss);
  const foodLongPressHintDismissed = useFoodLongPressHintStore((state) => state.dismissed);
  const foodLongPressHintHydrated = useFoodLongPressHintStore((state) => state.hydrated);
  const dismissFoodLongPressHint = useFoodLongPressHintStore((state) => state.dismiss);
  const diaryTutorialCompleted = useDiaryTutorialStore((state) => state.completed);
  const diaryTutorialHydrated = useDiaryTutorialStore((state) => state.hydrated);
  const loadDiaryTutorialStatus = useDiaryTutorialStore((state) => state.loadCompletionStatus);
  const completeDiaryTutorial = useDiaryTutorialStore((state) => state.complete);

  const quickAddLabelRef = useRef<TextInput>(null);
  const barcodeCameraRef = useRef<CameraView>(null);
  const barcodeAutoScanGate = useRef(createBarcodeAutoScanGate());

  const [showAddModal, setShowAddModal] = useState(false);
  const [showExerciseModal, setShowExerciseModal] = useState(false);
  const [showLibraryFoodModal, setShowLibraryFoodModal] = useState(false);
  const [showLibraryFilters, setShowLibraryFilters] = useState(false);
  const [showPickerFilters, setShowPickerFilters] = useState(false);
  const [showQuickAddModal, setShowQuickAddModal] = useState(false);
  const [showQuickAddMacros, setShowQuickAddMacros] = useState(false);
  const [showDatePickerModal, setShowDatePickerModal] = useState(false);
  const [showDiaryTutorial, setShowDiaryTutorial] = useState(false);
  const radialTutorialRefs = useRef<Partial<Record<AddRadialAction, View | null>>>({});
  const [tutorialTargetLayoutVersion, setTutorialTargetLayoutVersion] = useState(0);
  const diaryTutorialRestoreState = useRef<{
    summaryPage: DiarySummaryPage;
    summaryMode: 'target' | 'remaining';
  } | null>(null);
  const autoTutorialHandled = useRef(false);
  const [diarySummaryPage, setDiarySummaryPage] = useState<DiarySummaryPage>('calories');
  const [quickAddFoodMealTypeOverride, setQuickAddFoodMealTypeOverride] = useState<{
    mealType: MealType;
    buckets: typeof mealTypeTimeBuckets;
  } | null>(null);
  const quickAddFoodMealType =
    quickAddFoodMealTypeOverride?.buckets === mealTypeTimeBuckets
      ? quickAddFoodMealTypeOverride.mealType
      : mealTypeForTime(new Date(), mealTypeTimeBuckets);
  function setQuickAddFoodMealType(mealType: MealType) {
    setQuickAddFoodMealTypeOverride({ mealType, buckets: mealTypeTimeBuckets });
  }
  const [revealedQuickAddFood, setRevealedQuickAddFood] = useState<Food | null>(null);
  const [openMealActionMenu, setOpenMealActionMenu] = useState<MealType | null>(null);

  useEffect(() => {
    void loadAddFoodTooltipStatus();
  }, [loadAddFoodTooltipStatus]);

  useEffect(() => {
    void loadDiaryTutorialStatus();
  }, [loadDiaryTutorialStatus]);

  useFocusEffect(
    useCallback(() => {
      const replayRequested = params.tutorial === '1';
      if (
        !replayRequested &&
        (!diaryTutorialHydrated || diaryTutorialCompleted || autoTutorialHandled.current)
      ) {
        return;
      }

      // iOS cannot reliably present a modal while the onboarding route is closing.
      // Keep the request pending until both navigation and the next render settle.
      let openTutorial: ReturnType<typeof setTimeout> | undefined;
      const interaction = InteractionManager.runAfterInteractions(() => {
        openTutorial = setTimeout(() => {
          diaryTutorialRestoreState.current = {
            summaryPage: diarySummaryPage,
            summaryMode: calorieSummaryMode,
          };
          if (!replayRequested) autoTutorialHandled.current = true;
          setShowDiaryTutorial(true);
          if (replayRequested) router.setParams({ tutorial: undefined });
        }, 0);
      });
      return () => {
        interaction.cancel();
        if (openTutorial) clearTimeout(openTutorial);
      };
    }, [
      calorieSummaryMode,
      diarySummaryPage,
      diaryTutorialCompleted,
      diaryTutorialHydrated,
      params.tutorial,
      router,
    ])
  );

  useEffect(() => {
    if (Platform.OS !== 'web' || openMealActionMenu === null || typeof document === 'undefined') {
      return;
    }

    const dismissMealActionMenu = () => setTimeout(() => setOpenMealActionMenu(null), 0);
    document.addEventListener('click', dismissMealActionMenu, true);
    return () => document.removeEventListener('click', dismissMealActionMenu, true);
  }, [openMealActionMenu]);

  const toggleDiarySection = useCallback(
    (section: DiarySectionPreference) => {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setOpenMealActionMenu(null);
      setDiarySectionCollapsed(section, !collapsedDiarySections.includes(section));
    },
    [collapsedDiarySections, setDiarySectionCollapsed]
  );
  const savedMealsCollapsed = collapsedDiarySections.includes('saved_meals');
  const quickAddFoodsCollapsed = collapsedDiarySections.includes('quick_add_foods');
  const quickAddVisible = !hiddenDiarySections.includes('quick_add_foods');
  const [quickForm, setQuickForm] = useState<QuickAddForm>({
    calories: '',
    protein: '',
    carbs: '',
    fat: '',
    label: '',
    mealType: 'snack',
  });
  const handledWidgetAction = useRef<string | null>(null);
  const [editingEntry, setEditingEntry] = useState<DiaryEntry | null>(null);
  const [deletedDiaryEntryUndo, setDeletedDiaryEntryUndo] = useState<DeletedDiaryEntryUndo | null>(
    null
  );
  const [editQuantity, setEditQuantity] = useState('');
  const [editQuickAddCalories, setEditQuickAddCalories] = useState('');
  const [editUnit, setEditUnit] = useState<ServingUnit>('g');
  const [editServingOptionKey, setEditServingOptionKey] = useState('g');
  const [editServingGramsPerUnit, setEditServingGramsPerUnit] = useState<number | null>(null);
  const [editMealType, setEditMealType] = useState<MealType>('breakfast');
  const [editFoodId, setEditFoodId] = useState<string | null>(null);
  const [selectedEditFood, setSelectedEditFood] = useState<Food | null>(null);
  const [editSuggestionReferenceFood, setEditSuggestionReferenceFood] = useState<Food | null>(null);
  const originalEditServing = useRef<{
    foodId: string;
    quantity: string;
    unit: ServingUnit;
    optionKey: string;
    gramsPerUnit: number | null;
  } | null>(null);
  const [editFoodQuery, setEditFoodQuery] = useState('');
  const [debouncedEditFoodQuery, setDebouncedEditFoodQuery] = useState('');
  const [form, setForm] = useState<AddForm>({
    name: '',
    calories: '',
    proteinPer100g: '',
    carbsPer100g: '',
    fatPer100g: '',
    mealType: 'breakfast',
    servingQuantity: '100',
    servingUnit: 'g',
  });
  const [exerciseForm, setExerciseForm] = useState<ExerciseForm>({
    name: '',
    durationMinutes: '30',
    calories: '',
    presetId: null,
  });
  const [editingBurnEntry, setEditingBurnEntry] = useState<BurnEntry | null>(null);
  const [selectedBurnDetails, setSelectedBurnDetails] = useState<{
    entry: BurnEntry;
    details: BurnDisplayDetails;
  } | null>(null);
  const [libraryFoodQuery, setLibraryFoodQuery] = useState('');
  const [debouncedLibraryFoodQuery, setDebouncedLibraryFoodQuery] = useState('');
  const [libraryFoodResultLimit, setLibraryFoodResultLimit] = useState(FOOD_SEARCH_PAGE_SIZE);
  const [librarySectionResultLimits, setLibrarySectionResultLimits] = useState<
    Record<string, number>
  >({});
  const [selectedLibraryFood, setSelectedLibraryFood] = useState<Food | null>(null);
  const [libraryFoodQuantity, setLibraryFoodQuantity] = useState('100');
  const [libraryFoodUnit, setLibraryFoodUnit] = useState<ServingUnit>('g');
  const [libraryServingOptionKey, setLibraryServingOptionKey] = useState('g');
  const [libraryServingGramsPerUnit, setLibraryServingGramsPerUnit] = useState<number | null>(null);
  const [libraryServingQuantities, setLibraryServingQuantities] = useState<Record<string, string>>(
    {}
  );
  const [libraryFoodMealType, setLibraryFoodMealType] = useState<MealType>('breakfast');
  const [showBarcodeScanner, setShowBarcodeScanner] = useState(false);
  const [manualBarcodeInput, setManualBarcodeInput] = useState('');
  const [barcodeLookupLoading, setBarcodeLookupLoading] = useState(false);
  const [barcodeImageLoading, setBarcodeImageLoading] = useState(false);
  const [barcodePhotoPickerActive, setBarcodePhotoPickerActive] = useState(false);
  const [barcodeCameraReady, setBarcodeCameraReady] = useState(false);
  const [barcodeScannerError, setBarcodeScannerError] = useState<string | null>(null);
  const [barcodeScannerPopup, setBarcodeScannerPopup] = useState<BarcodeScannerPopup | null>(null);
  const [barcodeScanned, setBarcodeScanned] = useState(false);
  const barcodeCameraPermissionRequestStarted = useRef(false);
  const brandedFoodDatabaseService = useMemo(() => new BrandedFoodDatabaseService(), []);
  const [libraryFoodCategoryFilter, setLibraryFoodCategoryFilter] =
    useState<FoodLibraryCategory | null>(null);
  const [libraryFoodSort, setLibraryFoodSort] = useState<FoodLibrarySort>('best');
  const [showLibrarySortMenu, setShowLibrarySortMenu] = useState(false);
  const [revealedLibrarySourceFoodId, setRevealedLibrarySourceFoodId] = useState<string | null>(
    null
  );
  const [revealedDiaryEntryId, setRevealedDiaryEntryId] = useState<string | null>(null);
  const deletedDiaryEntryUndoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [showEatAgainModal, setShowEatAgainModal] = useState(false);
  const [eatAgainStep, setEatAgainStep] = useState<'pick' | 'confirm'>('pick');
  const [eatAgainFilterType, setEatAgainFilterType] = useState<EatAgainFilterType>('all');
  const [eatAgainItems, setEatAgainItems] = useState<EatAgainItem[]>([]);
  const eatAgainQuantityDrafts = useRef<Record<number, string>>({});
  const [eatAgainTargetMealType, setEatAgainTargetMealType] = useState<MealType>('breakfast');

  const [showMealCombosModal, setShowMealCombosModal] = useState(false);
  const [mealCombosStep, setMealCombosStep] = useState<ComboStep>('list');
  const [templateTargetMealType, setTemplateTargetMealType] = useState<MealType | null>(null);
  const [logComboId, setLogComboId] = useState<string | null>(null);
  const [logComboMealType, setLogComboMealType] = useState<MealType>('breakfast');
  const [logComboItems, setLogComboItems] = useState<AdjustableMealItem[]>([]);
  const logComboQuantityDrafts = useRef<Record<number, string>>({});
  const [logComboServings, setLogComboServings] = useState('1');
  const [editingComboId, setEditingComboId] = useState<string | null>(null);
  const [comboEditOpenedFromList, setComboEditOpenedFromList] = useState(false);
  const [editComboName, setEditComboName] = useState('');
  const [editComboItems, setEditComboItems] = useState<AdjustableMealItem[]>([]);
  const [editComboQuantityDrafts, setEditComboQuantityDrafts] = useState<Record<number, string>>(
    {}
  );
  const [revealedPickerSourceFoodId, setRevealedPickerSourceFoodId] = useState<string | null>(null);
  const [pickerQuery, setPickerQuery] = useState('');
  const [debouncedPickerQuery, setDebouncedPickerQuery] = useState('');
  const [pickerFoodResultLimit, setPickerFoodResultLimit] = useState(FOOD_SEARCH_PAGE_SIZE);
  const [pickerSectionResultLimits, setPickerSectionResultLimits] = useState<
    Record<string, number>
  >({});
  const [pickerFoodCategoryFilter, setPickerFoodCategoryFilter] =
    useState<FoodLibraryCategory | null>(null);
  const [pickerFoodSort, setPickerFoodSort] = useState<FoodLibrarySort>('best');
  const [showPickerSortMenu, setShowPickerSortMenu] = useState(false);
  const [diaryLoading, setDiaryLoading] = useState(false);
  const [diaryLoadError, setDiaryLoadError] = useState<string | null>(null);
  const loadedDiaryDate = useRef<string | null>(null);
  const [today, setToday] = useState(() => localDateString());

  // Auto-update today at midnight
  useEffect(() => {
    const now = new Date();
    const msUntilMidnight =
      new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
    const t = setTimeout(() => {
      setToday(localDateString());
    }, msUntilMidnight);
    return () => clearTimeout(t);
  }, [today]);

  useEffect(
    () => () => {
      if (deletedDiaryEntryUndoTimer.current) {
        clearTimeout(deletedDiaryEntryUndoTimer.current);
      }
    },
    []
  );

  const loadDiaryScreenData = useCallback(
    (date: string, options: { showLoading?: boolean; includeStaticData?: boolean } = {}) => {
      loadedDiaryDate.current = date;
      const showLoading = options.showLoading ?? true;
      const includeStaticData = options.includeStaticData ?? true;
      if (showLoading) setDiaryLoading(true);
      setDiaryLoadError(null);
      try {
        loadEntriesForDate(date);
        loadBurnEntriesForDate(date);
        loadWeeklyData(date);
        loadWeeklyBurnData(date);
        loadCurrentTarget(date);
        if (includeStaticData) {
          loadFrequentAndRecent();
          loadFavorites();
          loadCombos();
          const diaryState = useDiaryStore.getState();
          const favoriteState = useFavoriteFoodStore.getState();
          const comboState = useMealComboStore.getState();
          const foodState = useFoodStore.getState();
          loadFoodsByIds([
            ...diaryState.entries.map((entry) => entry.foodId),
            ...diaryState.weeklyEntries.map((entry) => entry.foodId),
            ...favoriteState.favoriteFoodIds,
            ...comboState.comboItems.map((item) => item.foodId),
            ...foodState.frequentFoods.map((food) => food.id),
            ...foodState.recentFoods.map((food) => food.id),
          ]);
        }
      } catch (error) {
        setDiaryLoadError(formatDatabaseErrorMessage(error, 'Could not load your diary.'));
      } finally {
        if (showLoading) setDiaryLoading(false);
      }
    },
    [
      loadEntriesForDate,
      loadBurnEntriesForDate,
      loadWeeklyData,
      loadWeeklyBurnData,
      loadCurrentTarget,
      loadFavorites,
      loadFoodsByIds,
      loadFrequentAndRecent,
      loadCombos,
    ]
  );

  // Initial load
  useEffect(() => {
    if (loadedDiaryDate.current !== selectedDate) {
      loadDiaryScreenData(selectedDate);
    }
  }, [loadDiaryScreenData, selectedDate]);

  useFocusEffect(
    useCallback(() => {
      loadCurrentTarget(selectedDate);
    }, [loadCurrentTarget, selectedDate])
  );

  const navigateToDate = useCallback(
    (date: string, options: { showLoading?: boolean } = {}) => {
      loadDiaryScreenData(date, { ...options, includeStaticData: false });
      clearSuggestions();
    },
    [clearSuggestions, loadDiaryScreenData]
  );

  const prefetchDiaryScreenData = useCallback(
    (date: string) => {
      prefetchEntriesForDate(date);
      prefetchBurnEntriesForDate(date);
      prefetchWeeklyData(date);
      prefetchWeeklyBurnData(date);
      prefetchCurrentTarget(date);
    },
    [
      prefetchBurnEntriesForDate,
      prefetchCurrentTarget,
      prefetchEntriesForDate,
      prefetchWeeklyBurnData,
      prefetchWeeklyData,
    ]
  );

  useEffect(() => {
    prefetchDiaryScreenData(dateOffset(selectedDate, -1));
    prefetchDiaryScreenData(dateOffset(selectedDate, 1));
  }, [prefetchDiaryScreenData, selectedDate]);

  const foodMap = useMemo(() => {
    const map = new Map<string, Food>();
    for (const f of allFoods) map.set(f.id, f);
    return map;
  }, [allFoods]);
  const quickAddFoods = useMemo(
    () =>
      buildQuickAddFoods({
        foods: allFoods,
        usageStats,
        favoriteFoodIds,
        now: new Date(`${today}T23:59:59`),
      }),
    [allFoods, favoriteFoodIds, today, usageStats]
  );
  const favoriteFoodIdSet = useMemo(() => new Set(favoriteFoodIds), [favoriteFoodIds]);

  function handleFoodLongPress(action: () => void): void {
    void dismissFoodLongPressHint();
    action();
  }
  const enrichedEntries = useMemo<EnrichedEntryWithMacros[]>(() => {
    return entries
      .map((entry) => {
        const food = foodMap.get(entry.foodId);
        if (!food) return null;
        const totalCalories = Math.round((food.caloriesPer100g * entry.quantityG) / 100);
        const macros = getEntryMacroTotals(entry, food);
        return { ...entry, food, totalCalories, macros };
      })
      .filter((e): e is EnrichedEntryWithMacros => e !== null)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [entries, foodMap]);

  const totalCalories = useMemo(
    () => enrichedEntries.reduce((sum, e) => sum + e.totalCalories, 0),
    [enrichedEntries]
  );
  const targetCalories = currentTarget?.calories ?? null;
  const goalExcludedCalories = getGoalExcludedTargetCalories(currentTarget);
  const totalBurnCalories = useMemo(
    () =>
      burnEntries.reduce(
        (sum, entry) =>
          sum +
          (isSyncedBurnChild(entry, burnEntries)
            ? 0
            : Math.round(getBurnCalorieAdjustment(entry, goalExcludedCalories))),
        0
      ),
    [burnEntries, goalExcludedCalories]
  );
  const targetExerciseAdjustment = useMemo(
    () =>
      burnEntries.reduce(
        (sum, entry) =>
          sum +
          (isSyncedBurnChild(entry, burnEntries)
            ? 0
            : Math.round(
                getBurnTargetAdjustment(
                  entry,
                  goalExcludedCalories,
                  reduceTargetForNegativeExercise,
                  increaseTargetForPositiveExercise
                )
              )),
        0
      ),
    [
      burnEntries,
      increaseTargetForPositiveExercise,
      goalExcludedCalories,
      reduceTargetForNegativeExercise,
    ]
  );
  const targetProgress =
    targetCalories !== null
      ? getExerciseAdjustedCalorieTargetProgress(
          totalCalories,
          targetCalories,
          targetExerciseAdjustment,
          reduceTargetForNegativeExercise,
          increaseTargetForPositiveExercise,
          burnEntries.some(
            (entry) =>
              entry.sourceType === 'synced_total_calories' && !isSyncedBurnChild(entry, burnEntries)
          )
        )
      : null;
  // 7 days ending on selectedDate
  const weekDates = useMemo(() => {
    const dates: string[] = [];
    for (let i = 6; i >= 0; i--) dates.push(dateOffset(selectedDate, -i));
    return dates;
  }, [selectedDate]);

  const weeklyTotals = useMemo(() => {
    const calMap = new Map<string, number>();
    const datesWithEntries = new Set<string>();
    for (const d of weekDates) calMap.set(d, 0);
    for (const entry of weeklyEntries) {
      if (!calMap.has(entry.date)) continue;
      datesWithEntries.add(entry.date);
      const food = foodMap.get(entry.foodId);
      if (!food) continue;
      const cals = Math.round((food.caloriesPer100g * entry.quantityG) / 100);
      calMap.set(entry.date, (calMap.get(entry.date) ?? 0) + cals);
    }
    return weekDates.map((d) => ({
      date: d,
      calories: calMap.get(d) ?? 0,
      hasFoodEntries: datesWithEntries.has(d),
    }));
  }, [weeklyEntries, foodMap, weekDates]);

  const weeklySummary = useMemo(
    () =>
      summarizeDiaryWeek(
        weeklyTotals.map((day) => {
          const target = getTargetForDate(day.date);
          const goalExcluded = getGoalExcludedTargetCalories(target);
          const exerciseCalories = weeklyBurnEntries.reduce(
            (sum, entry) =>
              entry.date !== day.date || isSyncedBurnChild(entry, weeklyBurnEntries)
                ? sum
                : sum +
                  Math.round(
                    getBurnTargetAdjustment(
                      entry,
                      goalExcluded,
                      reduceTargetForNegativeExercise,
                      increaseTargetForPositiveExercise
                    )
                  ),
            0
          );
          return {
            date: day.date,
            consumedCalories: day.calories,
            hasFoodEntries: day.hasFoodEntries,
            baseTargetCalories: target?.calories ?? null,
            exerciseCalories,
            hasSyncedTotalCalories: weeklyBurnEntries.some(
              (entry) => entry.date === day.date && entry.sourceType === 'synced_total_calories'
            ),
          };
        }),
        reduceTargetForNegativeExercise,
        increaseTargetForPositiveExercise
      ),
    [
      getTargetForDate,
      increaseTargetForPositiveExercise,
      reduceTargetForNegativeExercise,
      weeklyBurnEntries,
      weeklyTotals,
    ]
  );

  const dailyMacroSummary = useMemo(
    () =>
      getMacroSummaryForEntries(
        enrichedEntries.map((entry) => ({
          totalCalories: entry.totalCalories,
          macros: entry.macros,
          quantityG: entry.quantityG,
        }))
      ),
    [enrichedEntries]
  );

  const maxWeeklyCal = useMemo(
    () =>
      Math.max(
        ...weeklySummary.days.map((day) => day.consumedCalories),
        ...weeklySummary.days.map((day) => day.actualTargetCalories ?? 0),
        1
      ),
    [weeklySummary]
  );

  const weeklyAverage = weeklySummary.averageCalories;
  const weeklyTargetDelta = weeklySummary.averageTargetDelta;
  const hasDiaryEntries = enrichedEntries.length > 0;
  const recentMealGroups = useMemo<RecentMealGroup[]>(() => {
    return buildRecentMealGroups(weeklyEntries, foodMap, selectedDate).map((group) => {
      const entries = group.entries.map((entry) => ({
        ...entry,
        macros: getEntryMacroTotals(entry, entry.food),
      }));
      return {
        ...group,
        entries,
        macroSummary: getMacroSummaryForEntries(
          entries.map((entry) => ({
            totalCalories: entry.totalCalories,
            macros: entry.macros,
            quantityG: entry.quantityG,
          }))
        ),
      };
    });
  }, [weeklyEntries, foodMap, selectedDate]);

  const filteredGroups = useMemo(
    () =>
      eatAgainFilterType === 'all'
        ? recentMealGroups
        : recentMealGroups.filter((g) => g.mealType === eatAgainFilterType),
    [recentMealGroups, eatAgainFilterType]
  );

  const enrichedCombos = useMemo<EnrichedCombo[]>(() => {
    return combos.map((combo) => {
      const items = comboItems
        .filter((item) => item.comboId === combo.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .flatMap((item) => {
          const food = foodMap.get(item.foodId);
          if (!food) return [];
          return [
            {
              ...item,
              food,
              itemCalories: Math.round((food.caloriesPer100g * item.quantityG) / 100),
            },
          ];
        });
      const totalCalories = items.reduce((sum, item) => sum + item.itemCalories, 0);
      return { ...combo, items, totalCalories };
    });
  }, [combos, comboItems, foodMap]);

  const logCombo = enrichedCombos.find((c) => c.id === logComboId) ?? null;

  const visibleRecentUsageStats = useMemo(() => {
    const nextUsageStats = new Map(usageStats);
    for (const foodId of hiddenRecentFoodIds) {
      nextUsageStats.delete(foodId);
    }
    return nextUsageStats;
  }, [hiddenRecentFoodIds, usageStats]);
  const hiddenRecentFoodIdSet = useMemo(() => new Set(hiddenRecentFoodIds), [hiddenRecentFoodIds]);
  const recentFoodIdSet = useMemo(() => new Set(recentFoods.map((food) => food.id)), [recentFoods]);
  useEffect(() => {
    const timer = setTimeout(
      () => setDebouncedLibraryFoodQuery(libraryFoodQuery),
      FOOD_SEARCH_DEBOUNCE_MS
    );
    return () => clearTimeout(timer);
  }, [libraryFoodQuery]);

  useEffect(() => {
    const timer = setTimeout(
      () => setDebouncedEditFoodQuery(editFoodQuery),
      EDIT_FOOD_SEARCH_DEBOUNCE_MS
    );
    return () => clearTimeout(timer);
  }, [editFoodQuery]);

  const libraryPersonalFoods = useMemo(
    () => searchFoods(debouncedLibraryFoodQuery, libraryFoodResultLimit),
    [debouncedLibraryFoodQuery, foods, libraryFoodResultLimit, searchFoods]
  );
  const libraryLocalSections = useMemo(() => {
    const localQuery = debouncedLibraryFoodQuery;
    if (!localQuery.trim()) {
      const promotedFoods = promotedRecentAndFrequentFoods(recentFoods, frequentFoods);
      return [
        {
          sourceId: 'my-foods' as const,
          title: 'Recent and frequent foods',
          foods: promotedFoods.filter((food) => !hiddenRecentFoodIdSet.has(food.id)),
          status: 'ready' as const,
          message: null,
        },
      ];
    }

    return unifiedFoodSearchService.getLocalSections({
      query: localQuery,
      personalFoods: libraryPersonalFoods,
      usageStats: visibleRecentUsageStats,
      userCountryCode: countryCode,
      maxLocalResults: libraryFoodResultLimit,
    });
  }, [
    debouncedLibraryFoodQuery,
    countryCode,
    frequentFoods,
    hiddenRecentFoodIds,
    hiddenRecentFoodIdSet,
    libraryFoodResultLimit,
    libraryPersonalFoods,
    recentFoods,
    visibleRecentUsageStats,
  ]);
  const filteredLibrarySearchSections = useMemo<FoodSearchSection[]>(
    () =>
      libraryLocalSections.map((section) => ({
        ...section,
        foods: sortLibraryFoods(
          section.foods.filter((food) =>
            foodMatchesLibraryFilters(food, libraryFoodCategoryFilter)
          ),
          libraryFoodSort,
          visibleRecentUsageStats
        ),
      })),
    [libraryFoodCategoryFilter, libraryFoodSort, libraryLocalSections, visibleRecentUsageStats]
  );
  const libraryResultCount = useMemo(
    () => filteredLibrarySearchSections.reduce((sum, section) => sum + section.foods.length, 0),
    [filteredLibrarySearchSections]
  );
  const trimmedLibraryFoodQuery = libraryFoodQuery.trim();
  const isLibrarySearchSettling = trimmedLibraryFoodQuery !== debouncedLibraryFoodQuery.trim();
  const showLibrarySearchEmptyState =
    trimmedLibraryFoodQuery.length > 0 && !isLibrarySearchSettling && libraryResultCount === 0;
  const libraryActiveFilterChips = useMemo(
    () => [
      ...(libraryFoodCategoryFilter
        ? [
            {
              id: 'category',
              label: libraryFoodCategoryFilter,
              onClear: () => setLibraryFoodCategoryFilter(null),
            },
          ]
        : []),
      ...(libraryFoodSort !== 'best'
        ? [
            {
              id: 'sort',
              label: `Sort: ${FOOD_LIBRARY_SORT_LABELS[libraryFoodSort]}`,
              onClear: () => setLibraryFoodSort('best' as const),
            },
          ]
        : []),
    ],
    [libraryFoodCategoryFilter, libraryFoodSort]
  );
  const libraryActiveFilterCount = libraryActiveFilterChips.length;
  const libraryFilterToggleLabel = libraryFoodFilterToggleLabel(libraryActiveFilterCount);
  const parsedLibraryFoodQuantity = parseFloat(libraryFoodQuantity);
  const libraryFoodPreviewGrams =
    selectedLibraryFood && libraryFoodQuantity && !isNaN(parsedLibraryFoodQuantity)
      ? libraryServingGramsPerUnit != null
        ? parsedLibraryFoodQuantity * libraryServingGramsPerUnit
        : servingQuantityToGrams({
            foodName: selectedLibraryFood.name,
            quantity: parsedLibraryFoodQuantity,
            unit: libraryFoodUnit,
            servingSizeG: selectedLibraryFood.servingSizeG,
            servingUnit: selectedLibraryFood.servingUnit,
            servingWeightsG: selectedLibraryFood.servingWeightsG,
          })
      : null;
  const libraryFoodPreviewCalories =
    selectedLibraryFood && libraryFoodPreviewGrams !== null
      ? Math.round((selectedLibraryFood.caloriesPer100g * libraryFoodPreviewGrams) / 100)
      : null;
  const libraryFoodPreviewMacroLine =
    selectedLibraryFood && libraryFoodPreviewGrams !== null
      ? formatFoodMacrosForGrams(selectedLibraryFood, libraryFoodPreviewGrams)
      : null;

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedPickerQuery(pickerQuery), FOOD_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [pickerQuery]);

  const pickerLocalSections = useMemo(() => {
    const localQuery = debouncedPickerQuery;
    if (!localQuery.trim()) {
      const promotedFoods = promotedRecentAndFrequentFoods(recentFoods, frequentFoods);
      return [
        {
          sourceId: 'my-foods' as const,
          title: 'Recent and frequent foods',
          foods: promotedFoods.filter((food) => !hiddenRecentFoodIdSet.has(food.id)),
          status: 'ready' as const,
          message: null,
        },
      ];
    }

    return unifiedFoodSearchService.getLocalSections({
      query: localQuery,
      personalFoods: searchFoods(localQuery, pickerFoodResultLimit),
      usageStats: visibleRecentUsageStats,
      userCountryCode: countryCode,
      maxLocalResults: pickerFoodResultLimit,
    });
  }, [
    countryCode,
    debouncedPickerQuery,
    frequentFoods,
    hiddenRecentFoodIdSet,
    pickerFoodResultLimit,
    recentFoods,
    searchFoods,
    visibleRecentUsageStats,
  ]);
  const filteredPickerSearchSections = useMemo<FoodSearchSection[]>(
    () =>
      pickerLocalSections.map((section) => ({
        ...section,
        foods: sortLibraryFoods(
          section.foods.filter((food) => foodMatchesLibraryFilters(food, pickerFoodCategoryFilter)),
          pickerFoodSort,
          visibleRecentUsageStats
        ),
      })),
    [pickerFoodCategoryFilter, pickerFoodSort, pickerLocalSections, visibleRecentUsageStats]
  );
  const pickerResultCount = useMemo(
    () => filteredPickerSearchSections.reduce((sum, section) => sum + section.foods.length, 0),
    [filteredPickerSearchSections]
  );
  const trimmedPickerQuery = pickerQuery.trim();
  const isPickerSearchSettling = trimmedPickerQuery !== debouncedPickerQuery.trim();
  const showPickerSearchEmptyState =
    trimmedPickerQuery.length > 0 && !isPickerSearchSettling && pickerResultCount === 0;
  const pickerActiveFilterCount =
    (pickerFoodCategoryFilter ? 1 : 0) + (pickerFoodSort === 'best' ? 0 : 1);

  function handleAddEntry() {
    const name = form.name.trim();
    const enteredEnergy = parseFloat(form.calories);
    const servingQuantity = parseFloat(form.servingQuantity);

    if (
      !name ||
      isNaN(enteredEnergy) ||
      enteredEnergy <= 0 ||
      isNaN(servingQuantity) ||
      servingQuantity <= 0
    ) {
      Alert.alert('Invalid input', 'Please fill in all fields with valid values.');
      return;
    }

    const quantityG = servingQuantityToGrams({
      foodName: name,
      quantity: servingQuantity,
      unit: form.servingUnit,
    });
    const calories = preferredEnergyInputToKcal(enteredEnergy, units);
    const caloriesPer100g = (calories / quantityG) * 100;
    const proteinPer100g = parseFloat(form.proteinPer100g) || 0;
    const carbsPer100g = parseFloat(form.carbsPer100g) || 0;
    const fatPer100g = parseFloat(form.fatPer100g) || 0;
    const now = new Date().toISOString();
    const foodId = generateId();

    const food: Food = {
      id: foodId,
      name,
      caloriesPer100g,
      proteinPer100g,
      carbsPer100g,
      fatPer100g,
      servingSizeG: quantityG,
      servingQuantity,
      servingUnit: form.servingUnit,
      servingDescription: `${servingQuantity} ${servingUnitLabel(form.servingUnit)}`,
      barcode: null,
      source: 'user',
      createdAt: now,
    };

    const entry: DiaryEntry = {
      id: generateId(),
      foodId,
      date: selectedDate,
      mealType: form.mealType,
      quantityG,
      servingQuantity,
      servingUnit: form.servingUnit,
      createdAt: now,
    };

    try {
      addFood(food);
      addEntry(entry);
      loadSuggestionsForMeal(foodId, form.mealType, selectedDate);
      refreshUsageForFood(foodId);
    } catch (error) {
      showDatabaseError(error, 'Could not save entry. Please try again.');
      return;
    }
    setShowAddModal(false);
    setForm({
      name: '',
      calories: '',
      proteinPer100g: '',
      carbsPer100g: '',
      fatPer100g: '',
      mealType: 'breakfast',
      servingQuantity: '100',
      servingUnit: 'g',
    });
  }

  function handleQuickAdd() {
    const enteredEnergy = parseFloat(quickForm.calories);
    if (isNaN(enteredEnergy) || enteredEnergy <= 0) {
      Alert.alert('Invalid input', 'Please enter a valid energy amount.');
      return;
    }

    const optionalMacros = [quickForm.protein, quickForm.carbs, quickForm.fat].map((value) => {
      if (!value.trim()) return null;
      const parsed = parseFloat(value);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
    });
    if (optionalMacros.some((value) => value === undefined)) {
      Alert.alert('Invalid input', 'Please enter valid non-negative macro amounts.');
      return;
    }
    const [proteinPer100g, carbsPer100g, fatPer100g] = optionalMacros as (number | null)[];

    const label = quickForm.label.trim() || 'Quick add';
    const now = new Date().toISOString();
    const foodId = generateId();

    const food: Food = {
      id: foodId,
      name: label,
      caloriesPer100g: preferredEnergyInputToKcal(enteredEnergy, units),
      proteinPer100g,
      carbsPer100g,
      fatPer100g,
      servingSizeG: defaultServingQuantityG({ servingSizeG: null }),
      servingQuantity: defaultServingQuantityG({ servingSizeG: null }),
      servingUnit: 'g',
      servingDescription: '100 g',
      barcode: null,
      source: 'quick_add',
      createdAt: now,
    };

    const entry: DiaryEntry = {
      id: generateId(),
      foodId,
      date: selectedDate,
      mealType: quickForm.mealType,
      quantityG: defaultServingQuantityG(food),
      servingQuantity: defaultServingQuantityG(food),
      servingUnit: 'g',
      createdAt: now,
    };

    try {
      addFood(food);
      addEntry(entry);
      refreshUsageForFood(foodId);
    } catch (error) {
      showDatabaseError(error, 'Could not save quick add. Please try again.');
      return;
    }
    setShowQuickAddModal(false);
    setQuickForm({
      calories: '',
      protein: '',
      carbs: '',
      fat: '',
      label: '',
      mealType: 'snack',
    });
    setShowQuickAddMacros(false);
  }

  const openQuickAddModal = useCallback(
    (mealType?: MealType) => {
      const nextMealType = mealType ?? mealTypeForTime(new Date(), mealTypeTimeBuckets);
      setQuickForm((current) => ({ ...current, mealType: nextMealType }));
      setShowQuickAddMacros(false);
      setShowQuickAddModal(true);
    },
    [mealTypeTimeBuckets]
  );

  function applyExercisePreset(preset: ExercisePreset) {
    const duration = parseFloat(exerciseForm.durationMinutes);
    const calories = estimateExerciseCalories(preset.caloriesPerHour, duration);
    setExerciseForm((current) => ({
      ...current,
      name: preset.name,
      presetId: preset.id,
      calories: calories > 0 ? formatEnergyInputValue(calories, units) : current.calories,
    }));
  }

  function updateExerciseDuration(durationMinutes: string) {
    const preset = EXERCISE_PRESETS.find((p) => p.id === exerciseForm.presetId);
    const duration = parseFloat(durationMinutes);
    setExerciseForm((current) => ({
      ...current,
      durationMinutes,
      calories: preset
        ? formatEnergyInputValue(estimateExerciseCalories(preset.caloriesPerHour, duration), units)
        : current.calories,
    }));
  }

  function handleAddExercise() {
    const name = exerciseForm.name.trim();
    const durationMinutes = parseFloat(exerciseForm.durationMinutes);
    const enteredEnergy = parseFloat(exerciseForm.calories);

    if (
      !name ||
      isNaN(durationMinutes) ||
      durationMinutes <= 0 ||
      isNaN(enteredEnergy) ||
      enteredEnergy <= 0
    ) {
      Alert.alert('Invalid input', 'Please enter an exercise, duration, and calories burned.');
      return;
    }

    const caloriesBurned = preferredEnergyInputToKcal(enteredEnergy, units);

    const entry: BurnEntry = {
      id: editingBurnEntry?.id ?? generateId(),
      name,
      date: editingBurnEntry?.date ?? selectedDate,
      durationMinutes,
      caloriesBurned: Math.round(caloriesBurned),
      createdAt: editingBurnEntry?.createdAt ?? new Date().toISOString(),
      sourceType: editingBurnEntry?.sourceType ?? 'manual',
      syncedAt: editingBurnEntry?.syncedAt ?? null,
      sourceName: editingBurnEntry?.sourceName ?? null,
    };

    try {
      if (editingBurnEntry) {
        updateBurnEntry(entry);
      } else {
        addBurnEntry(entry);
      }
    } catch (error) {
      showDatabaseError(error, 'Could not save exercise. Please try again.');
      return;
    }
    setShowExerciseModal(false);
    setEditingBurnEntry(null);
    setExerciseForm({ name: '', durationMinutes: '30', calories: '', presetId: null });
  }

  function openExerciseModal(entry?: BurnEntry) {
    setEditingBurnEntry(entry ?? null);
    setExerciseForm(
      entry
        ? {
            name: entry.name,
            durationMinutes: entry.durationMinutes.toString(),
            calories: formatEnergyInputValue(entry.caloriesBurned, units),
            presetId: null,
          }
        : { name: '', durationMinutes: '30', calories: '', presetId: null }
    );
    setShowExerciseModal(true);
  }

  function closeExerciseModal() {
    setShowExerciseModal(false);
    setEditingBurnEntry(null);
    setExerciseForm({ name: '', durationMinutes: '30', calories: '', presetId: null });
  }

  function handleDeleteBurnEntry(id: string) {
    const doDelete = () => {
      try {
        removeBurnEntry(id);
      } catch (error) {
        showDatabaseError(error, 'Could not delete exercise. Please try again.');
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm('Remove this exercise from your diary?')) doDelete();
      return;
    }
    Alert.alert('Delete exercise', 'Remove this exercise from your diary?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: doDelete },
    ]);
  }

  const openFoodSearchModal = useCallback(
    (mealType?: MealType) => {
      const nextMealType = mealType ?? mealTypeForTime(new Date(), mealTypeTimeBuckets);
      setShowAddModal(false);
      setSelectedLibraryFood(null);
      setLibraryFoodQuantity(defaultServingInputString({ servingSizeG: null }));
      setLibraryFoodUnit('g');
      setLibraryFoodMealType(nextMealType);
      setLibraryFoodQuery('');
      setDebouncedLibraryFoodQuery('');
      setLibraryFoodCategoryFilter(null);
      setLibraryFoodSort('best');
      setShowLibrarySortMenu(false);
      setShowLibraryFilters(false);
      setRevealedLibrarySourceFoodId(null);
      setShowLibraryFoodModal(true);
    },
    [mealTypeTimeBuckets]
  );

  function openManualFoodModal() {
    setShowLibraryFoodModal(false);
    setForm((current) => ({ ...current, mealType: libraryFoodMealType }));
    setShowAddModal(true);
  }

  const presentBarcodeScanner = useCallback(() => {
    barcodeAutoScanGate.current.reset();
    setManualBarcodeInput('');
    setBarcodeScannerError(null);
    setBarcodeScannerPopup(null);
    setBarcodeScanned(false);
    setBarcodeCameraReady(false);
    barcodeCameraPermissionRequestStarted.current = false;

    if (Platform.OS === 'web') {
      setBarcodeScannerError(
        'Camera barcode scanning is not supported on web. Enter the barcode number instead.'
      );
    }

    setShowBarcodeScanner(true);
  }, []);

  const dismissBarcodeScanner = useCallback(() => {
    barcodeAutoScanGate.current.reset();
    setShowBarcodeScanner(false);
    setBarcodeLookupLoading(false);
    setBarcodeImageLoading(false);
    setBarcodePhotoPickerActive(false);
    setBarcodeCameraReady(false);
    setBarcodeScanned(false);
    setBarcodeScannerPopup(null);
  }, []);

  const {
    closeScanner: closeBarcodeScanner,
    handleLibraryDismissed: handleLibraryFoodModalDismissed,
    leaveScanner: leaveBarcodeScanner,
    handleScannerDismissed: handleBarcodeScannerDismissed,
    openScannerFromDiary: openBarcodeScanner,
    openScannerFromLibrary: openBarcodeScannerFromLibrary,
    showScannerResultInLibrary,
  } = useBarcodeScannerModalTransition({
    platform: Platform.OS,
    dismissLibrary: () => setShowLibraryFoodModal(false),
    dismissScanner: dismissBarcodeScanner,
    presentLibrary: () => setShowLibraryFoodModal(true),
    presentScanner: presentBarcodeScanner,
  });

  const handleBarcodeScannerShown = useCallback(() => {
    if (Platform.OS === 'web' || barcodeCameraPermissionRequestStarted.current) return;

    barcodeCameraPermissionRequestStarted.current = true;
    void getBarcodeCameraPermissionError(cameraPermission, requestCameraPermission).then(
      (permissionError) => {
        if (permissionError) setBarcodeScannerError(permissionError);
      }
    );
  }, [cameraPermission, requestCameraPermission]);

  const {
    addButtonRef,
    addButtonPressed,
    addRadialActiveAction,
    handleAddButtonLongPress,
    handleAddButtonPress,
    handleAddButtonPressIn,
    handleAddButtonPressMove,
    handleAddButtonPressOut,
    handleAddButtonWebMouseDown,
    handleAddRadialOptionPress,
    handleDismissAddFoodTooltip,
    showAddFoodTooltip,
    showAddRadialMenu,
    setTutorialRadialAction,
  } = useAddFoodMenu({
    addFoodTooltipDismissed,
    addFoodTooltipHydrated,
    dismissAddFoodTooltip,
    openBarcodeScanner: () => {
      setLibraryFoodMealType(mealTypeForTime(new Date(), mealTypeTimeBuckets));
      void openBarcodeScanner();
    },
    openEatAgainModal,
    openExerciseModal,
    openFoodSearchModal,
    openQuickAddModal: () => {
      if (quickAddVisible) openQuickAddModal();
    },
    openTemplatesModal: () => {
      setTemplateTargetMealType(null);
      setMealCombosStep('list');
      setShowMealCombosModal(true);
    },
  });

  const handleDiaryTutorialStepChange = useCallback(
    (step: DiaryTutorialStep) => {
      setDiarySummaryPage(step.summaryPage ?? 'calories');
      setCalorieSummaryModePreference(step.summaryMode ?? 'target');
      setTutorialRadialAction(step.radialAction ?? null);
    },
    [setCalorieSummaryModePreference, setTutorialRadialAction]
  );

  const getTutorialTargetView = useCallback(
    (target: TutorialTarget): View | null =>
      target === 'add'
        ? addButtonRef.current
        : target === 'summary' || target === 'tabs'
          ? null
          : (radialTutorialRefs.current[target] ?? null),
    [addButtonRef]
  );

  const handleTutorialTargetLayout = useCallback(() => {
    if (showDiaryTutorial) setTutorialTargetLayoutVersion((version) => version + 1);
  }, [showDiaryTutorial]);

  const dismissDiaryTutorial = useCallback(() => {
    const restoreState = diaryTutorialRestoreState.current;
    if (restoreState) {
      setDiarySummaryPage(restoreState.summaryPage);
      setCalorieSummaryModePreference(restoreState.summaryMode);
    }
    setTutorialRadialAction(null);
    setShowDiaryTutorial(false);
    void completeDiaryTutorial();
  }, [completeDiaryTutorial, setCalorieSummaryModePreference, setTutorialRadialAction]);

  function handleLibraryCategoryFilterChange(category: FoodLibraryCategory) {
    setLibraryFoodCategoryFilter((current) => (current === category ? null : category));
    setSelectedLibraryFood(null);
    setRevealedLibrarySourceFoodId(null);
  }

  function handleLibrarySortChange(sort: FoodLibrarySort) {
    setLibraryFoodSort(sort);
    setShowLibrarySortMenu(false);
  }

  function clearLibraryFoodFilters() {
    setLibraryFoodCategoryFilter(null);
    setLibraryFoodSort('best');
    setShowLibrarySortMenu(false);
  }

  function toggleLibraryFilters() {
    if (showLibraryFilters) {
      setShowLibrarySortMenu(false);
    }
    setShowLibraryFilters((visible) => !visible);
  }

  function handleLibraryFoodQueryChange(value: string) {
    setLibraryFoodQuery(value);
    setLibraryFoodResultLimit(FOOD_SEARCH_PAGE_SIZE);
    setLibrarySectionResultLimits({});
    setSelectedLibraryFood(null);
    setRevealedLibrarySourceFoodId(null);
  }

  function handlePickerFoodQueryChange(value: string) {
    setPickerQuery(value);
    setPickerFoodResultLimit(FOOD_SEARCH_PAGE_SIZE);
    setPickerSectionResultLimits({});
  }

  function handlePickerCategoryFilterChange(category: FoodLibraryCategory) {
    setPickerFoodCategoryFilter((current) => (current === category ? null : category));
    setPickerSectionResultLimits({});
  }

  function handlePickerSortChange(sort: FoodLibrarySort) {
    setPickerFoodSort(sort);
    setShowPickerSortMenu(false);
  }

  function clearPickerFoodFilters() {
    setPickerFoodCategoryFilter(null);
    setPickerFoodSort('best');
    setShowPickerSortMenu(false);
  }

  function togglePickerFilters() {
    if (showPickerFilters) {
      setShowPickerSortMenu(false);
    }
    setShowPickerFilters((visible) => !visible);
  }

  function dismissRecentFood(food: Food) {
    try {
      hideRecentFood(food.id);
    } catch (error) {
      showDatabaseError(error, 'Could not remove this food from recent foods.');
    }
  }

  useEffect(() => {
    const action = params.widgetAction;
    if (!action) {
      handledWidgetAction.current = null;
      return;
    }
    if (handledWidgetAction.current === action) return;

    handledWidgetAction.current = action;
    const openWidgetAction = setTimeout(() => {
      if (action === 'scan') {
        setLibraryFoodMealType(mealTypeForTime(new Date(), mealTypeTimeBuckets));
        void openBarcodeScanner();
      } else if (action === 'add') {
        openFoodSearchModal();
      } else if (action === 'quick-add') {
        openQuickAddModal();
      }

      router.setParams({ widgetAction: undefined });
    }, 0);

    return () => clearTimeout(openWidgetAction);
  }, [
    mealTypeTimeBuckets,
    openBarcodeScanner,
    openFoodSearchModal,
    openQuickAddModal,
    params.widgetAction,
    router,
  ]);

  function showBarcodeLookupResult(food: Food, barcode: string) {
    setLibraryFoodQuery(barcode);
    setDebouncedLibraryFoodQuery(barcode);
    showScannerResultInLibrary();
    selectLibraryFood(food);
  }

  async function lookupBarcode(barcode: string, automated = false) {
    const code = barcode.replace(/\D/g, '');
    if (!code) {
      if (automated && Platform.OS === 'ios') barcodeAutoScanGate.current.reject(code);
      setBarcodeScannerPopup(barcodeScanFailure('Enter a barcode number, then try again.'));
      setBarcodeScanned(false);
      return;
    }

    setBarcodeLookupLoading(true);
    setBarcodeScannerPopup(null);
    try {
      const result = await unifiedFoodSearchService.findByBarcode(code, findFoodByBarcode);
      if (!result) {
        if (automated && Platform.OS === 'ios') barcodeAutoScanGate.current.reject(code);
        setManualBarcodeInput(barcode);
        let installedDatabaseCount = 0;
        try {
          installedDatabaseCount = brandedFoodDatabaseService.getInstalledDatabases().length;
        } catch {
          // If metadata cannot be read, avoid incorrectly telling the user no database is installed.
          installedDatabaseCount = 1;
        }
        setBarcodeScannerPopup(barcodeLookupFailure(installedDatabaseCount));
        setBarcodeScanned(false);
        return;
      }

      showBarcodeLookupResult(result, code);
      setManualBarcodeInput('');
    } catch {
      if (automated && Platform.OS === 'ios') barcodeAutoScanGate.current.reject(code);
      setBarcodeScannerPopup(
        barcodeScanFailure('The barcode lookup could not finish. Check the code and try again.')
      );
      setBarcodeScanned(false);
    } finally {
      setBarcodeLookupLoading(false);
    }
  }

  async function processBarcodeImage(
    imageUri: string,
    noBarcodeMessage: string,
    decodeFailureMessage: string
  ) {
    try {
      const barcodes = await scanBarcodeImage(imageUri);
      const barcode = barcodes.find((value) => /\d/.test(value));
      if (!barcode) {
        setBarcodeScannerPopup(barcodeScanFailure(noBarcodeMessage));
        return;
      }

      setBarcodeScanned(true);
      await lookupBarcode(barcode);
    } catch {
      setBarcodeScannerPopup(barcodeScanFailure(decodeFailureMessage));
    }
  }

  async function handleTakeBarcodePhoto() {
    setBarcodeScannerPopup(null);
    setBarcodeScanned(false);
    setBarcodeImageLoading(true);

    try {
      const photo = await barcodeCameraRef.current?.takePictureAsync({ quality: 1 });
      if (!photo?.uri) throw new Error('The camera did not return an image.');

      await processBarcodeImage(
        photo.uri,
        'No barcode was visible in the camera frame. Hold steady, fill the guide, and try again.',
        'The camera frame could not be decoded. Hold steady, fill the guide, and try again.'
      );
    } catch {
      setBarcodeScannerPopup(
        barcodeScanFailure(
          'The camera frame could not be captured. Check the camera and try again.'
        )
      );
    } finally {
      setBarcodeImageLoading(false);
    }
  }

  async function handlePickBarcodeImage() {
    setBarcodeScannerPopup(null);
    setBarcodeScanned(false);
    setBarcodeImageLoading(true);
    setBarcodePhotoPickerActive(true);

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setBarcodeScannerPopup(
          barcodeScanFailure('Allow photo access, or enter the barcode number manually.')
        );
        return;
      }

      const selection = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 1,
      });
      if (selection.canceled || !selection.assets[0]) return;

      await processBarcodeImage(
        selection.assets[0].uri,
        'No barcode was visible in that image. Try another image in better light.',
        'The selected image could not be decoded. Try another image in better light.'
      );
    } catch {
      setBarcodeScannerPopup(
        barcodeScanFailure('The photo library could not be opened. Try again or enter the code.')
      );
    } finally {
      setBarcodeImageLoading(false);
      setBarcodePhotoPickerActive(false);
    }
  }

  function handleBarcodeScanned(result: BarcodeScanningResult) {
    if (barcodeScanned || barcodeLookupLoading || barcodeImageLoading) return;
    if (
      Platform.OS === 'ios' &&
      (barcodeScannerPopup || !barcodeAutoScanGate.current.accept(result.data.replace(/\D/g, '')))
    )
      return;
    setBarcodeScanned(true);
    void lookupBarcode(result.data, true);
  }

  function dismissBarcodeScannerPopup() {
    if (Platform.OS === 'ios') barcodeAutoScanGate.current.dismiss();
    setBarcodeScannerPopup(null);
    setBarcodeScanned(false);
  }

  function searchManuallyAfterBarcodeFailure() {
    setBarcodeScannerPopup(null);
    setBarcodeScanned(false);
    setLibraryFoodQuery('');
    setDebouncedLibraryFoodQuery('');
    showScannerResultInLibrary();
  }

  function installBrandedDatabase() {
    setBarcodeScannerPopup(null);
    leaveBarcodeScanner();
    router.push('/settings/data-sources');
  }

  function renderLibraryFoodSearchRow(
    food: Food,
    idx: number,
    options: { canDismissRecent?: boolean } = {}
  ) {
    const savedFood =
      foodMap.get(food.id) ??
      findSavedFoodMatch(food, libraryPersonalFoods) ??
      findSavedFoodMatch(food, foods);
    const foodForServing = savedFood ?? food;
    const showSource = revealedLibrarySourceFoodId === food.id;
    return (
      <FoodSearchResultRow
        key={food.id}
        food={food}
        subtitle={foodSearchNutritionSummary(foodForServing, units)}
        index={idx}
        compact
        selectLabel={`Select ${food.name}`}
        onSelect={() => selectLibraryFood(food)}
        showSource={showSource}
        onRevealSource={() =>
          handleFoodLongPress(() =>
            setRevealedLibrarySourceFoodId((revealedId) =>
              revealedId === food.id ? null : food.id
            )
          )
        }
        action={{
          label: savedFood
            ? `Quick add ${food.name}, ${foodSearchServing(foodForServing).description}`
            : `Import ${food.name}`,
          text: savedFood ? 'Quick Add' : 'Import',
          onPress: () => {
            if (savedFood) handleQuickAddLibraryFood(savedFood);
            else selectLibraryFood(food);
          },
        }}
        onDismissRecent={options.canDismissRecent ? () => dismissRecentFood(food) : undefined}
      />
    );
  }

  function selectLibraryFood(food: Food) {
    Keyboard.dismiss();
    setRevealedLibrarySourceFoodId(null);
    const savedFood =
      foodMap.get(food.id) ??
      findSavedFoodMatch(food, searchFoods(food.name, FOOD_SEARCH_PAGE_SIZE));
    const foodForServing = savedFood ?? food;
    const lastServing = getLastServingForFood(foodForServing.id);
    const servingOptions = availableServingUnitOptions(foodForServing);
    const rememberedGramsPerUnit =
      lastServing?.servingQuantity != null && lastServing.servingQuantity > 0
        ? lastServing.quantityG / lastServing.servingQuantity
        : null;
    const rememberedOption = lastServing
      ? servingOptions.find(
          (option) =>
            option.unit === lastServing.servingUnit &&
            (option.gramsPerUnit == null ||
              (rememberedGramsPerUnit != null &&
                Math.abs(option.gramsPerUnit - rememberedGramsPerUnit) < 0.001))
        )
      : undefined;
    const sourceServing = servingOptions.find((option) => option.gramsPerUnit != null);
    const selectedOption =
      rememberedOption ??
      (lastServing ? servingOptions.find((option) => option.unit === 'g') : sourceServing);
    if (selectedOption) {
      const quantity =
        rememberedOption && lastServing?.servingQuantity != null
          ? formatServingQuantity(lastServing.servingQuantity)
          : lastServing
            ? formatServingQuantity(
                selectedOption.gramsPerUnit != null
                  ? lastServing.quantityG / selectedOption.gramsPerUnit
                  : lastServing.quantityG
              )
            : formatServingQuantity(foodSearchServing(foodForServing).servingQuantity);
      setSelectedLibraryFood(foodForServing);
      setLibraryFoodUnit(selectedOption.unit);
      setLibraryServingOptionKey(selectedOption.key);
      setLibraryServingGramsPerUnit(selectedOption.gramsPerUnit ?? null);
      setLibraryFoodQuantity(quantity);
      setLibraryServingQuantities({ [selectedOption.key]: quantity });
      return;
    }
    const servingUnit = lastServing?.servingUnit ?? defaultServingUnit(foodForServing);
    setSelectedLibraryFood(foodForServing);
    setLibraryFoodUnit(servingUnit);
    setLibraryServingOptionKey(servingUnit);
    setLibraryServingGramsPerUnit(null);
    const quantity =
      lastServing?.servingQuantity != null && lastServing.servingQuantity > 0
        ? formatServingQuantity(lastServing.servingQuantity)
        : lastServing
          ? formatServingQuantity(
              servingQuantityFromGrams({
                foodName: foodForServing.name,
                quantityG: lastServing.quantityG,
                unit: servingUnit,
                servingSizeG: foodForServing.servingSizeG,
                servingUnit: foodForServing.servingUnit,
                servingWeightsG: foodForServing.servingWeightsG,
              })
            )
          : defaultServingInputString(foodForServing);
    setLibraryFoodQuantity(quantity);
    setLibraryServingQuantities({ [servingUnit]: quantity });
  }

  function handleLibraryServingOptionChange({
    key,
    unit,
    gramsPerUnit,
  }: Pick<ServingUnitOption, 'key' | 'unit' | 'gramsPerUnit'>) {
    const nextQuantity =
      libraryServingQuantities[key] ??
      (gramsPerUnit != null
        ? '1'
        : convertServingQuantityInputForUnit({
            food: selectedLibraryFood,
            quantity: libraryFoodQuantity,
            unit: libraryFoodUnit,
            nextUnit: unit,
          }));

    setLibraryServingQuantities((quantities) => ({
      ...quantities,
      [libraryServingOptionKey]: libraryFoodQuantity,
      [key]: nextQuantity,
    }));
    setLibraryFoodQuantity(nextQuantity);
    setLibraryFoodUnit(unit);
    setLibraryServingOptionKey(key);
    setLibraryServingGramsPerUnit(gramsPerUnit ?? null);
  }

  function handleAddLibraryFood() {
    if (!selectedLibraryFood) return;
    const servingQuantity = parseFloat(libraryFoodQuantity);
    if (isNaN(servingQuantity) || servingQuantity <= 0) {
      Alert.alert('Invalid quantity', 'Please enter a valid amount.');
      return;
    }

    try {
      const savedFood =
        foodMap.get(selectedLibraryFood.id) ??
        findSavedFoodMatch(
          selectedLibraryFood,
          searchFoods(selectedLibraryFood.name, FOOD_SEARCH_PAGE_SIZE)
        );
      const foodToLog = savedFood ?? selectedLibraryFood;
      if (!savedFood) addFood(selectedLibraryFood);
      const quantityG =
        libraryServingGramsPerUnit != null
          ? servingQuantity * libraryServingGramsPerUnit
          : servingQuantityToGrams({
              foodName: foodToLog.name,
              quantity: servingQuantity,
              unit: libraryFoodUnit,
              servingSizeG: foodToLog.servingSizeG,
              servingUnit: foodToLog.servingUnit,
              servingWeightsG: foodToLog.servingWeightsG,
            });

      const entry: DiaryEntry = {
        id: generateId(),
        foodId: foodToLog.id,
        date: selectedDate,
        mealType: libraryFoodMealType,
        quantityG,
        servingQuantity,
        servingUnit: libraryFoodUnit,
        createdAt: new Date().toISOString(),
      };

      addEntry(entry);
      loadSuggestionsForMeal(entry.foodId, entry.mealType, selectedDate);
      refreshUsageForFood(entry.foodId);
    } catch (error) {
      showDatabaseError(error, 'Could not save entry. Please try again.');
      return;
    }
    Keyboard.dismiss();
    setShowLibraryFoodModal(false);
    setSelectedLibraryFood(null);
  }

  function handleQuickAddLibraryFood(food: Food) {
    const serving = foodSearchServing(food);
    const entry: DiaryEntry = {
      id: generateId(),
      foodId: food.id,
      date: selectedDate,
      mealType: libraryFoodMealType,
      quantityG: serving.quantityG,
      servingQuantity: serving.servingQuantity,
      servingUnit: serving.servingUnit,
      createdAt: new Date().toISOString(),
    };

    try {
      addEntry(entry);
      loadSuggestionsForMeal(entry.foodId, entry.mealType, selectedDate);
      refreshUsageForFood(entry.foodId);
    } catch (error) {
      showDatabaseError(error, 'Could not quick-add this food. Please try again.');
      return;
    }

    Keyboard.dismiss();
    setShowLibraryFoodModal(false);
  }

  function handleQuickAddFood(food: Food) {
    const lastServing = getLastServingForFood(food.id);
    const servingUnit = lastServing?.servingUnit ?? defaultServingUnit(food);
    const servingQuantity =
      lastServing?.servingQuantity != null && lastServing.servingQuantity > 0
        ? lastServing.servingQuantity
        : lastServing
          ? servingQuantityFromGrams({
              foodName: food.name,
              quantityG: lastServing.quantityG,
              unit: servingUnit,
              servingSizeG: food.servingSizeG,
              servingUnit: food.servingUnit,
              servingWeightsG: food.servingWeightsG,
            })
          : defaultServingQuantity(food);
    const quantityG =
      lastServing?.quantityG ??
      servingQuantityToGrams({
        foodName: food.name,
        quantity: servingQuantity,
        unit: servingUnit,
        servingSizeG: food.servingSizeG,
        servingUnit: food.servingUnit,
        servingWeightsG: food.servingWeightsG,
      });
    const entry: DiaryEntry = {
      id: generateId(),
      foodId: food.id,
      date: selectedDate,
      mealType: quickAddFoodMealType,
      quantityG,
      servingQuantity,
      servingUnit,
      createdAt: new Date().toISOString(),
    };

    try {
      addEntry(entry);
      loadSuggestionsForMeal(entry.foodId, entry.mealType, selectedDate);
      refreshUsageForFood(entry.foodId);
    } catch (error) {
      showDatabaseError(error, 'Could not quick-add this food. Please try again.');
    }
  }

  function clearDeletedDiaryEntryUndoTimer() {
    if (deletedDiaryEntryUndoTimer.current) {
      clearTimeout(deletedDiaryEntryUndoTimer.current);
      deletedDiaryEntryUndoTimer.current = null;
    }
  }

  function showDeletedDiaryEntryUndo(entry: DiaryEntry, food: Food) {
    clearDeletedDiaryEntryUndoTimer();
    setDeletedDiaryEntryUndo({ entry, food });
    deletedDiaryEntryUndoTimer.current = setTimeout(() => {
      setDeletedDiaryEntryUndo(null);
      deletedDiaryEntryUndoTimer.current = null;
    }, DELETE_UNDO_MS);
  }

  function handleUndoDeleteEntry() {
    if (!deletedDiaryEntryUndo) return;

    const { entry, food } = deletedDiaryEntryUndo;
    try {
      const foodStillLoaded = useFoodStore
        .getState()
        .allFoods.some((currentFood) => currentFood.id === food.id);
      if (!foodStillLoaded) {
        addFood(food);
      }
      addEntry(entry);
      refreshUsageForFood(entry.foodId);
    } catch (error) {
      showDatabaseError(error, 'Could not restore entry. Please try again.');
      return;
    }

    clearDeletedDiaryEntryUndoTimer();
    setDeletedDiaryEntryUndo(null);
  }

  function handleDeleteEntry(entry: EnrichedEntryWithMacros) {
    const doDelete = () => {
      try {
        removeEntry(entry.id);
        if (entry.food.source === 'quick_add') {
          removeFoodFromState(entry.foodId);
        }
        refreshUsageForFood(entry.foodId);
        showDeletedDiaryEntryUndo(entry, entry.food);
      } catch (error) {
        showDatabaseError(error, 'Could not delete entry. Please try again.');
      }
    };
    const confirmationMessage = `Remove "${entry.food.name}" from your diary?`;
    if (Platform.OS === 'web') {
      if (window.confirm(confirmationMessage)) doDelete();
      return;
    }
    Alert.alert('Delete diary entry', confirmationMessage, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: doDelete },
    ]);
  }

  function openEditModal(entry: DiaryEntry) {
    const food = foodMap.get(entry.foodId);
    const servingUnit = entry.servingUnit ?? 'g';
    const servingQuantity =
      entry.servingQuantity != null ? entry.servingQuantity.toString() : entry.quantityG.toString();
    const gramsPerUnit =
      entry.servingQuantity != null && entry.servingQuantity > 0
        ? entry.quantityG / entry.servingQuantity
        : null;
    const servingOption = availableServingUnitOptions(food).find(
      (option) =>
        option.unit === servingUnit &&
        (option.gramsPerUnit == null ||
          gramsPerUnit == null ||
          Math.abs(option.gramsPerUnit - gramsPerUnit) < 0.001)
    );
    const servingOptionKey = servingOption?.key ?? servingUnit;

    setEditingEntry(entry);
    setEditQuantity(servingQuantity);
    setEditQuickAddCalories(
      food?.source === 'quick_add'
        ? formatEnergyInputValue((food.caloriesPer100g * entry.quantityG) / 100, units)
        : ''
    );
    setEditUnit(servingUnit);
    setEditServingOptionKey(servingOptionKey);
    setEditServingGramsPerUnit(servingOption?.gramsPerUnit ?? null);
    setEditMealType(entry.mealType);
    setEditFoodId(entry.foodId);
    setSelectedEditFood(food ?? null);
    setEditSuggestionReferenceFood(food ?? null);
    originalEditServing.current = {
      foodId: entry.foodId,
      quantity: servingQuantity,
      unit: servingUnit,
      optionKey: servingOptionKey,
      gramsPerUnit: servingOption?.gramsPerUnit ?? null,
    };
    setEditFoodQuery('');
    setDebouncedEditFoodQuery('');
  }

  function closeEditModal() {
    setEditingEntry(null);
    setEditQuickAddCalories('');
    setEditFoodId(null);
    setSelectedEditFood(null);
    setEditSuggestionReferenceFood(null);
    originalEditServing.current = null;
    setEditFoodQuery('');
    setDebouncedEditFoodQuery('');
  }

  function handleSaveEdit() {
    if (!editingEntry) return;
    const currentFood = foodMap.get(editingEntry.foodId);
    if (currentFood?.source === 'quick_add') {
      const enteredEnergy = parseFloat(editQuickAddCalories);
      if (isNaN(enteredEnergy) || enteredEnergy <= 0 || editingEntry.quantityG <= 0) return;

      try {
        updateFood({
          ...currentFood,
          caloriesPer100g:
            (preferredEnergyInputToKcal(enteredEnergy, units) * 100) / editingEntry.quantityG,
        });
        updateEntry({ ...editingEntry, mealType: editMealType });
        refreshUsageForFood(editingEntry.foodId);
      } catch (error) {
        showDatabaseError(error, 'Could not update entry. Please try again.');
        return;
      }
      closeEditModal();
      return;
    }

    const servingQuantity = parseFloat(editQuantity);
    const foodId = editFoodId;
    if (isNaN(servingQuantity) || servingQuantity <= 0) return;
    if (!foodId) return;
    const food = selectedEditFood?.id === foodId ? selectedEditFood : foodMap.get(foodId);
    if (!food) return;
    const quantityG =
      editServingGramsPerUnit != null
        ? servingQuantity * editServingGramsPerUnit
        : servingQuantityToGrams({
            foodName: food.name,
            quantity: servingQuantity,
            unit: editUnit,
            servingSizeG: food.servingSizeG,
            servingUnit: food.servingUnit,
            servingWeightsG: food.servingWeightsG,
          });
    try {
      updateEntry({
        ...editingEntry,
        foodId,
        mealType: editMealType,
        quantityG,
        servingQuantity,
        servingUnit: editUnit,
      });
      refreshUsageForFood(foodId);
    } catch (error) {
      showDatabaseError(error, 'Could not update entry. Please try again.');
      return;
    }
    closeEditModal();
  }

  const editFood =
    selectedEditFood?.id === editFoodId
      ? selectedEditFood
      : editFoodId
        ? foodMap.get(editFoodId)
        : undefined;
  const isEditingQuickAdd = editFood?.source === 'quick_add';
  const editPreviewCalories =
    editFood && editQuantity && !isNaN(parseFloat(editQuantity))
      ? Math.round(
          (editFood.caloriesPer100g *
            (editServingGramsPerUnit != null
              ? parseFloat(editQuantity) * editServingGramsPerUnit
              : servingQuantityToGrams({
                  foodName: editFood.name,
                  quantity: parseFloat(editQuantity),
                  unit: editUnit,
                  servingSizeG: editFood.servingSizeG,
                  servingUnit: editFood.servingUnit,
                  servingWeightsG: editFood.servingWeightsG,
                }))) /
            100
        )
      : null;
  const editFoodCandidates = useMemo(() => {
    if (!editingEntry) return [];
    if (editSuggestionReferenceFood?.source === 'quick_add') return [];
    const normalizedQuery = debouncedEditFoodQuery.trim().toLowerCase();
    if (!normalizedQuery && editSuggestionReferenceFood) {
      const nameSearchTerms = editSuggestionReferenceFood.name
        .split(/[^a-z0-9]+/i)
        .filter((token) => token.length >= 3)
        .sort((a, b) => b.length - a.length)
        .slice(0, 3);
      const candidatesById = new Map([
        [editSuggestionReferenceFood.id, editSuggestionReferenceFood],
      ]);
      for (const query of [...nameSearchTerms, editSuggestionReferenceFood.brandName].filter(
        (value): value is string => Boolean(value)
      )) {
        for (const food of searchFoods(query, EDIT_SIMILAR_FOOD_CANDIDATE_LIMIT)) {
          if (food.source !== 'quick_add') candidatesById.set(food.id, food);
        }
      }
      if (candidatesById.size < EDIT_SIMILAR_FOOD_LIMIT) {
        for (const food of searchFoods('', EDIT_SIMILAR_FOOD_LIMIT)) {
          candidatesById.set(food.id, food);
        }
      }
      return rankSimilarFoods(
        [...candidatesById.values()],
        editSuggestionReferenceFood,
        usageStats,
        countryCode,
        {
          limit: EDIT_SIMILAR_FOOD_LIMIT,
        }
      );
    }
    if (!normalizedQuery) return searchFoods('', EDIT_SIMILAR_FOOD_LIMIT);
    return searchFoods(debouncedEditFoodQuery, EDIT_SIMILAR_FOOD_LIMIT);
  }, [
    countryCode,
    debouncedEditFoodQuery,
    editSuggestionReferenceFood,
    editingEntry,
    searchFoods,
    usageStats,
  ]);
  const filteredEditFoods = useMemo(() => {
    if (!editFood || editFoodCandidates.some((food) => food.id === editFood.id)) {
      return editFoodCandidates;
    }
    return [editFood, ...editFoodCandidates].slice(0, EDIT_SIMILAR_FOOD_LIMIT);
  }, [editFood, editFoodCandidates]);

  function openEatAgainModal(filterType: EatAgainFilterType = 'all') {
    setEatAgainStep('pick');
    setEatAgainFilterType(filterType);
    setEatAgainTargetMealType(
      filterType === 'all' ? mealTypeForTime(new Date(), mealTypeTimeBuckets) : filterType
    );
    setShowEatAgainModal(true);
  }

  function selectGroupToRepeat(group: RecentMealGroup, targetMealType = eatAgainTargetMealType) {
    const selection = buildGroupToRepeatSelection(group);
    eatAgainQuantityDrafts.current = {};
    setEatAgainItems(selection.items);
    setEatAgainTargetMealType(targetMealType);
    setEatAgainStep(selection.step);
    setShowEatAgainModal(true);
  }

  function handleConfirmEatAgain() {
    const now = new Date().toISOString();
    const entriesToAdd = buildEatAgainEntries({
      items: applyAdjustableMealItemQuantityDrafts(eatAgainItems, eatAgainQuantityDrafts.current),
      selectedDate,
      targetMealType: eatAgainTargetMealType,
      now,
      generateId,
    });
    if (entriesToAdd.length === 0) return;
    try {
      for (const newEntry of entriesToAdd) {
        addEntry(newEntry);
        refreshUsageForFood(newEntry.foodId);
      }
      clearSuggestions();
    } catch (error) {
      showDatabaseError(error, 'Could not repeat this meal. Please try again.');
      return;
    }
    setShowEatAgainModal(false);
  }

  function openMealCombosModal(initialStep: ComboStep = 'list') {
    setTemplateTargetMealType(null);
    setComboEditOpenedFromList(false);
    if (initialStep === 'edit') {
      setEditingComboId(null);
      setEditComboName('');
      setEditComboItems([]);
      setEditComboQuantityDrafts({});
    }
    setMealCombosStep(initialStep);
    setShowMealCombosModal(true);
  }

  function openTemplatesForMeal(mealType: MealType) {
    setTemplateTargetMealType(mealType);
    setMealCombosStep('list');
    setShowMealCombosModal(true);
  }

  function openSaveMealTemplate(mealType: MealType, mealEntries: EnrichedEntryWithMacros[]) {
    setTemplateTargetMealType(null);
    setComboEditOpenedFromList(false);
    setEditingComboId(null);
    setEditComboName(
      `${formatDateLabel(selectedDate, today)} ${MEAL_LABELS[mealType].toLowerCase()}`
    );
    setEditComboItems(
      mealEntries.map((entry) =>
        adjustableMealItemFromFood(
          entry.food,
          entry.quantityG,
          entry.servingUnit,
          entry.servingQuantity
        )
      )
    );
    setEditComboQuantityDrafts({});
    setMealCombosStep('edit');
    setShowMealCombosModal(true);
  }

  function openLogCombo(combo: EnrichedCombo) {
    setTemplateTargetMealType(null);
    setLogComboId(combo.id);
    setLogComboServings('1');
    logComboQuantityDrafts.current = {};
    setLogComboItems(scaleAdjustableMealItems(combo.items, 1));
    setLogComboMealType(mealTypeForTime(new Date(), mealTypeTimeBuckets));
    setMealCombosStep('log');
    setShowMealCombosModal(true);
  }

  function openLogComboForMeal(combo: EnrichedCombo, mealType: MealType) {
    setLogComboId(combo.id);
    setLogComboServings('1');
    logComboQuantityDrafts.current = {};
    setLogComboItems(scaleAdjustableMealItems(combo.items, 1));
    setLogComboMealType(mealType);
    setMealCombosStep('log');
  }

  function handleLogCombo() {
    if (!logCombo) return;
    const itemsToLog = applyAdjustableMealItemQuantityDrafts(
      logComboItems,
      logComboQuantityDrafts.current
    );
    if (!isLogComboServingsValid() || !hasValidMealTemplateItemQuantities(itemsToLog)) return;
    const now = new Date().toISOString();
    for (const item of itemsToLog) {
      const quantityG = adjustableMealItemToGrams(item);
      if (quantityG == null || quantityG === 0) continue;
      try {
        const entry: DiaryEntry = {
          id: generateId(),
          foodId: item.food.id,
          date: selectedDate,
          mealType: logComboMealType,
          quantityG,
          servingQuantity: parseFloat(item.quantityStr),
          servingUnit: item.unit,
          createdAt: now,
        };
        addEntry(entry);
        refreshUsageForFood(entry.foodId);
      } catch (error) {
        showDatabaseError(error, 'Could not log saved meal. Please try again.');
        return;
      }
    }
    clearSuggestions();
    setShowMealCombosModal(false);
    setTemplateTargetMealType(null);
  }

  function handleLogComboServingsChange(value: string) {
    setLogComboServings(value);
    const servings = parseFloat(value);
    if (!logCombo || isNaN(servings) || servings <= 0) return;
    logComboQuantityDrafts.current = {};
    setLogComboItems(scaleAdjustableMealItems(logCombo.items, servings));
  }

  function isLogComboServingsValid() {
    return isValidMealTemplateServingCount(logComboServings);
  }

  function areLogComboItemsValid() {
    return hasValidMealTemplateItemQuantities(logComboItems);
  }

  function openEditCombo(combo: EnrichedCombo | null) {
    setComboEditOpenedFromList(true);
    setEditingComboId(combo?.id ?? null);
    setEditComboName(combo?.name ?? '');
    setEditComboItems(
      combo?.items.map((i) =>
        adjustableMealItemFromFood(i.food, i.quantityG, i.servingUnit, i.servingQuantity)
      ) ?? []
    );
    setEditComboQuantityDrafts({});
    setMealCombosStep('edit');
  }

  function openComboFoodPicker() {
    setPickerQuery('');
    setRevealedPickerSourceFoodId(null);
    setDebouncedPickerQuery('');
    setPickerFoodResultLimit(FOOD_SEARCH_PAGE_SIZE);
    setPickerSectionResultLimits({});
    setMealCombosStep('picker');
  }

  function commitEditComboQuantity(index: number) {
    const draft = editComboQuantityDrafts[index];
    if (draft == null) return;
    setEditComboItems((items) =>
      items.map((item, itemIndex) => (itemIndex === index ? { ...item, quantityStr: draft } : item))
    );
    setEditComboQuantityDrafts((drafts) => {
      const nextDrafts = { ...drafts };
      delete nextDrafts[index];
      return nextDrafts;
    });
  }

  function removeComboEditItem(index: number) {
    setEditComboItems((items) => items.filter((_, itemIndex) => itemIndex !== index));
    setEditComboQuantityDrafts((drafts) =>
      Object.fromEntries(
        Object.entries(drafts).flatMap(([draftIndex, value]) => {
          const itemIndex = Number(draftIndex);
          if (itemIndex === index) return [];
          return [[itemIndex > index ? itemIndex - 1 : itemIndex, value]];
        })
      )
    );
  }

  function handleSaveCombo() {
    const name = editComboName.trim();
    if (!name || editComboItems.length === 0) return;
    const items = editComboItems
      .map((i) => ({
        foodId: i.food.id,
        quantityG: adjustableMealItemToGrams(i),
        servingQuantity: parseFloat(i.quantityStr),
        servingUnit: i.unit,
      }))
      .filter(
        (
          i
        ): i is {
          foodId: string;
          quantityG: number;
          servingQuantity: number;
          servingUnit: ServingUnit;
        } => i.quantityG != null && !isNaN(i.servingQuantity) && i.servingQuantity >= 0
      );
    if (items.length === 0 || !items.some((item) => item.servingQuantity > 0)) return;
    try {
      if (editingComboId) {
        updateCombo(editingComboId, name, items);
      } else {
        createCombo(name, items);
      }
    } catch (error) {
      showDatabaseError(error, 'Could not save meal. Please try again.');
      return;
    }
    setMealCombosStep('list');
  }

  function handleCancelComboEdit() {
    if (comboEditOpenedFromList) {
      setMealCombosStep('list');
    } else {
      setShowMealCombosModal(false);
    }
  }

  function handleDeleteCombo(id: string) {
    const doDelete = () => {
      try {
        deleteCombo(id);
      } catch (error) {
        showDatabaseError(error, 'Could not delete meal. Please try again.');
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm('Delete this saved meal?')) doDelete();
      return;
    }
    Alert.alert('Delete saved meal', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: doDelete },
    ]);
  }

  function addFoodToComboEdit(food: Food) {
    // Native search reads bundled and branded foods directly from SQLite, while the in-memory
    // cache only contains portable and already-referenced foods. Hydrate the selected row now so
    // the newly saved combo can be enriched immediately without waiting for a screen reload.
    loadFoodsByIds([food.id]);
    setEditComboItems((prev) => {
      if (prev.some((i) => i.food.id === food.id)) return prev;
      return [...prev, adjustableMealItemFromFood(food)];
    });
    setMealCombosStep('edit');
  }

  function handleAddSuggestion(foodId: string, quantityG: number, mealType: MealType) {
    const food = foodMap.get(foodId);
    if (!food) return;
    const now = new Date().toISOString();
    const entry: DiaryEntry = {
      id: generateId(),
      foodId,
      date: selectedDate,
      mealType,
      quantityG,
      createdAt: now,
    };
    try {
      addEntry(entry);
      loadSuggestionsForMeal(foodId, mealType, selectedDate);
      refreshUsageForFood(foodId);
    } catch (error) {
      showDatabaseError(error, 'Could not save suggestion. Please try again.');
    }
  }

  const navigateToAdjacentDate = useCallback(
    (offset: -1 | 1) => {
      const nextDate = dateOffset(selectedDate, offset);

      navigateToDate(nextDate, { showLoading: false });
    },
    [navigateToDate, selectedDate]
  );

  const navigateBackToToday = useCallback(() => {
    if (selectedDate === today) return;

    navigateToDate(today, { showLoading: false });
  }, [navigateToDate, selectedDate, today]);

  const openDatePicker = useCallback(() => {
    setShowDatePickerModal(true);
  }, []);

  const selectDateFromPicker = useCallback(
    (nextDate: string) => {
      setShowDatePickerModal(false);
      if (nextDate === selectedDate) return;

      prefetchDiaryScreenData(nextDate);
      navigateToDate(nextDate, { showLoading: false });
    },
    [navigateToDate, prefetchDiaryScreenData, selectedDate]
  );

  const moveDiarySummaryPage = useCallback((direction: -1 | 1) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setDiarySummaryPage((current) => {
      const currentIndex = DIARY_SUMMARY_PAGES.indexOf(current);
      const nextIndex = Math.max(
        0,
        Math.min(DIARY_SUMMARY_PAGES.length - 1, currentIndex + direction)
      );
      return DIARY_SUMMARY_PAGES[nextIndex];
    });
  }, []);

  const handleDiarySummarySwipe = useCallback(
    (dx: number, dy: number) => {
      const absDx = Math.abs(dx);
      if (
        absDx < DIARY_SUMMARY_SWIPE_DISTANCE ||
        absDx < Math.abs(dy) * DIARY_SUMMARY_SWIPE_RATIO
      ) {
        return;
      }
      moveDiarySummaryPage(dx < 0 ? 1 : -1);
    },
    [moveDiarySummaryPage]
  );

  const diarySummarySwipeResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gestureState) => {
          const absDx = Math.abs(gestureState.dx);
          return absDx > 12 && absDx >= Math.abs(gestureState.dy) * DIARY_SUMMARY_SWIPE_RATIO;
        },
        onPanResponderRelease: (_event, gestureState) => {
          handleDiarySummarySwipe(gestureState.dx, gestureState.dy);
        },
      }),
    [handleDiarySummarySwipe]
  );

  const handleDiarySummaryWebMouseDown = useCallback(
    (event: {
      nativeEvent?: { clientX?: number; clientY?: number; pageX?: number; pageY?: number };
    }) => {
      if (Platform.OS !== 'web' || typeof document === 'undefined') return;

      const startX = event.nativeEvent?.clientX ?? event.nativeEvent?.pageX;
      const startY = event.nativeEvent?.clientY ?? event.nativeEvent?.pageY;
      if (typeof startX !== 'number' || typeof startY !== 'number') return;

      const handleMouseUp = (mouseEvent: MouseEvent) => {
        handleDiarySummarySwipe(mouseEvent.clientX - startX, mouseEvent.clientY - startY);
      };
      document.addEventListener('mouseup', handleMouseUp, { once: true });
    },
    [handleDiarySummarySwipe]
  );

  const diarySummaryWebMouseHandlers = useMemo<Record<string, unknown>>(
    () => (Platform.OS === 'web' ? { onMouseDown: handleDiarySummaryWebMouseDown } : {}),
    [handleDiarySummaryWebMouseDown]
  );
  const barcodePhotoDisabled = !barcodeCameraReady || barcodeImageLoading || barcodeLookupLoading;
  const barcodePhotoIconColor = barcodePhotoDisabled && !isDark ? '#374151' : '#ffffff';

  return (
    <SafeAreaView
      className="flex-1"
      style={{ backgroundColor: isDark ? '#111827' : '#f9fafb' }}
      testID="diary-screen"
      {...(Platform.OS === 'web'
        ? {}
        : {
            onTouchEndCapture: () => {
              if (openMealActionMenu !== null) {
                setTimeout(() => setOpenMealActionMenu(null), 0);
              }
            },
          })}
    >
      {/* Header: date nav + calorie summary + progress bar */}
      <View
        className="border-x border-b border-emerald-200 bg-white px-4 pt-3 pb-4 dark:border-emerald-800 dark:bg-gray-800"
        testID="diary-selected-day-header"
      >
        <View className="flex-row items-center justify-between mb-2">
          <TouchableOpacity
            onPress={() => navigateToAdjacentDate(-1)}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            className="w-8 h-8 items-center justify-center"
            accessibilityRole="button"
            accessibilityLabel="Previous day"
          >
            <Text className="text-2xl text-gray-400">‹</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={openDatePicker}
            activeOpacity={0.6}
            accessibilityRole="button"
            accessibilityLabel={`Selected day: ${formatDateLabel(selectedDate, today)}`}
            accessibilityHint="Opens the diary date picker"
          >
            <Text
              className="text-base font-semibold text-emerald-700 dark:text-emerald-300"
              testID="diary-date-label"
            >
              {formatDateLabel(selectedDate, today)}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigateToAdjacentDate(1)}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            className="w-8 h-8 items-center justify-center"
            accessibilityRole="button"
            accessibilityLabel="Next day"
          >
            <Text className="text-2xl text-gray-400">›</Text>
          </TouchableOpacity>
        </View>

        <View
          style={{ height: DIARY_SUMMARY_HEIGHT }}
          testID="diary-summary-swipe-area"
          accessibilityLabel={`${diarySummaryPage} diary summary, swipe left or right for more`}
          {...(Platform.OS === 'web' ? {} : diarySummarySwipeResponder.panHandlers)}
          {...diarySummaryWebMouseHandlers}
        >
          {diarySummaryPage === 'calories' && (
            <View testID="diary-calorie-details">
              <View className="flex-row items-end justify-between">
                <View>
                  <Text className="text-xs text-gray-400">Current</Text>
                  <Text className="text-3xl font-bold text-emerald-600">
                    <Text testID="diary-current-energy-value">
                      {formatEnergyInputValue(totalCalories, units)}
                    </Text>{' '}
                    <Text className="text-base font-medium" testID="diary-current-energy-unit">
                      {energyUnitLabel(units)}
                    </Text>
                  </Text>
                </View>
                {targetProgress !== null && (
                  <TouchableOpacity
                    onPress={() =>
                      setCalorieSummaryModePreference(
                        calorieSummaryMode === 'target' ? 'remaining' : 'target'
                      )
                    }
                    activeOpacity={0.6}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    className="min-h-11 min-w-24 items-end justify-center"
                    accessibilityRole="button"
                    accessibilityLabel={`Daily calories ${calorieSummaryMode === 'target' ? 'target' : 'remaining'}: ${formatEnergy(
                      calorieSummaryMode === 'target'
                        ? targetProgress.adjustedBudget
                        : targetProgress.remaining,
                      units
                    )}`}
                    accessibilityHint={`Tap to switch to ${calorieSummaryMode === 'target' ? 'remaining' : 'target'} calories`}
                    testID="diary-calorie-summary-toggle"
                  >
                    <View className="flex-row items-center gap-1">
                      <Text
                        className="text-xs text-gray-400"
                        testID="diary-calorie-summary-mode-label"
                      >
                        {calorieSummaryMode === 'target' ? 'Target' : 'Remaining'}
                      </Text>
                      <Ionicons
                        name="swap-horizontal"
                        size={12}
                        color="#9ca3af"
                        testID="diary-calorie-summary-toggle-indicator"
                      />
                    </View>
                    <Text
                      className="text-lg font-semibold text-gray-700 dark:text-gray-200"
                      testID="diary-target-energy"
                    >
                      {formatEnergy(
                        calorieSummaryMode === 'target'
                          ? targetProgress.adjustedBudget
                          : targetProgress.remaining,
                        units
                      )}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {targetProgress !== null && (
                <View className="mt-3">
                  <CalorieTargetProgressBar
                    consumedCalories={targetProgress.consumed}
                    targetCalories={targetProgress.adjustedBudget}
                    currentLabel={formatEnergy(targetProgress.consumed, units)}
                    targetLabel={formatEnergy(targetProgress.adjustedBudget, units)}
                    isDark={isDark}
                  />
                </View>
              )}
            </View>
          )}

          {diarySummaryPage !== 'calories' && (
            <View className="h-full" testID="diary-summary-detail-swipe-area">
              {diarySummaryPage === 'weekly' && (
                <View
                  className="h-full bg-white dark:bg-gray-800 justify-between"
                  testID="diary-weekly-details"
                >
                  <View className="flex-row items-center justify-between">
                    <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">
                      Weekly average
                    </Text>
                    <Text
                      className="text-xl font-bold text-gray-900 dark:text-gray-50"
                      accessibilityLabel={
                        weeklyAverage === null
                          ? 'Weekly average unavailable; no food logged'
                          : `${formatEnergy(weeklyAverage, units)} average per day${
                              weeklyTargetDelta === null
                                ? ''
                                : weeklyTargetDelta > 0
                                  ? `, ${formatEnergy(weeklyTargetDelta, units)} over target`
                                  : `, ${formatEnergy(Math.abs(weeklyTargetDelta), units)} under target`
                            }`
                      }
                    >
                      {weeklyAverage === null
                        ? '—/day'
                        : `${formatEnergy(weeklyAverage, units)}/day`}
                    </Text>
                  </View>
                  <View
                    className="flex-row"
                    accessibilityLabel="Daily calorie totals for the last seven days"
                  >
                    {weeklySummary.days.map(
                      ({ date, consumedCalories: calories, actualTargetCalories }) => {
                        const isSelected = date === selectedDate;
                        const barHeight = Math.round((Math.max(calories, 0) / maxWeeklyCal) * 28);
                        const dailyTargetProgress =
                          actualTargetCalories !== null
                            ? getCalorieTargetProgress(calories, actualTargetCalories)
                            : null;
                        const dailyBarClass =
                          dailyTargetProgress !== null
                            ? TARGET_STATUS_STYLES[dailyTargetProgress.status].bar
                            : isSelected
                              ? 'bg-emerald-500'
                              : 'bg-emerald-200';
                        const dayLetter = new Date(date + 'T00:00:00').toLocaleDateString('en-US', {
                          weekday: 'narrow',
                        });
                        return (
                          <TouchableOpacity
                            key={date}
                            className="flex-1 h-12 items-center justify-end"
                            onPress={() => navigateToDate(date)}
                            activeOpacity={0.6}
                            hitSlop={{ left: 2, right: 2 }}
                            accessibilityRole="button"
                            accessibilityLabel={`${new Date(`${date}T00:00:00`).toLocaleDateString(
                              'en-US',
                              {
                                weekday: 'long',
                                month: 'short',
                                day: 'numeric',
                              }
                            )}, ${formatEnergy(calories, units)}${
                              actualTargetCalories === null
                                ? ''
                                : `, ${formatEnergy(actualTargetCalories, units)} target`
                            }${isSelected ? ', selected' : ''}`}
                            accessibilityState={{ selected: isSelected }}
                          >
                            <View
                              style={{ height: 28, width: 12 }}
                              className="bg-gray-100 dark:bg-gray-700 rounded-sm justify-end overflow-hidden"
                            >
                              {barHeight > 0 && (
                                <View
                                  style={{ height: barHeight, width: '100%' }}
                                  className={dailyBarClass}
                                />
                              )}
                            </View>
                            <Text
                              className={`text-xs leading-3 ${isSelected ? 'text-emerald-600 font-semibold' : 'text-gray-400 dark:text-gray-500'}`}
                            >
                              {dayLetter}
                            </Text>
                          </TouchableOpacity>
                        );
                      }
                    )}
                  </View>
                </View>
              )}

              {diarySummaryPage === 'macros' && (
                <View
                  className="h-full bg-white dark:bg-gray-800 justify-between py-1"
                  testID="diary-macro-details"
                >
                  <View className="flex-row items-center justify-between">
                    <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">
                      Macros
                    </Text>
                    {dailyMacroSummary.unknownEntries > 0 && (
                      <Text
                        className="text-xs text-amber-600 dark:text-amber-300"
                        accessibilityLabel={`${formatMacroValue(dailyMacroSummary.unknownGrams)} grams logged without macro data`}
                      >
                        Some data unknown
                      </Text>
                    )}
                  </View>
                  {dailyMacroSummary.knownEntries === 0 && dailyMacroSummary.unknownEntries > 0 ? (
                    <View className="flex-1 justify-center">
                      <Text className="text-lg font-semibold text-gray-700 dark:text-gray-200">
                        Macros unknown
                      </Text>
                      <Text className="text-xs text-gray-500 dark:text-gray-400">
                        Add foods with protein, carbs, and fat.
                      </Text>
                    </View>
                  ) : (
                    <MacroTargetSummary summary={dailyMacroSummary} target={currentTarget} />
                  )}
                </View>
              )}
            </View>
          )}
        </View>

        <View
          className="flex-row items-center justify-center mt-3"
          testID="diary-summary-pagination"
        >
          {DIARY_SUMMARY_PAGES.map((page) => (
            <TouchableOpacity
              key={page}
              onPress={() => setDiarySummaryPage(page)}
              className="px-2 py-1"
              accessibilityRole="button"
              accessibilityLabel={`Show ${page} diary summary`}
              accessibilityState={{ selected: diarySummaryPage === page }}
            >
              <View
                className={`h-1.5 rounded-full ${
                  diarySummaryPage === page
                    ? 'w-6 bg-emerald-500'
                    : 'w-1.5 bg-gray-300 dark:bg-gray-600'
                }`}
              />
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {diaryLoadError && (
        <View className="bg-amber-50 border-b border-amber-100 px-4 py-3">
          <Text className="text-amber-700 text-sm font-semibold mb-2">Diary needs a retry</Text>
          <View className="flex-row items-center">
            <Text className="text-amber-700 text-sm flex-1 mr-3">{diaryLoadError}</Text>
            <TouchableOpacity
              onPress={() => loadDiaryScreenData(selectedDate)}
              className="bg-amber-500 rounded-xl px-3 py-2"
              accessibilityRole="button"
              accessibilityLabel="Retry loading diary"
            >
              <Text className="text-white text-sm font-semibold">Retry</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Meal sections */}
      <View
        className="flex-1 border-x border-emerald-200 dark:border-emerald-800"
        testID="diary-day-content"
      >
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 12, paddingBottom: 180 }}
          keyboardShouldPersistTaps="handled"
          testID="diary-scroll-view"
        >
          <FoodLongPressHintBanner
            visible={
              foodLongPressHintHydrated &&
              !foodLongPressHintDismissed &&
              (enrichedEntries.length > 0 || quickAddFoods.length > 0)
            }
            onDismiss={() => void dismissFoodLongPressHint()}
          />
          {diaryLoading && (
            <View className="py-4 items-center">
              <ActivityIndicator size="small" color="#10b981" />
              <Text className="text-gray-400 text-sm mt-2">Loading diary…</Text>
            </View>
          )}

          <DiarySection
            section="saved_meals"
            hiddenSections={hiddenDiarySections}
            className="mb-3"
            testID="quick-add-saved-meals-category"
          >
            <TouchableOpacity
              onPress={() => toggleDiarySection('saved_meals')}
              className="flex-row items-center justify-between mb-1.5 px-1 py-1"
              accessibilityRole="button"
              accessibilityLabel={`${savedMealsCollapsed ? 'Expand' : 'Collapse'} Saved Meals`}
              accessibilityState={{ expanded: !savedMealsCollapsed }}
            >
              <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">
                Saved Meals
              </Text>
              <Text className="text-xs text-emerald-500 font-semibold">
                {savedMealsCollapsed ? 'Show' : 'Hide'}
              </Text>
            </TouchableOpacity>
            {!savedMealsCollapsed && (
              <>
                <View className="flex-row justify-end mb-1.5 px-1">
                  <TouchableOpacity
                    onPress={() => openMealCombosModal('edit')}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityRole="button"
                    accessibilityLabel="Create saved meal"
                  >
                    <Text className="text-xs text-emerald-500 font-medium">+ New</Text>
                  </TouchableOpacity>
                </View>
                {enrichedCombos.length === 0 ? (
                  <TouchableOpacity
                    onPress={() => openMealCombosModal('edit')}
                    className="bg-white dark:bg-gray-800 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 px-4 py-4 items-center"
                    activeOpacity={0.6}
                  >
                    <Text className="text-gray-300 dark:text-gray-500 text-sm">
                      Save a meal combo for one-tap logging
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      {enrichedCombos.map((combo) => (
                        <TouchableOpacity
                          key={combo.id}
                          onPress={() => openLogCombo(combo)}
                          className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 px-3 py-2.5 mr-2"
                          style={{ width: 148 }}
                          activeOpacity={0.6}
                          accessibilityLabel={`Log ${combo.name}`}
                        >
                          <Text
                            className="text-gray-900 dark:text-gray-50 font-semibold text-sm"
                            numberOfLines={1}
                          >
                            {combo.name}
                          </Text>
                          <Text className="text-gray-400 text-xs mt-0.5">
                            {formatEnergy(combo.totalCalories, units)} · {combo.items.length} item
                            {combo.items.length !== 1 ? 's' : ''}
                          </Text>
                          <Text className="text-emerald-500 text-xs mt-1.5 font-medium">
                            Tap to log ↗
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                    <TouchableOpacity
                      onPress={() => openMealCombosModal('list')}
                      className="mt-2"
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Text className="text-xs text-gray-400 text-center">Manage saved meals</Text>
                    </TouchableOpacity>
                  </>
                )}
              </>
            )}
          </DiarySection>

          {quickAddVisible && quickAddFoods.length > 0 && (
            <View className="mb-3" testID="quick-add-food-strip">
              <TouchableOpacity
                onPress={() => toggleDiarySection('quick_add_foods')}
                className="flex-row items-center justify-between mb-1.5 px-1 py-1"
                accessibilityRole="button"
                accessibilityLabel={`${quickAddFoodsCollapsed ? 'Expand' : 'Collapse'} Quick Add foods`}
                accessibilityState={{ expanded: !quickAddFoodsCollapsed }}
              >
                <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">
                  Quick Add
                </Text>
                <Text className="text-xs text-emerald-500 font-semibold">
                  {quickAddFoodsCollapsed ? 'Show' : 'Hide'}
                </Text>
              </TouchableOpacity>
              {!quickAddFoodsCollapsed && (
                <>
                  <View className="flex-row mb-2" accessibilityRole="radiogroup">
                    {MEAL_TYPES.map((mealType, idx) => (
                      <TouchableOpacity
                        key={mealType}
                        onPress={() => setQuickAddFoodMealType(mealType)}
                        className={`flex-1 py-1.5 rounded-lg items-center${idx > 0 ? ' ml-1.5' : ''}${quickAddFoodMealType === mealType ? ' bg-emerald-500' : ' bg-gray-100 dark:bg-gray-800'}`}
                        accessibilityRole="radio"
                        accessibilityLabel={`Quick-add to ${MEAL_LABELS[mealType]}`}
                        accessibilityState={{ checked: quickAddFoodMealType === mealType }}
                      >
                        <Text
                          className={`text-xs font-semibold${quickAddFoodMealType === mealType ? ' text-white' : ' text-gray-600 dark:text-gray-300'}`}
                          numberOfLines={1}
                        >
                          {MEAL_LABELS[mealType]}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ paddingRight: 8 }}
                  >
                    {quickAddFoods.map((food, idx) => {
                      const isFavorite = favoriteFoodIdSet.has(food.id);
                      return (
                        <View
                          key={food.id}
                          className={`flex-row items-center bg-white dark:bg-gray-800 rounded-full border border-gray-100 dark:border-gray-700${idx > 0 ? ' ml-2' : ''}`}
                          style={{ maxWidth: 180, minHeight: 34 }}
                        >
                          <TouchableOpacity
                            onPress={() => handleQuickAddFood(food)}
                            onLongPress={() =>
                              handleFoodLongPress(() => setRevealedQuickAddFood(food))
                            }
                            className="px-3 py-1.5"
                            style={{ flexShrink: 1 }}
                            activeOpacity={0.6}
                            accessibilityRole="button"
                            accessibilityLabel={`Quick-add ${food.name}`}
                          >
                            <FoodNameText
                              name={food.name}
                              className="text-xs text-gray-900 dark:text-gray-50 font-semibold"
                            />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => toggleFavoriteFood(food.id)}
                            className="px-2 py-1.5 border-l border-gray-100 dark:border-gray-700"
                            style={{ flexShrink: 0 }}
                            accessibilityRole="button"
                            accessibilityLabel={`${isFavorite ? 'Unfavorite' : 'Favorite'} ${food.name}`}
                          >
                            <Text
                              className={`text-sm font-bold${isFavorite ? ' text-amber-500' : ' text-gray-300 dark:text-gray-500'}`}
                            >
                              {isFavorite ? '★' : '☆'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      );
                    })}
                  </ScrollView>
                </>
              )}
            </View>
          )}

          <Modal
            visible={revealedQuickAddFood !== null}
            transparent
            animationType="fade"
            onRequestClose={() => setRevealedQuickAddFood(null)}
          >
            <Pressable
              className="flex-1 bg-black/40 items-center justify-center px-6"
              onPress={() => setRevealedQuickAddFood(null)}
            >
              <Pressable
                className="w-full max-w-md bg-white dark:bg-gray-800 rounded-2xl p-5"
                onPress={(event) => event.stopPropagation()}
                testID="quick-add-full-food-name"
              >
                <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest mb-2">
                  Food name
                </Text>
                <Text className="text-base font-semibold text-gray-900 dark:text-gray-50">
                  {revealedQuickAddFood?.name}
                </Text>
                <FoodQualityIndicator quality={revealedQuickAddFood?.quality} className="mt-1" />
                <TouchableOpacity
                  className="self-end mt-4 px-4 py-2 rounded-xl bg-emerald-500"
                  onPress={() => setRevealedQuickAddFood(null)}
                  accessibilityRole="button"
                  accessibilityLabel="Close full food name"
                >
                  <Text className="text-white font-semibold">Close</Text>
                </TouchableOpacity>
              </Pressable>
            </Pressable>
          </Modal>

          {MEAL_TYPES.map((mealType) => {
            const mealEntries = enrichedEntries.filter((e) => e.mealType === mealType);
            const mealCalories = mealEntries.reduce((sum, e) => sum + e.totalCalories, 0);
            const isMealCollapsed = collapsedDiarySections.includes(mealType);
            const mealMacroSummary = getMacroSummaryForEntries(
              mealEntries.map((entry) => ({
                totalCalories: entry.totalCalories,
                macros: entry.macros,
                quantityG: entry.quantityG,
              }))
            );
            const recentGroupsForType = recentMealGroups.filter((g) => g.mealType === mealType);
            const visibleSuggestions =
              suggestionMealType === mealType && mealEntries.length > 0 ? suggestions : [];

            return (
              <DiarySection
                key={mealType}
                section={mealType}
                hiddenSections={hiddenDiarySections}
                className="mb-4"
                testID={`meal-section-${mealType}`}
                style={{
                  position: 'relative',
                  zIndex: openMealActionMenu === mealType ? 30 : 0,
                }}
              >
                <View className="mb-1.5 px-1">
                  <TouchableOpacity
                    onPress={() => toggleDiarySection(mealType)}
                    className="flex-row items-center justify-between py-1"
                    accessibilityRole="button"
                    accessibilityLabel={`${isMealCollapsed ? 'Expand' : 'Collapse'} ${MEAL_LABELS[mealType]}`}
                    accessibilityState={{ expanded: !isMealCollapsed }}
                  >
                    <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">
                      {MEAL_LABELS[mealType]}
                    </Text>
                    <View className="flex-row items-center justify-end flex-1 ml-3">
                      {isMealCollapsed && (
                        <Text className="text-xs text-gray-400 mr-3" numberOfLines={1}>
                          {mealEntries.length} item{mealEntries.length === 1 ? '' : 's'}
                        </Text>
                      )}
                      {!isMealCollapsed && mealMacroSummary.knownEntries > 0 && (
                        <Text className="text-xs text-gray-400 mr-3" numberOfLines={1}>
                          {formatMacroLine(mealMacroSummary.totals)}
                        </Text>
                      )}
                      {(mealCalories > 0 || isMealCollapsed) && (
                        <Text className="text-xs text-gray-400 mr-2">
                          {formatEnergy(mealCalories, units)}
                        </Text>
                      )}
                      <Text className="text-xs text-emerald-500 font-semibold">
                        {isMealCollapsed ? 'Show' : 'Hide'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                  {!isMealCollapsed && (
                    <View
                      className="flex-row items-center justify-end mt-2"
                      style={{
                        position: 'relative',
                        zIndex: openMealActionMenu === mealType ? 30 : 0,
                      }}
                    >
                      <TouchableOpacity
                        onPress={() => {
                          setOpenMealActionMenu(null);
                          openFoodSearchModal(mealType);
                        }}
                        className="bg-emerald-500 rounded-full px-3 py-1.5"
                        accessibilityRole="button"
                        accessibilityLabel={formatLibraryMealActionLabel(MEAL_LABELS[mealType])}
                      >
                        <Text className="text-xs text-white font-bold">+ Add food</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() =>
                          setOpenMealActionMenu((current) =>
                            current === mealType ? null : mealType
                          )
                        }
                        className="ml-2 w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 items-center justify-center"
                        accessibilityRole="button"
                        accessibilityLabel={`More actions for ${MEAL_LABELS[mealType]}`}
                        accessibilityState={{ expanded: openMealActionMenu === mealType }}
                      >
                        <Text className="text-base text-gray-500 dark:text-gray-200 font-bold">
                          ...
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>

                {!isMealCollapsed && (
                  <View className="bg-white dark:bg-gray-800 rounded-2xl overflow-hidden border border-gray-100 dark:border-gray-700">
                    {mealEntries.length === 0 ? (
                      <View className="px-4 py-3">
                        {!showEatAgainSuggestions || recentGroupsForType.length === 0 ? (
                          <Text className="text-gray-300 dark:text-gray-500 text-sm text-center">
                            No entries yet
                          </Text>
                        ) : (
                          <>
                            <Text className="text-gray-300 dark:text-gray-500 text-sm text-center mb-3">
                              No entries yet
                            </Text>
                            {recentGroupsForType.slice(0, EAT_AGAIN_GROUP_LIMIT).map((group) => (
                              <TouchableOpacity
                                key={`${group.date}|${group.mealType}`}
                                onPress={() => selectGroupToRepeat(group, mealType)}
                                className="flex-row items-center bg-gray-50 dark:bg-gray-900 rounded-xl px-3 py-2.5 mb-2 border border-gray-100 dark:border-gray-700"
                                activeOpacity={0.6}
                                accessible={false}
                              >
                                <View className="flex-1 mr-2">
                                  <Text className="text-xs text-gray-400 mb-0.5">
                                    {formatDateLabel(group.date, today)}
                                  </Text>
                                  <EatAgainFoodList entries={group.entries} />
                                </View>
                                <TouchableOpacity
                                  onPress={() => selectGroupToRepeat(group, mealType)}
                                  accessibilityRole="button"
                                  accessibilityLabel="Repeat this meal"
                                  className="flex-row items-center"
                                >
                                  <Text className="text-xs text-gray-400 mr-2">
                                    {formatEnergy(group.totalCalories, units)}
                                  </Text>
                                  <Text className="text-emerald-500 text-sm">↺</Text>
                                </TouchableOpacity>
                              </TouchableOpacity>
                            ))}
                            {recentGroupsForType.length > EAT_AGAIN_GROUP_LIMIT && (
                              <TouchableOpacity
                                onPress={() => openEatAgainModal(mealType)}
                                className="py-1"
                                accessibilityRole="button"
                                accessibilityLabel="View more Eat Again meals"
                              >
                                <Text className="text-xs text-emerald-500 text-center">
                                  View more Eat Again meals
                                </Text>
                              </TouchableOpacity>
                            )}
                          </>
                        )}
                      </View>
                    ) : (
                      mealEntries.map((e, idx) => {
                        const displayBrand = brandedFoodDisplayBrand(e.food);
                        const showSource = revealedDiaryEntryId === e.id;
                        return (
                          <View
                            key={e.id}
                            className={`flex-row items-center px-4 py-3 ${idx > 0 ? 'border-t border-gray-100 dark:border-gray-700' : ''}`}
                          >
                            <TouchableOpacity
                              className="flex-1 flex-row items-center"
                              onPress={() => openEditModal(e)}
                              onLongPress={() =>
                                handleFoodLongPress(() =>
                                  setRevealedDiaryEntryId((revealedId) =>
                                    revealedId === e.id ? null : e.id
                                  )
                                )
                              }
                              delayLongPress={350}
                              activeOpacity={0.6}
                              accessibilityLabel={`Edit ${e.food.name} diary entry`}
                              accessibilityHint={`Long press to ${showSource ? 'hide' : 'show'} product source information`}
                              accessibilityRole="button"
                              accessibilityState={{ expanded: showSource }}
                              accessibilityActions={[
                                {
                                  name: 'toggleSource',
                                  label: `${showSource ? 'Hide' : 'Show'} source information`,
                                },
                              ]}
                              onAccessibilityAction={(event) => {
                                if (event.nativeEvent.actionName === 'toggleSource') {
                                  setRevealedDiaryEntryId((revealedId) =>
                                    revealedId === e.id ? null : e.id
                                  );
                                }
                              }}
                            >
                              <View className="flex-1 mr-3">
                                <FoodNameText
                                  name={e.food.name}
                                  className="text-gray-900 dark:text-gray-50 font-medium"
                                />
                                {displayBrand && (
                                  <Text
                                    className="text-gray-500 dark:text-gray-400 text-xs mt-0.5"
                                    numberOfLines={1}
                                  >
                                    {displayBrand}
                                  </Text>
                                )}
                                <Text className="text-gray-400 text-xs mt-0.5">
                                  {formatServingAmount(e)} ·{' '}
                                  {e.macros ? formatMacroLine(e.macros) : 'Macros unknown'}
                                </Text>
                                <FoodSourceReveal food={e.food} visible={showSource} />
                              </View>
                              <Text className="text-gray-700 dark:text-gray-200 font-semibold text-sm mr-3">
                                {formatEnergy(e.totalCalories, units)}
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => handleDeleteEntry(e)}
                              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                              accessibilityLabel={`Remove ${e.food.name} diary entry`}
                              accessibilityRole="button"
                              style={Platform.OS === 'web' ? { marginRight: 176 } : undefined}
                            >
                              <Text className="text-red-400 text-base">✕</Text>
                            </TouchableOpacity>
                          </View>
                        );
                      })
                    )}
                  </View>
                )}

                {!isMealCollapsed && openMealActionMenu === mealType && (
                  <View
                    className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 overflow-hidden"
                    testID={`meal-action-menu-${mealType}`}
                    style={{
                      position: 'absolute',
                      top: 62,
                      right: 4,
                      zIndex: 40,
                      minWidth: 172,
                      shadowColor: '#000',
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: 0.08,
                      shadowRadius: 4,
                      elevation: 6,
                    }}
                  >
                    {quickAddVisible && (
                      <TouchableOpacity
                        onPress={() => {
                          setOpenMealActionMenu(null);
                          openQuickAddModal(mealType);
                        }}
                        className="px-3 py-2.5"
                        accessibilityRole="button"
                        accessibilityLabel={`Quick add calories to ${MEAL_LABELS[mealType]}`}
                      >
                        <Text className="text-sm text-gray-700 dark:text-gray-200 font-medium">
                          Quick add
                        </Text>
                      </TouchableOpacity>
                    )}
                    {mealEntries.length > 0 && (
                      <TouchableOpacity
                        onPress={() => {
                          setOpenMealActionMenu(null);
                          openSaveMealTemplate(mealType, mealEntries);
                        }}
                        className="px-3 py-2.5 border-t border-gray-100 dark:border-gray-700"
                        accessibilityRole="button"
                        accessibilityLabel={`Save ${MEAL_LABELS[mealType]} as template`}
                      >
                        <Text className="text-sm text-gray-700 dark:text-gray-200 font-medium">
                          Save as template
                        </Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      onPress={() => {
                        setOpenMealActionMenu(null);
                        openTemplatesForMeal(mealType);
                      }}
                      className="px-3 py-2.5 border-t border-gray-100 dark:border-gray-700"
                      accessibilityRole="button"
                      accessibilityLabel={`${MEAL_LABELS[mealType]} templates`}
                    >
                      <Text className="text-sm text-gray-700 dark:text-gray-200 font-medium">
                        Templates
                      </Text>
                    </TouchableOpacity>
                    {recentGroupsForType.length > 0 && (
                      <TouchableOpacity
                        onPress={() => {
                          setOpenMealActionMenu(null);
                          openEatAgainModal(mealType);
                        }}
                        className="px-3 py-2.5 border-t border-gray-100 dark:border-gray-700"
                        accessibilityRole="button"
                        accessibilityLabel={`Eat again for ${MEAL_LABELS[mealType]}`}
                      >
                        <Text className="text-sm text-gray-700 dark:text-gray-200 font-medium">
                          Eat again
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}

                {!isMealCollapsed && visibleSuggestions.length > 0 && (
                  <View className="mt-2">
                    <Text className="text-xs text-gray-400 px-1 mb-1.5">
                      You usually also have…
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      {visibleSuggestions.map((suggestion) => {
                        const food = foodMap.get(suggestion.foodId);
                        if (!food) return null;
                        const previewCal = Math.round(
                          (food.caloriesPer100g * suggestion.avgQuantityG) / 100
                        );
                        return (
                          <SuggestionChip
                            key={suggestion.foodId}
                            foodName={food.name}
                            quantityG={suggestion.avgQuantityG}
                            calories={previewCal}
                            units={units}
                            onAdd={() =>
                              handleAddSuggestion(
                                suggestion.foodId,
                                suggestion.avgQuantityG || 100,
                                mealType
                              )
                            }
                            onDismiss={() => dismissSuggestion(suggestion.foodId)}
                          />
                        );
                      })}
                    </ScrollView>
                  </View>
                )}
              </DiarySection>
            );
          })}

          {/* Exercise */}
          <DiarySection
            section="exercise"
            hiddenSections={hiddenDiarySections}
            className="mb-4"
            testID="exercise-section"
          >
            <View className="flex-row items-center mb-1.5 px-1">
              <TouchableOpacity
                onPress={() => toggleDiarySection('exercise')}
                className="flex-1 flex-row items-center justify-between py-1"
                accessibilityRole="button"
                accessibilityLabel={`${collapsedDiarySections.includes('exercise') ? 'Expand' : 'Collapse'} Exercise`}
                accessibilityState={{ expanded: !collapsedDiarySections.includes('exercise') }}
              >
                <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">
                  Exercise
                </Text>
                <View className="flex-row items-center justify-end flex-1 ml-3">
                  {collapsedDiarySections.includes('exercise') && (
                    <Text className="text-xs text-gray-400 mr-3">
                      {burnEntries.length} item{burnEntries.length === 1 ? '' : 's'}
                    </Text>
                  )}
                  {(totalBurnCalories !== 0 || collapsedDiarySections.includes('exercise')) && (
                    <Text className="text-xs text-blue-500 font-medium mr-2">
                      {formatSignedEnergy(totalBurnCalories, units)}
                    </Text>
                  )}
                  <Text className="text-xs text-blue-500 font-semibold">
                    {collapsedDiarySections.includes('exercise') ? 'Show' : 'Hide'}
                  </Text>
                </View>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => openExerciseModal()}
                className="ml-3 py-1"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Add exercise"
              >
                <Text className="text-xs text-emerald-500 font-medium">+ Add exercise</Text>
              </TouchableOpacity>
            </View>
            {!collapsedDiarySections.includes('exercise') && (
              <View className="bg-white dark:bg-gray-800 rounded-2xl overflow-hidden border border-gray-100 dark:border-gray-700">
                {burnEntries.length === 0 ? (
                  <TouchableOpacity
                    onPress={() => openExerciseModal()}
                    className="px-4 py-3"
                    activeOpacity={0.6}
                    accessibilityLabel="Add exercise"
                    accessibilityRole="button"
                  >
                    <Text className="text-gray-300 dark:text-gray-500 text-sm text-center">
                      No exercise logged
                    </Text>
                  </TouchableOpacity>
                ) : (
                  orderBurnEntriesWithSyncedChildren(burnEntries).map((entry, idx) => {
                    const burnDetails = getBurnDisplayDetails(entry, goalExcludedCalories, units);
                    const canEditBurn = !entry.sourceType?.startsWith('synced_');
                    const isChild = isSyncedBurnChild(entry, burnEntries);

                    return (
                      <View
                        key={entry.id}
                        className={`flex-row items-center py-3 ${isChild ? 'pl-10 pr-4' : 'px-4'} ${idx > 0 ? 'border-t border-gray-100 dark:border-gray-700' : ''}`}
                      >
                        <TouchableOpacity
                          className="flex-1 flex-row items-center"
                          onPress={() => {
                            if (canEditBurn) {
                              openExerciseModal(entry);
                            } else {
                              setSelectedBurnDetails({ entry, details: burnDetails });
                            }
                          }}
                          onLongPress={() =>
                            setSelectedBurnDetails({ entry, details: burnDetails })
                          }
                          activeOpacity={canEditBurn ? 0.6 : 1}
                          accessibilityLabel={
                            canEditBurn ? `Edit ${entry.name} exercise` : `${entry.name} details`
                          }
                          accessibilityRole="button"
                        >
                          <View className="flex-1 mr-3" style={{ minWidth: 0 }}>
                            <FoodNameText
                              name={entry.name}
                              className="text-gray-900 dark:text-gray-50 font-medium"
                              testID={`exercise-entry-name-${entry.id}`}
                            />
                            <Text className="text-gray-400 text-xs mt-0.5">
                              {burnEntrySubtitle(entry, burnDetails)}
                              {isChild ? ' · Included in daily total' : ''}
                            </Text>
                          </View>
                          <Text className="text-blue-500 font-semibold text-sm mr-3">
                            {formatSignedEnergy(Math.round(burnDetails.displayCalories), units)}
                          </Text>
                          {canEditBurn && (
                            <Text className="text-gray-300 dark:text-gray-500 text-sm mr-3">✎</Text>
                          )}
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleDeleteBurnEntry(entry.id)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Text className="text-red-400 text-base">✕</Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })
                )}
              </View>
            )}
          </DiarySection>
        </ScrollView>
      </View>

      {deletedDiaryEntryUndo && (
        <View
          className="absolute left-4 right-4 bottom-24 bg-gray-900 dark:bg-gray-100 rounded-2xl px-4 py-3 flex-row items-center"
          style={{
            elevation: 8,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 3 },
            shadowOpacity: 0.24,
            shadowRadius: 6,
          }}
          accessibilityLiveRegion="polite"
        >
          <Text className="flex-1 text-white dark:text-gray-900 font-medium" numberOfLines={1}>
            Entry removed
          </Text>
          <TouchableOpacity
            onPress={handleUndoDeleteEntry}
            className="ml-3 px-3 py-1.5 rounded-xl bg-emerald-500"
            accessibilityLabel="Undo removing diary entry"
            accessibilityRole="button"
          >
            <Text className="text-white font-bold text-sm">Undo</Text>
          </TouchableOpacity>
        </View>
      )}

      {showAddRadialMenu && (
        <View
          pointerEvents="box-none"
          className="absolute inset-0"
          accessibilityLabel="Add action menu"
        >
          {quickAddVisible && (
            <TouchableOpacity
              ref={(view) => {
                radialTutorialRefs.current.quick_add = view;
              }}
              onLayout={handleTutorialTargetLayout}
              onPress={() => handleAddRadialOptionPress('quick_add')}
              accessibilityLabel={radialStrings.quickAddAccessibility}
              accessibilityRole="button"
              testID="add-radial-quick-add"
              className={`absolute w-14 h-14 rounded-full items-center justify-center border-2 ${
                addRadialActiveAction === 'quick_add'
                  ? 'bg-emerald-500 border-emerald-500'
                  : 'bg-white dark:bg-gray-800 border-emerald-500'
              }`}
              style={{
                right: ADD_RADIAL_OPTIONS.quick_add.right,
                bottom: ADD_RADIAL_OPTIONS.quick_add.bottom,
                elevation: 7,
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.18,
                shadowRadius: 5,
              }}
            >
              <Ionicons
                name={ADD_RADIAL_QUICK_ADD_ICON_NAME}
                size={20}
                color={addRadialActiveAction === 'quick_add' ? '#ffffff' : '#10b981'}
              />
              <Text
                className={`text-xs leading-3 font-semibold text-center ${
                  addRadialActiveAction === 'quick_add'
                    ? 'text-white'
                    : 'text-emerald-700 dark:text-emerald-300'
                }`}
                numberOfLines={2}
              >
                {radialStrings.quickAdd}
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            ref={(view) => {
              radialTutorialRefs.current.quick_add_meal = view;
            }}
            onLayout={handleTutorialTargetLayout}
            onPress={() => handleAddRadialOptionPress('quick_add_meal')}
            accessibilityLabel={radialStrings.quickAddMealAccessibility}
            accessibilityRole="button"
            testID="add-radial-quick-add-meal"
            className={`absolute w-14 h-14 rounded-full items-center justify-center border-2 ${
              addRadialActiveAction === 'quick_add_meal'
                ? 'bg-emerald-600 border-emerald-600'
                : 'bg-white dark:bg-gray-800 border-emerald-600'
            }`}
            style={{
              right: ADD_RADIAL_OPTIONS.quick_add_meal.right,
              bottom: ADD_RADIAL_OPTIONS.quick_add_meal.bottom,
              elevation: 7,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 3 },
              shadowOpacity: 0.18,
              shadowRadius: 5,
            }}
          >
            <Text
              className={`text-lg leading-5 font-bold ${
                addRadialActiveAction === 'quick_add_meal' ? 'text-white' : 'text-emerald-600'
              }`}
            >
              ↺
            </Text>
            <Text
              className={`text-xs leading-3 font-semibold text-center ${
                addRadialActiveAction === 'quick_add_meal'
                  ? 'text-white'
                  : 'text-emerald-700 dark:text-emerald-300'
              }`}
              numberOfLines={1}
              style={{ transform: [{ translateX: 2 }, { translateY: 2 }] }}
            >
              {radialStrings.quickAddMeal}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            ref={(view) => {
              radialTutorialRefs.current.templates = view;
            }}
            onLayout={handleTutorialTargetLayout}
            onPress={() => handleAddRadialOptionPress('templates')}
            accessibilityLabel={radialStrings.templatesAccessibility}
            accessibilityRole="button"
            testID="add-radial-templates"
            className={`absolute w-14 h-14 rounded-full items-center justify-center border-2 ${
              addRadialActiveAction === 'templates'
                ? 'bg-violet-500 border-violet-500'
                : 'bg-white dark:bg-gray-800 border-violet-500'
            }`}
            style={{
              right: ADD_RADIAL_OPTIONS.templates.right,
              bottom: ADD_RADIAL_OPTIONS.templates.bottom,
              elevation: 7,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 3 },
              shadowOpacity: 0.18,
              shadowRadius: 5,
            }}
          >
            <Ionicons
              name="albums-outline"
              size={20}
              color={addRadialActiveAction === 'templates' ? '#ffffff' : '#8b5cf6'}
            />
            <Text
              className={`text-xs leading-3 font-semibold text-center ${
                addRadialActiveAction === 'templates'
                  ? 'text-white'
                  : 'text-violet-700 dark:text-violet-300'
              }`}
              numberOfLines={1}
              style={{ transform: [{ translateX: 2 }, { translateY: 2 }] }}
            >
              {radialStrings.templates}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            ref={(view) => {
              radialTutorialRefs.current.exercise = view;
            }}
            onLayout={handleTutorialTargetLayout}
            onPress={() => handleAddRadialOptionPress('exercise')}
            accessibilityLabel={radialStrings.exerciseAccessibility}
            accessibilityRole="button"
            testID="add-radial-exercise"
            className={`absolute w-14 h-14 rounded-full items-center justify-center border-2 ${
              addRadialActiveAction === 'exercise'
                ? 'bg-blue-500 border-blue-500'
                : 'bg-white dark:bg-gray-800 border-blue-500'
            }`}
            style={{
              right: ADD_RADIAL_OPTIONS.exercise.right,
              bottom: ADD_RADIAL_OPTIONS.exercise.bottom,
              elevation: 7,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 3 },
              shadowOpacity: 0.18,
              shadowRadius: 5,
            }}
          >
            <Text
              className={`text-xl leading-5 font-bold ${
                addRadialActiveAction === 'exercise' ? 'text-white' : 'text-blue-500'
              }`}
            >
              ↯
            </Text>
            <Text
              className={`text-xs leading-3 font-semibold text-center ${
                addRadialActiveAction === 'exercise'
                  ? 'text-white'
                  : 'text-blue-700 dark:text-blue-300'
              }`}
              numberOfLines={1}
              style={{ transform: [{ translateX: 2 }, { translateY: 2 }] }}
            >
              {radialStrings.exercise}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            ref={(view) => {
              radialTutorialRefs.current.scan = view;
            }}
            onLayout={handleTutorialTargetLayout}
            onPress={() => handleAddRadialOptionPress('scan')}
            accessibilityLabel={radialStrings.scanAccessibility}
            accessibilityRole="button"
            testID="add-radial-scan"
            className={`absolute w-14 h-14 rounded-full items-center justify-center border-2 ${
              addRadialActiveAction === 'scan'
                ? 'bg-teal-500 border-teal-500'
                : 'bg-white dark:bg-gray-800 border-teal-500'
            }`}
            style={{
              right: ADD_RADIAL_OPTIONS.scan.right,
              bottom: ADD_RADIAL_OPTIONS.scan.bottom,
              elevation: 7,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 3 },
              shadowOpacity: 0.18,
              shadowRadius: 5,
            }}
          >
            <Ionicons
              name="barcode-outline"
              size={20}
              color={addRadialActiveAction === 'scan' ? '#ffffff' : '#14b8a6'}
            />
            <Text
              className={`text-xs leading-3 font-semibold text-center ${
                addRadialActiveAction === 'scan' ? 'text-white' : 'text-teal-700 dark:text-teal-300'
              }`}
              numberOfLines={2}
            >
              {radialStrings.scan}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {showAddFoodTooltip && (
        <Pressable
          onPress={handleDismissAddFoodTooltip}
          accessibilityLabel="Tip: Press and hold Add food for quick actions. Tap to dismiss."
          accessibilityRole="button"
          accessibilityLiveRegion="polite"
          testID="add-food-hold-tooltip"
          className="absolute bottom-24 right-4 w-64 rounded-2xl bg-gray-900 dark:bg-gray-100 px-4 py-3"
          style={{
            elevation: 8,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 3 },
            shadowOpacity: 0.24,
            shadowRadius: 6,
          }}
        >
          <Text className="text-white dark:text-gray-900 font-semibold">More ways to add</Text>
          <Text className="text-gray-200 dark:text-gray-700 text-sm mt-1">
            Press and hold Add food for quick add, templates, scanning, and exercise.
          </Text>
          <Text className="text-emerald-300 dark:text-emerald-700 text-xs font-semibold mt-2">
            Tap to dismiss
          </Text>
          <View className="absolute -bottom-2 right-8 w-4 h-4 bg-gray-900 dark:bg-gray-100 rotate-45" />
        </Pressable>
      )}

      {/* Floating add button */}
      <Pressable
        ref={addButtonRef}
        onLayout={handleTutorialTargetLayout}
        onPressIn={handleAddButtonPressIn}
        onPress={handleAddButtonPress}
        onLongPress={handleAddButtonLongPress}
        onPressOut={handleAddButtonPressOut}
        {...(Platform.OS === 'web'
          ? ({ onMouseDown: handleAddButtonWebMouseDown } as Record<string, unknown>)
          : // Pressable replaces onResponderMove internally. Its onPressMove hook runs before
            // press-retention checks, so an outside move clears the active action before onPressOut.
            ({ onPressMove: handleAddButtonPressMove } as Record<string, unknown>))}
        delayLongPress={350}
        pressRetentionOffset={{
          top: ADD_RADIAL_PRESS_RETENTION_OFFSET,
          left: ADD_RADIAL_PRESS_RETENTION_OFFSET,
          right: ADD_RADIAL_PRESS_RETENTION_OFFSET,
          bottom: ADD_RADIAL_PRESS_RETENTION_OFFSET,
        }}
        accessibilityLabel="Add food to diary"
        testID="diary-add-food-button"
        accessibilityHint="Hold for quick add and exercise options"
        accessibilityRole="button"
        className="absolute bottom-6 right-6 w-14 h-14 bg-emerald-500 rounded-full items-center justify-center"
        style={{
          elevation: 6,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 3 },
          shadowOpacity: 0.2,
          shadowRadius: 4,
        }}
      >
        <Text
          className="text-white text-3xl font-light"
          style={{ lineHeight: 36, transform: [{ translateY: addButtonPressed ? -5 : 0 }] }}
        >
          +
        </Text>
      </Pressable>
      <AddFoodHoldIndicator pressed={addButtonPressed && !showAddRadialMenu} />

      {showDatePickerModal && (
        <DiaryDatePicker
          selectedDate={selectedDate}
          today={today}
          onDismiss={() => setShowDatePickerModal(false)}
          onSelect={selectDateFromPicker}
        />
      )}

      <DiaryTutorialOverlay
        visible={showDiaryTutorial}
        onDismiss={dismissDiaryTutorial}
        onStepChange={handleDiaryTutorialStepChange}
        getTargetView={getTutorialTargetView}
        targetLayoutVersion={tutorialTargetLayoutVersion}
      />

      <ExerciseModals
        applyExercisePreset={applyExercisePreset}
        closeExerciseModal={closeExerciseModal}
        editingBurnEntry={editingBurnEntry}
        exerciseDetailsBreakdownMaxHeight={exerciseDetailsBreakdownMaxHeight}
        exerciseForm={exerciseForm}
        handleAddExercise={handleAddExercise}
        selectedBurnDetails={selectedBurnDetails}
        setExerciseForm={setExerciseForm}
        setSelectedBurnDetails={setSelectedBurnDetails}
        showExerciseModal={showExerciseModal}
        units={units}
        updateExerciseDuration={updateExerciseDuration}
      />

      {/* Quick Add Calories modal */}
      <Modal
        visible={showQuickAddModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowQuickAddModal(false)}
      >
        <ModalKeyboardView>
          <TouchableOpacity
            style={modalKeyboardBackdropStyle}
            activeOpacity={1}
            onPress={() => setShowQuickAddModal(false)}
          />
          <View
            className="bg-white dark:bg-gray-800 rounded-t-3xl px-5 pt-4 pb-10"
            testID="quick-add-modal-sheet"
          >
            <View className="w-10 h-1 bg-gray-300 rounded-full self-center mb-5" />
            <Text className="text-xl font-bold text-gray-900 dark:text-gray-50 mb-1">
              Quick Add
            </Text>
            <Text className="text-sm text-gray-400 mb-5">Log calories without a food item</Text>

            <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
              Energy ({energyUnitLabel(units)})
            </Text>
            <TextInput
              className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50 text-2xl font-semibold mb-4"
              placeholder="e.g. 300"
              placeholderTextColor="#9ca3af"
              value={quickForm.calories}
              onChangeText={(v) => setQuickForm((f) => ({ ...f, calories: v }))}
              keyboardType="number-pad"
              autoFocus
              returnKeyType="next"
              onSubmitEditing={() => quickAddLabelRef.current?.focus()}
              accessibilityLabel="Calories input"
            />

            <TouchableOpacity
              onPress={() => setShowQuickAddMacros((visible) => !visible)}
              className="flex-row items-center mb-4"
              accessibilityRole="button"
              accessibilityLabel={(showQuickAddMacros ? 'Hide' : 'Add') + ' macros'}
              accessibilityState={{ expanded: showQuickAddMacros }}
            >
              <Ionicons
                name={showQuickAddMacros ? 'chevron-up' : 'add-circle-outline'}
                size={18}
                color="#10b981"
              />
              <Text className="text-emerald-600 dark:text-emerald-400 font-semibold ml-2">
                {showQuickAddMacros ? 'Hide macros' : 'Add macros (optional)'}
              </Text>
            </TouchableOpacity>

            {showQuickAddMacros && (
              <View className="flex-row mb-4">
                {(
                  [
                    ['protein', 'Protein'],
                    ['carbs', 'Carbs'],
                    ['fat', 'Fat'],
                  ] as const
                ).map(([field, label], index) => (
                  <View
                    key={field}
                    className={'flex-1' + (index === 0 ? ' mr-1' : index === 1 ? ' mx-1' : ' ml-1')}
                  >
                    <Text className="text-xs text-gray-500 dark:text-gray-400 mb-1">
                      {label} (g)
                    </Text>
                    <TextInput
                      className="bg-gray-100 dark:bg-gray-700 rounded-xl px-3 py-3 text-gray-900 dark:text-gray-50"
                      placeholder="Optional"
                      placeholderTextColor="#9ca3af"
                      value={quickForm[field]}
                      onChangeText={(value) =>
                        setQuickForm((current) => ({ ...current, [field]: value }))
                      }
                      keyboardType="decimal-pad"
                      returnKeyType={index === 2 ? 'done' : 'next'}
                      accessibilityLabel={label + ' grams'}
                    />
                  </View>
                ))}
              </View>
            )}

            <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
              Label (optional)
            </Text>
            <TextInput
              ref={quickAddLabelRef}
              className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50 mb-4"
              placeholder="e.g. afternoon snack"
              placeholderTextColor="#9ca3af"
              value={quickForm.label}
              onChangeText={(v) => setQuickForm((f) => ({ ...f, label: v }))}
              autoCapitalize="none"
              returnKeyType="done"
              accessibilityLabel="Label input"
            />

            <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-2">
              Meal type
            </Text>
            <View className="flex-row mb-6">
              {MEAL_TYPES.map((mt, idx) => (
                <TouchableOpacity
                  key={mt}
                  onPress={() => setQuickForm((f) => ({ ...f, mealType: mt }))}
                  accessibilityRole="button"
                  accessibilityLabel={MEAL_LABELS[mt]}
                  accessibilityState={{ checked: quickForm.mealType === mt }}
                  className={`flex-1 py-2.5 rounded-xl items-center${idx > 0 ? ' ml-2' : ''}${quickForm.mealType === mt ? ' bg-emerald-500' : ' bg-gray-100 dark:bg-gray-700'}`}
                >
                  <Text
                    className={`text-xs font-semibold${quickForm.mealType === mt ? ' text-white' : ' text-gray-600 dark:text-gray-300'}`}
                    numberOfLines={1}
                  >
                    {MEAL_LABELS[mt]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              onPress={handleQuickAdd}
              className="bg-emerald-500 rounded-xl py-4 items-center mb-3"
              accessibilityLabel="Add to diary"
              accessibilityRole="button"
            >
              <Text className="text-white font-bold text-base">Add to diary</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setShowQuickAddModal(false)}
              className="py-3 items-center"
            >
              <Text className="text-gray-500 dark:text-gray-400">Cancel</Text>
            </TouchableOpacity>
          </View>
        </ModalKeyboardView>
      </Modal>

      {/* Add Food modal */}
      <Modal
        visible={showAddModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowAddModal(false)}
      >
        <ModalKeyboardView>
          <TouchableOpacity
            style={modalKeyboardBackdropStyle}
            activeOpacity={1}
            onPress={() => setShowAddModal(false)}
          />
          <ScrollView
            className="bg-white dark:bg-gray-800 rounded-t-3xl"
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40 }}
            keyboardShouldPersistTaps="handled"
            style={modalKeyboardSheetStyle}
          >
            <View className="w-10 h-1 bg-gray-300 rounded-full self-center mb-5" />
            <Text className="text-xl font-bold text-gray-900 dark:text-gray-50 mb-5">Add Food</Text>

            <TouchableOpacity
              onPress={() => openFoodSearchModal()}
              className="bg-gray-900 rounded-xl py-4 items-center mb-3"
              accessibilityLabel="Choose from food library"
              accessibilityRole="button"
            >
              <Text className="text-white font-bold text-base">Choose from Library</Text>
            </TouchableOpacity>

            <View className="flex-row items-center mb-4">
              <View className="flex-1 h-px bg-gray-100 dark:bg-gray-700" />
              <Text className="text-xs text-gray-400 mx-3 uppercase tracking-widest">
                Or create new
              </Text>
              <View className="flex-1 h-px bg-gray-100 dark:bg-gray-700" />
            </View>

            <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
              Food name
            </Text>
            <TextInput
              className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50 mb-4"
              placeholder="e.g. Chicken breast"
              placeholderTextColor="#9ca3af"
              value={form.name}
              onChangeText={(v) => setForm((f) => ({ ...f, name: v }))}
              autoCapitalize="words"
              returnKeyType="next"
              accessibilityLabel="Food name"
            />

            <View className="flex-row mb-4">
              <View className="flex-1 mr-2">
                <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
                  Energy ({energyUnitLabel(units)})
                </Text>
                <TextInput
                  className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50"
                  placeholder="e.g. 350"
                  placeholderTextColor="#9ca3af"
                  value={form.calories}
                  onChangeText={(v) => setForm((f) => ({ ...f, calories: v }))}
                  keyboardType="numeric"
                  returnKeyType="next"
                  accessibilityLabel="Calories"
                />
              </View>
              <View className="flex-1 ml-2">
                <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
                  Quantity ({servingUnitLabel(form.servingUnit)})
                </Text>
                <TextInput
                  className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50"
                  placeholder="100"
                  placeholderTextColor="#9ca3af"
                  value={form.servingQuantity}
                  onChangeText={(v) => setForm((f) => ({ ...f, servingQuantity: v }))}
                  keyboardType="numeric"
                  returnKeyType="done"
                  accessibilityLabel="Quantity"
                />
              </View>
            </View>

            <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-2">
              Serving unit
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-4">
              {SERVING_UNIT_OPTIONS.map(({ unit, label }, idx) => (
                <TouchableOpacity
                  key={unit}
                  onPress={() => setForm((f) => ({ ...f, servingUnit: unit }))}
                  className={`rounded-xl px-3 py-2 border${idx > 0 ? ' ml-2' : ''}${
                    form.servingUnit === unit
                      ? ' bg-emerald-500 border-emerald-500'
                      : ' bg-gray-100 dark:bg-gray-700 border-gray-100 dark:border-gray-700'
                  }`}
                  accessibilityRole="button"
                  accessibilityLabel={`Serving unit ${label}`}
                >
                  <Text
                    className={`text-sm font-semibold${
                      form.servingUnit === unit
                        ? ' text-white'
                        : ' text-gray-700 dark:text-gray-200'
                    }`}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-2">
              Macros per 100g (optional)
            </Text>
            <View className="flex-row mb-4">
              <View className="flex-1 mr-1">
                <Text className="text-xs text-gray-400 mb-1">Protein (g)</Text>
                <TextInput
                  className="bg-gray-100 dark:bg-gray-700 rounded-xl px-3 py-3 text-gray-900 dark:text-gray-50"
                  placeholder="0"
                  placeholderTextColor="#9ca3af"
                  value={form.proteinPer100g}
                  onChangeText={(v) => setForm((f) => ({ ...f, proteinPer100g: v }))}
                  keyboardType="numeric"
                  returnKeyType="next"
                  accessibilityLabel="Protein per 100g"
                />
              </View>
              <View className="flex-1 mx-1">
                <Text className="text-xs text-gray-400 mb-1">Carbs (g)</Text>
                <TextInput
                  className="bg-gray-100 dark:bg-gray-700 rounded-xl px-3 py-3 text-gray-900 dark:text-gray-50"
                  placeholder="0"
                  placeholderTextColor="#9ca3af"
                  value={form.carbsPer100g}
                  onChangeText={(v) => setForm((f) => ({ ...f, carbsPer100g: v }))}
                  keyboardType="numeric"
                  returnKeyType="next"
                  accessibilityLabel="Carbs per 100g"
                />
              </View>
              <View className="flex-1 ml-1">
                <Text className="text-xs text-gray-400 mb-1">Fat (g)</Text>
                <TextInput
                  className="bg-gray-100 dark:bg-gray-700 rounded-xl px-3 py-3 text-gray-900 dark:text-gray-50"
                  placeholder="0"
                  placeholderTextColor="#9ca3af"
                  value={form.fatPer100g}
                  onChangeText={(v) => setForm((f) => ({ ...f, fatPer100g: v }))}
                  keyboardType="numeric"
                  returnKeyType="done"
                  accessibilityLabel="Fat per 100g"
                />
              </View>
            </View>

            <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-2">
              Meal type
            </Text>
            <View className="flex-row mb-6">
              {MEAL_TYPES.map((mt, idx) => (
                <TouchableOpacity
                  key={mt}
                  onPress={() => setForm((f) => ({ ...f, mealType: mt }))}
                  accessibilityRole="button"
                  accessibilityLabel={MEAL_LABELS[mt]}
                  accessibilityState={{ checked: form.mealType === mt }}
                  className={`flex-1 py-2.5 rounded-xl items-center${idx > 0 ? ' ml-2' : ''}${form.mealType === mt ? ' bg-emerald-500' : ' bg-gray-100 dark:bg-gray-700'}`}
                >
                  <Text
                    className={`text-xs font-semibold${form.mealType === mt ? ' text-white' : ' text-gray-600 dark:text-gray-300'}`}
                    numberOfLines={1}
                  >
                    {MEAL_LABELS[mt]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              onPress={handleAddEntry}
              className="bg-emerald-500 rounded-xl py-4 items-center mb-3"
              accessibilityLabel="Add to diary"
              accessibilityRole="button"
            >
              <Text className="text-white font-bold text-base">Add to diary</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setShowAddModal(false)}
              className="py-3 items-center"
              accessibilityLabel="Cancel add food"
              accessibilityRole="button"
            >
              <Text className="text-gray-500 dark:text-gray-400">Cancel</Text>
            </TouchableOpacity>
          </ScrollView>
        </ModalKeyboardView>
      </Modal>

      {/* Library Food modal */}
      <Modal
        visible={showLibraryFoodModal}
        animationType="slide"
        transparent
        onDismiss={handleLibraryFoodModalDismissed}
        onRequestClose={() => setShowLibraryFoodModal(false)}
      >
        <ModalKeyboardView>
          <TouchableOpacity
            style={modalKeyboardBackdropStyle}
            activeOpacity={1}
            onPress={() => setShowLibraryFoodModal(false)}
          />
          <View
            className="bg-white dark:bg-gray-800 rounded-t-3xl px-4 pt-2 pb-3"
            style={libraryFoodModalSheetStyle(selectedLibraryFood !== null)}
          >
            <View className="w-10 h-1 bg-gray-300 rounded-full self-center mb-2" />
            <View className="flex-row items-center mb-2">
              <View className="flex-1 mr-3">
                <Text className="text-lg font-bold text-gray-900 dark:text-gray-50">
                  Food Library
                </Text>
              </View>
              {!selectedLibraryFood && (
                <>
                  <TouchableOpacity
                    onPress={openBarcodeScannerFromLibrary}
                    className="border border-gray-200 dark:border-gray-700 rounded-xl px-3 py-2 mr-2"
                    accessibilityLabel="Scan product barcode"
                    accessibilityRole="button"
                  >
                    <Text className="text-gray-700 dark:text-gray-200 font-semibold text-sm">
                      Scan
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={openManualFoodModal}
                    className="border border-gray-200 dark:border-gray-700 rounded-xl px-3 py-2 mr-2"
                    accessibilityLabel="Create new food manually"
                    accessibilityRole="button"
                  >
                    <Text className="text-gray-700 dark:text-gray-200 font-semibold text-sm">
                      New
                    </Text>
                  </TouchableOpacity>
                </>
              )}
              <TouchableOpacity
                onPress={() => setShowLibraryFoodModal(false)}
                className="w-9 h-9 rounded-full bg-gray-100 dark:bg-gray-700 items-center justify-center"
                accessibilityLabel="Close food library"
                accessibilityRole="button"
              >
                <Text className="text-gray-500 dark:text-gray-300 text-lg">{'✕'}</Text>
              </TouchableOpacity>
            </View>

            {!selectedLibraryFood && (
              <>
                <ClearableSearchInput
                  containerClassName="relative mb-1"
                  inputClassName="bg-gray-100 dark:bg-gray-700 rounded-xl pl-4 pr-11 py-2 text-gray-900 dark:text-gray-50"
                  placeholder="Search foods"
                  placeholderTextColor="#9ca3af"
                  value={libraryFoodQuery}
                  onChangeText={handleLibraryFoodQueryChange}
                  autoCapitalize="none"
                  returnKeyType="done"
                  accessibilityLabel="Search food databases"
                  clearAccessibilityLabel="Clear food search"
                  clearIconColor={isDark ? '#d1d5db' : '#6b7280'}
                />
                <TouchableOpacity
                  onPress={toggleLibraryFilters}
                  className="self-start rounded-full px-3 py-1 mb-1 border bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700"
                  accessibilityRole="button"
                  accessibilityLabel={`${showLibraryFilters ? 'Hide' : 'Show'} food search options`}
                  testID="food-library-filter-toggle"
                >
                  <Text className="text-gray-700 dark:text-gray-200 text-xs font-semibold">
                    {libraryFilterToggleLabel}
                  </Text>
                </TouchableOpacity>
                {showLibraryFilters && (
                  <View className="mb-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-2 py-2">
                    <Text className="text-xs text-gray-500 dark:text-gray-400 mb-2">
                      Searches installed food databases on this device.
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      className="mb-2"
                      style={libraryFoodFilterStripStyle()}
                      contentContainerStyle={libraryFoodFilterStripContentStyle()}
                      testID="food-library-filter-strip"
                    >
                      {FOOD_LIBRARY_CATEGORIES.map((category) => {
                        const selected = libraryFoodCategoryFilter === category;
                        return (
                          <TouchableOpacity
                            key={category}
                            onPress={() => handleLibraryCategoryFilterChange(category)}
                            className={`rounded-full px-3 py-1 border ml-2${
                              selected
                                ? ' bg-emerald-500 border-emerald-500'
                                : ' bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700'
                            }`}
                            accessibilityRole="button"
                            accessibilityLabel={`${selected ? 'Clear' : 'Filter by'} ${category}`}
                          >
                            <Text
                              className={`text-xs font-semibold${
                                selected ? ' text-white' : ' text-gray-700 dark:text-gray-200'
                              }`}
                            >
                              {category}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                      <TouchableOpacity
                        onPress={() => setShowLibrarySortMenu((visible) => !visible)}
                        className="border border-gray-200 dark:border-gray-700 rounded-full px-3 py-1 ml-2 bg-white dark:bg-gray-800"
                        accessibilityRole="button"
                        accessibilityLabel={`Sort food library by ${FOOD_LIBRARY_SORT_LABELS[libraryFoodSort]}`}
                      >
                        <Text className="text-gray-700 dark:text-gray-200 text-xs font-semibold">
                          Sort: {FOOD_LIBRARY_SORT_LABELS[libraryFoodSort]}
                        </Text>
                      </TouchableOpacity>
                    </ScrollView>
                  </View>
                )}
                {showLibrarySortMenu && (
                  <View className="mb-2 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
                    {(['best', 'recent', 'name', 'calories'] as const).map((sort) => (
                      <TouchableOpacity
                        key={sort}
                        onPress={() => handleLibrarySortChange(sort)}
                        className={`px-3 py-2.5${libraryFoodSort === sort ? ' bg-emerald-50 dark:bg-gray-700' : ' bg-white dark:bg-gray-800'}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Sort by ${FOOD_LIBRARY_SORT_LABELS[sort]}`}
                      >
                        <Text
                          className={`text-sm font-semibold${libraryFoodSort === sort ? ' text-emerald-600' : ' text-gray-700 dark:text-gray-200'}`}
                        >
                          {FOOD_LIBRARY_SORT_LABELS[sort]}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
                {libraryActiveFilterChips.length > 0 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    className="mb-2"
                    style={libraryFoodActiveFilterStripStyle()}
                    contentContainerStyle={libraryFoodActiveFilterStripContentStyle()}
                    testID="food-library-active-filter-strip"
                  >
                    {libraryActiveFilterChips.map((chip) => (
                      <TouchableOpacity
                        key={chip.id}
                        onPress={chip.onClear}
                        className="flex-row items-center bg-emerald-50 dark:bg-gray-700 rounded-full px-3 py-1.5 mr-2 mb-2"
                        accessibilityRole="button"
                        accessibilityLabel={`Clear ${chip.label} filter`}
                      >
                        <Text className="text-emerald-700 dark:text-emerald-300 text-xs font-semibold mr-1">
                          {chip.label}
                        </Text>
                        <Text className="text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                          {'✕'}
                        </Text>
                      </TouchableOpacity>
                    ))}
                    <TouchableOpacity
                      onPress={clearLibraryFoodFilters}
                      className="rounded-full px-3 py-1.5 mb-2"
                      accessibilityRole="button"
                      accessibilityLabel="Clear all food library filters"
                    >
                      <Text className="text-gray-500 dark:text-gray-300 text-xs font-semibold">
                        Clear all
                      </Text>
                    </TouchableOpacity>
                  </ScrollView>
                )}
              </>
            )}
            {selectedLibraryFood ? (
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                style={modalKeyboardSheetStyle}
                testID="library-food-detail-scroll"
              >
                <View className="flex-row items-center mb-5">
                  <TouchableOpacity
                    onPress={() => setSelectedLibraryFood(null)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    className="mr-3"
                  >
                    <Text className="text-emerald-500 text-base">‹ Back</Text>
                  </TouchableOpacity>
                  <FoodNameText
                    name={selectedLibraryFood.name}
                    className="text-xl font-bold text-gray-900 dark:text-gray-50 flex-1"
                  />
                  <FoodQualityIndicator
                    quality={selectedLibraryFood.quality}
                    className="ml-1.5"
                    testID="food-data-quality-indicator"
                  />
                </View>

                <TouchableOpacity
                  onPress={() => toggleFavoriteFood(selectedLibraryFood.id)}
                  className="self-start flex-row items-center bg-gray-100 dark:bg-gray-700 rounded-full px-3 py-2 mb-5"
                  accessibilityRole="button"
                  accessibilityLabel={`${favoriteFoodIdSet.has(selectedLibraryFood.id) ? 'Unfavorite' : 'Favorite'} ${selectedLibraryFood.name}`}
                >
                  <Text
                    className={`text-base font-bold mr-1.5${favoriteFoodIdSet.has(selectedLibraryFood.id) ? ' text-amber-500' : ' text-gray-400'}`}
                  >
                    {favoriteFoodIdSet.has(selectedLibraryFood.id) ? '★' : '☆'}
                  </Text>
                  <Text className="text-sm text-gray-700 dark:text-gray-200 font-semibold">
                    Favorite
                  </Text>
                </TouchableOpacity>

                <Text className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-2">
                  Serving
                </Text>
                <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
                  Quantity ({servingUnitDisplayLabel(selectedLibraryFood, libraryFoodUnit)})
                </Text>
                <TextInput
                  className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50 mb-3"
                  value={libraryFoodQuantity}
                  onChangeText={setLibraryFoodQuantity}
                  keyboardType="numeric"
                  returnKeyType="done"
                  onSubmitEditing={handleAddLibraryFood}
                  accessibilityLabel="Library food quantity"
                />

                <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3">
                  {availableServingUnitOptions(selectedLibraryFood).map(
                    ({ key, unit, label, qualityLabel, gramsPerUnit }, idx) => (
                      <TouchableOpacity
                        key={key}
                        onPress={() =>
                          handleLibraryServingOptionChange({ key, unit, gramsPerUnit })
                        }
                        className={`rounded-xl px-3 py-2 border${idx > 0 ? ' ml-2' : ''}${
                          libraryServingOptionKey === key
                            ? ' bg-emerald-500 border-emerald-500'
                            : ' bg-gray-100 dark:bg-gray-700 border-gray-100 dark:border-gray-700'
                        }`}
                        accessibilityRole="button"
                        accessibilityState={{ selected: libraryServingOptionKey === key }}
                        accessibilityLabel={`Library food unit ${label}, ${qualityLabel}${
                          libraryServingOptionKey === key ? ', selected' : ''
                        }`}
                      >
                        <Text
                          className={`text-sm font-semibold${
                            libraryServingOptionKey === key
                              ? ' text-white'
                              : ' text-gray-700 dark:text-gray-200'
                          }`}
                          numberOfLines={1}
                        >
                          {label}
                        </Text>
                        <ServingQualityIndicator
                          label={qualityLabel}
                          selected={libraryServingOptionKey === key}
                        />
                      </TouchableOpacity>
                    )
                  )}
                </ScrollView>

                {libraryFoodPreviewCalories !== null && (
                  <View
                    className="rounded-xl bg-emerald-50 dark:bg-emerald-950 px-4 py-3 mb-5"
                    accessibilityLabel={`Serving nutrition, ${formatEnergy(libraryFoodPreviewCalories, units)}, ${libraryFoodPreviewMacroLine}`}
                    testID="library-food-serving-nutrition"
                  >
                    <Text className="text-emerald-700 dark:text-emerald-300 text-xs font-semibold uppercase tracking-widest text-center mb-1">
                      Your entry
                    </Text>
                    <Text className="text-emerald-700 dark:text-emerald-300 text-base font-bold text-center">
                      {formatEnergy(libraryFoodPreviewCalories, units)}
                    </Text>
                    <Text className="text-emerald-700 dark:text-emerald-300 text-sm text-center mt-1">
                      {libraryFoodPreviewMacroLine}
                    </Text>
                    <Text className="text-gray-500 dark:text-gray-400 text-xs text-center mt-1">
                      Protein · Carbs · Fat
                    </Text>
                  </View>
                )}

                <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-2">
                  Meal type
                </Text>
                <View className="flex-row mb-6">
                  {MEAL_TYPES.map((mt, idx) => (
                    <TouchableOpacity
                      key={mt}
                      onPress={() => setLibraryFoodMealType(mt)}
                      accessibilityRole="button"
                      accessibilityLabel={MEAL_LABELS[mt]}
                      accessibilityState={{ checked: libraryFoodMealType === mt }}
                      className={`flex-1 py-2.5 rounded-xl items-center${idx > 0 ? ' ml-2' : ''}${libraryFoodMealType === mt ? ' bg-emerald-500' : ' bg-gray-100 dark:bg-gray-700'}`}
                    >
                      <Text
                        className={`text-xs font-semibold${libraryFoodMealType === mt ? ' text-white' : ' text-gray-600 dark:text-gray-300'}`}
                        numberOfLines={1}
                      >
                        {MEAL_LABELS[mt]}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <TouchableOpacity
                  onPress={handleAddLibraryFood}
                  className="bg-emerald-500 rounded-xl py-4 items-center mb-3"
                  accessibilityLabel="Add selected food to diary"
                  accessibilityRole="button"
                >
                  <Text className="text-white font-bold text-base">Add to diary</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setShowLibraryFoodModal(false)}
                  className="py-3 items-center"
                >
                  <Text className="text-gray-500 dark:text-gray-400">Cancel</Text>
                </TouchableOpacity>
              </ScrollView>
            ) : (
              <View className="flex-1 min-h-0">
                <ScrollView
                  className="flex-1"
                  showsVerticalScrollIndicator={false}
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                >
                  {filteredLibrarySearchSections.map((section) => {
                    const sectionLimit =
                      librarySectionResultLimits[section.sourceId] ?? FOOD_SEARCH_SECTION_PAGE_SIZE;
                    const visibleFoods = libraryFoodQuery.trim()
                      ? section.foods.slice(0, sectionLimit)
                      : section.foods;

                    return (
                      <View className="mb-4" key={section.sourceId}>
                        <View className="flex-row items-center justify-between mb-2 px-1">
                          <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">
                            {section.title}
                          </Text>
                          {section.status === 'ready' && (
                            <Text className="text-xs text-gray-400">
                              {section.foods.length} items
                            </Text>
                          )}
                        </View>

                        {section.message ? (
                          <View className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 px-4 py-4">
                            <Text className="text-amber-500 text-sm text-center">
                              {section.message}
                            </Text>
                          </View>
                        ) : section.foods.length === 0 && !showLibrarySearchEmptyState ? (
                          <View className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 px-4 py-4">
                            <Text className="text-gray-400 text-sm text-center">
                              {libraryFoodQuery.trim()
                                ? `No ${section.title} results for "${libraryFoodQuery}"`
                                : section.sourceId === 'my-foods'
                                  ? 'No recent or frequent foods yet.'
                                  : `No ${section.title} results.`}
                            </Text>
                          </View>
                        ) : section.foods.length > 0 ? (
                          <>
                            <View className="bg-white dark:bg-gray-800 rounded-2xl overflow-hidden border border-gray-100 dark:border-gray-700">
                              {visibleFoods.map((food, idx) =>
                                renderLibraryFoodSearchRow(food, idx, {
                                  canDismissRecent:
                                    section.sourceId === 'recent-foods' ||
                                    (section.sourceId === 'my-foods' &&
                                      recentFoodIdSet.has(food.id)),
                                })
                              )}
                            </View>
                            {libraryFoodQuery.trim() &&
                              section.foods.length > visibleFoods.length && (
                                <TouchableOpacity
                                  onPress={() =>
                                    setLibrarySectionResultLimits((limits) => ({
                                      ...limits,
                                      [section.sourceId]:
                                        sectionLimit + FOOD_SEARCH_SECTION_PAGE_SIZE,
                                    }))
                                  }
                                  className="border border-gray-200 dark:border-gray-700 rounded-xl py-3 items-center mt-3"
                                  accessibilityRole="button"
                                  accessibilityLabel={`Show more ${section.title}`}
                                >
                                  <Text className="text-gray-700 dark:text-gray-200 font-semibold">
                                    Show more
                                  </Text>
                                </TouchableOpacity>
                              )}
                          </>
                        ) : null}
                      </View>
                    );
                  })}

                  {showLibrarySearchEmptyState && (
                    <View className="bg-white dark:bg-gray-800 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 px-4 py-8 items-center mb-4">
                      <Text className="text-gray-700 dark:text-gray-200 font-semibold text-base text-center">
                        {FOOD_SEARCH_EMPTY_TITLE}
                      </Text>
                      <Text className="text-gray-400 dark:text-gray-300 text-sm text-center mt-2">
                        {FOOD_SEARCH_EMPTY_MESSAGE}
                      </Text>
                    </View>
                  )}
                </ScrollView>
              </View>
            )}
          </View>
        </ModalKeyboardView>
      </Modal>

      {/* Barcode scanner modal */}
      <Modal
        visible={showBarcodeScanner}
        animationType="slide"
        allowSwipeDismissal
        onDismiss={handleBarcodeScannerDismissed}
        onShow={handleBarcodeScannerShown}
        onRequestClose={barcodeScannerPopup ? dismissBarcodeScannerPopup : closeBarcodeScanner}
      >
        <SafeAreaView
          className="flex-1 bg-gray-50 dark:bg-gray-950"
          testID="barcode-scanner-screen"
        >
          <View className="flex-row items-center px-4 py-3 border-b border-gray-200 dark:border-gray-800">
            <View className="flex-1 mr-3">
              <Text className="text-gray-900 dark:text-white text-lg font-bold">Scan barcode</Text>
              <Text className="text-gray-600 dark:text-gray-400 text-xs">
                Find packaged foods by product code
              </Text>
            </View>
            <TouchableOpacity
              onPress={closeBarcodeScanner}
              className="w-9 h-9 rounded-full bg-gray-200 dark:bg-gray-800 items-center justify-center"
              accessibilityLabel="Close barcode scanner"
              accessibilityRole="button"
            >
              <Text className="text-gray-700 dark:text-gray-200 text-lg">{'✕'}</Text>
            </TouchableOpacity>
          </View>

          <View className="flex-1 px-4 py-5">
            {Platform.OS !== 'web' && cameraPermission?.granted && !barcodeScannerError ? (
              <View className="rounded-2xl overflow-hidden bg-gray-200 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 mb-4">
                <CameraView
                  ref={barcodeCameraRef}
                  style={{ height: 340 }}
                  facing="back"
                  active={showBarcodeScanner && !barcodePhotoPickerActive}
                  animateShutter={false}
                  barcodeScannerSettings={{ barcodeTypes: [...BARCODE_SCANNER_TYPES] }}
                  onBarcodeScanned={
                    Platform.OS === 'ios' && barcodeScannerPopup ? undefined : handleBarcodeScanned
                  }
                  onCameraReady={() => setBarcodeCameraReady(true)}
                  onMountError={() => {
                    setBarcodeCameraReady(false);
                    setBarcodeScannerError(CAMERA_UNAVAILABLE_MESSAGE);
                    setBarcodeScannerPopup(
                      barcodeScanFailure(
                        'The camera could not start. Try again or enter the barcode number manually.'
                      )
                    );
                  }}
                />
                <View
                  pointerEvents="none"
                  className="absolute inset-x-5 top-5 bottom-5 items-center justify-between"
                >
                  <View className="rounded-full bg-gray-50/90 dark:bg-gray-900/90 px-4 py-2">
                    <Text className="text-gray-900 dark:text-white text-sm font-semibold text-center">
                      Point at a barcode — scanning is automatic
                    </Text>
                  </View>
                  <View className="h-32 w-full rounded-2xl border-2 border-emerald-600 dark:border-emerald-400" />
                  <Text className="text-gray-800 dark:text-gray-200 text-xs text-center bg-gray-50/90 dark:bg-gray-900/90 rounded-full px-3 py-1.5">
                    Keep the code inside the guide
                  </Text>
                </View>
              </View>
            ) : (
              <View className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 px-4 py-8 items-center mb-4">
                <Text className="text-gray-700 dark:text-gray-300 text-sm text-center">
                  {barcodeScannerError ?? CAMERA_PERMISSION_REQUIRED_MESSAGE}
                </Text>
              </View>
            )}

            {Platform.OS !== 'web' && (
              <View className="flex-row mb-4">
                <TouchableOpacity
                  onPress={handleTakeBarcodePhoto}
                  disabled={barcodePhotoDisabled}
                  className={`flex-1 rounded-xl py-3.5 mr-2 flex-row items-center justify-center ${
                    barcodePhotoDisabled
                      ? 'bg-gray-200 dark:bg-gray-800'
                      : 'bg-emerald-600 dark:bg-emerald-500'
                  }`}
                  accessibilityRole="button"
                  accessibilityLabel="Take photo and scan barcode"
                >
                  {barcodeImageLoading && !barcodePhotoPickerActive ? (
                    <ActivityIndicator size="small" color={barcodePhotoIconColor} />
                  ) : (
                    <Ionicons name="camera-outline" size={20} color={barcodePhotoIconColor} />
                  )}
                  <Text
                    className={`font-bold ml-2 ${barcodePhotoDisabled ? 'text-gray-700 dark:text-white' : 'text-white'}`}
                  >
                    {barcodeImageLoading && !barcodePhotoPickerActive ? 'Scanning…' : 'Take Photo'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handlePickBarcodeImage}
                  disabled={barcodeImageLoading || barcodeLookupLoading}
                  className="flex-1 border border-gray-300 dark:border-gray-700 rounded-xl py-3.5 ml-2 flex-row items-center justify-center"
                  accessibilityRole="button"
                  accessibilityLabel="Choose barcode image"
                >
                  {barcodePhotoPickerActive ? (
                    <ActivityIndicator size="small" color={isDark ? '#d1d5db' : '#374151'} />
                  ) : (
                    <Ionicons
                      name="images-outline"
                      size={19}
                      color={isDark ? '#d1d5db' : '#374151'}
                    />
                  )}
                  <Text className="text-gray-700 dark:text-gray-200 font-semibold ml-2">
                    {barcodePhotoPickerActive ? 'Scanning…' : 'Photos'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {barcodeLookupLoading && (
              <View className="py-3 items-center">
                <ActivityIndicator size="small" color={isDark ? '#34d399' : '#059669'} />
                <Text className="text-gray-600 dark:text-gray-400 text-sm mt-2">
                  Searching product barcode…
                </Text>
              </View>
            )}

            <Text className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Barcode number
            </Text>
            <TextInput
              className="bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-800 rounded-xl px-4 py-3 text-gray-900 dark:text-white mb-3"
              placeholder="e.g. 737628064502"
              placeholderTextColor={isDark ? '#9ca3af' : '#6b7280'}
              value={manualBarcodeInput}
              onChangeText={(value) => {
                setManualBarcodeInput(value);
                setBarcodeScannerPopup(null);
                setBarcodeScanned(false);
              }}
              keyboardType="numeric"
              returnKeyType="search"
              onSubmitEditing={() => lookupBarcode(manualBarcodeInput)}
              accessibilityLabel="Manual barcode number"
            />

            <TouchableOpacity
              onPress={() => lookupBarcode(manualBarcodeInput)}
              disabled={barcodeLookupLoading}
              className={`rounded-xl py-4 items-center ${
                barcodeLookupLoading
                  ? 'bg-gray-200 dark:bg-gray-800'
                  : 'bg-emerald-600 dark:bg-emerald-500'
              }`}
              accessibilityRole="button"
              accessibilityLabel="Search scanned barcode"
            >
              <Text
                className={`font-bold text-base ${barcodeLookupLoading ? 'text-gray-700 dark:text-gray-200' : 'text-white'}`}
              >
                Search barcode
              </Text>
            </TouchableOpacity>
          </View>

          {barcodeScannerPopup && (
            <Pressable
              className="absolute inset-0 justify-center bg-gray-900/50 dark:bg-black/70 px-5"
              onPress={dismissBarcodeScannerPopup}
              accessibilityRole="button"
              accessibilityLabel="Dismiss barcode error"
              testID="barcode-error-backdrop"
            >
              <Pressable
                className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-5 py-5"
                onPress={(event) => event.stopPropagation()}
                accessibilityViewIsModal
                accessibilityLiveRegion="assertive"
                testID="barcode-error-popup"
              >
                <View className="mb-3 flex-row items-start">
                  <View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-950">
                    <Ionicons
                      name="warning-outline"
                      size={23}
                      color={isDark ? '#fbbf24' : '#b45309'}
                    />
                  </View>
                  <View className="flex-1">
                    <Text
                      className="text-xl font-bold text-gray-900 dark:text-white"
                      accessibilityRole="header"
                    >
                      {barcodeScannerPopup.title}
                    </Text>
                    <Text className="mt-2 text-sm leading-5 text-gray-700 dark:text-gray-300">
                      {barcodeScannerPopup.message}
                    </Text>
                  </View>
                </View>

                {barcodeScannerPopup.kind === 'no_database' ? (
                  <View className="mt-2 gap-3">
                    <TouchableOpacity
                      onPress={installBrandedDatabase}
                      className="items-center rounded-xl bg-emerald-600 dark:bg-emerald-500 py-3.5"
                      accessibilityRole="button"
                      accessibilityLabel="Install branded database"
                    >
                      <Text className="font-bold text-white">Install database</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={dismissBarcodeScannerPopup}
                      className="items-center rounded-xl border border-gray-300 dark:border-gray-700 py-3.5"
                      accessibilityRole="button"
                      accessibilityLabel="Cancel database installation"
                    >
                      <Text className="font-semibold text-gray-700 dark:text-gray-200">
                        Not now
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : barcodeScannerPopup.kind === 'not_found' ? (
                  <View className="mt-2 gap-3">
                    <TouchableOpacity
                      onPress={searchManuallyAfterBarcodeFailure}
                      className="items-center rounded-xl bg-emerald-600 dark:bg-emerald-500 py-3.5"
                      accessibilityRole="button"
                      accessibilityLabel="Search foods manually"
                    >
                      <Text className="font-bold text-white">Search manually</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={dismissBarcodeScannerPopup}
                      className="items-center rounded-xl border border-gray-300 dark:border-gray-700 py-3.5"
                      accessibilityRole="button"
                      accessibilityLabel="Try barcode scan again"
                    >
                      <Text className="font-semibold text-gray-700 dark:text-gray-200">
                        Try again
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    onPress={dismissBarcodeScannerPopup}
                    className="mt-2 items-center rounded-xl bg-emerald-600 dark:bg-emerald-500 py-3.5"
                    accessibilityRole="button"
                    accessibilityLabel="Try barcode scan again"
                  >
                    <Text className="font-bold text-white">Try again</Text>
                  </TouchableOpacity>
                )}
              </Pressable>
            </Pressable>
          )}
        </SafeAreaView>
      </Modal>

      {/* Edit entry modal */}
      <Modal
        visible={!!editingEntry}
        animationType="slide"
        transparent
        onRequestClose={closeEditModal}
      >
        <ModalKeyboardView>
          <TouchableOpacity
            style={modalKeyboardBackdropStyle}
            activeOpacity={1}
            onPress={closeEditModal}
          />
          <View className="bg-white dark:bg-gray-800 rounded-t-3xl px-5 pt-4 pb-10">
            <View className="w-10 h-1 bg-gray-300 rounded-full self-center mb-5" />
            <FoodNameText
              name={editFood?.name ?? 'Edit entry'}
              className="text-xl font-bold text-gray-900 dark:text-gray-50 mb-1"
            />
            {isEditingQuickAdd && (
              <>
                <Text className="text-gray-400 text-sm mb-5">Quick Add · calories only</Text>
                <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
                  Energy ({energyUnitLabel(units)})
                </Text>
                <TextInput
                  className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50 text-2xl font-semibold mb-4"
                  value={editQuickAddCalories}
                  onChangeText={setEditQuickAddCalories}
                  keyboardType="number-pad"
                  autoFocus
                  returnKeyType="done"
                  onSubmitEditing={handleSaveEdit}
                  accessibilityLabel="Edit quick add calories"
                />
              </>
            )}
            {!isEditingQuickAdd && (
              <>
                {editFood && (
                  <Text className="text-gray-400 text-sm mb-5">
                    {formatEnergy(editFood.caloriesPer100g, units)} per 100g
                  </Text>
                )}

                <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
                  Food
                </Text>
                <TextInput
                  className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50 mb-2"
                  placeholder={editFood?.name ?? 'Search foods'}
                  placeholderTextColor="#9ca3af"
                  value={editFoodQuery}
                  onChangeText={setEditFoodQuery}
                  autoCapitalize="none"
                  returnKeyType="search"
                  accessibilityLabel="Edit food search"
                />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-4">
                  {filteredEditFoods.map((food, idx) => {
                    const selected = food.id === editFoodId;
                    const displayBrand = brandedFoodDisplayBrand(food);
                    return (
                      <TouchableOpacity
                        key={food.id}
                        onPress={() => {
                          setEditFoodId(food.id);
                          setSelectedEditFood(food);
                          setEditFoodQuery('');
                          setDebouncedEditFoodQuery('');
                          const originalServing = originalEditServing.current;
                          if (originalServing?.foodId === food.id) {
                            setEditUnit(originalServing.unit);
                            setEditServingOptionKey(originalServing.optionKey);
                            setEditServingGramsPerUnit(originalServing.gramsPerUnit);
                            setEditQuantity(originalServing.quantity);
                            return;
                          }
                          const servingOptions = availableServingUnitOptions(food);
                          const servingOption =
                            servingOptions.find(
                              (option) =>
                                option.unit === defaultServingUnit(food) &&
                                (option.gramsPerUnit == null ||
                                  food.servingSizeG == null ||
                                  Math.abs(
                                    option.gramsPerUnit -
                                      food.servingSizeG / (food.servingQuantity ?? 1)
                                  ) < 0.001)
                            ) ?? servingOptions[0];
                          setEditUnit(servingOption.unit);
                          setEditServingOptionKey(servingOption.key);
                          setEditServingGramsPerUnit(servingOption.gramsPerUnit ?? null);
                          setEditQuantity(defaultServingInputString(food));
                        }}
                        accessibilityLabel={`Use ${food.name}`}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        className={`rounded-xl px-3 py-2 border${idx > 0 ? ' ml-2' : ''}${
                          selected
                            ? ' bg-emerald-500 border-emerald-500'
                            : ' bg-gray-100 dark:bg-gray-700 border-gray-100 dark:border-gray-700'
                        }`}
                      >
                        <FoodNameText
                          name={food.name}
                          className={`text-sm font-semibold${selected ? ' text-white' : ' text-gray-700 dark:text-gray-200'}`}
                        />
                        {displayBrand && (
                          <Text
                            className={`text-xs${selected ? ' text-emerald-50' : ' text-gray-500 dark:text-gray-400'}`}
                            numberOfLines={1}
                          >
                            {displayBrand}
                          </Text>
                        )}
                        <View className="flex-row items-center">
                          <Text
                            className={`text-xs${selected ? ' text-emerald-50' : ' text-gray-400'}`}
                          >
                            {formatEnergyPer100g(food.caloriesPer100g, units)}
                          </Text>
                          <FoodQualityIndicator quality={food.quality} className="ml-1" />
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </>
            )}

            <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-2">
              Meal type
            </Text>
            <View className="flex-row mb-4">
              {MEAL_TYPES.map((mt, idx) => (
                <TouchableOpacity
                  key={mt}
                  onPress={() => setEditMealType(mt)}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit meal type ${MEAL_LABELS[mt]}`}
                  className={`flex-1 py-2.5 rounded-xl items-center${idx > 0 ? ' ml-2' : ''}${editMealType === mt ? ' bg-emerald-500' : ' bg-gray-100 dark:bg-gray-700'}`}
                >
                  <Text
                    className={`text-xs font-semibold${editMealType === mt ? ' text-white' : ' text-gray-600 dark:text-gray-300'}`}
                    numberOfLines={1}
                  >
                    {MEAL_LABELS[mt]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {!isEditingQuickAdd && (
              <>
                <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
                  Quantity ({servingUnitDisplayLabel(editFood, editUnit)})
                </Text>
                <TextInput
                  className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50 mb-3"
                  value={editQuantity}
                  onChangeText={setEditQuantity}
                  keyboardType="numeric"
                  autoFocus
                  returnKeyType="done"
                  onSubmitEditing={handleSaveEdit}
                  accessibilityLabel="Edit food quantity"
                />

                <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3">
                  {editFood &&
                    availableServingUnitOptions(editFood).map(
                      ({ key, unit, label, qualityLabel, gramsPerUnit }, idx) => (
                        <TouchableOpacity
                          key={key}
                          onPress={() => {
                            setEditUnit(unit);
                            setEditServingOptionKey(key);
                            setEditServingGramsPerUnit(gramsPerUnit ?? null);
                          }}
                          className={`rounded-xl px-3 py-2 border${idx > 0 ? ' ml-2' : ''}${
                            editServingOptionKey === key
                              ? ' bg-emerald-500 border-emerald-500'
                              : ' bg-gray-100 dark:bg-gray-700 border-gray-100 dark:border-gray-700'
                          }`}
                          accessibilityRole="button"
                          accessibilityState={{ selected: editServingOptionKey === key }}
                          accessibilityLabel={`Edit quantity unit ${label}, ${qualityLabel}${
                            editServingOptionKey === key ? ', selected' : ''
                          }`}
                        >
                          <Text
                            className={`text-sm font-semibold${
                              editServingOptionKey === key
                                ? ' text-white'
                                : ' text-gray-700 dark:text-gray-200'
                            }`}
                            numberOfLines={1}
                          >
                            {label}
                          </Text>
                          <ServingQualityIndicator
                            label={qualityLabel}
                            selected={editServingOptionKey === key}
                          />
                        </TouchableOpacity>
                      )
                    )}
                </ScrollView>

                {editPreviewCalories !== null && (
                  <Text className="text-gray-400 text-sm text-center mb-5">
                    {editQuantity} × {servingUnitDisplayLabel(editFood, editUnit)} ={' '}
                    {formatEnergy(editPreviewCalories, units)}
                  </Text>
                )}
              </>
            )}

            <TouchableOpacity
              onPress={handleSaveEdit}
              className="bg-emerald-500 rounded-xl py-4 items-center mb-3"
              accessibilityLabel="Save diary entry changes"
              accessibilityRole="button"
            >
              <Text className="text-white font-bold text-base">Save</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={closeEditModal} className="py-3 items-center">
              <Text className="text-gray-500 dark:text-gray-400">Cancel</Text>
            </TouchableOpacity>
          </View>
        </ModalKeyboardView>
      </Modal>

      {/* Eat Again modal — pick a past meal or confirm quantities */}
      <Modal
        visible={showEatAgainModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowEatAgainModal(false)}
      >
        <ModalKeyboardView>
          <TouchableOpacity
            style={modalKeyboardBackdropStyle}
            activeOpacity={1}
            onPress={() => setShowEatAgainModal(false)}
          />
          <View
            className="bg-white dark:bg-gray-800 rounded-t-3xl px-5 pt-4 pb-10"
            style={{ maxHeight: '85%' }}
          >
            <View className="w-10 h-1 bg-gray-300 rounded-full self-center mb-4" />

            {eatAgainStep === 'pick' ? (
              <>
                <Text className="text-xl font-bold text-gray-900 dark:text-gray-50 mb-4">
                  Eat again
                </Text>

                {/* Meal type filter chips */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingBottom: 4 }}
                  className="mb-4"
                >
                  {EAT_AGAIN_FILTER_TYPES.map((type, idx) => (
                    <TouchableOpacity
                      key={type}
                      onPress={() => setEatAgainFilterType(type)}
                      className={`px-4 py-1.5 rounded-full${idx > 0 ? ' ml-2' : ''}${eatAgainFilterType === type ? ' bg-emerald-500' : ' bg-gray-100 dark:bg-gray-700'}`}
                    >
                      <Text
                        className={`text-sm font-medium${eatAgainFilterType === type ? ' text-white' : ' text-gray-600 dark:text-gray-300'}`}
                      >
                        {type === 'all' ? 'All' : MEAL_LABELS[type]}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <ScrollView showsVerticalScrollIndicator={false}>
                  {filteredGroups.length === 0 ? (
                    <Text className="text-gray-400 text-sm text-center py-8">
                      No recent meals found
                    </Text>
                  ) : (
                    filteredGroups.map((group) => (
                      <TouchableOpacity
                        key={`${group.date}|${group.mealType}`}
                        testID="eat-again-meal"
                        onPress={() => selectGroupToRepeat(group)}
                        accessible={false}
                        className="bg-gray-50 dark:bg-gray-900 rounded-2xl px-4 py-3 mb-3 border border-gray-100 dark:border-gray-700"
                        activeOpacity={0.6}
                      >
                        <TouchableOpacity
                          onPress={() => selectGroupToRepeat(group)}
                          accessibilityRole="button"
                          accessibilityLabel="Repeat this meal"
                          className="flex-row items-center mb-1.5"
                        >
                          <Text className="text-xs text-gray-400 font-medium mr-2">
                            {formatDateLabel(group.date, today)}
                          </Text>
                          <View className="bg-emerald-50 px-2 py-0.5 rounded-full">
                            <Text className="text-xs text-emerald-600 font-medium">
                              {MEAL_LABELS[group.mealType]}
                            </Text>
                          </View>
                          <Text className="text-xs text-gray-400 ml-auto">
                            {formatEnergy(group.totalCalories, units)}
                          </Text>
                        </TouchableOpacity>
                        <EatAgainFoodList
                          entries={group.entries}
                          describeServing={formatServingAmount}
                        />
                      </TouchableOpacity>
                    ))
                  )}
                </ScrollView>
              </>
            ) : (
              <>
                <View className="flex-row items-center mb-4">
                  <TouchableOpacity
                    onPress={() => setEatAgainStep('pick')}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    className="mr-3"
                  >
                    <Text className="text-emerald-500 text-base">‹ Back</Text>
                  </TouchableOpacity>
                  <Text className="text-xl font-bold text-gray-900 dark:text-gray-50">Confirm</Text>
                </View>

                <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-2">
                  Add to meal
                </Text>
                <View className="flex-row mb-4">
                  {MEAL_TYPES.map((mt, idx) => (
                    <TouchableOpacity
                      key={mt}
                      onPress={() => setEatAgainTargetMealType(mt)}
                      accessibilityRole="button"
                      accessibilityLabel={MEAL_LABELS[mt]}
                      accessibilityState={{ selected: eatAgainTargetMealType === mt }}
                      className={`flex-1 py-2.5 rounded-xl items-center${idx > 0 ? ' ml-2' : ''}${eatAgainTargetMealType === mt ? ' bg-emerald-500' : ' bg-gray-100 dark:bg-gray-700'}`}
                    >
                      <Text
                        className={`text-xs font-semibold${eatAgainTargetMealType === mt ? ' text-white' : ' text-gray-600 dark:text-gray-300'}`}
                        numberOfLines={1}
                      >
                        {MEAL_LABELS[mt]}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <ScrollView showsVerticalScrollIndicator={false}>
                  <AdjustableMealItemList
                    items={eatAgainItems}
                    onChange={setEatAgainItems}
                    units={units}
                    quantityLabel={(item) => `Repeat quantity for ${item.food.name}`}
                    unitLabelPrefix="Repeat quantity unit"
                    excludedContext="repeated meal"
                    onQuantityDraftChange={(index, quantityStr) => {
                      if (quantityStr == null) {
                        delete eatAgainQuantityDrafts.current[index];
                      } else {
                        eatAgainQuantityDrafts.current[index] = quantityStr;
                      }
                    }}
                  />
                </ScrollView>

                <View className="border-t border-gray-100 dark:border-gray-700 pt-3 mt-2 mb-4">
                  <Text className="text-center text-gray-500 dark:text-gray-400 text-sm">
                    Total:{' '}
                    {formatEnergy(
                      eatAgainItems.reduce((sum, item) => {
                        const quantityG = adjustableMealItemToGrams(item);
                        return (
                          sum +
                          (quantityG == null ? 0 : (item.food.caloriesPer100g * quantityG) / 100)
                        );
                      }, 0),
                      units
                    )}
                  </Text>
                </View>

                <TouchableOpacity
                  onPress={handleConfirmEatAgain}
                  className="bg-emerald-500 rounded-xl py-4 items-center mb-3"
                  accessibilityLabel="Add repeated meal to diary"
                  accessibilityRole="button"
                >
                  <Text className="text-white font-bold text-base">Add to diary</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setShowEatAgainModal(false)}
                  className="py-3 items-center"
                  accessibilityLabel="Cancel repeating meal"
                  accessibilityRole="button"
                >
                  <Text className="text-gray-500 dark:text-gray-400">Cancel</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </ModalKeyboardView>
      </Modal>
      {/* Saved Meals modal — browse, log, create, edit */}
      <Modal
        visible={showMealCombosModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowMealCombosModal(false)}
      >
        <ModalKeyboardView>
          <TouchableOpacity
            style={modalKeyboardBackdropStyle}
            activeOpacity={1}
            onPress={() => setShowMealCombosModal(false)}
          />
          <View
            className="bg-white dark:bg-gray-800 rounded-t-3xl px-5 pt-4 pb-10"
            style={[modalKeyboardSheetStyle, { maxHeight: '88%' }]}
          >
            <View className="w-10 h-1 bg-gray-300 rounded-full self-center mb-4" />

            {mealCombosStep === 'list' && (
              <>
                <View className="flex-row items-center justify-between mb-4">
                  <Text className="text-xl font-bold text-gray-900 dark:text-gray-50">
                    {templateTargetMealType
                      ? `${MEAL_LABELS[templateTargetMealType]} Templates`
                      : 'Saved Meals'}
                  </Text>
                  <TouchableOpacity
                    onPress={() => openEditCombo(null)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Text className="text-emerald-500 font-semibold">+ New</Text>
                  </TouchableOpacity>
                </View>

                {enrichedCombos.length === 0 ? (
                  <Text className="text-gray-400 text-sm text-center py-8">
                    No saved meals yet.{'\n'}Create one to reuse a group of foods.
                  </Text>
                ) : (
                  <ScrollView showsVerticalScrollIndicator={false} nestedScrollEnabled>
                    {enrichedCombos.map((combo) => (
                      <View
                        key={combo.id}
                        className="bg-gray-50 dark:bg-gray-900 rounded-2xl px-4 py-3 mb-3 border border-gray-100 dark:border-gray-700"
                      >
                        <View className="flex-row items-start justify-between mb-1">
                          <Text
                            className="text-base font-semibold text-gray-900 dark:text-gray-50 flex-1 mr-2"
                            numberOfLines={1}
                          >
                            {combo.name}
                          </Text>
                          <Text className="text-sm text-gray-400">
                            {formatEnergy(combo.totalCalories, units)}
                          </Text>
                        </View>
                        <FoodNameText
                          name={combo.items.map((i) => i.food.name).join(', ')}
                          className="text-sm text-gray-500 dark:text-gray-400 mb-3"
                        />
                        <View className="flex-row">
                          <TouchableOpacity
                            onPress={() =>
                              templateTargetMealType
                                ? openLogComboForMeal(combo, templateTargetMealType)
                                : openLogCombo(combo)
                            }
                            className="flex-1 bg-emerald-500 rounded-xl py-2 items-center mr-2"
                            accessibilityRole="button"
                            accessibilityLabel={
                              templateTargetMealType
                                ? `Log ${combo.name} to ${MEAL_LABELS[templateTargetMealType]}`
                                : `Log ${combo.name}`
                            }
                          >
                            <Text className="text-white font-semibold text-sm">
                              {templateTargetMealType
                                ? `Log to ${MEAL_LABELS[templateTargetMealType]}`
                                : 'Log'}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => openEditCombo(combo)}
                            className="px-4 bg-gray-100 dark:bg-gray-700 rounded-xl py-2 items-center mr-2"
                            accessibilityRole="button"
                            accessibilityLabel={`Edit ${combo.name}`}
                          >
                            <Text className="text-gray-700 dark:text-gray-200 font-semibold text-sm">
                              Edit
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => handleDeleteCombo(combo.id)}
                            className="px-3 bg-red-50 rounded-xl py-2 items-center"
                            accessibilityLabel={`Delete ${combo.name}`}
                          >
                            <Text className="text-red-400 text-sm">✕</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))}
                  </ScrollView>
                )}

                <TouchableOpacity
                  onPress={() => setShowMealCombosModal(false)}
                  className="py-3 items-center mt-2"
                >
                  <Text className="text-gray-500 dark:text-gray-400">Close</Text>
                </TouchableOpacity>
              </>
            )}

            {mealCombosStep === 'log' && logCombo && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
                contentContainerStyle={{ paddingBottom: 8 }}
              >
                <View className="flex-row items-center mb-4">
                  <TouchableOpacity
                    onPress={() => setMealCombosStep('list')}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    className="mr-3"
                  >
                    <Text className="text-emerald-500 text-base">‹ Back</Text>
                  </TouchableOpacity>
                  <Text
                    className="text-xl font-bold text-gray-900 dark:text-gray-50"
                    numberOfLines={1}
                  >
                    {logCombo.name}
                  </Text>
                </View>

                <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-2">
                  Add to meal
                </Text>
                <View className="flex-row mb-4">
                  {MEAL_TYPES.map((mt, idx) => (
                    <TouchableOpacity
                      key={mt}
                      onPress={() => setLogComboMealType(mt)}
                      accessibilityRole="button"
                      accessibilityLabel={MEAL_LABELS[mt]}
                      accessibilityState={{ selected: logComboMealType === mt }}
                      className={`flex-1 py-2.5 rounded-xl items-center${idx > 0 ? ' ml-2' : ''}${logComboMealType === mt ? ' bg-emerald-500' : ' bg-gray-100 dark:bg-gray-700'}`}
                    >
                      <Text
                        className={`text-xs font-semibold${logComboMealType === mt ? ' text-white' : ' text-gray-600 dark:text-gray-300'}`}
                        numberOfLines={1}
                      >
                        {MEAL_LABELS[mt]}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
                  Servings
                </Text>
                <TextInput
                  className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50 mb-4"
                  value={logComboServings}
                  onChangeText={handleLogComboServingsChange}
                  placeholder="1"
                  placeholderTextColor="#9ca3af"
                  keyboardType="numeric"
                  returnKeyType="done"
                  accessibilityLabel={`Servings for saved meal ${logCombo.name}`}
                />

                <AdjustableMealItemList
                  items={logComboItems}
                  onChange={setLogComboItems}
                  units={units}
                  quantityLabel={(item) => `Saved meal quantity for ${item.food.name}`}
                  unitLabelPrefix="Saved meal quantity unit"
                  excludedContext="saved meal"
                  onQuantityDraftChange={(index, quantityStr) => {
                    if (quantityStr == null) {
                      delete logComboQuantityDrafts.current[index];
                    } else {
                      logComboQuantityDrafts.current[index] = quantityStr;
                    }
                  }}
                />

                <View className="border-t border-gray-100 dark:border-gray-700 pt-3 mt-2 mb-4">
                  <Text className="text-center text-gray-500 dark:text-gray-400 text-sm">
                    Total:{' '}
                    {formatEnergy(
                      logComboItems.reduce((sum, item) => {
                        const quantityG = adjustableMealItemToGrams(item);
                        return (
                          sum +
                          (quantityG == null ? 0 : (item.food.caloriesPer100g * quantityG) / 100)
                        );
                      }, 0),
                      units
                    )}
                  </Text>
                </View>

                <TouchableOpacity
                  onPress={handleLogCombo}
                  disabled={!isLogComboServingsValid() || !areLogComboItemsValid()}
                  className={`rounded-xl py-4 items-center mb-3 ${
                    isLogComboServingsValid() && areLogComboItemsValid()
                      ? 'bg-emerald-500'
                      : 'bg-gray-200 dark:bg-gray-700'
                  }`}
                  accessibilityRole="button"
                  accessibilityLabel="Add to diary"
                >
                  <Text
                    className={`font-bold text-base ${
                      isLogComboServingsValid() && areLogComboItemsValid()
                        ? 'text-white'
                        : 'text-gray-400'
                    }`}
                  >
                    Add to diary
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setShowMealCombosModal(false)}
                  className="py-3 items-center"
                >
                  <Text className="text-gray-500 dark:text-gray-400">Cancel</Text>
                </TouchableOpacity>
              </ScrollView>
            )}

            {mealCombosStep === 'edit' && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
                contentContainerStyle={{ paddingBottom: 8 }}
              >
                <View className="flex-row items-center mb-4">
                  <TouchableOpacity
                    onPress={() => setMealCombosStep('list')}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    className="mr-3"
                  >
                    <Text className="text-emerald-500 text-base">‹ Back</Text>
                  </TouchableOpacity>
                  <Text className="text-xl font-bold text-gray-900 dark:text-gray-50">
                    {editingComboId ? 'Edit Meal' : 'New Meal'}
                  </Text>
                </View>

                <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
                  Meal name
                </Text>
                <TextInput
                  className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50 mb-4"
                  placeholder="e.g. My usual breakfast"
                  placeholderTextColor="#9ca3af"
                  value={editComboName}
                  onChangeText={setEditComboName}
                  autoCapitalize="words"
                  returnKeyType="done"
                  accessibilityLabel="Meal name input"
                />

                <View className="flex-row items-center justify-between mb-2">
                  <Text className="text-sm font-medium text-gray-600 dark:text-gray-300">
                    Items
                  </Text>
                  <TouchableOpacity
                    onPress={openComboFoodPicker}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Text className="text-emerald-500 font-medium text-sm">+ Add item</Text>
                  </TouchableOpacity>
                </View>

                {editComboItems.length === 0 ? (
                  <TouchableOpacity
                    onPress={openComboFoodPicker}
                    className="bg-gray-50 dark:bg-gray-900 border border-dashed border-gray-200 dark:border-gray-700 rounded-xl py-6 items-center mb-4"
                    activeOpacity={0.6}
                  >
                    <Text className="text-gray-400 text-sm">Tap to add food items</Text>
                  </TouchableOpacity>
                ) : (
                  <View className="mb-4">
                    {editComboItems.map((item, idx) => (
                      <View
                        key={item.food.id + idx}
                        className={`py-3${item.quantityStr === '0' ? ' opacity-60' : ''}${idx > 0 ? ' border-t border-gray-100 dark:border-gray-700' : ''}`}
                      >
                        <View className="flex-row items-center">
                          <View className="flex-1 mr-3">
                            <FoodNameText
                              name={item.food.name}
                              className="text-gray-900 dark:text-gray-50 font-medium"
                            />
                            <Text className="text-xs text-gray-400">
                              {formatEnergyPer100g(item.food.caloriesPer100g, units)}
                            </Text>
                          </View>
                          <TextInput
                            className="bg-gray-100 dark:bg-gray-700 rounded-xl px-3 py-2 text-gray-900 dark:text-gray-50 text-center"
                            style={{ width: 64 }}
                            value={editComboQuantityDrafts[idx] ?? item.quantityStr}
                            onChangeText={(value) =>
                              setEditComboQuantityDrafts((drafts) => ({
                                ...drafts,
                                [idx]: value,
                              }))
                            }
                            onBlur={() => commitEditComboQuantity(idx)}
                            keyboardType="numeric"
                            returnKeyType="done"
                            accessibilityLabel={`Meal item quantity for ${item.food.name}`}
                          />
                          <TouchableOpacity
                            onPress={() => removeComboEditItem(idx)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            className="ml-2 rounded-xl px-3 py-2 bg-red-50 dark:bg-red-950"
                            accessibilityRole="button"
                            accessibilityLabel={`Remove ${item.food.name} from meal template`}
                          >
                            <Text className="text-sm font-semibold text-red-500 dark:text-red-400">
                              Remove
                            </Text>
                          </TouchableOpacity>
                        </View>
                        <View className="flex-row flex-wrap mt-2">
                          {availableServingUnitOptions(item.food).map((option, unitIdx) => (
                            <TouchableOpacity
                              key={option.key}
                              onPress={() => {
                                setEditComboItems((prev) =>
                                  prev.map((prevItem, i) =>
                                    i === idx
                                      ? convertAdjustableMealItemUnit(
                                          {
                                            ...prevItem,
                                            quantityStr:
                                              editComboQuantityDrafts[idx] ?? prevItem.quantityStr,
                                          },
                                          option
                                        )
                                      : prevItem
                                  )
                                );
                                setEditComboQuantityDrafts((drafts) => {
                                  const nextDrafts = { ...drafts };
                                  delete nextDrafts[idx];
                                  return nextDrafts;
                                });
                              }}
                              className={`px-3 py-2 rounded-xl mb-2${unitIdx > 0 ? ' ml-2' : ''}${
                                item.servingOptionKey === option.key
                                  ? ' bg-emerald-500'
                                  : ' bg-gray-100 dark:bg-gray-700'
                              }`}
                              accessibilityRole="button"
                              accessibilityState={{
                                selected: item.servingOptionKey === option.key,
                              }}
                              accessibilityLabel={`Meal item quantity unit ${option.label}, ${option.qualityLabel}${
                                item.servingOptionKey === option.key ? ', selected' : ''
                              }`}
                            >
                              <Text
                                className={`text-xs font-semibold${
                                  item.servingOptionKey === option.key
                                    ? ' text-white'
                                    : ' text-gray-600 dark:text-gray-300'
                                }`}
                              >
                                {option.label}
                              </Text>
                              <ServingQualityIndicator
                                label={option.qualityLabel}
                                selected={item.servingOptionKey === option.key}
                              />
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    ))}
                  </View>
                )}

                <TouchableOpacity
                  onPress={handleSaveCombo}
                  disabled={
                    !editComboName.trim() || !hasValidMealTemplateItemQuantities(editComboItems)
                  }
                  className={`rounded-xl py-4 items-center mb-3 ${
                    !editComboName.trim() || !hasValidMealTemplateItemQuantities(editComboItems)
                      ? 'bg-gray-200 dark:bg-gray-700'
                      : 'bg-emerald-500'
                  }`}
                  accessibilityRole="button"
                  accessibilityLabel="Save meal"
                >
                  <Text
                    className={`font-bold text-base ${
                      !editComboName.trim() || editComboItems.length === 0
                        ? 'text-gray-400'
                        : 'text-white'
                    }`}
                  >
                    Save Meal
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleCancelComboEdit} className="py-3 items-center">
                  <Text className="text-gray-500 dark:text-gray-400">Cancel</Text>
                </TouchableOpacity>
              </ScrollView>
            )}

            {mealCombosStep === 'picker' && (
              <>
                <View className="flex-row items-center mb-4">
                  <TouchableOpacity
                    onPress={() => setMealCombosStep('edit')}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    className="mr-3"
                  >
                    <Text className="text-emerald-500 text-base">‹ Back</Text>
                  </TouchableOpacity>
                  <Text className="text-xl font-bold text-gray-900 dark:text-gray-50">
                    Add Item
                  </Text>
                </View>

                <ClearableSearchInput
                  containerClassName="relative mb-1"
                  inputClassName="bg-gray-100 dark:bg-gray-700 rounded-xl pl-4 pr-11 py-3 text-gray-900 dark:text-gray-50"
                  placeholder="Search foods…"
                  placeholderTextColor="#9ca3af"
                  value={pickerQuery}
                  onChangeText={handlePickerFoodQueryChange}
                  autoFocus
                  returnKeyType="search"
                  autoCapitalize="none"
                  accessibilityLabel="Search foods"
                  clearAccessibilityLabel="Clear template food search"
                  clearIconColor={isDark ? '#d1d5db' : '#6b7280'}
                />

                <TouchableOpacity
                  onPress={togglePickerFilters}
                  className="self-start rounded-full px-3 py-1 mb-1 border bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700"
                  accessibilityRole="button"
                  accessibilityLabel={`${showPickerFilters ? 'Hide' : 'Show'} template food search options`}
                  testID="template-food-filter-toggle"
                >
                  <Text className="text-gray-700 dark:text-gray-200 text-xs font-semibold">
                    {libraryFoodFilterToggleLabel(pickerActiveFilterCount)}
                  </Text>
                </TouchableOpacity>

                {showPickerFilters && (
                  <View className="mb-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-2 py-2">
                    <Text className="text-xs text-gray-500 dark:text-gray-400 mb-2">
                      Searches installed food databases on this device.
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      className="mb-2"
                      style={libraryFoodFilterStripStyle()}
                      contentContainerStyle={libraryFoodFilterStripContentStyle()}
                      testID="template-food-filter-strip"
                    >
                      {FOOD_LIBRARY_CATEGORIES.map((category) => {
                        const selected = pickerFoodCategoryFilter === category;
                        return (
                          <TouchableOpacity
                            key={category}
                            onPress={() => handlePickerCategoryFilterChange(category)}
                            className={`rounded-full px-3 py-1 border ml-2${
                              selected
                                ? ' bg-emerald-500 border-emerald-500'
                                : ' bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700'
                            }`}
                            accessibilityRole="button"
                            accessibilityLabel={`${selected ? 'Clear' : 'Filter template foods by'} ${category}`}
                          >
                            <Text
                              className={`text-xs font-semibold${
                                selected ? ' text-white' : ' text-gray-700 dark:text-gray-200'
                              }`}
                            >
                              {category}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                      <TouchableOpacity
                        onPress={() => setShowPickerSortMenu((visible) => !visible)}
                        className="border border-gray-200 dark:border-gray-700 rounded-full px-3 py-1 ml-2 bg-white dark:bg-gray-800"
                        accessibilityRole="button"
                        accessibilityLabel={`Sort template foods by ${FOOD_LIBRARY_SORT_LABELS[pickerFoodSort]}`}
                      >
                        <Text className="text-gray-700 dark:text-gray-200 text-xs font-semibold">
                          Sort: {FOOD_LIBRARY_SORT_LABELS[pickerFoodSort]}
                        </Text>
                      </TouchableOpacity>
                    </ScrollView>
                  </View>
                )}

                {showPickerSortMenu && (
                  <View className="mb-2 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
                    {(['best', 'recent', 'name', 'calories'] as const).map((sort) => (
                      <TouchableOpacity
                        key={sort}
                        onPress={() => handlePickerSortChange(sort)}
                        className={`px-3 py-2.5${pickerFoodSort === sort ? ' bg-emerald-50 dark:bg-gray-700' : ' bg-white dark:bg-gray-800'}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Sort template foods by ${FOOD_LIBRARY_SORT_LABELS[sort]}`}
                      >
                        <Text
                          className={`text-sm font-semibold${pickerFoodSort === sort ? ' text-emerald-600' : ' text-gray-700 dark:text-gray-200'}`}
                        >
                          {FOOD_LIBRARY_SORT_LABELS[sort]}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {pickerActiveFilterCount > 0 && (
                  <TouchableOpacity
                    onPress={clearPickerFoodFilters}
                    className="self-start px-3 py-1.5 mb-2"
                    accessibilityRole="button"
                    accessibilityLabel="Clear all template food filters"
                  >
                    <Text className="text-gray-500 dark:text-gray-300 text-xs font-semibold">
                      Clear all filters
                    </Text>
                  </TouchableOpacity>
                )}

                <ScrollView
                  showsVerticalScrollIndicator={false}
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                >
                  {filteredPickerSearchSections.map((section) => {
                    const sectionLimit =
                      pickerSectionResultLimits[section.sourceId] ?? FOOD_SEARCH_SECTION_PAGE_SIZE;
                    const visibleFoods = pickerQuery.trim()
                      ? section.foods.slice(0, sectionLimit)
                      : section.foods;

                    if (section.foods.length === 0) return null;

                    return (
                      <View className="mb-4" key={section.sourceId}>
                        <View className="flex-row items-center justify-between mb-2 px-1">
                          <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">
                            {section.title}
                          </Text>
                          <Text className="text-xs text-gray-400">
                            {section.foods.length} items
                          </Text>
                        </View>
                        <View className="bg-white dark:bg-gray-800 rounded-2xl overflow-hidden border border-gray-100 dark:border-gray-700">
                          {visibleFoods.map((food, idx) => (
                            <FoodSearchResultRow
                              key={food.id}
                              food={food}
                              subtitle={formatEnergyPer100g(food.caloriesPer100g, units)}
                              index={idx}
                              selectLabel={`Add ${food.name}`}
                              onSelect={() => addFoodToComboEdit(food)}
                              showSource={revealedPickerSourceFoodId === food.id}
                              onRevealSource={() =>
                                handleFoodLongPress(() =>
                                  setRevealedPickerSourceFoodId((revealedId) =>
                                    revealedId === food.id ? null : food.id
                                  )
                                )
                              }
                              trailingText="+"
                            />
                          ))}
                        </View>
                        {pickerQuery.trim() && section.foods.length > visibleFoods.length && (
                          <TouchableOpacity
                            onPress={() =>
                              setPickerSectionResultLimits((limits) => ({
                                ...limits,
                                [section.sourceId]: sectionLimit + FOOD_SEARCH_SECTION_PAGE_SIZE,
                              }))
                            }
                            className="border border-gray-200 dark:border-gray-700 rounded-xl py-3 items-center mt-3"
                            accessibilityRole="button"
                            accessibilityLabel={`Show more ${section.title}`}
                          >
                            <Text className="text-gray-700 dark:text-gray-200 font-semibold">
                              Show more
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    );
                  })}

                  {showPickerSearchEmptyState && (
                    <View className="bg-white dark:bg-gray-800 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 px-4 py-8 items-center mb-4">
                      <Text className="text-gray-700 dark:text-gray-200 font-semibold text-base text-center">
                        {FOOD_SEARCH_EMPTY_TITLE}
                      </Text>
                      <Text className="text-gray-400 dark:text-gray-300 text-sm text-center mt-2">
                        {FOOD_SEARCH_EMPTY_MESSAGE}
                      </Text>
                    </View>
                  )}
                </ScrollView>
              </>
            )}
          </View>
        </ModalKeyboardView>
      </Modal>
    </SafeAreaView>
  );
}
