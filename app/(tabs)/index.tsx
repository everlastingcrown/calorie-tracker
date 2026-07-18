import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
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
  ActivityIndicator,
  Animated,
  Dimensions,
  LayoutAnimation,
  PanResponder,
  useWindowDimensions,
  type GestureResponderEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { useBurnStore } from '@/stores/burnStore';
import { ClearableSearchInput } from '@/components/ClearableSearchInput';
import { DiaryDatePicker } from '@/components/DiaryDatePicker';
import {
  ModalKeyboardView,
  modalKeyboardBackdropStyle,
  modalKeyboardSheetStyle,
} from '@/components/ModalKeyboardView';
import { FoodSourceReveal } from '@/components/FoodSourceReveal';
import { useDiaryStore } from '@/stores/diaryStore';
import { useFavoriteFoodStore } from '@/stores/favoriteFoodStore';
import { useFoodStore } from '@/stores/foodStore';
import { useMealComboStore } from '@/stores/mealComboStore';
import { useTargetsStore } from '@/stores/targetsStore';
import { useSuggestionStore } from '@/stores/suggestionStore';
import {
  energyUnitLabel,
  formatEnergy,
  formatEnergyInputValue,
  formatEnergyPer100g,
  formatSignedEnergy,
  preferredEnergyInputToKcal,
  usePreferencesStore,
  type UnitPreference,
} from '@/stores/preferencesStore';
import { SuggestionChip } from '@/components/SuggestionChip';
import { formatDatabaseErrorMessage } from '@/db/errors';
import {
  getCalorieTargetProgress,
  getExerciseAdjustedCalorieTargetProgress,
  getWeeklyAverageCalories,
} from '@/utils/calorieTargets';
import {
  getBurnDisplayDetails,
  getDisplayBurnCalories,
  type BurnDisplayDetails,
} from '@/utils/tdeeOffset';
import { formatHealthSyncDateTime } from '@/utils/healthSyncStatus';
import { isSyncedBurnChild, orderBurnEntriesWithSyncedChildren } from '@/utils/burnEntries';
import { submittedFoodSearchQuery } from '@/utils/foodSearchSubmit';
import { brandedFoodDisplayBrand } from '@/utils/foodBrand';
import { promotedRecentAndFrequentFoods } from '@/utils/promotedFoods';
import {
  FOOD_LIBRARY_CATEGORIES,
  foodMatchesLibraryFilters,
  sortLibraryFoods,
  type FoodLibraryCategory,
  type FoodLibrarySort,
  type FoodLibrarySourceFilter,
} from '@/utils/libraryFoodFilters';
import {
  EXERCISE_PRESETS,
  estimateExerciseCalories,
  type ExercisePreset,
} from '@/utils/exerciseBurn';
import {
  EXERCISE_DETAILS_SHEET_MAX_HEIGHT,
  getExerciseDetailsBreakdownMaxHeight,
} from '@/utils/exerciseDetailsSheetLayout';
import {
  ADD_RADIAL_OPTIONS,
  ADD_RADIAL_PRESS_RETENTION_OFFSET,
  getAddRadialActionFromFabPoint,
  getAddRadialActionFromPoint,
  type AddRadialAction,
} from '@/utils/addRadialMenu';
import {
  hasValidMealTemplateItemQuantities,
  isValidMealTemplateServingCount,
  scaleMealTemplateItems,
} from '@/mealTemplateServings';
import {
  foodMatchesCountryFilter,
  getFoodSearchRetryMessage,
  isSearchResultSection,
  unifiedFoodSearchService,
  type FoodSearchSection,
} from '@/services/food-search/UnifiedFoodSearchService';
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
import {
  getEntryMacroTotals,
  getComparableMacroTotals,
  getMacroSummary,
  getMacroSummaryForEntries,
  getMacroTargetPercentages,
  getWeeklyMacroAverages,
  type MacroKey,
  type MacroTotals,
} from '@/utils/nutritionBreakdown';
import type { BurnEntry, DiaryEntry, Food, MealCombo, ServingUnit } from '@/types';
import {
  MEAL_TYPES,
  recentMealGroups as buildRecentMealGroups,
  selectGroupToRepeat as buildGroupToRepeatSelection,
  handleConfirmEatAgain as buildEatAgainEntries,
  type EatAgainItem,
  type EnrichedEntry as EatAgainEnrichedEntry,
  type MealType,
  type RecentMealGroup as BaseRecentMealGroup,
} from '@/eatAgain';
import {
  SERVING_UNIT_OPTIONS,
  availableServingUnitOptions,
  convertServingQuantityInputForUnit,
  defaultServingInputString,
  defaultServingQuantity,
  defaultServingQuantityG,
  defaultServingUnit,
  formatServingAmount,
  formatServingQuantity,
  foodDataQualityLabel,
  servingCalories,
  servingDescription,
  servingDescriptionQualityLabel,
  servingQuantityFromGrams,
  servingQuantityToGrams,
  servingUnitDisplayLabel,
  servingUnitLabel,
  type ServingUnitOption,
} from '@/foodServing';

const EAT_AGAIN_FILTER_TYPES = ['all', ...MEAL_TYPES] as const;
type EatAgainFilterType = (typeof EAT_AGAIN_FILTER_TYPES)[number];
const DAY_SWIPE_MIN_DISTANCE = 64;
const DAY_SWIPE_MAX_VERTICAL_DRIFT = 48;
const DAY_SWIPE_HORIZONTAL_RATIO = 1.6;
const DAY_SWIPE_SETTLE_MS = 120;
const DAY_SWIPE_ENTER_MS = 110;
const DAY_SWIPE_ENTER_DISTANCE = 32;
const FOOD_SEARCH_PAGE_SIZE = 40;
const FOOD_SEARCH_SECTION_PAGE_SIZE = 5;
const FOOD_SEARCH_DEBOUNCE_MS = 180;
const EDIT_SIMILAR_FOOD_LIMIT = 8;
const EDIT_SIMILAR_FOOD_CANDIDATE_LIMIT = EDIT_SIMILAR_FOOD_LIMIT * 12;
const DELETE_UNDO_MS = 6000;
const FOOD_LIBRARY_SOURCE_FILTER_LABELS: Record<FoodLibrarySourceFilter, string> = {
  all: 'All',
  bundled: 'Bundled',
  openfoodfacts: 'Open Food Facts',
};
const FOOD_LIBRARY_SORT_LABELS: Record<FoodLibrarySort, string> = {
  best: 'Best match',
  recent: 'Recently used',
  name: 'Name',
  calories: 'Calories',
};
const BARCODE_SCANNER_TYPES = [
  'ean13',
  'ean8',
  'upc_a',
  'upc_e',
  'code128',
  'code39',
  'code93',
  'itf14',
  'codabar',
] as const;

const MEAL_LABELS: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snacks',
};

const TARGET_STATUS_STYLES = {
  on_track: {
    text: 'text-emerald-600',
    mutedText: 'text-emerald-600',
    bar: 'bg-emerald-500',
    badge: 'bg-emerald-50 border-emerald-100',
    label: 'On track',
  },
  approaching: {
    text: 'text-amber-600',
    mutedText: 'text-amber-600',
    bar: 'bg-amber-400',
    badge: 'bg-amber-50 border-amber-100',
    label: 'Approaching',
  },
  over: {
    text: 'text-red-500',
    mutedText: 'text-red-500',
    bar: 'bg-red-400',
    badge: 'bg-red-50 border-red-100',
    label: 'Over target',
  },
} as const;

const MACRO_CONFIG: {
  key: MacroKey;
  label: string;
  shortLabel: string;
  color: string;
  bg: string;
  targetKey: 'proteinG' | 'carbsG' | 'fatG';
}[] = [
  {
    key: 'protein',
    label: 'Protein',
    shortLabel: 'P',
    color: '#2563eb',
    bg: 'bg-blue-500',
    targetKey: 'proteinG',
  },
  {
    key: 'carbs',
    label: 'Carbs',
    shortLabel: 'C',
    color: '#10b981',
    bg: 'bg-emerald-500',
    targetKey: 'carbsG',
  },
  {
    key: 'fat',
    label: 'Fat',
    shortLabel: 'F',
    color: '#f59e0b',
    bg: 'bg-amber-500',
    targetKey: 'fatG',
  },
];

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function getWebAddRadialActionFromPoint(pageX: number, pageY: number): AddRadialAction | null {
  if (typeof document === 'undefined') return null;

  const element = document.elementFromPoint(pageX, pageY) as HTMLElement | null;
  if (element?.closest('[data-testid="add-radial-quick-add"]')) {
    return 'quick_add';
  }
  if (element?.closest('[data-testid="add-radial-quick-add-meal"]')) {
    return 'quick_add_meal';
  }
  if (element?.closest('[data-testid="add-radial-scan"]')) {
    return 'scan';
  }
  if (element?.closest('[data-testid="add-radial-exercise"]')) {
    return 'exercise';
  }

  return null;
}

function getGesturePagePoint(event: GestureResponderEvent) {
  const { changedTouches, pageX, pageY, touches } = event.nativeEvent;
  const touchPoint = changedTouches?.[0] ?? touches?.[0];
  const nextPageX = typeof touchPoint?.pageX === 'number' ? touchPoint.pageX : pageX;
  const nextPageY = typeof touchPoint?.pageY === 'number' ? touchPoint.pageY : pageY;

  if (typeof nextPageX !== 'number' || typeof nextPageY !== 'number') {
    return null;
  }

  return { pageX: nextPageX, pageY: nextPageY };
}

function getGestureLocalPoint(event: GestureResponderEvent) {
  const { changedTouches, locationX, locationY, touches } = event.nativeEvent;
  const touchPoint = touches?.[0] ?? changedTouches?.[0];
  const nextLocationX =
    typeof touchPoint?.locationX === 'number' ? touchPoint.locationX : locationX;
  const nextLocationY =
    typeof touchPoint?.locationY === 'number' ? touchPoint.locationY : locationY;

  if (typeof nextLocationX !== 'number' || typeof nextLocationY !== 'number') {
    return null;
  }

  return { locationX: nextLocationX, locationY: nextLocationY };
}

function formatDateLabel(date: string, today: string): string {
  if (date === today) return 'Today';
  const yesterday = dateOffset(today, -1);
  if (date === yesterday) return 'Yesterday';
  const d = new Date(date + 'T00:00:00');
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function formatIsoDateTime(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return formatHealthSyncDateTime(value);
}

function formatBurnBreakdown(details: BurnDisplayDetails): Array<{ label: string; value: string }> {
  return details.breakdown.map((item) => ({
    ...item,
    value: item.label.toLowerCase().includes('time') ? formatIsoDateTime(item.value) : item.value,
  }));
}

function burnEntrySubtitle(entry: BurnEntry, details: BurnDisplayDetails): string {
  if (details.isSyncedTotal) {
    return details.explanation ?? 'Synced total calorie burn';
  }

  if (entry.sourceType === 'synced_active_calories') {
    return `${entry.durationMinutes} min${
      entry.sourceName ? ` · Synced from ${entry.sourceName}` : ' · Synced exercise calories'
    }`;
  }

  return `${entry.durationMinutes} min`;
}

function foodSearchNutritionSummary(food: Food, units: UnitPreference): string {
  const macros = [
    food.proteinPer100g > 0 ? `P ${food.proteinPer100g.toFixed(0)}g` : null,
    food.carbsPer100g > 0 ? `C ${food.carbsPer100g.toFixed(0)}g` : null,
    food.fatPer100g > 0 ? `F ${food.fatPer100g.toFixed(0)}g` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return `${formatEnergyPer100g(food.caloriesPer100g, units)} · ${servingDescription(food)} · ${servingDescriptionQualityLabel(food)}${
    macros ? ` · ${macros}` : ''
  }`;
}

function formatMacroValue(value: number): string {
  return Number.isInteger(value) ? value.toFixed(0) : value.toFixed(1);
}

function formatMacroLine(totals: MacroTotals): string {
  return MACRO_CONFIG.map(
    (macro) => `${macro.shortLabel} ${formatMacroValue(totals[macro.key])}g`
  ).join(' · ');
}

function showDatabaseError(error: unknown, fallback: string): void {
  Alert.alert('Database problem', formatDatabaseErrorMessage(error, fallback));
}

type EnrichedEntry = EatAgainEnrichedEntry;
type EnrichedEntryWithMacros = EnrichedEntry & { macros: MacroTotals | null };

interface DeletedDiaryEntryUndo {
  entry: DiaryEntry;
  food: Food;
}

interface RecentMealGroup extends BaseRecentMealGroup {
  entries: EnrichedEntryWithMacros[];
  macroSummary: ReturnType<typeof getMacroSummary>;
}

type ComboStep = 'list' | 'log' | 'edit' | 'picker';

interface EnrichedComboItem {
  id: string;
  foodId: string;
  quantityG: number;
  servingQuantity?: number | null;
  servingUnit?: ServingUnit | null;
  sortOrder: number;
  food: Food;
  itemCalories: number;
}

interface EnrichedCombo extends MealCombo {
  items: EnrichedComboItem[];
  totalCalories: number;
}

interface AdjustableMealItem {
  food: Food;
  quantityStr: string;
  unit: ServingUnit;
  servingOptionKey: string;
  gramsPerUnit: number | null;
}

interface AddForm {
  name: string;
  calories: string;
  proteinPer100g: string;
  carbsPer100g: string;
  fatPer100g: string;
  mealType: MealType;
  servingQuantity: string;
  servingUnit: ServingUnit;
}

interface QuickAddForm {
  calories: string;
  label: string;
  mealType: MealType;
}

function adjustableMealItemFromFood(
  food: Food,
  quantityG?: number,
  servingUnit?: ServingUnit | null,
  servingQuantity?: number | null
): AdjustableMealItem {
  const unit = servingUnit ?? defaultServingUnit(food);
  const options = availableServingUnitOptions(food);
  const gramsPerUnit =
    quantityG != null && servingQuantity != null && servingQuantity > 0
      ? quantityG / servingQuantity
      : null;
  const servingOption =
    options.find(
      (option) =>
        option.unit === unit &&
        option.gramsPerUnit != null &&
        gramsPerUnit != null &&
        Math.abs(option.gramsPerUnit - gramsPerUnit) < 0.001
    ) ??
    options.find((option) => option.key === unit) ??
    options.find((option) => option.unit === unit);
  const quantity =
    servingQuantity != null && servingQuantity > 0
      ? servingQuantity
      : quantityG != null && servingOption?.gramsPerUnit != null
        ? quantityG / servingOption.gramsPerUnit
        : quantityG != null
          ? servingQuantityFromGrams({
              foodName: food.name,
              quantityG,
              unit,
              servingSizeG: food.servingSizeG,
              servingUnit: food.servingUnit,
              servingWeightsG: food.servingWeightsG,
            })
          : parseFloat(defaultServingInputString(food));
  return {
    food,
    quantityStr: formatServingQuantity(quantity),
    unit,
    servingOptionKey: servingOption?.key ?? unit,
    gramsPerUnit: servingOption?.gramsPerUnit ?? null,
  };
}

function adjustableMealItemToGrams(item: AdjustableMealItem): number | null {
  const servingQuantity = parseFloat(item.quantityStr);
  if (isNaN(servingQuantity) || servingQuantity < 0) return null;
  if (item.gramsPerUnit != null) return servingQuantity * item.gramsPerUnit;
  return servingQuantityToGrams({
    foodName: item.food.name,
    quantity: servingQuantity,
    unit: item.unit,
    servingSizeG: item.food.servingSizeG,
    servingUnit: item.food.servingUnit,
    servingWeightsG: item.food.servingWeightsG,
  });
}

function includedQuantityForFood(food: Food): string {
  return formatServingQuantity(defaultServingQuantity(food));
}

function scaleAdjustableMealItems(
  items: EnrichedComboItem[],
  multiplier: number
): AdjustableMealItem[] {
  return scaleMealTemplateItems(items, multiplier).map((item) =>
    adjustableMealItemFromFood(
      item.food,
      item.quantityG,
      item.servingUnit,
      item.servingQuantity != null ? item.servingQuantity * multiplier : null
    )
  );
}

function convertAdjustableMealItemUnit(
  item: AdjustableMealItem,
  option: ServingUnitOption
): AdjustableMealItem {
  if (item.servingOptionKey === option.key) return item;
  const currentQuantityG = adjustableMealItemToGrams(item);
  if (currentQuantityG == null) {
    return {
      ...item,
      unit: option.unit,
      servingOptionKey: option.key,
      gramsPerUnit: option.gramsPerUnit ?? null,
    };
  }
  return {
    ...item,
    quantityStr: formatServingQuantity(
      option.gramsPerUnit != null
        ? currentQuantityG / option.gramsPerUnit
        : servingQuantityFromGrams({
            foodName: item.food.name,
            quantityG: currentQuantityG,
            unit: option.unit,
            servingSizeG: item.food.servingSizeG,
            servingUnit: item.food.servingUnit,
            servingWeightsG: item.food.servingWeightsG,
          })
    ),
    unit: option.unit,
    servingOptionKey: option.key,
    gramsPerUnit: option.gramsPerUnit ?? null,
  };
}

function convertEatAgainItemUnit(item: EatAgainItem, unit: ServingUnit): EatAgainItem {
  if (item.unit === unit) return item;
  const servingQuantity = parseFloat(item.quantityStr);
  if (isNaN(servingQuantity) || servingQuantity <= 0) {
    return { ...item, unit };
  }
  const currentQuantityG = servingQuantityToGrams({
    foodName: item.entry.food.name,
    quantity: servingQuantity,
    unit: item.unit,
    servingSizeG: item.entry.food.servingSizeG,
    servingUnit: item.entry.food.servingUnit,
    servingWeightsG: item.entry.food.servingWeightsG,
  });
  return {
    ...item,
    quantityStr: formatServingQuantity(
      servingQuantityFromGrams({
        foodName: item.entry.food.name,
        quantityG: currentQuantityG,
        unit,
        servingSizeG: item.entry.food.servingSizeG,
        servingUnit: item.entry.food.servingUnit,
        servingWeightsG: item.entry.food.servingWeightsG,
      })
    ),
    unit,
  };
}

interface ExerciseForm {
  name: string;
  durationMinutes: string;
  calories: string;
  presetId: string | null;
}

export default function DiaryScreen() {
  const { isDark } = useResolvedTheme();
  const { height: windowHeight } = useWindowDimensions();
  const exerciseDetailsBreakdownMaxHeight = getExerciseDetailsBreakdownMaxHeight(windowHeight);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const params = useLocalSearchParams<{ quickAdd?: string }>();
  const {
    entries: burnEntries,
    weeklyEntries: weeklyBurnEntries,
    loadEntriesForDate: loadBurnEntriesForDate,
    prefetchEntriesForDate: prefetchBurnEntriesForDate,
    addEntry: addBurnEntry,
    updateEntry: updateBurnEntry,
    removeEntry: removeBurnEntry,
    loadWeeklyData: loadWeeklyBurnData,
    prefetchWeeklyData: prefetchWeeklyBurnData,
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
    loadFrequentAndRecent,
    hideRecentFood,
    removeFoodFromState,
    refreshUsageForFood,
  } = useFoodStore();
  const { favoriteFoodIds, loadFavorites, toggleFavoriteFood } = useFavoriteFoodStore();
  const { combos, comboItems, loadCombos, createCombo, updateCombo, deleteCombo } =
    useMealComboStore();
  const { currentTarget, loadCurrentTarget, prefetchCurrentTarget } = useTargetsStore();
  const {
    activeMealType: suggestionMealType,
    suggestions,
    loadSuggestionsForMeal,
    dismissSuggestion,
    clearSuggestions,
  } = useSuggestionStore();
  const countryCode = usePreferencesStore((state) => state.preferences.countryCode);
  const units = usePreferencesStore((state) => state.preferences.units);

  const quickAddLabelRef = useRef<TextInput>(null);
  const addRadialMenuOpenRef = useRef(false);
  const addRadialActiveActionRef = useRef<AddRadialAction | null>(null);
  const suppressNextAddButtonPressRef = useRef(false);
  const webAddRadialLongPressTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showExerciseModal, setShowExerciseModal] = useState(false);
  const [showLibraryFoodModal, setShowLibraryFoodModal] = useState(false);
  const [showLibraryFilters, setShowLibraryFilters] = useState(false);
  const [showQuickAddModal, setShowQuickAddModal] = useState(false);
  const [showAddRadialMenu, setShowAddRadialMenu] = useState(false);
  const [addRadialActiveAction, setAddRadialActiveAction] = useState<AddRadialAction | null>(null);
  const [showDatePickerModal, setShowDatePickerModal] = useState(false);
  const [showDiaryDetails, setShowDiaryDetails] = useState(false);
  const [showQuickAddFoodStrip, setShowQuickAddFoodStrip] = useState(true);
  const [quickAddFoodMealType, setQuickAddFoodMealType] = useState<MealType>('snack');
  const [revealedQuickAddFood, setRevealedQuickAddFood] = useState<Food | null>(null);
  const [openMealActionMenu, setOpenMealActionMenu] = useState<MealType | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || openMealActionMenu === null || typeof document === 'undefined') {
      return;
    }

    const dismissMealActionMenu = () => setTimeout(() => setOpenMealActionMenu(null), 0);
    document.addEventListener('click', dismissMealActionMenu, true);
    return () => document.removeEventListener('click', dismissMealActionMenu, true);
  }, [openMealActionMenu]);

  useEffect(() => {
    return () => {
      if (webAddRadialLongPressTimeoutRef.current) {
        clearTimeout(webAddRadialLongPressTimeoutRef.current);
      }
    };
  }, []);

  const updateDiaryDetailsVisibility = useCallback((nextVisibility: boolean | 'toggle') => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setShowDiaryDetails((current) => (nextVisibility === 'toggle' ? !current : nextVisibility));
  }, []);
  const handleDiaryDetailsWebMouseDown = useCallback(
    (event: { nativeEvent?: { clientY?: number; pageY?: number } }) => {
      if (Platform.OS !== 'web' || typeof document === 'undefined') return;

      const startY = event.nativeEvent?.clientY ?? event.nativeEvent?.pageY;
      if (typeof startY !== 'number') return;

      const handleMouseUp = (mouseEvent: MouseEvent) => {
        const deltaY = mouseEvent.clientY - startY;
        if (deltaY > 12) {
          updateDiaryDetailsVisibility(true);
        } else if (deltaY < -12) {
          updateDiaryDetailsVisibility(false);
        }
      };

      document.addEventListener('mouseup', handleMouseUp, { once: true });
    },
    [updateDiaryDetailsVisibility]
  );
  const diaryDetailsWebMouseHandlers = useMemo<Record<string, unknown>>(
    () => (Platform.OS === 'web' ? { onMouseDown: handleDiaryDetailsWebMouseDown } : {}),
    [handleDiaryDetailsWebMouseDown]
  );
  const diaryDetailsDragResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gestureState) =>
          Math.abs(gestureState.dy) > 8 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx),
        onPanResponderRelease: (_event, gestureState) => {
          if (gestureState.dy > 12) {
            updateDiaryDetailsVisibility(true);
          } else if (gestureState.dy < -12) {
            updateDiaryDetailsVisibility(false);
          }
        },
      }),
    [updateDiaryDetailsVisibility]
  );
  const [quickForm, setQuickForm] = useState<QuickAddForm>({
    calories: '',
    label: '',
    mealType: 'snack',
  });
  const openedQuickAddLink = useRef(false);
  const [editingEntry, setEditingEntry] = useState<DiaryEntry | null>(null);
  const [deletedDiaryEntryUndo, setDeletedDiaryEntryUndo] = useState<DeletedDiaryEntryUndo | null>(
    null
  );
  const [editQuantity, setEditQuantity] = useState('');
  const [editUnit, setEditUnit] = useState<ServingUnit>('g');
  const [editMealType, setEditMealType] = useState<MealType>('breakfast');
  const [editFoodId, setEditFoodId] = useState<string | null>(null);
  const [editFoodQuery, setEditFoodQuery] = useState('');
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
  const [libraryFoodMealType, setLibraryFoodMealType] = useState<MealType>('breakfast');
  const [libraryNetworkSections, setLibraryNetworkSections] = useState<FoodSearchSection[]>([]);
  const [librarySearchLoading, setLibrarySearchLoading] = useState(false);
  const [librarySearchError, setLibrarySearchError] = useState<string | null>(null);
  const [showBarcodeScanner, setShowBarcodeScanner] = useState(false);
  const [manualBarcodeInput, setManualBarcodeInput] = useState('');
  const [barcodeLookupLoading, setBarcodeLookupLoading] = useState(false);
  const [barcodeScannerError, setBarcodeScannerError] = useState<string | null>(null);
  const [barcodeScanned, setBarcodeScanned] = useState(false);
  const [libraryCountryFilterEnabled, setLibraryCountryFilterEnabled] = useState(false);
  const [libraryFoodCategoryFilter, setLibraryFoodCategoryFilter] =
    useState<FoodLibraryCategory | null>(null);
  const [libraryFoodSourceFilter, setLibraryFoodSourceFilter] =
    useState<FoodLibrarySourceFilter>('all');
  const [libraryFoodSort, setLibraryFoodSort] = useState<FoodLibrarySort>('best');
  const [showLibrarySortMenu, setShowLibrarySortMenu] = useState(false);
  const [revealedLibrarySourceFoodId, setRevealedLibrarySourceFoodId] = useState<string | null>(
    null
  );
  const librarySearchRun = useRef(0);
  const librarySourceRevealTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deletedDiaryEntryUndoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [showEatAgainModal, setShowEatAgainModal] = useState(false);
  const [eatAgainStep, setEatAgainStep] = useState<'pick' | 'confirm'>('pick');
  const [eatAgainFilterType, setEatAgainFilterType] = useState<EatAgainFilterType>('all');
  const [eatAgainItems, setEatAgainItems] = useState<EatAgainItem[]>([]);
  const [eatAgainTargetMealType, setEatAgainTargetMealType] = useState<MealType>('breakfast');

  const [showMealCombosModal, setShowMealCombosModal] = useState(false);
  const [mealCombosStep, setMealCombosStep] = useState<ComboStep>('list');
  const [templateTargetMealType, setTemplateTargetMealType] = useState<MealType | null>(null);
  const [logComboId, setLogComboId] = useState<string | null>(null);
  const [logComboMealType, setLogComboMealType] = useState<MealType>('breakfast');
  const [logComboItems, setLogComboItems] = useState<AdjustableMealItem[]>([]);
  const [logComboQuantityDrafts, setLogComboQuantityDrafts] = useState<Record<number, string>>({});
  const [logComboServings, setLogComboServings] = useState('1');
  const [editingComboId, setEditingComboId] = useState<string | null>(null);
  const [editComboName, setEditComboName] = useState('');
  const [editComboItems, setEditComboItems] = useState<AdjustableMealItem[]>([]);
  const [editComboQuantityDrafts, setEditComboQuantityDrafts] = useState<Record<number, string>>(
    {}
  );
  const [pickerQuery, setPickerQuery] = useState('');
  const [diaryLoading, setDiaryLoading] = useState(false);
  const [diaryLoadError, setDiaryLoadError] = useState<string | null>(null);
  const loadedDiaryDate = useRef<string | null>(null);
  const dayTransitionOpacity = useMemo(() => new Animated.Value(1), []);
  const dayTransitionTranslateX = useMemo(() => new Animated.Value(0), []);
  const daySwipeInProgress = useRef(false);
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
  const maintenanceCalories = currentTarget?.maintenanceCalories ?? targetCalories;
  const totalBurnCalories = useMemo(
    () =>
      burnEntries.reduce(
        (sum, entry) =>
          sum +
          (isSyncedBurnChild(entry, burnEntries)
            ? 0
            : Math.round(getDisplayBurnCalories(entry, maintenanceCalories))),
        0
      ),
    [burnEntries, maintenanceCalories]
  );
  const targetProgress =
    targetCalories !== null
      ? getExerciseAdjustedCalorieTargetProgress(totalCalories, targetCalories, totalBurnCalories)
      : null;
  const targetStyle = targetProgress ? TARGET_STATUS_STYLES[targetProgress.status] : null;
  const progress = targetProgress ? Math.min(targetProgress.ratio, 1) : 0;
  const hasExerciseRemainingAdjustment =
    targetProgress !== null && targetProgress.exerciseAdjustment > 0;
  const targetProgressBudgetLabel = hasExerciseRemainingAdjustment
    ? `${formatEnergy(targetProgress.adjustedBudget, units)} adjusted budget`
    : targetCalories !== null
      ? formatEnergy(targetCalories, units)
      : null;
  const remainingStatusLabel =
    targetProgress === null
      ? null
      : targetProgress.over > 0
        ? `${formatEnergy(targetProgress.over, units)} over`
        : `${formatEnergy(targetProgress.remaining, units)} remaining${
            hasExerciseRemainingAdjustment ? ' after exercise' : ''
          }`;
  // 7 days ending on selectedDate
  const weekDates = useMemo(() => {
    const dates: string[] = [];
    for (let i = 6; i >= 0; i--) dates.push(dateOffset(selectedDate, -i));
    return dates;
  }, [selectedDate]);

  const weeklyTotals = useMemo(() => {
    const calMap = new Map<string, number>();
    for (const d of weekDates) calMap.set(d, 0);
    for (const entry of weeklyEntries) {
      const food = foodMap.get(entry.foodId);
      if (!food) continue;
      const cals = Math.round((food.caloriesPer100g * entry.quantityG) / 100);
      calMap.set(entry.date, (calMap.get(entry.date) ?? 0) + cals);
    }
    return weekDates.map((d) => ({ date: d, calories: calMap.get(d) ?? 0 }));
  }, [weeklyEntries, foodMap, weekDates]);

  const weeklyNetTotals = useMemo(() => {
    const burnMap = new Map<string, number>();
    for (const d of weekDates) burnMap.set(d, 0);
    for (const entry of weeklyBurnEntries) {
      if (isSyncedBurnChild(entry, weeklyBurnEntries)) continue;
      burnMap.set(
        entry.date,
        (burnMap.get(entry.date) ?? 0) +
          Math.round(getDisplayBurnCalories(entry, maintenanceCalories))
      );
    }
    return weeklyTotals.map(({ date, calories }) => ({
      date,
      calories: calories - (burnMap.get(date) ?? 0),
    }));
  }, [weeklyBurnEntries, weeklyTotals, weekDates, maintenanceCalories]);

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

  const comparableMacroTotals = useMemo(
    () => getComparableMacroTotals(dailyMacroSummary, currentTarget),
    [currentTarget, dailyMacroSummary]
  );

  const weeklyMacroAverages = useMemo(
    () => getWeeklyMacroAverages(weeklyEntries, foodMap, 7),
    [weeklyEntries, foodMap]
  );

  const macroTargetPercentages = useMemo(
    () => getMacroTargetPercentages(currentTarget),
    [currentTarget]
  );

  const maxWeeklyCal = useMemo(
    () => Math.max(...weeklyNetTotals.map((w) => Math.max(w.calories, 0)), targetCalories ?? 0, 1),
    [weeklyNetTotals, targetCalories]
  );

  const weeklyAverage = useMemo(
    () => getWeeklyAverageCalories(weeklyNetTotals.map((w) => w.calories)),
    [weeklyNetTotals]
  );
  const weeklyTargetDelta = targetCalories !== null ? weeklyAverage - targetCalories : null;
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

  const activeLibraryCountryFilterCode = libraryCountryFilterEnabled ? countryCode : null;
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

  const libraryLocalSections = useMemo(() => {
    const localQuery = debouncedLibraryFoodQuery;
    if (!localQuery.trim()) {
      const promotedFoods = promotedRecentAndFrequentFoods(recentFoods, frequentFoods);
      return [
        {
          sourceId: 'my-foods' as const,
          title: 'Recent and frequent foods',
          foods: promotedFoods.filter(
            (food) =>
              !hiddenRecentFoodIdSet.has(food.id) &&
              foodMatchesCountryFilter(food, activeLibraryCountryFilterCode)
          ),
          status: 'ready' as const,
          message: null,
        },
      ];
    }

    return unifiedFoodSearchService.getLocalSections({
      query: localQuery,
      personalFoods: searchFoods(localQuery, libraryFoodResultLimit),
      usageStats: visibleRecentUsageStats,
      userCountryCode: countryCode,
      countryFilterCode: activeLibraryCountryFilterCode,
      maxLocalResults: libraryFoodResultLimit,
    });
  }, [
    activeLibraryCountryFilterCode,
    debouncedLibraryFoodQuery,
    countryCode,
    frequentFoods,
    foods,
    hiddenRecentFoodIds,
    hiddenRecentFoodIdSet,
    libraryFoodResultLimit,
    recentFoods,
    searchFoods,
    visibleRecentUsageStats,
  ]);
  const librarySearchSections = useMemo(
    () =>
      libraryNetworkSections.some(isSearchResultSection)
        ? libraryNetworkSections
        : [...libraryLocalSections, ...libraryNetworkSections],
    [libraryLocalSections, libraryNetworkSections]
  );
  const filteredLibrarySearchSections = useMemo<FoodSearchSection[]>(
    () =>
      librarySearchSections.map((section) => ({
        ...section,
        foods: sortLibraryFoods(
          section.foods.filter((food) =>
            foodMatchesLibraryFilters(food, libraryFoodCategoryFilter, libraryFoodSourceFilter)
          ),
          libraryFoodSort,
          visibleRecentUsageStats
        ),
      })),
    [
      libraryFoodCategoryFilter,
      libraryFoodSort,
      libraryFoodSourceFilter,
      librarySearchSections,
      visibleRecentUsageStats,
    ]
  );
  const libraryResultCount = useMemo(
    () => filteredLibrarySearchSections.reduce((sum, section) => sum + section.foods.length, 0),
    [filteredLibrarySearchSections]
  );
  const trimmedLibraryFoodQuery = libraryFoodQuery.trim();
  const isLibrarySearchSettling = trimmedLibraryFoodQuery !== debouncedLibraryFoodQuery.trim();
  const showLibrarySearchEmptyState =
    trimmedLibraryFoodQuery.length > 0 &&
    !isLibrarySearchSettling &&
    !librarySearchLoading &&
    !librarySearchError &&
    libraryResultCount === 0;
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
      ...(libraryFoodSourceFilter !== 'all'
        ? [
            {
              id: 'source',
              label: FOOD_LIBRARY_SOURCE_FILTER_LABELS[libraryFoodSourceFilter],
              onClear: () => setLibraryFoodSourceFilter('all' as const),
            },
          ]
        : []),
      ...(libraryCountryFilterEnabled && countryCode
        ? [
            {
              id: 'country',
              label: `${countryCode} only`,
              onClear: () => setLibraryCountryFilterEnabled(false),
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
    [
      countryCode,
      libraryCountryFilterEnabled,
      libraryFoodCategoryFilter,
      libraryFoodSort,
      libraryFoodSourceFilter,
    ]
  );
  const libraryActiveFilterCount = libraryActiveFilterChips.length;
  const libraryFilterToggleLabel = libraryFoodFilterToggleLabel(libraryActiveFilterCount);
  const showLibraryOnlineSearchButton =
    trimmedLibraryFoodQuery.length > 0 && libraryFoodSourceFilter !== 'bundled';
  const selectedLibraryFoodDataQuality = selectedLibraryFood
    ? foodDataQualityLabel(selectedLibraryFood)
    : null;
  const libraryFoodPreviewCalories =
    selectedLibraryFood && libraryFoodQuantity && !isNaN(parseFloat(libraryFoodQuantity))
      ? libraryServingGramsPerUnit != null
        ? Math.round(
            (selectedLibraryFood.caloriesPer100g *
              parseFloat(libraryFoodQuantity) *
              libraryServingGramsPerUnit) /
              100
          )
        : servingCalories(selectedLibraryFood, parseFloat(libraryFoodQuantity), libraryFoodUnit)
      : null;

  const filteredPickerFoods = useMemo(
    () => searchFoods(pickerQuery, FOOD_SEARCH_PAGE_SIZE),
    [pickerQuery, searchFoods]
  );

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

    const label = quickForm.label.trim() || 'Quick add';
    const now = new Date().toISOString();
    const foodId = generateId();

    const food: Food = {
      id: foodId,
      name: label,
      caloriesPer100g: preferredEnergyInputToKcal(enteredEnergy, units),
      proteinPer100g: 0,
      carbsPer100g: 0,
      fatPer100g: 0,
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
    } catch (error) {
      showDatabaseError(error, 'Could not save quick add. Please try again.');
      return;
    }
    setShowQuickAddModal(false);
    setQuickForm({ calories: '', label: '', mealType: 'snack' });
  }

  function openQuickAddModal(mealType: MealType = 'snack') {
    setQuickForm((current) => ({ ...current, mealType }));
    setShowQuickAddModal(true);
  }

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
      loadWeeklyBurnData(selectedDate);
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
        loadWeeklyBurnData(selectedDate);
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

  const openFoodSearchModal = useCallback((mealType: MealType = 'breakfast') => {
    setShowAddModal(false);
    setSelectedLibraryFood(null);
    setLibraryFoodQuantity(defaultServingInputString({ servingSizeG: null }));
    setLibraryFoodUnit('g');
    setLibraryFoodMealType(mealType);
    setLibraryFoodQuery('');
    setDebouncedLibraryFoodQuery('');
    setLibraryNetworkSections([]);
    setLibrarySearchLoading(false);
    setLibrarySearchError(null);
    setLibraryCountryFilterEnabled(false);
    setLibraryFoodCategoryFilter(null);
    setLibraryFoodSourceFilter('all');
    setLibraryFoodSort('best');
    setShowLibrarySortMenu(false);
    setShowLibraryFilters(false);
    setRevealedLibrarySourceFoodId(null);
    setShowLibraryFoodModal(true);
  }, []);

  function openManualFoodModal() {
    setShowLibraryFoodModal(false);
    setShowAddModal(true);
  }

  useEffect(() => {
    if (params.quickAdd === '1' && !openedQuickAddLink.current) {
      openedQuickAddLink.current = true;
      openFoodSearchModal();
    }
  }, [openFoodSearchModal, params.quickAdd]);

  const updateAddRadialHover = useCallback((event: GestureResponderEvent) => {
    const localPoint = getGestureLocalPoint(event);
    const nextAction = localPoint ? getAddRadialActionFromFabPoint(localPoint) : null;

    addRadialActiveActionRef.current = nextAction;
    setAddRadialActiveAction(nextAction);
    return nextAction;
  }, []);

  const updateAddRadialHoverAtPoint = useCallback((pageX: number, pageY: number) => {
    const windowSize = Dimensions.get('window');
    const nextAction = getAddRadialActionFromPoint({ pageX, pageY, ...windowSize });

    addRadialActiveActionRef.current = nextAction;
    setAddRadialActiveAction(nextAction);
    return nextAction;
  }, []);

  const closeAddRadialMenu = useCallback(() => {
    addRadialMenuOpenRef.current = false;
    addRadialActiveActionRef.current = null;
    setShowAddRadialMenu(false);
    setAddRadialActiveAction(null);
  }, []);

  const openAddRadialMenuAtPoint = useCallback(
    (pageX: number, pageY: number) => {
      suppressNextAddButtonPressRef.current = true;
      addRadialMenuOpenRef.current = true;
      setShowAddRadialMenu(true);
      updateAddRadialHoverAtPoint(pageX, pageY);
    },
    [updateAddRadialHoverAtPoint]
  );

  const performAddRadialAction = useCallback(
    (action: AddRadialAction | null) => {
      closeAddRadialMenu();
      setTimeout(() => {
        suppressNextAddButtonPressRef.current = false;
      }, 0);

      if (action === 'quick_add') {
        openQuickAddModal();
      } else if (action === 'quick_add_meal') {
        openEatAgainModal();
      } else if (action === 'scan') {
        void openBarcodeScanner();
      } else if (action === 'exercise') {
        openExerciseModal();
      }
    },
    [
      closeAddRadialMenu,
      openBarcodeScanner,
      openEatAgainModal,
      openExerciseModal,
      openQuickAddModal,
    ]
  );

  const handleAddButtonLongPress = useCallback(
    (event: GestureResponderEvent) => {
      if (Platform.OS === 'web' && addRadialMenuOpenRef.current) return;

      if (Platform.OS !== 'web') {
        suppressNextAddButtonPressRef.current = true;
        addRadialMenuOpenRef.current = true;
        setShowAddRadialMenu(true);
        updateAddRadialHover(event);
        return;
      }

      const point = getGesturePagePoint(event);
      if (point) {
        openAddRadialMenuAtPoint(point.pageX, point.pageY);
      } else {
        suppressNextAddButtonPressRef.current = true;
        addRadialMenuOpenRef.current = true;
        setShowAddRadialMenu(true);
        updateAddRadialHover(event);
      }

      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const handleMouseMove = (mouseEvent: MouseEvent) => {
          const elementAction = getWebAddRadialActionFromPoint(
            mouseEvent.clientX,
            mouseEvent.clientY
          );

          if (elementAction) {
            addRadialActiveActionRef.current = elementAction;
            setAddRadialActiveAction(elementAction);
          } else {
            updateAddRadialHoverAtPoint(mouseEvent.clientX, mouseEvent.clientY);
          }
        };
        const handleMouseUp = (mouseEvent: MouseEvent) => {
          document.removeEventListener('mousemove', handleMouseMove);
          const releaseAction =
            getWebAddRadialActionFromPoint(mouseEvent.clientX, mouseEvent.clientY) ??
            updateAddRadialHoverAtPoint(mouseEvent.clientX, mouseEvent.clientY);
          performAddRadialAction(releaseAction);
        };

        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp, { once: true });
      }
    },
    [
      openAddRadialMenuAtPoint,
      performAddRadialAction,
      updateAddRadialHover,
      updateAddRadialHoverAtPoint,
    ]
  );

  const handleAddButtonWebMouseDown = useCallback(
    (event: { nativeEvent?: MouseEvent }) => {
      if (Platform.OS !== 'web' || typeof document === 'undefined') return;

      const mouseEvent = event.nativeEvent;
      if (!mouseEvent || mouseEvent.button !== 0) return;

      let didOpenMenu = false;

      const clearLongPressTimeout = () => {
        if (webAddRadialLongPressTimeoutRef.current) {
          clearTimeout(webAddRadialLongPressTimeoutRef.current);
          webAddRadialLongPressTimeoutRef.current = null;
        }
      };
      const cleanup = () => {
        clearLongPressTimeout();
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
      const updateHoverFromMouse = (nextMouseEvent: MouseEvent) => {
        const elementAction = getWebAddRadialActionFromPoint(
          nextMouseEvent.clientX,
          nextMouseEvent.clientY
        );

        if (elementAction) {
          addRadialActiveActionRef.current = elementAction;
          setAddRadialActiveAction(elementAction);
        } else {
          updateAddRadialHoverAtPoint(nextMouseEvent.clientX, nextMouseEvent.clientY);
        }
      };
      function handleMouseMove(nextMouseEvent: MouseEvent) {
        if (didOpenMenu) {
          updateHoverFromMouse(nextMouseEvent);
        }
      }
      function handleMouseUp(nextMouseEvent: MouseEvent) {
        cleanup();

        if (!didOpenMenu) return;

        const releaseAction =
          getWebAddRadialActionFromPoint(nextMouseEvent.clientX, nextMouseEvent.clientY) ??
          updateAddRadialHoverAtPoint(nextMouseEvent.clientX, nextMouseEvent.clientY);
        performAddRadialAction(releaseAction);
      }

      clearLongPressTimeout();
      webAddRadialLongPressTimeoutRef.current = setTimeout(() => {
        if (addRadialMenuOpenRef.current) return;

        didOpenMenu = true;
        openAddRadialMenuAtPoint(mouseEvent.clientX, mouseEvent.clientY);
      }, 350);

      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    },
    [openAddRadialMenuAtPoint, performAddRadialAction, updateAddRadialHoverAtPoint]
  );

  const handleAddButtonPressMove = useCallback(
    (event: GestureResponderEvent) => {
      if (addRadialMenuOpenRef.current) {
        updateAddRadialHover(event);
      }
    },
    [updateAddRadialHover]
  );

  const handleAddButtonPressOut = useCallback(
    (event: GestureResponderEvent) => {
      if (Platform.OS === 'web') return;
      if (!addRadialMenuOpenRef.current) return;

      performAddRadialAction(updateAddRadialHover(event));
    },
    [performAddRadialAction, updateAddRadialHover]
  );

  const handleAddRadialOptionPress = useCallback(
    (action: AddRadialAction) => {
      performAddRadialAction(action);
    },
    [performAddRadialAction]
  );

  const handleAddButtonPress = useCallback(() => {
    if (suppressNextAddButtonPressRef.current) {
      suppressNextAddButtonPressRef.current = false;
      return;
    }

    openFoodSearchModal();
  }, [openFoodSearchModal]);

  async function searchLibraryNetworkFoods(searchTerm: string, runId = ++librarySearchRun.current) {
    setLibrarySearchLoading(true);
    setLibrarySearchError(null);
    const existingLocalSections = unifiedFoodSearchService.getLocalSections({
      query: searchTerm,
      personalFoods: searchFoods(searchTerm, libraryFoodResultLimit),
      usageStats,
      userCountryCode: countryCode,
      countryFilterCode: activeLibraryCountryFilterCode,
      maxLocalResults: libraryFoodResultLimit,
    });
    try {
      const result = await unifiedFoodSearchService.searchNetworkSections(
        searchTerm,
        true,
        existingLocalSections.flatMap((section) => section.foods),
        usageStats,
        countryCode,
        activeLibraryCountryFilterCode
      );
      if (runId === librarySearchRun.current) {
        setLibraryNetworkSections(result.sections);
        setLibrarySearchError(getFoodSearchRetryMessage(result.sections));
      }
    } catch {
      if (runId === librarySearchRun.current) {
        setLibraryNetworkSections([]);
        setLibrarySearchError(
          'Food search is unavailable right now. Check your connection and retry.'
        );
      }
    } finally {
      if (runId === librarySearchRun.current) {
        setLibrarySearchLoading(false);
      }
    }
  }

  function handleLibraryCountryFilterChange(enabled: boolean) {
    setLibraryCountryFilterEnabled(enabled);
    setSelectedLibraryFood(null);
    setRevealedLibrarySourceFoodId(null);
    setLibraryNetworkSections([]);
    ++librarySearchRun.current;
  }

  function handleLibraryCategoryFilterChange(category: FoodLibraryCategory) {
    setLibraryFoodCategoryFilter((current) => (current === category ? null : category));
    setSelectedLibraryFood(null);
    setRevealedLibrarySourceFoodId(null);
  }

  function handleLibrarySourceFilterChange(sourceFilter: FoodLibrarySourceFilter) {
    setLibraryFoodSourceFilter(sourceFilter);
    setSelectedLibraryFood(null);
    setRevealedLibrarySourceFoodId(null);
  }

  function handleLibrarySortChange(sort: FoodLibrarySort) {
    setLibraryFoodSort(sort);
    setShowLibrarySortMenu(false);
  }

  function clearLibraryFoodFilters() {
    setLibraryFoodCategoryFilter(null);
    setLibraryFoodSourceFilter('all');
    setLibraryFoodSort('best');
    setLibraryCountryFilterEnabled(false);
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
    ++librarySearchRun.current;
    if (value.trim()) {
      setLibrarySearchLoading(false);
      setLibrarySearchError(null);
      setLibraryNetworkSections([]);
    } else {
      setLibrarySearchLoading(false);
      setLibrarySearchError(null);
      setLibraryNetworkSections([]);
    }
  }

  function submitLibraryFoodSearch() {
    const submittedQuery = submittedFoodSearchQuery(libraryFoodQuery);
    if (
      !submittedQuery ||
      selectedLibraryFood ||
      !showLibraryFoodModal ||
      libraryFoodSourceFilter === 'bundled'
    ) {
      return;
    }
    searchLibraryNetworkFoods(submittedQuery);
  }

  function dismissRecentFood(food: Food) {
    try {
      hideRecentFood(food.id);
    } catch (error) {
      showDatabaseError(error, 'Could not remove this food from recent foods.');
    }
  }

  async function openBarcodeScanner() {
    setManualBarcodeInput('');
    setBarcodeScannerError(null);
    setBarcodeScanned(false);

    if (Platform.OS === 'web') {
      setBarcodeScannerError(
        'Camera barcode scanning is not supported on web. Enter the barcode number instead.'
      );
      setShowBarcodeScanner(true);
      return;
    }

    try {
      const permission = cameraPermission?.granted
        ? cameraPermission
        : await requestCameraPermission();
      if (!permission.granted) {
        setBarcodeScannerError(
          'Camera permission is needed to scan barcodes. Enter the barcode number instead.'
        );
      }
    } catch {
      setBarcodeScannerError(
        'Camera is unavailable on this device. Enter the barcode number instead.'
      );
    }

    setShowBarcodeScanner(true);
  }

  function closeBarcodeScanner() {
    setShowBarcodeScanner(false);
    setBarcodeLookupLoading(false);
    setBarcodeScanned(false);
  }

  function showBarcodeLookupResult(food: Food, barcode: string) {
    const isBranded = food.source === 'branded_database' || food.source === 'openfoodfacts';
    setSelectedLibraryFood(null);
    setLibraryFoodQuery(barcode);
    setDebouncedLibraryFoodQuery(barcode);
    setLibraryFoodResultLimit(FOOD_SEARCH_PAGE_SIZE);
    setLibrarySearchError(null);
    setLibrarySearchLoading(false);
    setLibraryNetworkSections([
      {
        sourceId: isBranded ? 'branded-foods' : 'generic-foods',
        title: isBranded ? 'Branded foods' : 'Generic foods',
        foods: [food],
        status: 'ready',
        message: null,
      },
    ]);
    setShowBarcodeScanner(false);
  }

  async function lookupBarcode(barcode: string) {
    const code = barcode.replace(/\D/g, '');
    if (!code) {
      setBarcodeScannerError('Enter a barcode number.');
      setBarcodeScanned(false);
      return;
    }

    setBarcodeLookupLoading(true);
    setBarcodeScannerError(null);
    try {
      const result = await unifiedFoodSearchService.findByBarcode(code, findFoodByBarcode);
      if (!result) {
        setBarcodeScannerError('No food found for that barcode.');
        setBarcodeScanned(false);
        return;
      }

      showBarcodeLookupResult(result, code);
      setManualBarcodeInput('');
    } catch {
      setBarcodeScannerError('Barcode lookup is unavailable. Check your connection and try again.');
      setBarcodeScanned(false);
    } finally {
      setBarcodeLookupLoading(false);
    }
  }

  function handleBarcodeScanned(result: BarcodeScanningResult) {
    if (barcodeScanned || barcodeLookupLoading) return;
    setBarcodeScanned(true);
    void lookupBarcode(result.data);
  }

  function clearLibrarySourceRevealTimer() {
    if (librarySourceRevealTimer.current) {
      clearTimeout(librarySourceRevealTimer.current);
      librarySourceRevealTimer.current = null;
    }
  }

  function scheduleLibrarySourceReveal(foodId: string) {
    clearLibrarySourceRevealTimer();
    librarySourceRevealTimer.current = setTimeout(() => {
      setRevealedLibrarySourceFoodId(foodId);
      librarySourceRevealTimer.current = null;
    }, 350);
  }

  function renderLibraryFoodSearchRow(
    food: Food,
    idx: number,
    options: { canDismissRecent?: boolean } = {}
  ) {
    const displayBrand = brandedFoodDisplayBrand(food);
    return (
      <TouchableOpacity
        key={food.id}
        onPress={() => selectLibraryFood(food)}
        onPressIn={() => scheduleLibrarySourceReveal(food.id)}
        onPressOut={clearLibrarySourceRevealTimer}
        onFocus={() => setRevealedLibrarySourceFoodId(food.id)}
        onLongPress={() => setRevealedLibrarySourceFoodId(food.id)}
        delayLongPress={350}
        className={`flex-row items-center px-4 py-1.5${idx > 0 ? ' border-t border-gray-100 dark:border-gray-700' : ''}`}
        activeOpacity={0.6}
        accessibilityLabel={`Select ${food.name}`}
        accessibilityRole="button"
      >
        <View className="flex-1 mr-3">
          <Text className="text-gray-900 dark:text-gray-50 font-medium" numberOfLines={1}>
            {food.name}
          </Text>
          {displayBrand && (
            <Text className="text-gray-500 dark:text-gray-400 text-xs mt-0.5" numberOfLines={1}>
              {displayBrand}
            </Text>
          )}
          <Text className="text-xs text-gray-400 mt-0.5" numberOfLines={1}>
            {foodSearchNutritionSummary(food, units)}
          </Text>
          <FoodSourceReveal food={food} visible={revealedLibrarySourceFoodId === food.id} />
        </View>
        <Text className="text-emerald-500 text-sm">
          {foodMap.has(food.id) || findSavedFoodMatch(food, foods) ? 'Add' : 'Import'}
        </Text>
        {options.canDismissRecent && (
          <TouchableOpacity
            onPress={(event) => {
              event.stopPropagation();
              dismissRecentFood(food);
            }}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            className="ml-3"
            accessibilityRole="button"
            accessibilityLabel={`Remove ${food.name} from recent foods`}
          >
            <Ionicons name="close-circle" size={18} color={isDark ? '#9ca3af' : '#6b7280'} />
          </TouchableOpacity>
        )}
      </TouchableOpacity>
    );
  }

  function selectLibraryFood(food: Food) {
    Keyboard.dismiss();
    setLibrarySearchLoading(false);
    clearLibrarySourceRevealTimer();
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
      setSelectedLibraryFood(foodForServing);
      setLibraryFoodUnit(selectedOption.unit);
      setLibraryServingOptionKey(selectedOption.key);
      setLibraryServingGramsPerUnit(selectedOption.gramsPerUnit ?? null);
      setLibraryFoodQuantity(
        rememberedOption && lastServing?.servingQuantity != null
          ? formatServingQuantity(lastServing.servingQuantity)
          : lastServing
            ? formatServingQuantity(
                selectedOption.gramsPerUnit != null
                  ? lastServing.quantityG / selectedOption.gramsPerUnit
                  : lastServing.quantityG
              )
            : '1'
      );
      return;
    }
    const servingUnit = lastServing?.servingUnit ?? defaultServingUnit(foodForServing);
    setSelectedLibraryFood(foodForServing);
    setLibraryFoodUnit(servingUnit);
    setLibraryServingOptionKey(servingUnit);
    setLibraryServingGramsPerUnit(null);
    setLibraryFoodQuantity(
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
          : defaultServingInputString(foodForServing)
    );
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
    setEditingEntry(entry);
    setEditQuantity(
      entry.servingQuantity != null ? entry.servingQuantity.toString() : entry.quantityG.toString()
    );
    setEditUnit(entry.servingUnit ?? 'g');
    setEditMealType(entry.mealType);
    setEditFoodId(entry.foodId);
    setEditFoodQuery('');
  }

  function closeEditModal() {
    setEditingEntry(null);
    setEditFoodId(null);
    setEditFoodQuery('');
  }

  function handleSaveEdit() {
    if (!editingEntry) return;
    const servingQuantity = parseFloat(editQuantity);
    const foodId = editFoodId;
    if (isNaN(servingQuantity) || servingQuantity <= 0) return;
    if (!foodId || !foodMap.has(foodId)) return;
    const food = foodMap.get(foodId)!;
    const quantityG = servingQuantityToGrams({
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

  const editFood = editFoodId ? foodMap.get(editFoodId) : undefined;
  const editPreviewCalories =
    editFood && editQuantity && !isNaN(parseFloat(editQuantity))
      ? servingCalories(editFood, parseFloat(editQuantity), editUnit)
      : null;
  const filteredEditFoods = useMemo(() => {
    if (!editingEntry) return [];
    const normalizedQuery = editFoodQuery.trim().toLowerCase();
    if (!normalizedQuery && editFood) {
      const nameSearchTerms = editFood.name
        .split(/[^a-z0-9]+/i)
        .filter((token) => token.length >= 3)
        .sort((a, b) => b.length - a.length)
        .slice(0, 3);
      const candidatesById = new Map([[editFood.id, editFood]]);
      for (const query of [...nameSearchTerms, editFood.brandName].filter(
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
      return rankSimilarFoods([...candidatesById.values()], editFood, usageStats, countryCode, {
        limit: EDIT_SIMILAR_FOOD_LIMIT,
      });
    }
    if (!normalizedQuery) return searchFoods('', EDIT_SIMILAR_FOOD_LIMIT);
    return searchFoods(editFoodQuery, EDIT_SIMILAR_FOOD_LIMIT);
  }, [countryCode, editFood, editFoodQuery, editingEntry, searchFoods, usageStats]);

  function openEatAgainModal(filterType: EatAgainFilterType = 'all') {
    setEatAgainStep('pick');
    setEatAgainFilterType(filterType);
    setShowEatAgainModal(true);
  }

  function selectGroupToRepeat(group: RecentMealGroup) {
    const selection = buildGroupToRepeatSelection(group);
    setEatAgainItems(selection.items);
    setEatAgainTargetMealType(selection.targetMealType);
    setEatAgainStep(selection.step);
    setShowEatAgainModal(true);
  }

  function handleConfirmEatAgain() {
    const now = new Date().toISOString();
    const entriesToAdd = buildEatAgainEntries({
      items: eatAgainItems,
      selectedDate,
      targetMealType: eatAgainTargetMealType,
      now,
      generateId,
    });
    if (entriesToAdd.length === 0) return;
    try {
      for (const newEntry of entriesToAdd) {
        addEntry(newEntry);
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
    setLogComboItems(scaleAdjustableMealItems(combo.items, 1));
    setLogComboQuantityDrafts({});
    setLogComboMealType('breakfast');
    setMealCombosStep('log');
    setShowMealCombosModal(true);
  }

  function openLogComboForMeal(combo: EnrichedCombo, mealType: MealType) {
    setLogComboId(combo.id);
    setLogComboServings('1');
    setLogComboItems(scaleAdjustableMealItems(combo.items, 1));
    setLogComboQuantityDrafts({});
    setLogComboMealType(mealType);
    setMealCombosStep('log');
  }

  function handleLogCombo() {
    if (!logCombo) return;
    const itemsToLog = logComboItems.map((item, index) => ({
      ...item,
      quantityStr: logComboQuantityDrafts[index] ?? item.quantityStr,
    }));
    if (!isLogComboServingsValid() || !hasValidMealTemplateItemQuantities(itemsToLog)) return;
    const now = new Date().toISOString();
    for (const item of itemsToLog) {
      const quantityG = adjustableMealItemToGrams(item);
      if (quantityG == null || quantityG === 0) continue;
      try {
        addEntry({
          id: generateId(),
          foodId: item.food.id,
          date: selectedDate,
          mealType: logComboMealType,
          quantityG,
          servingQuantity: parseFloat(item.quantityStr),
          servingUnit: item.unit,
          createdAt: now,
        });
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
    setLogComboItems(scaleAdjustableMealItems(logCombo.items, servings));
    setLogComboQuantityDrafts({});
  }

  function isLogComboServingsValid() {
    return isValidMealTemplateServingCount(logComboServings);
  }

  function areLogComboItemsValid() {
    return hasValidMealTemplateItemQuantities(logComboItems);
  }

  function commitLogComboQuantity(index: number) {
    const draft = logComboQuantityDrafts[index];
    if (draft == null) return;
    setLogComboItems((items) =>
      items.map((item, itemIndex) => (itemIndex === index ? { ...item, quantityStr: draft } : item))
    );
    setLogComboQuantityDrafts((drafts) => {
      const nextDrafts = { ...drafts };
      delete nextDrafts[index];
      return nextDrafts;
    });
  }

  function openEditCombo(combo: EnrichedCombo | null) {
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
    } catch (error) {
      showDatabaseError(error, 'Could not save suggestion. Please try again.');
    }
  }

  const isDiarySwipeBlocked =
    showAddModal ||
    showExerciseModal ||
    showLibraryFoodModal ||
    showQuickAddModal ||
    showDatePickerModal ||
    showEatAgainModal ||
    showMealCombosModal ||
    selectedBurnDetails !== null ||
    editingEntry !== null ||
    editingBurnEntry !== null;

  const animateProgrammaticDayTransition = useCallback(
    (offset: -1 | 1) => {
      dayTransitionOpacity.stopAnimation();
      dayTransitionTranslateX.stopAnimation();
      dayTransitionOpacity.setValue(0.86);
      dayTransitionTranslateX.setValue(offset > 0 ? 18 : -18);

      Animated.parallel([
        Animated.timing(dayTransitionOpacity, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(dayTransitionTranslateX, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();
    },
    [dayTransitionOpacity, dayTransitionTranslateX]
  );

  const resetDayDragAnimation = useCallback(() => {
    Animated.parallel([
      Animated.timing(dayTransitionOpacity, {
        toValue: 1,
        duration: DAY_SWIPE_ENTER_MS,
        useNativeDriver: true,
      }),
      Animated.timing(dayTransitionTranslateX, {
        toValue: 0,
        duration: DAY_SWIPE_ENTER_MS,
        useNativeDriver: true,
      }),
    ]).start(() => {
      daySwipeInProgress.current = false;
    });
  }, [dayTransitionOpacity, dayTransitionTranslateX]);

  const completeDaySwipeTransition = useCallback(
    (offset: -1 | 1) => {
      if (daySwipeInProgress.current) return;
      daySwipeInProgress.current = true;

      const exitDistance = Math.min(360, Math.max(180, Dimensions.get('window').width * 0.55));
      const exitX = offset > 0 ? -exitDistance : exitDistance;
      const enterX = offset > 0 ? DAY_SWIPE_ENTER_DISTANCE : -DAY_SWIPE_ENTER_DISTANCE;
      const nextDate = dateOffset(selectedDate, offset);

      Animated.timing(dayTransitionTranslateX, {
        toValue: exitX,
        duration: DAY_SWIPE_SETTLE_MS,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) {
          daySwipeInProgress.current = false;
          return;
        }

        navigateToDate(nextDate, { showLoading: false });
        dayTransitionTranslateX.setValue(enterX);
        dayTransitionOpacity.setValue(0.92);

        Animated.parallel([
          Animated.timing(dayTransitionOpacity, {
            toValue: 1,
            duration: DAY_SWIPE_ENTER_MS,
            useNativeDriver: true,
          }),
          Animated.timing(dayTransitionTranslateX, {
            toValue: 0,
            duration: DAY_SWIPE_ENTER_MS,
            useNativeDriver: true,
          }),
        ]).start(() => {
          daySwipeInProgress.current = false;
        });
      });
    },
    [dayTransitionOpacity, dayTransitionTranslateX, navigateToDate, selectedDate]
  );

  const navigateToAdjacentDate = useCallback(
    (offset: -1 | 1) => {
      completeDaySwipeTransition(offset);
    },
    [completeDaySwipeTransition]
  );

  const navigateBackToToday = useCallback(() => {
    if (selectedDate === today) return;

    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    navigateToDate(today, { showLoading: false });
    animateProgrammaticDayTransition(selectedDate < today ? 1 : -1);
  }, [animateProgrammaticDayTransition, navigateToDate, selectedDate, today]);

  const openDatePicker = useCallback(() => {
    setShowDatePickerModal(true);
  }, []);

  const selectDateFromPicker = useCallback(
    (nextDate: string) => {
      setShowDatePickerModal(false);
      if (nextDate === selectedDate) return;

      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      prefetchDiaryScreenData(nextDate);
      navigateToDate(nextDate, { showLoading: false });
      animateProgrammaticDayTransition(nextDate > selectedDate ? 1 : -1);
    },
    [animateProgrammaticDayTransition, navigateToDate, prefetchDiaryScreenData, selectedDate]
  );

  const handleDaySwipe = useCallback(
    (dx: number, dy: number) => {
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);
      if (daySwipeInProgress.current) return;

      if (
        isDiarySwipeBlocked ||
        absDx < DAY_SWIPE_MIN_DISTANCE ||
        absDy > DAY_SWIPE_MAX_VERTICAL_DRIFT ||
        absDx < absDy * DAY_SWIPE_HORIZONTAL_RATIO
      ) {
        resetDayDragAnimation();
        return;
      }

      if (dx < 0) {
        completeDaySwipeTransition(1);
      } else {
        completeDaySwipeTransition(-1);
      }
    },
    [completeDaySwipeTransition, isDiarySwipeBlocked, resetDayDragAnimation]
  );

  const daySwipeResponder = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs -- PanResponder keeps internal refs; this factory does not read app refs during render.
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gestureState) => {
          const absDx = Math.abs(gestureState.dx);
          const absDy = Math.abs(gestureState.dy);
          return (
            !isDiarySwipeBlocked &&
            !daySwipeInProgress.current &&
            absDx > 24 &&
            absDy <= DAY_SWIPE_MAX_VERTICAL_DRIFT &&
            absDx >= absDy * DAY_SWIPE_HORIZONTAL_RATIO
          );
        },
        onPanResponderGrant: () => {
          dayTransitionTranslateX.stopAnimation();
          dayTransitionOpacity.stopAnimation();
          dayTransitionOpacity.setValue(1);
        },
        onPanResponderMove: (_event, gestureState) => {
          dayTransitionTranslateX.setValue(gestureState.dx);
        },
        onPanResponderRelease: (_event, gestureState) => {
          handleDaySwipe(gestureState.dx, gestureState.dy);
        },
        onPanResponderTerminate: resetDayDragAnimation,
      }),
    [
      dayTransitionOpacity,
      dayTransitionTranslateX,
      handleDaySwipe,
      isDiarySwipeBlocked,
      resetDayDragAnimation,
    ]
  );

  const handleDaySwipeWebMouseDown = useCallback(
    (event: {
      nativeEvent?: { clientX?: number; clientY?: number; pageX?: number; pageY?: number };
    }) => {
      if (Platform.OS !== 'web' || typeof document === 'undefined' || isDiarySwipeBlocked) return;

      const startX = event.nativeEvent?.clientX ?? event.nativeEvent?.pageX;
      const startY = event.nativeEvent?.clientY ?? event.nativeEvent?.pageY;
      if (typeof startX !== 'number' || typeof startY !== 'number') return;

      dayTransitionTranslateX.stopAnimation();
      dayTransitionOpacity.stopAnimation();
      dayTransitionOpacity.setValue(1);

      const handleMouseMove = (mouseEvent: MouseEvent) => {
        dayTransitionTranslateX.setValue(mouseEvent.clientX - startX);
      };

      const handleMouseUp = (mouseEvent: MouseEvent) => {
        document.removeEventListener('mousemove', handleMouseMove);
        handleDaySwipe(mouseEvent.clientX - startX, mouseEvent.clientY - startY);
      };

      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp, { once: true });
    },
    [dayTransitionOpacity, dayTransitionTranslateX, handleDaySwipe, isDiarySwipeBlocked]
  );

  const daySwipeWebMouseHandlers = useMemo<Record<string, unknown>>(
    () => (Platform.OS === 'web' ? { onMouseDown: handleDaySwipeWebMouseDown } : {}),
    [handleDaySwipeWebMouseDown]
  );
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
        className="px-4 pt-3 pb-4 border-b"
        style={{
          backgroundColor: isDark ? '#1f2937' : '#ffffff',
          borderBottomColor: isDark ? '#374151' : '#e5e7eb',
        }}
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
            accessibilityLabel="Open diary date picker"
          >
            <Text
              className="text-base font-semibold"
              style={{ color: isDark ? '#f9fafb' : '#1f2937' }}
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

        <View className="flex-row items-baseline">
          <Text
            className={`text-4xl font-bold ${targetStyle?.text ?? 'text-emerald-600'}`}
            testID="diary-current-energy-value"
          >
            {formatEnergyInputValue(totalCalories, units)}
          </Text>
          <Text className="text-base text-gray-400 ml-1" testID="diary-current-energy-unit">
            {energyUnitLabel(units)}
          </Text>
          <Text className="text-sm text-gray-400 ml-2">current</Text>
          {remainingStatusLabel !== null && targetStyle !== null && (
            <Text className={`text-sm ml-2 ${targetStyle.mutedText}`}>{remainingStatusLabel}</Text>
          )}
        </View>
        <View className="flex-row items-center mt-1">
          <Text className="text-xs" style={{ color: isDark ? '#d1d5db' : '#6b7280' }}>
            {formatEnergy(totalCalories, units)} intake
          </Text>
          <Text className="text-xs text-gray-300 dark:text-gray-500 mx-2">+</Text>
          <Text className="text-xs text-blue-500">
            {formatEnergy(totalBurnCalories, units)} exercise
          </Text>
          {hasExerciseRemainingAdjustment && (
            <Text className="text-xs text-blue-500 ml-2">adjusts remaining</Text>
          )}
        </View>

        {targetProgressBudgetLabel !== null && targetProgress !== null && targetStyle !== null && (
          <View className="mt-2">
            <View
              className="h-2 rounded-full overflow-hidden"
              style={{ backgroundColor: isDark ? '#374151' : '#f3f4f6' }}
            >
              <View
                className={`h-full rounded-full ${targetStyle.bar}`}
                style={{ width: `${Math.min(progress * 100, 100)}%` }}
              />
            </View>
            <View className="flex-row items-center justify-between mt-1">
              <View className={`border rounded-full px-2 py-0.5 ${targetStyle.badge}`}>
                <Text className={`text-xs font-semibold ${targetStyle.mutedText}`}>
                  {targetStyle.label}
                </Text>
              </View>
              <Text className="text-xs text-gray-400">
                {targetProgress.percent}% of {targetProgressBudgetLabel}
              </Text>
            </View>
          </View>
        )}

        <TouchableOpacity
          onPress={() => updateDiaryDetailsVisibility('toggle')}
          className="mt-3 items-center justify-center py-2"
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={showDiaryDetails ? 'Hide diary details' : 'Show diary details'}
          accessibilityHint={
            showDiaryDetails
              ? 'Drag up or tap to collapse diary details'
              : 'Drag down or tap to expand diary details'
          }
          accessibilityState={{ expanded: showDiaryDetails }}
          testID="diary-details-drag-bar"
          {...diaryDetailsDragResponder.panHandlers}
          {...diaryDetailsWebMouseHandlers}
        >
          <View
            className="h-1.5 w-20 rounded-full"
            style={{ backgroundColor: isDark ? '#4b5563' : '#d1d5db' }}
          />
        </TouchableOpacity>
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

      {showDiaryDetails && (
        <>
          {/* Weekly overview strip */}
          <View
            className="bg-white dark:bg-gray-800 border-b border-gray-100 dark:border-gray-700 px-3 py-2"
            testID="diary-weekly-details"
          >
            <View className="flex-row items-center justify-between px-1 mb-2">
              <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">
                Weekly average
              </Text>
              <Text className="text-xs text-gray-500 dark:text-gray-400">
                {formatEnergy(weeklyAverage, units)}/day
                {targetCalories !== null && (
                  <>
                    {' · '}
                    <Text
                      className={
                        weeklyTargetDelta !== null && weeklyTargetDelta > 0
                          ? 'text-red-500'
                          : 'text-emerald-600'
                      }
                    >
                      {weeklyTargetDelta !== null && weeklyTargetDelta > 0
                        ? `${formatEnergy(weeklyTargetDelta, units)} over`
                        : `${formatEnergy(Math.abs(weeklyTargetDelta ?? 0), units)} under`}
                    </Text>
                  </>
                )}
              </Text>
            </View>
            <View className="flex-row">
              {weeklyNetTotals.map(({ date, calories }) => {
                const isSelected = date === selectedDate;
                const barHeight = Math.round((Math.max(calories, 0) / maxWeeklyCal) * 28);
                const dailyTargetProgress =
                  targetCalories !== null
                    ? getCalorieTargetProgress(calories, targetCalories)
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
                    className="flex-1 items-center"
                    onPress={() => navigateToDate(date)}
                    activeOpacity={0.6}
                  >
                    <Text
                      className={`text-xs font-medium ${isSelected ? 'text-emerald-600' : 'text-gray-400'}`}
                    >
                      {dayLetter}
                    </Text>
                    <View
                      style={{ height: 28, width: 16 }}
                      className="bg-gray-100 dark:bg-gray-700 rounded-sm my-1 justify-end overflow-hidden"
                    >
                      {barHeight > 0 && (
                        <View
                          style={{ height: barHeight, width: '100%' }}
                          className={dailyBarClass}
                        />
                      )}
                    </View>
                    <Text
                      className={`text-xs ${isSelected ? 'text-emerald-600 font-semibold' : 'text-gray-300 dark:text-gray-500'}`}
                      numberOfLines={1}
                    >
                      {calories > 0 ? `${calories}` : '–'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Daily macro breakdown */}
          <View
            className="bg-white dark:bg-gray-800 border-b border-gray-100 dark:border-gray-700 px-4 py-3"
            testID="diary-macro-details"
          >
            <View className="flex-row items-center justify-between mb-2">
              <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">
                Macros
              </Text>
              {dailyMacroSummary.unknownEntries > 0 ? (
                <Text className="text-xs text-amber-600 dark:text-amber-300">
                  {formatMacroValue(dailyMacroSummary.unknownGrams)}g unknown
                </Text>
              ) : (
                <Text className="text-xs text-gray-400">
                  7-day avg {formatMacroLine(weeklyMacroAverages)}
                </Text>
              )}
            </View>

            {dailyMacroSummary.knownEntries === 0 ? (
              <View className="bg-amber-50 dark:bg-amber-950 border border-amber-100 dark:border-amber-900 rounded-xl px-3 py-3">
                <Text className="text-sm font-medium text-gray-700 dark:text-gray-200">
                  Unknown
                </Text>
                <Text className="text-xs text-amber-700 dark:text-amber-200 mt-0.5">
                  {formatMacroValue(dailyMacroSummary.unknownGrams)}g logged without macro data.
                </Text>
                <Text className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Add foods with protein, carbs, and fat to see known macros.
                </Text>
              </View>
            ) : (
              <>
                <View className="h-3 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden flex-row mb-3">
                  {MACRO_CONFIG.map((macro) => (
                    <View
                      key={macro.key}
                      className={macro.bg}
                      style={{ width: `${dailyMacroSummary.percentages[macro.key]}%` }}
                    />
                  ))}
                </View>
                <View className="flex-row">
                  {MACRO_CONFIG.map((macro, idx) => {
                    const target = currentTarget?.[macro.targetKey] ?? null;
                    const targetPct = macroTargetPercentages?.[macro.key] ?? null;
                    const targetMode = currentTarget?.macroTargetMode ?? 'grams';
                    const comparisonValue =
                      targetMode === 'grams'
                        ? comparableMacroTotals[macro.key]
                        : dailyMacroSummary.percentages[macro.key];
                    return (
                      <View key={macro.key} className={`flex-1${idx > 0 ? ' ml-2' : ''}`}>
                        <View className="flex-row items-center mb-0.5">
                          <View
                            className="w-2 h-2 rounded-full mr-1.5"
                            style={{ backgroundColor: macro.color }}
                          />
                          <Text className="text-xs text-gray-500 dark:text-gray-400 font-medium">
                            {macro.label}
                          </Text>
                        </View>
                        <Text className="text-base font-semibold text-gray-900 dark:text-gray-50">
                          {formatMacroValue(dailyMacroSummary.totals[macro.key])}g
                        </Text>
                        <Text className="text-xs text-gray-400">
                          {dailyMacroSummary.percentages[macro.key]}%
                          {targetMode === 'percentage' && targetPct !== null
                            ? ` · ${comparisonValue}% of ${targetPct}% target`
                            : target !== null
                              ? ` · ${formatMacroValue(comparisonValue)}/${formatMacroValue(target)}g target${targetPct !== null ? ` (${targetPct}%)` : ''}`
                              : ''}
                        </Text>
                      </View>
                    );
                  })}
                </View>
                {dailyMacroSummary.unknownEntries > 0 && (
                  <View className="bg-amber-50 dark:bg-amber-950 border border-amber-100 dark:border-amber-900 rounded-xl px-3 py-2.5 mt-3">
                    <View className="flex-row items-center justify-between">
                      <View className="flex-row items-center">
                        <View className="w-2 h-2 rounded-full mr-1.5 bg-amber-500" />
                        <Text className="text-xs text-amber-700 dark:text-amber-200 font-semibold">
                          Unknown
                        </Text>
                      </View>
                      <Text className="text-sm text-amber-800 dark:text-amber-100 font-semibold">
                        {formatMacroValue(dailyMacroSummary.unknownGrams)}g
                      </Text>
                    </View>
                    <Text className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      Excluded from macro totals
                      {currentTarget?.macroTargetMode === 'grams'
                        ? ' and split evenly for gram target comparison.'
                        : '.'}
                    </Text>
                  </View>
                )}
                <Text className="text-xs text-gray-400 mt-2">
                  7-day avg {formatMacroLine(weeklyMacroAverages)}
                </Text>
              </>
            )}
          </View>
        </>
      )}

      {/* Meal sections */}
      <Animated.View
        className="flex-1"
        testID="diary-day-swipe-area"
        style={{
          opacity: dayTransitionOpacity,
          transform: [{ translateX: dayTransitionTranslateX }],
        }}
        {...daySwipeResponder.panHandlers}
        {...daySwipeWebMouseHandlers}
      >
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 12, paddingBottom: 180 }}
          keyboardShouldPersistTaps="handled"
        >
          {diaryLoading && (
            <View className="py-4 items-center">
              <ActivityIndicator size="small" color="#10b981" />
              <Text className="text-gray-400 text-sm mt-2">Loading diary…</Text>
            </View>
          )}

          {showDiaryDetails && (
            <View className="mb-4">
              <View className="flex-row items-center justify-between mb-1.5 px-1">
                <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">
                  Saved Meals
                </Text>
                <TouchableOpacity
                  onPress={() => openMealCombosModal('edit')}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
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
            </View>
          )}

          {quickAddFoods.length > 0 && (
            <View className="mb-3" testID="quick-add-food-strip">
              <TouchableOpacity
                onPress={() => setShowQuickAddFoodStrip((visible) => !visible)}
                className="flex-row items-center justify-between mb-1.5 px-1 py-1"
                accessibilityRole="button"
                accessibilityLabel={`${showQuickAddFoodStrip ? 'Collapse' : 'Expand'} Quick Add`}
                accessibilityState={{ expanded: showQuickAddFoodStrip }}
              >
                <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">
                  Quick Add
                </Text>
                <Text className="text-xs text-emerald-500 font-semibold">
                  {showQuickAddFoodStrip ? 'Hide' : 'Show'}
                </Text>
              </TouchableOpacity>
              {showQuickAddFoodStrip && (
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
                          className={`flex-row items-center bg-white dark:bg-gray-800 rounded-full border border-gray-100 dark:border-gray-700 overflow-hidden${idx > 0 ? ' ml-2' : ''}`}
                          style={{ maxWidth: 180, minHeight: 34 }}
                        >
                          <TouchableOpacity
                            onPress={() => handleQuickAddFood(food)}
                            onLongPress={() => setRevealedQuickAddFood(food)}
                            className="px-3 py-1.5"
                            style={{ flexShrink: 1 }}
                            activeOpacity={0.6}
                            accessibilityRole="button"
                            accessibilityLabel={`Quick-add ${food.name}`}
                            accessibilityHint="Long press to show the full food name"
                          >
                            <Text
                              className="text-xs text-gray-900 dark:text-gray-50 font-semibold"
                              numberOfLines={1}
                            >
                              {food.name}
                            </Text>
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
              <View
                key={mealType}
                className="mb-4"
                testID={`meal-section-${mealType}`}
                style={{
                  position: 'relative',
                  zIndex: openMealActionMenu === mealType ? 30 : 0,
                }}
              >
                <View className="mb-1.5 px-1">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">
                      {MEAL_LABELS[mealType]}
                    </Text>
                    <View className="flex-row items-center justify-end flex-1 ml-3">
                      {mealMacroSummary.knownEntries > 0 && (
                        <Text className="text-xs text-gray-400 mr-3" numberOfLines={1}>
                          {formatMacroLine(mealMacroSummary.totals)}
                        </Text>
                      )}
                      {mealCalories > 0 && (
                        <Text className="text-xs text-gray-400">
                          {formatEnergy(mealCalories, units)}
                        </Text>
                      )}
                    </View>
                  </View>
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
                        setOpenMealActionMenu((current) => (current === mealType ? null : mealType))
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
                </View>

                <View className="bg-white dark:bg-gray-800 rounded-2xl overflow-hidden border border-gray-100 dark:border-gray-700">
                  {mealEntries.length === 0 ? (
                    <View className="px-4 py-3">
                      {recentGroupsForType.length === 0 ? (
                        <Text className="text-gray-300 dark:text-gray-500 text-sm text-center">
                          No entries yet
                        </Text>
                      ) : (
                        <>
                          <Text className="text-gray-300 dark:text-gray-500 text-sm text-center mb-3">
                            No entries yet
                          </Text>
                          {recentGroupsForType.slice(0, 2).map((group) => (
                            <TouchableOpacity
                              key={`${group.date}|${group.mealType}`}
                              onPress={() => selectGroupToRepeat(group)}
                              className="flex-row items-center bg-gray-50 dark:bg-gray-900 rounded-xl px-3 py-2.5 mb-2 border border-gray-100 dark:border-gray-700"
                              activeOpacity={0.6}
                              accessibilityLabel="Repeat this meal"
                            >
                              <View className="flex-1 mr-2">
                                <Text className="text-xs text-gray-400 mb-0.5">
                                  {formatDateLabel(group.date, today)}
                                </Text>
                                <Text
                                  className="text-sm text-gray-700 dark:text-gray-200"
                                  numberOfLines={1}
                                >
                                  {group.entries.map((e) => e.food.name).join(', ')}
                                </Text>
                              </View>
                              <Text className="text-xs text-gray-400 mr-2">
                                {formatEnergy(group.totalCalories, units)}
                              </Text>
                              <Text className="text-emerald-500 text-sm">↺</Text>
                            </TouchableOpacity>
                          ))}
                          {recentGroupsForType.length > 2 && (
                            <TouchableOpacity
                              onPress={() => openEatAgainModal(mealType)}
                              className="py-1"
                            >
                              <Text className="text-xs text-emerald-500 text-center">
                                {recentGroupsForType.length - 2} more recent{' '}
                                {MEAL_LABELS[mealType].toLowerCase()}s
                              </Text>
                            </TouchableOpacity>
                          )}
                        </>
                      )}
                    </View>
                  ) : (
                    mealEntries.map((e, idx) => (
                      <View
                        key={e.id}
                        className={`flex-row items-center px-4 py-3 ${idx > 0 ? 'border-t border-gray-100 dark:border-gray-700' : ''}`}
                      >
                        <TouchableOpacity
                          className="flex-1 flex-row items-center"
                          onPress={() => openEditModal(e)}
                          activeOpacity={0.6}
                          accessibilityLabel={`Edit ${e.food.name} diary entry`}
                          accessibilityRole="button"
                        >
                          <View className="flex-1 mr-3">
                            <Text
                              className="text-gray-900 dark:text-gray-50 font-medium"
                              numberOfLines={1}
                            >
                              {e.food.name}
                            </Text>
                            <Text className="text-gray-400 text-xs mt-0.5">
                              {formatServingAmount(e)} ·{' '}
                              {e.macros ? formatMacroLine(e.macros) : 'Macros unknown'}
                            </Text>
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
                    ))
                  )}
                </View>

                {openMealActionMenu === mealType && (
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
                    {enrichedCombos.length > 0 && (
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
                    )}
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

                {visibleSuggestions.length > 0 && (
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
              </View>
            );
          })}

          {/* Exercise */}
          <View className="mb-4">
            <View className="flex-row items-center justify-between mb-1.5 px-1">
              <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">
                Exercise
              </Text>
              {totalBurnCalories !== 0 && (
                <Text className="text-xs text-blue-500 font-medium">
                  {formatSignedEnergy(totalBurnCalories, units)}
                </Text>
              )}
            </View>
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
                  const burnDetails = getBurnDisplayDetails(entry, maintenanceCalories, units);
                  const canEditBurn = !burnDetails.isSyncedTotal;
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
                        onLongPress={() => setSelectedBurnDetails({ entry, details: burnDetails })}
                        activeOpacity={canEditBurn ? 0.6 : 1}
                        accessibilityLabel={
                          canEditBurn ? `Edit ${entry.name} exercise` : `${entry.name} details`
                        }
                        accessibilityRole="button"
                      >
                        <View className="flex-1 mr-3">
                          <Text
                            className="text-gray-900 dark:text-gray-50 font-medium"
                            numberOfLines={1}
                          >
                            {entry.name}
                          </Text>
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
          </View>
        </ScrollView>
      </Animated.View>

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
          <TouchableOpacity
            onPress={() => handleAddRadialOptionPress('quick_add')}
            accessibilityLabel="Quick add calories"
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
            <Text
              className={`text-xl font-bold ${
                addRadialActiveAction === 'quick_add' ? 'text-white' : 'text-emerald-500'
              }`}
            >
              ⚡
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => handleAddRadialOptionPress('quick_add_meal')}
            accessibilityLabel="Quick add meal"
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
              className={`text-lg font-bold ${
                addRadialActiveAction === 'quick_add_meal' ? 'text-white' : 'text-emerald-600'
              }`}
            >
              ↺
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => handleAddRadialOptionPress('exercise')}
            accessibilityLabel="Add exercise burn"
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
              className={`text-xl font-bold ${
                addRadialActiveAction === 'exercise' ? 'text-white' : 'text-blue-500'
              }`}
            >
              ↯
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => handleAddRadialOptionPress('scan')}
            accessibilityLabel="Scan product barcode"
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
              size={25}
              color={addRadialActiveAction === 'scan' ? '#ffffff' : '#14b8a6'}
            />
          </TouchableOpacity>
        </View>
      )}

      {/* Floating add button */}
      <Pressable
        onPress={handleAddButtonPress}
        onLongPress={handleAddButtonLongPress}
        onResponderMove={handleAddButtonPressMove}
        onPressOut={handleAddButtonPressOut}
        {...(Platform.OS === 'web'
          ? ({ onMouseDown: handleAddButtonWebMouseDown } as Record<string, unknown>)
          : {})}
        delayLongPress={350}
        pressRetentionOffset={{
          top: ADD_RADIAL_PRESS_RETENTION_OFFSET,
          left: ADD_RADIAL_PRESS_RETENTION_OFFSET,
          right: ADD_RADIAL_PRESS_RETENTION_OFFSET,
          bottom: ADD_RADIAL_PRESS_RETENTION_OFFSET,
        }}
        accessibilityLabel="Add food to diary"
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
        <Text className="text-white text-3xl font-light" style={{ lineHeight: 36 }}>
          +
        </Text>
        <View className="absolute top-2 right-2 flex-row">
          <View className="w-1 h-1 rounded-full bg-white opacity-90" />
          <View className="w-1 h-1 rounded-full bg-white opacity-90 ml-0.5" />
          <View className="w-1 h-1 rounded-full bg-white opacity-90 ml-0.5" />
        </View>
      </Pressable>

      {showDatePickerModal && (
        <DiaryDatePicker
          selectedDate={selectedDate}
          today={today}
          onDismiss={() => setShowDatePickerModal(false)}
          onSelect={selectDateFromPicker}
        />
      )}

      {/* Add Exercise modal */}
      <Modal
        visible={showExerciseModal}
        animationType="slide"
        transparent
        onRequestClose={closeExerciseModal}
      >
        <ModalKeyboardView>
          <TouchableOpacity
            style={modalKeyboardBackdropStyle}
            activeOpacity={1}
            onPress={closeExerciseModal}
          />
          <View className="bg-white dark:bg-gray-800 rounded-t-3xl px-5 pt-4 pb-10">
            <View className="w-10 h-1 bg-gray-300 rounded-full self-center mb-5" />
            <Text className="text-xl font-bold text-gray-900 dark:text-gray-50 mb-1">
              {editingBurnEntry ? 'Edit Exercise' : 'Add Exercise'}
            </Text>
            <Text className="text-sm text-gray-400 mb-5">
              {editingBurnEntry
                ? 'Update this exercise burn entry'
                : 'Log calorie burn without a fitness device'}
            </Text>

            <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-2">
              Preset
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-4">
              {EXERCISE_PRESETS.map((preset) => {
                const selected = exerciseForm.presetId === preset.id;
                return (
                  <TouchableOpacity
                    key={preset.id}
                    onPress={() => applyExercisePreset(preset)}
                    className={`rounded-xl px-3 py-2 mr-2 border ${
                      selected
                        ? 'bg-blue-500 border-blue-500'
                        : 'bg-gray-100 dark:bg-gray-700 border-gray-100 dark:border-gray-700'
                    }`}
                    accessibilityLabel={`Use ${preset.name} preset`}
                    accessibilityRole="button"
                  >
                    <Text
                      className={`text-sm font-semibold ${selected ? 'text-white' : 'text-gray-700 dark:text-gray-200'}`}
                    >
                      {preset.name}
                    </Text>
                    <Text className={`text-xs ${selected ? 'text-blue-100' : 'text-gray-400'}`}>
                      {formatEnergy(preset.caloriesPerHour, units)}/hr
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
              Exercise name
            </Text>
            <TextInput
              className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50 mb-4"
              placeholder="e.g. Evening walk"
              placeholderTextColor="#9ca3af"
              value={exerciseForm.name}
              onChangeText={(v) =>
                setExerciseForm((f) => ({ ...f, name: v, presetId: f.presetId }))
              }
              autoCapitalize="words"
              returnKeyType="next"
              accessibilityLabel="Exercise name input"
            />

            <View className="flex-row mb-6">
              <View className="flex-1 mr-2">
                <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
                  Duration
                </Text>
                <TextInput
                  className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50"
                  placeholder="30"
                  placeholderTextColor="#9ca3af"
                  value={exerciseForm.durationMinutes}
                  onChangeText={updateExerciseDuration}
                  keyboardType="number-pad"
                  accessibilityLabel="Exercise duration minutes input"
                />
              </View>
              <View className="flex-1 ml-2">
                <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
                  Calories burned
                </Text>
                <TextInput
                  className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50"
                  placeholder="150"
                  placeholderTextColor="#9ca3af"
                  value={exerciseForm.calories}
                  onChangeText={(v) =>
                    setExerciseForm((f) => ({ ...f, calories: v, presetId: null }))
                  }
                  keyboardType="number-pad"
                  accessibilityLabel="Calories burned input"
                />
              </View>
            </View>

            <TouchableOpacity
              onPress={handleAddExercise}
              className="bg-blue-500 rounded-xl py-4 items-center mb-3"
              accessibilityLabel={
                editingBurnEntry ? 'Save exercise changes' : 'Add exercise to diary'
              }
              accessibilityRole="button"
            >
              <Text className="text-white font-bold text-base">
                {editingBurnEntry ? 'Save changes' : 'Add exercise'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={closeExerciseModal} className="py-3 items-center">
              <Text className="text-gray-500 dark:text-gray-400">Cancel</Text>
            </TouchableOpacity>
          </View>
        </ModalKeyboardView>
      </Modal>

      <Modal
        visible={selectedBurnDetails !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedBurnDetails(null)}
      >
        <ModalKeyboardView>
          <TouchableOpacity
            style={modalKeyboardBackdropStyle}
            activeOpacity={1}
            onPress={() => setSelectedBurnDetails(null)}
          />
          <View
            className="bg-white dark:bg-gray-800 rounded-t-3xl px-5 pt-4 pb-10"
            style={[modalKeyboardSheetStyle, { maxHeight: EXERCISE_DETAILS_SHEET_MAX_HEIGHT }]}
          >
            <View className="w-10 h-1 bg-gray-300 rounded-full self-center mb-5" />
            <Text className="text-xl font-bold text-gray-900 dark:text-gray-50 mb-1">
              {selectedBurnDetails?.entry.name ?? 'Exercise details'}
            </Text>
            <Text className="text-sm text-gray-400 mb-5">
              {selectedBurnDetails?.details.isSyncedTotal
                ? 'TDEE offset calculation'
                : 'Exercise entry'}
            </Text>
            <ScrollView
              showsVerticalScrollIndicator
              nestedScrollEnabled
              style={{ maxHeight: exerciseDetailsBreakdownMaxHeight }}
              testID="exercise-details-breakdown-scroll"
            >
              {selectedBurnDetails &&
                formatBurnBreakdown(selectedBurnDetails.details).map((item) => (
                  <View
                    key={item.label}
                    className="flex-row justify-between py-3 border-b border-gray-100 dark:border-gray-700"
                  >
                    <Text className="text-sm text-gray-500 dark:text-gray-400 mr-4">
                      {item.label}
                    </Text>
                    <Text className="text-sm font-semibold text-gray-900 dark:text-gray-50 text-right flex-1">
                      {item.value}
                    </Text>
                  </View>
                ))}
              {selectedBurnDetails?.details.explanation && (
                <Text className="text-sm text-gray-500 dark:text-gray-400 mt-4">
                  {selectedBurnDetails.details.explanation}
                </Text>
              )}
            </ScrollView>
            <TouchableOpacity
              onPress={() => setSelectedBurnDetails(null)}
              className="bg-blue-500 rounded-xl py-4 items-center mt-6"
              accessibilityLabel="Close exercise details"
              accessibilityRole="button"
            >
              <Text className="text-white font-bold text-base">Done</Text>
            </TouchableOpacity>
          </View>
        </ModalKeyboardView>
      </Modal>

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
                    onPress={openBarcodeScanner}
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
                    <View className="flex-row items-center mb-2">
                      <Text className="text-xs text-gray-500 dark:text-gray-400 flex-1 mr-2">
                        Local results appear first.
                      </Text>
                      {showLibraryOnlineSearchButton && (
                        <TouchableOpacity
                          onPress={submitLibraryFoodSearch}
                          disabled={librarySearchLoading}
                          className={`rounded-lg px-3 py-1${librarySearchLoading ? ' bg-gray-300 dark:bg-gray-700' : ' bg-emerald-500'}`}
                          accessibilityRole="button"
                          accessibilityLabel="Search online food databases"
                        >
                          <Text className="text-white text-xs font-semibold">Search online</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      className="mb-2"
                      style={libraryFoodFilterStripStyle()}
                      contentContainerStyle={libraryFoodFilterStripContentStyle()}
                      testID="food-library-filter-strip"
                    >
                      {(['all'] as const).map((sourceFilter) => {
                        const selected = libraryFoodSourceFilter === sourceFilter;
                        return (
                          <TouchableOpacity
                            key={sourceFilter}
                            onPress={() => handleLibrarySourceFilterChange(sourceFilter)}
                            className={`rounded-full px-3 py-1 border${
                              selected
                                ? ' bg-gray-900 dark:bg-gray-50 border-gray-900 dark:border-gray-50'
                                : ' bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700'
                            }`}
                            accessibilityRole="button"
                            accessibilityLabel={`Show ${FOOD_LIBRARY_SOURCE_FILTER_LABELS[sourceFilter]} foods`}
                          >
                            <Text
                              className={`text-xs font-semibold${selected ? ' text-white dark:text-gray-900' : ' text-gray-700 dark:text-gray-200'}`}
                              numberOfLines={1}
                            >
                              {FOOD_LIBRARY_SOURCE_FILTER_LABELS[sourceFilter]}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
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
                      {(['bundled', 'openfoodfacts'] as const).map((sourceFilter) => {
                        const selected = libraryFoodSourceFilter === sourceFilter;
                        return (
                          <TouchableOpacity
                            key={sourceFilter}
                            onPress={() => handleLibrarySourceFilterChange(sourceFilter)}
                            className={`rounded-full px-3 py-1 border ml-2${
                              selected
                                ? ' bg-gray-900 dark:bg-gray-50 border-gray-900 dark:border-gray-50'
                                : ' bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700'
                            }`}
                            accessibilityRole="button"
                            accessibilityLabel={`Show ${FOOD_LIBRARY_SOURCE_FILTER_LABELS[sourceFilter]} foods`}
                          >
                            <Text
                              className={`text-xs font-semibold${selected ? ' text-white dark:text-gray-900' : ' text-gray-700 dark:text-gray-200'}`}
                              numberOfLines={1}
                            >
                              {FOOD_LIBRARY_SOURCE_FILTER_LABELS[sourceFilter]}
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
                    {countryCode && (
                      <View className="flex-row bg-white dark:bg-gray-700 rounded-lg p-1">
                        <TouchableOpacity
                          onPress={() => handleLibraryCountryFilterChange(false)}
                          className={`flex-1 rounded-md py-1.5 items-center${!libraryCountryFilterEnabled ? ' bg-gray-100 dark:bg-gray-800' : ''}`}
                          accessibilityRole="button"
                          accessibilityLabel="Show foods from all countries"
                        >
                          <Text
                            className={`text-xs font-semibold${libraryCountryFilterEnabled ? ' text-gray-500 dark:text-gray-300' : ' text-gray-900 dark:text-gray-50'}`}
                            numberOfLines={1}
                          >
                            All countries
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleLibraryCountryFilterChange(true)}
                          className={`flex-1 rounded-md py-1.5 items-center${libraryCountryFilterEnabled ? ' bg-gray-100 dark:bg-gray-800' : ''}`}
                          accessibilityRole="button"
                          accessibilityLabel={`Show ${countryCode} foods only`}
                        >
                          <Text
                            className={`text-xs font-semibold${libraryCountryFilterEnabled ? ' text-gray-900 dark:text-gray-50' : ' text-gray-500 dark:text-gray-300'}`}
                            numberOfLines={1}
                          >
                            {countryCode} only
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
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
              <>
                <View className="flex-row items-center mb-4">
                  <TouchableOpacity
                    onPress={() => setSelectedLibraryFood(null)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    className="mr-3"
                  >
                    <Text className="text-emerald-500 text-base">‹ Back</Text>
                  </TouchableOpacity>
                  <Text
                    className="text-xl font-bold text-gray-900 dark:text-gray-50 flex-1"
                    numberOfLines={1}
                  >
                    {selectedLibraryFood.name}
                  </Text>
                </View>

                <Text className="text-gray-400 text-sm mb-5">
                  {formatEnergy(selectedLibraryFood.caloriesPer100g, units)} per 100g
                </Text>

                {selectedLibraryFoodDataQuality && (
                  <View
                    className="self-start flex-row items-center bg-emerald-50 dark:bg-emerald-950 rounded-full px-3 py-1.5 mb-5"
                    accessibilityLabel={`Data quality: ${selectedLibraryFoodDataQuality}`}
                    testID="food-data-quality-indicator"
                  >
                    <Text className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      Data quality: {selectedLibraryFoodDataQuality}
                    </Text>
                  </View>
                )}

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
                        onPress={() => {
                          setLibraryFoodQuantity(
                            gramsPerUnit != null
                              ? '1'
                              : convertServingQuantityInputForUnit({
                                  food: selectedLibraryFood,
                                  quantity: libraryFoodQuantity,
                                  unit: libraryFoodUnit,
                                  nextUnit: unit,
                                })
                          );
                          setLibraryFoodUnit(unit);
                          setLibraryServingOptionKey(key);
                          setLibraryServingGramsPerUnit(gramsPerUnit ?? null);
                        }}
                        className={`rounded-xl px-3 py-2 border${idx > 0 ? ' ml-2' : ''}${
                          libraryServingOptionKey === key
                            ? ' bg-emerald-500 border-emerald-500'
                            : ' bg-gray-100 dark:bg-gray-700 border-gray-100 dark:border-gray-700'
                        }`}
                        accessibilityRole="button"
                        accessibilityLabel={`Library food unit ${label}, ${qualityLabel}`}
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
                        <Text
                          className={`text-[10px] font-medium${
                            libraryServingOptionKey === key ? ' text-emerald-50' : ' text-gray-400'
                          }`}
                          numberOfLines={1}
                        >
                          {qualityLabel}
                        </Text>
                      </TouchableOpacity>
                    )
                  )}
                </ScrollView>

                {libraryFoodPreviewCalories !== null && (
                  <Text className="text-gray-400 text-sm text-center mb-5">
                    = {formatEnergy(libraryFoodPreviewCalories, units)}
                  </Text>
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
              </>
            ) : (
              <View className="flex-1 min-h-0">
                <ScrollView
                  className="flex-1"
                  showsVerticalScrollIndicator={false}
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                >
                  {librarySearchError && (
                    <View className="bg-amber-50 border border-amber-100 rounded-2xl px-4 py-3 mb-4">
                      <Text className="text-amber-700 text-sm font-semibold mb-2">
                        Food search needs a retry
                      </Text>
                      <View className="flex-row items-center">
                        <Text className="text-amber-700 text-sm flex-1 mr-3">
                          {librarySearchError}
                        </Text>
                        <TouchableOpacity
                          onPress={() => searchLibraryNetworkFoods(libraryFoodQuery.trim())}
                          className="bg-amber-500 rounded-xl px-3 py-2"
                          accessibilityRole="button"
                          accessibilityLabel="Retry food database search"
                        >
                          <Text className="text-white text-sm font-semibold">Retry</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                  {librarySearchLoading && (
                    <View className="py-4 items-center">
                      <ActivityIndicator size="small" color="#10b981" />
                      <Text className="text-gray-400 text-sm mt-2">Searching food databases…</Text>
                    </View>
                  )}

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
                        ) : section.foods.length === 0 &&
                          !librarySearchLoading &&
                          !showLibrarySearchEmptyState ? (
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
        onRequestClose={closeBarcodeScanner}
      >
        <SafeAreaView className="flex-1 bg-gray-950">
          <View className="flex-row items-center px-4 py-3 border-b border-gray-800">
            <View className="flex-1 mr-3">
              <Text className="text-white text-lg font-bold">Scan barcode</Text>
              <Text className="text-gray-400 text-xs">Find packaged foods by product code</Text>
            </View>
            <TouchableOpacity
              onPress={closeBarcodeScanner}
              className="w-9 h-9 rounded-full bg-gray-800 items-center justify-center"
              accessibilityLabel="Close barcode scanner"
              accessibilityRole="button"
            >
              <Text className="text-gray-200 text-lg">{'✕'}</Text>
            </TouchableOpacity>
          </View>

          <View className="flex-1 px-4 py-5">
            {Platform.OS !== 'web' && cameraPermission?.granted && !barcodeScannerError ? (
              <View className="rounded-2xl overflow-hidden bg-black border border-gray-800 mb-4">
                <CameraView
                  style={{ height: 340 }}
                  facing="back"
                  active={showBarcodeScanner}
                  barcodeScannerSettings={{ barcodeTypes: [...BARCODE_SCANNER_TYPES] }}
                  onBarcodeScanned={handleBarcodeScanned}
                  onMountError={() => {
                    setBarcodeScannerError(
                      'Camera is unavailable on this device. Enter the barcode number instead.'
                    );
                  }}
                />
              </View>
            ) : (
              <View className="rounded-2xl bg-gray-900 border border-gray-800 px-4 py-8 items-center mb-4">
                <Text className="text-gray-300 text-sm text-center">
                  {barcodeScannerError ??
                    'Camera permission is needed to scan barcodes. Enter the barcode number instead.'}
                </Text>
              </View>
            )}

            {barcodeLookupLoading && (
              <View className="py-3 items-center">
                <ActivityIndicator size="small" color="#10b981" />
                <Text className="text-gray-400 text-sm mt-2">Searching product barcode…</Text>
              </View>
            )}

            <Text className="text-sm font-medium text-gray-300 mb-1">Barcode number</Text>
            <TextInput
              className="bg-gray-900 border border-gray-800 rounded-xl px-4 py-3 text-white mb-3"
              placeholder="e.g. 737628064502"
              placeholderTextColor="#6b7280"
              value={manualBarcodeInput}
              onChangeText={(value) => {
                setManualBarcodeInput(value);
                setBarcodeScannerError(null);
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
                barcodeLookupLoading ? 'bg-gray-800' : 'bg-emerald-500'
              }`}
              accessibilityRole="button"
              accessibilityLabel="Search scanned barcode"
            >
              <Text className="text-white font-bold text-base">Search barcode</Text>
            </TouchableOpacity>
          </View>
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
            <Text
              className="text-xl font-bold text-gray-900 dark:text-gray-50 mb-1"
              numberOfLines={1}
            >
              {editFood?.name ?? 'Edit entry'}
            </Text>
            {editFood && (
              <Text className="text-gray-400 text-sm mb-5">
                {formatEnergy(editFood.caloriesPer100g, units)} per 100g
              </Text>
            )}

            <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">Food</Text>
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
                      loadFoodsByIds([food.id]);
                      setEditFoodId(food.id);
                      setEditFoodQuery('');
                      setEditUnit(defaultServingUnit(food));
                      setEditQuantity(defaultServingInputString(food));
                    }}
                    accessibilityLabel={`Use ${food.name}`}
                    accessibilityRole="button"
                    className={`rounded-xl px-3 py-2 border${idx > 0 ? ' ml-2' : ''}${
                      selected
                        ? ' bg-emerald-500 border-emerald-500'
                        : ' bg-gray-100 dark:bg-gray-700 border-gray-100 dark:border-gray-700'
                    }`}
                  >
                    <Text
                      className={`text-sm font-semibold${selected ? ' text-white' : ' text-gray-700 dark:text-gray-200'}`}
                      numberOfLines={1}
                    >
                      {food.name}
                    </Text>
                    {displayBrand && (
                      <Text
                        className={`text-xs${selected ? ' text-emerald-50' : ' text-gray-500 dark:text-gray-400'}`}
                        numberOfLines={1}
                      >
                        {displayBrand}
                      </Text>
                    )}
                    <Text className={`text-xs${selected ? ' text-emerald-50' : ' text-gray-400'}`}>
                      {formatEnergyPer100g(food.caloriesPer100g, units)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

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
              {availableServingUnitOptions(editFood).map(({ unit, label, qualityLabel }, idx) => (
                <TouchableOpacity
                  key={unit}
                  onPress={() => {
                    setEditQuantity((quantity) =>
                      convertServingQuantityInputForUnit({
                        food: editFood,
                        quantity,
                        unit: editUnit,
                        nextUnit: unit,
                      })
                    );
                    setEditUnit(unit);
                  }}
                  className={`rounded-xl px-3 py-2 border${idx > 0 ? ' ml-2' : ''}${
                    editUnit === unit
                      ? ' bg-emerald-500 border-emerald-500'
                      : ' bg-gray-100 dark:bg-gray-700 border-gray-100 dark:border-gray-700'
                  }`}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit quantity unit ${label}, ${qualityLabel}`}
                >
                  <Text
                    className={`text-sm font-semibold${
                      editUnit === unit ? ' text-white' : ' text-gray-700 dark:text-gray-200'
                    }`}
                    numberOfLines={1}
                  >
                    {label}
                  </Text>
                  <Text
                    className={`text-[10px] font-medium${
                      editUnit === unit ? ' text-emerald-50' : ' text-gray-400'
                    }`}
                    numberOfLines={1}
                  >
                    {qualityLabel}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {editPreviewCalories !== null && (
              <Text className="text-gray-400 text-sm text-center mb-5">
                = {formatEnergy(editPreviewCalories, units)}
              </Text>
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
                        onPress={() => selectGroupToRepeat(group)}
                        className="bg-gray-50 dark:bg-gray-900 rounded-2xl px-4 py-3 mb-3 border border-gray-100 dark:border-gray-700"
                        activeOpacity={0.6}
                      >
                        <View className="flex-row items-center mb-1.5">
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
                        </View>
                        <Text
                          className="text-sm text-gray-700 dark:text-gray-200"
                          numberOfLines={2}
                        >
                          {group.entries
                            .map((e) => `${e.food.name} (${formatServingAmount(e)})`)
                            .join(' · ')}
                        </Text>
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
                  {eatAgainItems.map(({ entry, quantityStr, unit }, idx) => (
                    <View
                      key={entry.id}
                      className={`py-3${quantityStr === '0' ? ' opacity-60' : ''}${idx > 0 ? ' border-t border-gray-100 dark:border-gray-700' : ''}`}
                    >
                      <View className="flex-row items-center">
                        <View className="flex-1 mr-3">
                          <Text
                            className="text-gray-900 dark:text-gray-50 font-medium"
                            numberOfLines={1}
                          >
                            {entry.food.name}
                          </Text>
                          <Text className="text-xs text-gray-400 mt-0.5">
                            {formatEnergyPer100g(entry.food.caloriesPer100g, units)}
                          </Text>
                        </View>
                        <TextInput
                          className="bg-gray-100 dark:bg-gray-700 rounded-xl px-3 py-2 text-gray-900 dark:text-gray-50 text-center"
                          style={{ width: 72 }}
                          value={quantityStr}
                          onChangeText={(v) =>
                            setEatAgainItems((items) =>
                              items.map((item, i) =>
                                i === idx ? { ...item, quantityStr: v } : item
                              )
                            )
                          }
                          keyboardType="numeric"
                          returnKeyType="done"
                          accessibilityLabel={`Repeat quantity for ${entry.food.name}`}
                        />
                        <TouchableOpacity
                          onPress={() =>
                            setEatAgainItems((items) =>
                              items.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      quantityStr:
                                        item.quantityStr === '0'
                                          ? includedQuantityForFood(item.entry.food)
                                          : '0',
                                    }
                                  : item
                              )
                            )
                          }
                          className={`ml-2 rounded-xl px-3 py-2 ${quantityStr === '0' ? 'bg-emerald-50 dark:bg-emerald-950' : 'bg-red-50 dark:bg-red-950'}`}
                          accessibilityRole="button"
                          accessibilityLabel={`${quantityStr === '0' ? `Include ${entry.food.name} in` : `Remove ${entry.food.name} from`} repeated meal`}
                        >
                          <Text
                            className={`text-sm font-semibold ${quantityStr === '0' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}
                          >
                            {quantityStr === '0' ? 'Include' : 'Remove'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                      {quantityStr === '0' && (
                        <Text className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                          Not included · 0 servings
                        </Text>
                      )}
                      <View className="flex-row flex-wrap mt-2">
                        {availableServingUnitOptions(entry.food).map(
                          ({ unit: optionUnit, label, qualityLabel }, unitIdx) => (
                            <TouchableOpacity
                              key={optionUnit}
                              onPress={() =>
                                setEatAgainItems((items) =>
                                  items.map((item, i) =>
                                    i === idx ? convertEatAgainItemUnit(item, optionUnit) : item
                                  )
                                )
                              }
                              className={`px-3 py-2 rounded-xl mb-2${unitIdx > 0 ? ' ml-2' : ''}${
                                unit === optionUnit
                                  ? ' bg-emerald-500'
                                  : ' bg-gray-100 dark:bg-gray-700'
                              }`}
                              accessibilityRole="button"
                              accessibilityLabel={`Repeat quantity unit ${label}, ${qualityLabel}`}
                            >
                              <Text
                                className={`text-xs font-semibold${
                                  unit === optionUnit
                                    ? ' text-white'
                                    : ' text-gray-600 dark:text-gray-300'
                                }`}
                              >
                                {label}
                              </Text>
                            </TouchableOpacity>
                          )
                        )}
                      </View>
                      <View>
                        <Text
                          className="text-xs text-gray-400"
                          accessibilityLabel={`Repeat quantity unit summary ${servingUnitDisplayLabel(
                            entry.food,
                            unit
                          )}`}
                        >
                          {servingUnitDisplayLabel(entry.food, unit)}
                        </Text>
                      </View>
                    </View>
                  ))}
                </ScrollView>

                <View className="border-t border-gray-100 dark:border-gray-700 pt-3 mt-2 mb-4">
                  <Text className="text-center text-gray-500 dark:text-gray-400 text-sm">
                    Total:{' '}
                    {formatEnergy(
                      eatAgainItems.reduce((sum, { entry, quantityStr, unit }) => {
                        const qty = parseFloat(quantityStr);
                        return sum + (isNaN(qty) ? 0 : servingCalories(entry.food, qty, unit));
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
                    No saved meals yet.{'\n'}Create one to log multiple foods in one tap.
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
                        <Text
                          className="text-sm text-gray-500 dark:text-gray-400 mb-3"
                          numberOfLines={2}
                        >
                          {combo.items.map((i) => i.food.name).join(', ')}
                        </Text>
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

                <View>
                  {logComboItems.map((item, idx) => (
                    <View
                      key={`${item.food.id}-${idx}`}
                      className={`py-3${item.quantityStr === '0' ? ' opacity-60' : ''}${idx > 0 ? ' border-t border-gray-100 dark:border-gray-700' : ''}`}
                    >
                      <View className="flex-row items-center">
                        <View className="flex-1 mr-3">
                          <Text
                            className="text-gray-900 dark:text-gray-50 font-medium"
                            numberOfLines={1}
                          >
                            {item.food.name}
                          </Text>
                          <Text className="text-xs text-gray-400 mt-0.5">
                            {formatEnergyPer100g(item.food.caloriesPer100g, units)}
                          </Text>
                        </View>
                        <TextInput
                          className="bg-gray-100 dark:bg-gray-700 rounded-xl px-3 py-2 text-gray-900 dark:text-gray-50 text-center"
                          style={{ width: 72 }}
                          value={logComboQuantityDrafts[idx] ?? item.quantityStr}
                          onChangeText={(value) =>
                            setLogComboQuantityDrafts((drafts) => ({
                              ...drafts,
                              [idx]: value,
                            }))
                          }
                          onBlur={() => commitLogComboQuantity(idx)}
                          keyboardType="numeric"
                          returnKeyType="done"
                          accessibilityLabel={`Saved meal quantity for ${item.food.name}`}
                        />
                        <TouchableOpacity
                          onPress={() =>
                            setLogComboItems((prev) =>
                              prev.map((prevItem, i) =>
                                i === idx
                                  ? {
                                      ...prevItem,
                                      quantityStr:
                                        prevItem.quantityStr === '0'
                                          ? includedQuantityForFood(prevItem.food)
                                          : '0',
                                    }
                                  : prevItem
                              )
                            )
                          }
                          className={`ml-2 rounded-xl px-3 py-2 ${item.quantityStr === '0' ? 'bg-emerald-50 dark:bg-emerald-950' : 'bg-red-50 dark:bg-red-950'}`}
                          accessibilityRole="button"
                          accessibilityLabel={`${item.quantityStr === '0' ? `Include ${item.food.name} in` : `Remove ${item.food.name} from`} saved meal`}
                        >
                          <Text
                            className={`text-sm font-semibold ${item.quantityStr === '0' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}
                          >
                            {item.quantityStr === '0' ? 'Include' : 'Remove'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                      {item.quantityStr === '0' && (
                        <Text className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                          Not included · 0 servings
                        </Text>
                      )}
                      <View className="flex-row flex-wrap mt-2">
                        {availableServingUnitOptions(item.food).map((option, unitIdx) => (
                          <TouchableOpacity
                            key={option.key}
                            onPress={() =>
                              setLogComboItems((prev) =>
                                prev.map((prevItem, i) =>
                                  i === idx
                                    ? convertAdjustableMealItemUnit(prevItem, option)
                                    : prevItem
                                )
                              )
                            }
                            className={`px-3 py-2 rounded-xl mb-2${unitIdx > 0 ? ' ml-2' : ''}${
                              item.servingOptionKey === option.key
                                ? ' bg-emerald-500'
                                : ' bg-gray-100 dark:bg-gray-700'
                            }`}
                            accessibilityRole="button"
                            accessibilityLabel={`Saved meal quantity unit ${option.label}, ${option.qualityLabel}`}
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
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  ))}
                </View>

                <View className="border-t border-gray-100 dark:border-gray-700 pt-3 mt-2 mb-4">
                  <Text className="text-center text-gray-500 dark:text-gray-400 text-sm">
                    Total:{' '}
                    {formatEnergy(
                      logComboItems.reduce((sum, item, index) => {
                        const qty = parseFloat(logComboQuantityDrafts[index] ?? item.quantityStr);
                        return sum + (isNaN(qty) ? 0 : servingCalories(item.food, qty, item.unit));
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
                    onPress={() => {
                      setPickerQuery('');
                      setMealCombosStep('picker');
                    }}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Text className="text-emerald-500 font-medium text-sm">+ Add item</Text>
                  </TouchableOpacity>
                </View>

                {editComboItems.length === 0 ? (
                  <TouchableOpacity
                    onPress={() => {
                      setPickerQuery('');
                      setMealCombosStep('picker');
                    }}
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
                            <Text
                              className="text-gray-900 dark:text-gray-50 font-medium"
                              numberOfLines={1}
                            >
                              {item.food.name}
                            </Text>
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
                              onPress={() =>
                                setEditComboItems((prev) =>
                                  prev.map((prevItem, i) =>
                                    i === idx
                                      ? convertAdjustableMealItemUnit(prevItem, option)
                                      : prevItem
                                  )
                                )
                              }
                              className={`px-3 py-2 rounded-xl mb-2${unitIdx > 0 ? ' ml-2' : ''}${
                                item.servingOptionKey === option.key
                                  ? ' bg-emerald-500'
                                  : ' bg-gray-100 dark:bg-gray-700'
                              }`}
                              accessibilityRole="button"
                              accessibilityLabel={`Meal item quantity unit ${option.label}, ${option.qualityLabel}`}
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
                <TouchableOpacity
                  onPress={() => setShowMealCombosModal(false)}
                  className="py-3 items-center"
                >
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

                <TextInput
                  className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50 mb-4"
                  placeholder="Search foods…"
                  placeholderTextColor="#9ca3af"
                  value={pickerQuery}
                  onChangeText={setPickerQuery}
                  autoFocus
                  returnKeyType="search"
                  autoCapitalize="none"
                  accessibilityLabel="Search foods"
                />

                <ScrollView showsVerticalScrollIndicator={false} nestedScrollEnabled>
                  {filteredPickerFoods.length === 0 ? (
                    <Text className="text-gray-400 text-sm text-center py-8">
                      {foods.length === 0
                        ? 'No foods in your library yet.\nAdd foods from the diary first.'
                        : 'No foods match your search.'}
                    </Text>
                  ) : (
                    filteredPickerFoods.map((food) => (
                      <TouchableOpacity
                        key={food.id}
                        onPress={() => addFoodToComboEdit(food)}
                        className="flex-row items-center py-3 border-b border-gray-100 dark:border-gray-700"
                        activeOpacity={0.6}
                        accessibilityLabel={`Add ${food.name}`}
                      >
                        <View className="flex-1">
                          <Text
                            className="text-gray-900 dark:text-gray-50 font-medium"
                            numberOfLines={1}
                          >
                            {food.name}
                          </Text>
                          <Text className="text-xs text-gray-400">
                            {formatEnergyPer100g(food.caloriesPer100g, units)}
                          </Text>
                        </View>
                        <Text className="text-emerald-500 text-lg ml-2">+</Text>
                      </TouchableOpacity>
                    ))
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
