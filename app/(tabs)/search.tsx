import { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ClearableSearchInput } from '@/components/ClearableSearchInput';
import {
  ModalKeyboardView,
  modalKeyboardBackdropStyle,
  modalKeyboardSheetStyle,
} from '@/components/ModalKeyboardView';
import { FoodSourceReveal } from '@/components/FoodSourceReveal';
import { FoodQualityIndicator } from '@/components/FoodQualityIndicator';
import { FoodNameText } from '@/components/FoodNameText';
import { ServingQualityIndicator } from '@/components/ServingQualityIndicator';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { useFoodStore } from '@/stores/foodStore';
import { useDiaryStore } from '@/stores/diaryStore';
import { useSuggestionStore } from '@/stores/suggestionStore';
import {
  energyUnitLabel,
  formatEnergy,
  formatEnergyPer100g,
  formatEnergyValue,
  preferredEnergyInputToKcal,
  usePreferencesStore,
  type UnitPreference,
} from '@/stores/preferencesStore';
import { mealTypeForTime } from '@/utils/mealTypeTimeBuckets';
import { formatDatabaseErrorMessage } from '@/db/errors';
import { unifiedFoodSearchService } from '@/services/food-search/UnifiedFoodSearchService';
import { findSavedFoodMatch } from '@/utils/foodDeduplication';
import { FOOD_SEARCH_EMPTY_MESSAGE, FOOD_SEARCH_EMPTY_TITLE } from '@/utils/foodSearchMessages';
import { brandedFoodDisplayBrand } from '@/utils/foodBrand';
import {
  SERVING_UNIT_OPTIONS,
  availableServingUnitOptions,
  convertServingQuantityInputForUnit,
  defaultServingInputString,
  defaultServingUnit,
  formatServingAmount,
  servingDescription,
  servingDescriptionQualityLabel,
  servingQuantityToGrams,
  servingUnitDisplayLabel,
  servingUnitLabel,
} from '@/foodServing';
import type { Food, DiaryEntry, ServingUnit } from '@/types';

const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
type MealType = (typeof MEAL_TYPES)[number];
const FOOD_SEARCH_PAGE_SIZE = 40;
const FOOD_SEARCH_SECTION_PAGE_SIZE = 5;

const MEAL_LABELS: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snacks',
};

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function showDatabaseError(error: unknown, fallback: string): void {
  Alert.alert('Database problem', formatDatabaseErrorMessage(error, fallback));
}

interface FoodForm {
  name: string;
  caloriesPer100g: string;
  proteinPer100g: string;
  carbsPer100g: string;
  fatPer100g: string;
  servingQuantity: string;
  servingUnit: ServingUnit;
}

const emptyForm: FoodForm = {
  name: '',
  caloriesPer100g: '',
  proteinPer100g: '',
  carbsPer100g: '',
  fatPer100g: '',
  servingQuantity: '',
  servingUnit: 'g',
};

interface FoodRowProps {
  food: Food;
  isLast: boolean;
  onQuickAdd: (food: Food) => void;
  onEdit: (food: Food) => void;
  onDelete: (food: Food) => void;
  onDismissRecent?: (food: Food) => void;
}

function FoodRow({ food, isLast, onQuickAdd, onEdit, onDelete, onDismissRecent }: FoodRowProps) {
  const units = usePreferencesStore((state) => state.preferences.units);
  const macros = [
    food.proteinPer100g > 0 ? `P ${food.proteinPer100g.toFixed(0)}g` : null,
    food.carbsPer100g > 0 ? `C ${food.carbsPer100g.toFixed(0)}g` : null,
    food.fatPer100g > 0 ? `F ${food.fatPer100g.toFixed(0)}g` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View
      className={`flex-row items-center px-4 py-3${!isLast ? ' border-b border-contrast-border dark:border-contrast-border-dark' : ''}`}
    >
      <View className="flex-1 mr-3">
        <FoodNameText name={food.name} className="text-gray-900 dark:text-gray-50 font-medium" />
        <View className="flex-row items-center mt-0.5">
          <Text
            className="text-content-muted dark:text-content-muted-dark text-xs flex-1"
            numberOfLines={1}
          >
            {formatEnergyPer100g(food.caloriesPer100g, units, '/100g')} · {servingDescription(food)}
            {' · '}
            {servingDescriptionQualityLabel(food)}
            {macros ? ` · ${macros}` : ''}
          </Text>
          <FoodQualityIndicator quality={food.quality} className="ml-1" />
        </View>
      </View>
      <TouchableOpacity
        onPress={() => onEdit(food)}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        className="mr-3"
      >
        <Text className="text-blue-400 text-sm">Edit</Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => onDelete(food)}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        className="mr-3"
        accessibilityRole="button"
        accessibilityLabel={`Delete ${food.name}`}
      >
        <Text className="text-red-400 text-sm">{'✕'}</Text>
      </TouchableOpacity>
      {onDismissRecent && (
        <TouchableOpacity
          onPress={() => onDismissRecent(food)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          className="mr-3"
          accessibilityRole="button"
          accessibilityLabel={`Remove ${food.name} from recent foods`}
        >
          <Text className="text-content-muted dark:text-content-muted-dark text-sm">{'✕'}</Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity
        onPress={() => onQuickAdd(food)}
        className="w-8 h-8 bg-action dark:bg-emerald-500 rounded-full items-center justify-center"
        accessibilityRole="button"
        accessibilityLabel={`Log ${food.name}`}
      >
        <Text className="text-white text-xl font-light" style={{ lineHeight: 22 }}>
          +
        </Text>
      </TouchableOpacity>
    </View>
  );
}

interface FoodSectionProps {
  title: string;
  foods: Food[];
  onQuickAdd: (food: Food) => void;
  onEdit: (food: Food) => void;
  onDelete: (food: Food) => void;
  onDismissRecent?: (food: Food) => void;
}

function FoodSection({
  title,
  foods,
  onQuickAdd,
  onEdit,
  onDelete,
  onDismissRecent,
}: FoodSectionProps) {
  if (foods.length === 0) return null;
  return (
    <View className="mb-4">
      <Text className="text-xs font-semibold text-gray-500 dark:text-content-muted dark:text-content-muted-dark uppercase tracking-widest mb-2 px-1">
        {title}
      </Text>
      <View className="bg-white dark:bg-gray-800 rounded-2xl overflow-hidden border border-contrast-border dark:border-contrast-border-dark">
        {foods.map((food, idx) => (
          <FoodRow
            key={food.id}
            food={food}
            isLast={idx === foods.length - 1}
            onQuickAdd={onQuickAdd}
            onEdit={onEdit}
            onDelete={onDelete}
            onDismissRecent={onDismissRecent}
          />
        ))}
      </View>
    </View>
  );
}

interface SourceFoodRowProps {
  food: Food;
  isLast: boolean;
  alreadySaved: boolean;
  showSource: boolean;
  onRevealSource: (food: Food) => void;
  onImport: (food: Food) => void;
  onDismissRecent?: (food: Food) => void;
}

function SourceFoodRow({
  food,
  isLast,
  alreadySaved,
  showSource,
  onRevealSource,
  onImport,
  onDismissRecent,
}: SourceFoodRowProps) {
  const units = usePreferencesStore((state) => state.preferences.units);
  const displayBrand = brandedFoodDisplayBrand(food);
  const macros = [
    food.proteinPer100g > 0 ? `P ${food.proteinPer100g.toFixed(0)}g` : null,
    food.carbsPer100g > 0 ? `C ${food.carbsPer100g.toFixed(0)}g` : null,
    food.fatPer100g > 0 ? `F ${food.fatPer100g.toFixed(0)}g` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <TouchableOpacity
      activeOpacity={1}
      delayLongPress={350}
      onLongPress={() => onRevealSource(food)}
      className={`flex-row items-center px-4 py-3${!isLast ? ' border-b border-contrast-border dark:border-contrast-border-dark' : ''}`}
      accessibilityRole="button"
      accessibilityLabel={`${showSource ? 'Hide' : 'Reveal'} source for ${food.name}`}
      accessibilityState={{ expanded: showSource }}
      accessibilityActions={[
        {
          name: 'toggleSource',
          label: `${showSource ? 'Hide' : 'Show'} source information`,
        },
      ]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'toggleSource') onRevealSource(food);
      }}
    >
      <View className="flex-1 mr-3">
        <FoodNameText name={food.name} className="text-gray-900 dark:text-gray-50 font-medium" />
        {displayBrand && (
          <Text
            className="text-gray-500 dark:text-content-muted dark:text-content-muted-dark text-xs mt-0.5"
            numberOfLines={1}
          >
            {displayBrand}
          </Text>
        )}
        <View className="flex-row items-center mt-0.5">
          <Text
            className="text-content-muted dark:text-content-muted-dark text-xs flex-1"
            numberOfLines={1}
          >
            {formatEnergyPer100g(food.caloriesPer100g, units, '/100g')} · {servingDescription(food)}
            {' · '}
            {servingDescriptionQualityLabel(food)}
            {macros ? ` · ${macros}` : ''}
          </Text>
          <FoodQualityIndicator quality={food.quality} className="ml-1" />
        </View>
        <FoodSourceReveal food={food} visible={showSource} />
      </View>
      <TouchableOpacity
        onPress={() => onImport(food)}
        className={`w-8 h-8 rounded-full items-center justify-center ${alreadySaved ? 'bg-gray-200 dark:bg-gray-700' : 'bg-action dark:bg-emerald-500'}`}
        accessibilityRole="button"
        accessibilityLabel={`${alreadySaved ? 'Log saved' : 'Import'} ${food.name}`}
      >
        <Text
          className={`text-xl font-light ${alreadySaved ? 'text-content-muted dark:text-content-muted-dark' : 'text-white'}`}
          style={{ lineHeight: 22 }}
        >
          {alreadySaved ? '✓' : '+'}
        </Text>
      </TouchableOpacity>
      {onDismissRecent && (
        <TouchableOpacity
          onPress={() => onDismissRecent(food)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          className="ml-3"
          accessibilityRole="button"
          accessibilityLabel={`Remove ${food.name} from recent foods`}
        >
          <Text className="text-content-muted dark:text-content-muted-dark text-sm">{'✕'}</Text>
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
}

export default function SearchScreen() {
  const { isDark } = useResolvedTheme();
  const {
    foods,
    loadFoods,
    addFood,
    updateFood,
    removeFood,
    findFoodByBarcode,
    searchFoods,
    frequentFoods,
    recentFoods,
    hiddenRecentFoodIds,
    usageStats,
    loadFrequentAndRecent,
    hideRecentFood,
    refreshUsageForFood,
  } = useFoodStore();
  const { addEntry, selectedDate } = useDiaryStore();
  const { loadSuggestionsForMeal } = useSuggestionStore();
  const countryCode = usePreferencesStore((state) => state.preferences.countryCode);
  const units = usePreferencesStore((state) => state.preferences.units);
  const mealTypeTimeBuckets = usePreferencesStore((state) => state.preferences.mealTypeTimeBuckets);

  const [query, setQuery] = useState('');
  const [foodResultLimit, setFoodResultLimit] = useState(FOOD_SEARCH_PAGE_SIZE);
  const [sectionResultLimits, setSectionResultLimits] = useState<Record<string, number>>({});
  const [showFoodForm, setShowFoodForm] = useState(false);
  const [editingFood, setEditingFood] = useState<Food | null>(null);
  const [foodForm, setFoodForm] = useState<FoodForm>(emptyForm);
  const [quickAddFood, setQuickAddFood] = useState<Food | null>(null);
  const [quickAddMealType, setQuickAddMealType] = useState<MealType>('breakfast');
  const [quickAddQuantity, setQuickAddQuantity] = useState('100');
  const [quickAddUnit, setQuickAddUnit] = useState<ServingUnit>('g');

  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryLoadError, setLibraryLoadError] = useState<string | null>(null);
  const [revealedSourceFoodId, setRevealedSourceFoodId] = useState<string | null>(null);
  const [showBarcodeModal, setShowBarcodeModal] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeLoading, setBarcodeLoading] = useState(false);
  const [barcodeError, setBarcodeError] = useState<string | null>(null);
  const visibleRecentUsageStats = useMemo(() => {
    const nextUsageStats = new Map(usageStats);
    for (const foodId of hiddenRecentFoodIds) {
      nextUsageStats.delete(foodId);
    }
    return nextUsageStats;
  }, [hiddenRecentFoodIds, usageStats]);
  const localSearchSections = useMemo(
    () =>
      unifiedFoodSearchService.getLocalSections({
        query,
        personalFoods: searchFoods(query, foodResultLimit),
        usageStats: visibleRecentUsageStats,
        userCountryCode: countryCode,
      }),
    [countryCode, foods, foodResultLimit, query, searchFoods, visibleRecentUsageStats]
  );

  useEffect(() => {
    loadFoodLibrary();
  }, [loadFoods, loadFrequentAndRecent]);

  function loadFoodLibrary() {
    setLibraryLoading(true);
    setLibraryLoadError(null);
    try {
      loadFoods();
      loadFrequentAndRecent();
    } catch (error) {
      setLibraryLoadError(formatDatabaseErrorMessage(error, 'Could not load foods.'));
    } finally {
      setLibraryLoading(false);
    }
  }

  function handleQueryChange(value: string) {
    setQuery(value);
    setFoodResultLimit(FOOD_SEARCH_PAGE_SIZE);
    setSectionResultLimits({});
    setRevealedSourceFoodId(null);
  }

  const myFoodsSection = useMemo(
    () =>
      localSearchSections.find((section) => section.sourceId === 'my-foods') ?? {
        sourceId: 'my-foods' as const,
        title: 'My Foods',
        foods: [],
        status: 'ready' as const,
        message: null,
      },
    [localSearchSections]
  );
  const searchSections = localSearchSections.filter((section) => section.sourceId !== 'my-foods');

  const hasSearchQuery = query.trim().length > 0;
  const showSections = !hasSearchQuery;
  const resultCount =
    (hasSearchQuery ? 0 : myFoodsSection.foods.length) +
    searchSections.reduce((sum, section) => sum + section.foods.length, 0);
  const showSearchEmptyState = hasSearchQuery && resultCount === 0;

  function openAddForm() {
    setEditingFood(null);
    setFoodForm(emptyForm);
    setShowFoodForm(true);
  }

  function openEditForm(food: Food) {
    setEditingFood(food);
    setFoodForm({
      name: food.name,
      caloriesPer100g: formatEnergyValue(food.caloriesPer100g, units),
      proteinPer100g: food.proteinPer100g > 0 ? String(food.proteinPer100g) : '',
      carbsPer100g: food.carbsPer100g > 0 ? String(food.carbsPer100g) : '',
      fatPer100g: food.fatPer100g > 0 ? String(food.fatPer100g) : '',
      servingQuantity: defaultServingInputString(food),
      servingUnit: defaultServingUnit(food),
    });
    setShowFoodForm(true);
  }

  function handleSaveFood() {
    const name = foodForm.name.trim();
    const enteredEnergyPer100g = parseFloat(foodForm.caloriesPer100g);
    if (!name || isNaN(enteredEnergyPer100g) || enteredEnergyPer100g < 0) {
      Alert.alert('Invalid input', 'Name and energy are required.');
      return;
    }
    const caloriesPer100g = preferredEnergyInputToKcal(enteredEnergyPer100g, units);
    const proteinPer100g = parseFloat(foodForm.proteinPer100g) || 0;
    const carbsPer100g = parseFloat(foodForm.carbsPer100g) || 0;
    const fatPer100g = parseFloat(foodForm.fatPer100g) || 0;
    const rawServing = parseFloat(foodForm.servingQuantity);
    const servingQuantity = !isNaN(rawServing) && rawServing > 0 ? rawServing : null;
    const servingUnit = foodForm.servingUnit;
    const servingSizeG =
      servingQuantity != null
        ? servingQuantityToGrams({ foodName: name, quantity: servingQuantity, unit: servingUnit })
        : null;
    const servingDescriptionText =
      servingQuantity != null ? `${servingQuantity} ${servingUnitLabel(servingUnit)}` : null;

    try {
      if (editingFood) {
        updateFood({
          ...editingFood,
          name,
          caloriesPer100g,
          proteinPer100g,
          carbsPer100g,
          fatPer100g,
          servingSizeG,
          servingQuantity,
          servingUnit,
          servingDescription: servingDescriptionText,
        });
      } else {
        addFood({
          id: generateId(),
          name,
          caloriesPer100g,
          proteinPer100g,
          carbsPer100g,
          fatPer100g,
          servingSizeG,
          servingQuantity,
          servingUnit,
          servingDescription: servingDescriptionText,
          barcode: null,
          source: 'user',
          createdAt: new Date().toISOString(),
        });
      }
    } catch (error) {
      showDatabaseError(error, 'Could not save food. Please try again.');
      return;
    }
    setShowFoodForm(false);
  }

  function handleDeleteFood(food: Food) {
    const doDelete = () => {
      try {
        removeFood(food.id);
      } catch (error) {
        showDatabaseError(error, 'Could not delete food. Please try again.');
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm(`Delete "${food.name}" from your library?`)) doDelete();
      return;
    }
    Alert.alert('Delete food', `Delete "${food.name}" from your library?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: doDelete },
    ]);
  }

  function dismissRecentFood(food: Food) {
    try {
      hideRecentFood(food.id);
    } catch (error) {
      showDatabaseError(error, 'Could not remove this food from recent foods.');
    }
  }

  function openQuickAdd(food: Food) {
    setQuickAddFood(food);
    setQuickAddMealType(mealTypeForTime(new Date(), mealTypeTimeBuckets));
    setQuickAddUnit(defaultServingUnit(food));
    setQuickAddQuantity(defaultServingInputString(food));
  }

  function handleImportSourceFood(food: Food) {
    const savedFood = findSavedFoodMatch(food, foods);
    if (savedFood) {
      openQuickAdd(savedFood);
      return;
    }

    try {
      addFood(food);
    } catch (error) {
      showDatabaseError(error, 'Could not save food. Please try again.');
      return;
    }
    openQuickAdd(food);
  }

  async function handleBarcodeLookup() {
    const code = barcodeInput.replace(/\D/g, '');
    if (!code) {
      setBarcodeError('Enter a barcode number.');
      return;
    }

    setBarcodeLoading(true);
    setBarcodeError(null);
    try {
      const result = await unifiedFoodSearchService.findByBarcode(code, findFoodByBarcode);
      if (!result) {
        setBarcodeError('No food found for that barcode.');
        return;
      }

      const savedFood = findSavedFoodMatch(result, foods);
      const foodToAdd = savedFood ?? result;
      if (!savedFood) addFood(result);

      setShowBarcodeModal(false);
      setBarcodeInput('');
      openQuickAdd(foodToAdd);
    } catch (err) {
      setBarcodeError(formatDatabaseErrorMessage(err, 'Barcode lookup failed. Please try again.'));
    } finally {
      setBarcodeLoading(false);
    }
  }

  function handleQuickAdd() {
    if (!quickAddFood) return;
    const servingQuantity = parseFloat(quickAddQuantity);
    if (isNaN(servingQuantity) || servingQuantity <= 0) {
      Alert.alert('Invalid quantity', 'Please enter a valid amount.');
      return;
    }
    const quantityG = servingQuantityToGrams({
      foodName: quickAddFood.name,
      quantity: servingQuantity,
      unit: quickAddUnit,
      servingSizeG: quickAddFood.servingSizeG,
      servingUnit: quickAddFood.servingUnit,
      servingWeightsG: quickAddFood.servingWeightsG,
    });
    const entry: DiaryEntry = {
      id: generateId(),
      foodId: quickAddFood.id,
      date: selectedDate,
      mealType: quickAddMealType,
      quantityG,
      servingQuantity,
      servingUnit: quickAddUnit,
      createdAt: new Date().toISOString(),
    };
    try {
      addEntry(entry);
      loadSuggestionsForMeal(entry.foodId, entry.mealType, entry.date);
      refreshUsageForFood(entry.foodId);
    } catch (error) {
      showDatabaseError(error, 'Could not log food. Please try again.');
      return;
    }
    setQuickAddFood(null);
  }

  const quickAddCalories =
    quickAddFood && quickAddQuantity && !isNaN(parseFloat(quickAddQuantity))
      ? Math.round(
          (quickAddFood.caloriesPer100g *
            servingQuantityToGrams({
              foodName: quickAddFood.name,
              quantity: parseFloat(quickAddQuantity),
              unit: quickAddUnit,
              servingSizeG: quickAddFood.servingSizeG,
              servingUnit: quickAddFood.servingUnit,
              servingWeightsG: quickAddFood.servingWeightsG,
            })) /
            100
        )
      : null;

  return (
    <SafeAreaView className="flex-1 bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <View className="bg-white dark:bg-gray-800 border-b border-contrast-border dark:border-contrast-border-dark px-4 pt-3 pb-3">
        <Text className="text-xl font-bold text-gray-900 dark:text-gray-50 mb-3">Food Library</Text>
        <View className="flex-row items-center">
          <ClearableSearchInput
            containerClassName="relative flex-1 bg-gray-100 dark:bg-gray-700 rounded-xl px-3 py-2.5"
            inputClassName="pr-8 text-gray-900 dark:text-gray-50"
            placeholder="Search foods..."
            placeholderTextColor="#9ca3af"
            value={query}
            onChangeText={handleQueryChange}
            autoCapitalize="none"
            returnKeyType="done"
            clearButtonMode="while-editing"
            accessibilityLabel="Search foods"
            clearAccessibilityLabel="Clear food search"
            clearIconColor={isDark ? '#d1d5db' : '#6b7280'}
          />
          <TouchableOpacity
            onPress={() => {
              setBarcodeError(null);
              setShowBarcodeModal(true);
            }}
            className="ml-2 bg-gray-900 rounded-xl px-3 py-2.5"
            accessibilityRole="button"
            accessibilityLabel="Enter barcode"
          >
            <Text className="text-white font-semibold text-sm">Barcode</Text>
          </TouchableOpacity>
        </View>
        <Text className="text-xs text-gray-500 dark:text-content-muted dark:text-content-muted-dark mt-2">
          Searches installed food databases on this device.
        </Text>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 12, paddingBottom: 100 }}
        keyboardShouldPersistTaps="handled"
      >
        {libraryLoadError && (
          <View className="bg-amber-50 border border-amber-100 rounded-2xl px-4 py-3 mb-4">
            <Text className="text-amber-700 text-sm font-semibold mb-2">
              Food library needs a retry
            </Text>
            <View className="flex-row items-center">
              <Text className="text-amber-700 text-sm flex-1 mr-3">{libraryLoadError}</Text>
              <TouchableOpacity
                onPress={loadFoodLibrary}
                className="bg-amber-500 rounded-xl px-3 py-2"
                accessibilityRole="button"
                accessibilityLabel="Retry loading food library"
              >
                <Text className="text-white text-sm font-semibold">Retry</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {libraryLoading && (
          <View className="py-4 items-center">
            <ActivityIndicator size="small" color="#10b981" />
            <Text className="text-content-muted dark:text-content-muted-dark text-sm mt-2">
              Loading food library…
            </Text>
          </View>
        )}

        {showSections && (
          <>
            <FoodSection
              title="Frequent"
              foods={frequentFoods}
              onQuickAdd={openQuickAdd}
              onEdit={openEditForm}
              onDelete={handleDeleteFood}
            />
            <FoodSection
              title="Recent"
              foods={recentFoods}
              onQuickAdd={openQuickAdd}
              onEdit={openEditForm}
              onDelete={handleDeleteFood}
              onDismissRecent={dismissRecentFood}
            />
          </>
        )}

        {!hasSearchQuery && (
          <View className="mb-4">
            <View className="flex-row items-center justify-between mb-2 px-1">
              <Text className="text-xs font-semibold text-gray-500 dark:text-content-muted dark:text-content-muted-dark uppercase tracking-widest">
                My Foods
              </Text>
              <Text className="text-xs text-content-muted dark:text-content-muted-dark">
                {myFoodsSection.foods.length} items
              </Text>
            </View>
            <View className="bg-white dark:bg-gray-800 rounded-2xl overflow-hidden border border-contrast-border dark:border-contrast-border-dark">
              {myFoodsSection.foods.length === 0 ? (
                <View className="px-4 py-8 items-center">
                  <Text className="text-content-muted dark:text-content-muted-dark text-sm text-center">
                    No foods yet. Tap + to add your first food item.
                  </Text>
                </View>
              ) : (
                myFoodsSection.foods.map((food, idx) => (
                  <FoodRow
                    key={food.id}
                    food={food}
                    isLast={idx === myFoodsSection.foods.length - 1}
                    onQuickAdd={openQuickAdd}
                    onEdit={openEditForm}
                    onDelete={handleDeleteFood}
                  />
                ))
              )}
            </View>
            {myFoodsSection.foods.length >= foodResultLimit && (
              <TouchableOpacity
                onPress={() => setFoodResultLimit((limit) => limit + FOOD_SEARCH_PAGE_SIZE)}
                className="border border-contrast-border dark:border-contrast-border-dark rounded-xl py-3 items-center mt-3"
                accessibilityRole="button"
                accessibilityLabel="Show more saved foods"
              >
                <Text className="text-gray-700 dark:text-gray-200 font-semibold">Show more</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Local database results */}
        {hasSearchQuery && (
          <>
            {searchSections.map((section) => {
              const sectionLimit =
                sectionResultLimits[section.sourceId] ?? FOOD_SEARCH_SECTION_PAGE_SIZE;
              const visibleFoods = section.foods.slice(0, sectionLimit);

              return (
                <View className="mb-4" key={section.sourceId}>
                  <View className="flex-row items-center justify-between mb-2 px-1">
                    <Text className="text-xs font-semibold text-gray-500 dark:text-content-muted dark:text-content-muted-dark uppercase tracking-widest">
                      {section.title}
                    </Text>
                    {section.status === 'ready' && (
                      <Text className="text-xs text-content-muted dark:text-content-muted-dark">
                        {section.foods.length} items
                      </Text>
                    )}
                  </View>

                  {section.message ? (
                    <View className="bg-white dark:bg-gray-800 rounded-2xl border border-contrast-border dark:border-contrast-border-dark px-4 py-4">
                      <Text className="text-amber-500 text-sm text-center">{section.message}</Text>
                    </View>
                  ) : section.foods.length === 0 && !showSearchEmptyState ? (
                    <View className="bg-white dark:bg-gray-800 rounded-2xl border border-contrast-border dark:border-contrast-border-dark px-4 py-4">
                      <Text className="text-content-muted dark:text-content-muted-dark text-sm text-center">
                        {`No ${section.title} results for "${query}"`}
                      </Text>
                    </View>
                  ) : section.foods.length > 0 ? (
                    <>
                      <View className="bg-white dark:bg-gray-800 rounded-2xl overflow-hidden border border-contrast-border dark:border-contrast-border-dark">
                        {visibleFoods.map((food, idx) => (
                          <SourceFoodRow
                            key={food.id}
                            food={food}
                            isLast={idx === visibleFoods.length - 1}
                            alreadySaved={!!findSavedFoodMatch(food, foods)}
                            showSource={revealedSourceFoodId === food.id}
                            onRevealSource={(foodToReveal) =>
                              setRevealedSourceFoodId((revealedId) =>
                                revealedId === foodToReveal.id ? null : foodToReveal.id
                              )
                            }
                            onImport={handleImportSourceFood}
                            onDismissRecent={
                              section.sourceId === 'recent-foods' ? dismissRecentFood : undefined
                            }
                          />
                        ))}
                      </View>
                      {query.trim() && section.foods.length > visibleFoods.length && (
                        <TouchableOpacity
                          onPress={() =>
                            setSectionResultLimits((limits) => ({
                              ...limits,
                              [section.sourceId]: sectionLimit + FOOD_SEARCH_SECTION_PAGE_SIZE,
                            }))
                          }
                          className="border border-contrast-border dark:border-contrast-border-dark rounded-xl py-3 items-center mt-3"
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
            {showSearchEmptyState && (
              <View className="bg-white dark:bg-gray-800 rounded-2xl border border-dashed border-contrast-border dark:border-contrast-border-dark px-4 py-8 items-center mb-4">
                <Text className="text-gray-700 dark:text-gray-200 font-semibold text-base text-center">
                  {FOOD_SEARCH_EMPTY_TITLE}
                </Text>
                <Text className="text-content-muted dark:text-content-muted-dark text-sm text-center mt-2">
                  {FOOD_SEARCH_EMPTY_MESSAGE}
                </Text>
                <TouchableOpacity
                  onPress={openAddForm}
                  className="bg-action dark:bg-emerald-500 rounded-xl px-4 py-3 mt-4"
                  accessibilityRole="button"
                  accessibilityLabel="Create a custom food"
                >
                  <Text className="text-white font-semibold">Create custom food</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* FAB */}
      <TouchableOpacity
        onPress={openAddForm}
        accessibilityLabel="Add food"
        accessibilityRole="button"
        className="absolute bottom-6 right-6 w-14 h-14 bg-action dark:bg-emerald-500 rounded-full items-center justify-center"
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
      </TouchableOpacity>

      {/* Add/Edit Food Modal */}
      <Modal
        visible={showFoodForm}
        animationType="slide"
        transparent
        onRequestClose={() => setShowFoodForm(false)}
      >
        <ModalKeyboardView>
          <TouchableOpacity
            style={modalKeyboardBackdropStyle}
            activeOpacity={1}
            onPress={() => setShowFoodForm(false)}
          />
          <ScrollView
            className="bg-white dark:bg-gray-800 rounded-t-3xl"
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40 }}
            keyboardShouldPersistTaps="handled"
            style={modalKeyboardSheetStyle}
          >
            <View className="w-10 h-1 bg-gray-300 rounded-full self-center mb-5" />
            <Text className="text-xl font-bold text-gray-900 dark:text-gray-50 mb-5">
              {editingFood ? 'Edit Food' : 'New Food Item'}
            </Text>

            <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
              Food name *
            </Text>
            <TextInput
              className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50 mb-4"
              placeholder="e.g. Chicken breast"
              placeholderTextColor="#9ca3af"
              value={foodForm.name}
              onChangeText={(v) => setFoodForm((f) => ({ ...f, name: v }))}
              autoCapitalize="words"
              returnKeyType="next"
              accessibilityLabel="Food name"
            />

            <View className="flex-row mb-4">
              <View className="flex-1 mr-2">
                <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
                  Energy ({energyUnitLabel(units)}) / 100g *
                </Text>
                <TextInput
                  className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50"
                  placeholder="e.g. 165"
                  placeholderTextColor="#9ca3af"
                  value={foodForm.caloriesPer100g}
                  onChangeText={(v) => setFoodForm((f) => ({ ...f, caloriesPer100g: v }))}
                  keyboardType="numeric"
                  returnKeyType="next"
                  accessibilityLabel="Energy per 100g"
                />
              </View>
              <View className="flex-1 ml-2">
                <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
                  Serving ({servingUnitLabel(foodForm.servingUnit)})
                </Text>
                <TextInput
                  className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50"
                  placeholder={foodForm.servingUnit === 'g' ? 'e.g. 120' : 'e.g. 1'}
                  placeholderTextColor="#9ca3af"
                  value={foodForm.servingQuantity}
                  onChangeText={(v) => setFoodForm((f) => ({ ...f, servingQuantity: v }))}
                  keyboardType="numeric"
                  returnKeyType="next"
                  accessibilityLabel="Serving size"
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
                  onPress={() => setFoodForm((f) => ({ ...f, servingUnit: unit }))}
                  className={`rounded-xl px-3 py-2 border${idx > 0 ? ' ml-2' : ''}${
                    foodForm.servingUnit === unit
                      ? ' bg-action dark:bg-emerald-500 border-action dark:border-emerald-500'
                      : ' bg-gray-100 dark:bg-gray-700 border-contrast-border dark:border-contrast-border-dark'
                  }`}
                  accessibilityRole="button"
                  accessibilityLabel={`Serving unit ${label}`}
                >
                  <Text
                    className={`text-sm font-semibold${
                      foodForm.servingUnit === unit
                        ? ' text-white'
                        : ' text-gray-700 dark:text-gray-200'
                    }`}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text className="text-sm font-medium text-gray-500 dark:text-content-muted dark:text-content-muted-dark mb-2">
              Macros per 100g (optional)
            </Text>
            <View className="flex-row mb-6">
              <View className="flex-1 mr-1">
                <Text className="text-xs text-content-muted dark:text-content-muted-dark mb-1">
                  Protein (g)
                </Text>
                <TextInput
                  className="bg-gray-100 dark:bg-gray-700 rounded-xl px-3 py-3 text-gray-900 dark:text-gray-50"
                  placeholder="0"
                  placeholderTextColor="#9ca3af"
                  value={foodForm.proteinPer100g}
                  onChangeText={(v) => setFoodForm((f) => ({ ...f, proteinPer100g: v }))}
                  keyboardType="numeric"
                  returnKeyType="next"
                  accessibilityLabel="Protein per 100g"
                />
              </View>
              <View className="flex-1 mx-1">
                <Text className="text-xs text-content-muted dark:text-content-muted-dark mb-1">
                  Carbs (g)
                </Text>
                <TextInput
                  className="bg-gray-100 dark:bg-gray-700 rounded-xl px-3 py-3 text-gray-900 dark:text-gray-50"
                  placeholder="0"
                  placeholderTextColor="#9ca3af"
                  value={foodForm.carbsPer100g}
                  onChangeText={(v) => setFoodForm((f) => ({ ...f, carbsPer100g: v }))}
                  keyboardType="numeric"
                  returnKeyType="next"
                  accessibilityLabel="Carbs per 100g"
                />
              </View>
              <View className="flex-1 ml-1">
                <Text className="text-xs text-content-muted dark:text-content-muted-dark mb-1">
                  Fat (g)
                </Text>
                <TextInput
                  className="bg-gray-100 dark:bg-gray-700 rounded-xl px-3 py-3 text-gray-900 dark:text-gray-50"
                  placeholder="0"
                  placeholderTextColor="#9ca3af"
                  value={foodForm.fatPer100g}
                  onChangeText={(v) => setFoodForm((f) => ({ ...f, fatPer100g: v }))}
                  keyboardType="numeric"
                  returnKeyType="done"
                  accessibilityLabel="Fat per 100g"
                />
              </View>
            </View>

            <TouchableOpacity
              onPress={handleSaveFood}
              className="bg-action dark:bg-emerald-500 rounded-xl py-4 items-center mb-3"
              accessibilityLabel={editingFood ? 'Save food changes' : 'Add food to library'}
              accessibilityRole="button"
            >
              <Text className="text-white font-bold text-base">
                {editingFood ? 'Save Changes' : 'Add to Library'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setShowFoodForm(false)}
              className="py-3 items-center"
              accessibilityLabel="Cancel food form"
              accessibilityRole="button"
            >
              <Text className="text-gray-500 dark:text-content-muted dark:text-content-muted-dark">
                Cancel
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </ModalKeyboardView>
      </Modal>

      {/* Barcode Lookup Modal */}
      <Modal
        visible={showBarcodeModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowBarcodeModal(false)}
      >
        <ModalKeyboardView>
          <TouchableOpacity
            style={modalKeyboardBackdropStyle}
            activeOpacity={1}
            onPress={() => setShowBarcodeModal(false)}
          />
          <View className="bg-white dark:bg-gray-800 rounded-t-3xl px-5 pt-4 pb-10">
            <View className="w-10 h-1 bg-gray-300 rounded-full self-center mb-5" />
            <Text className="text-xl font-bold text-gray-900 dark:text-gray-50 mb-5">
              Barcode Lookup
            </Text>

            <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
              Barcode number
            </Text>
            <TextInput
              className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50 mb-3"
              placeholder="e.g. 737628064502"
              placeholderTextColor="#9ca3af"
              value={barcodeInput}
              onChangeText={(value) => {
                setBarcodeInput(value);
                setBarcodeError(null);
              }}
              keyboardType="numeric"
              returnKeyType="search"
              onSubmitEditing={handleBarcodeLookup}
              accessibilityLabel="Barcode number"
              autoFocus
            />

            {barcodeError && (
              <Text className="text-amber-500 text-sm text-center mb-4">{barcodeError}</Text>
            )}

            <TouchableOpacity
              onPress={handleBarcodeLookup}
              disabled={barcodeLoading}
              className={`rounded-xl py-4 items-center mb-3 ${
                barcodeLoading ? 'bg-gray-200 dark:bg-gray-700' : 'bg-action dark:bg-emerald-500'
              }`}
              accessibilityRole="button"
              accessibilityLabel="Look up barcode"
            >
              {barcodeLoading ? (
                <ActivityIndicator size="small" color="#9ca3af" />
              ) : (
                <Text className="text-white font-bold text-base">Look Up Barcode</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setShowBarcodeModal(false)}
              className="py-3 items-center"
            >
              <Text className="text-gray-500 dark:text-content-muted dark:text-content-muted-dark">
                Cancel
              </Text>
            </TouchableOpacity>
          </View>
        </ModalKeyboardView>
      </Modal>

      {/* Quick Add to Diary Modal */}
      <Modal
        visible={!!quickAddFood}
        animationType="slide"
        transparent
        onRequestClose={() => setQuickAddFood(null)}
      >
        <ModalKeyboardView>
          <TouchableOpacity
            style={modalKeyboardBackdropStyle}
            activeOpacity={1}
            onPress={() => setQuickAddFood(null)}
          />
          <View className="bg-white dark:bg-gray-800 rounded-t-3xl px-5 pt-4 pb-10">
            <View className="w-10 h-1 bg-gray-300 rounded-full self-center mb-5" />
            <FoodNameText
              name={quickAddFood?.name ?? ''}
              className="text-xl font-bold text-gray-900 dark:text-gray-50 mb-1"
            />
            {quickAddFood && (
              <View className="flex-row items-center mb-5">
                <Text className="text-content-muted dark:text-content-muted-dark text-sm">
                  {formatEnergy(quickAddFood.caloriesPer100g, units)} per 100g
                </Text>
                <FoodQualityIndicator quality={quickAddFood.quality} className="ml-1.5" />
              </View>
            )}

            <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
              Quantity ({servingUnitDisplayLabel(quickAddFood, quickAddUnit)})
            </Text>
            <TextInput
              className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50 mb-3"
              value={quickAddQuantity}
              onChangeText={setQuickAddQuantity}
              keyboardType="numeric"
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleQuickAdd}
              accessibilityLabel="Food quantity"
            />

            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3">
              {availableServingUnitOptions(quickAddFood).map(
                ({ unit, label, qualityLabel }, idx) => (
                  <TouchableOpacity
                    key={unit}
                    onPress={() => {
                      setQuickAddQuantity((quantity) =>
                        convertServingQuantityInputForUnit({
                          food: quickAddFood,
                          quantity,
                          unit: quickAddUnit,
                          nextUnit: unit,
                        })
                      );
                      setQuickAddUnit(unit);
                    }}
                    className={`rounded-xl px-3 py-2 border${idx > 0 ? ' ml-2' : ''}${
                      quickAddUnit === unit
                        ? ' bg-action dark:bg-emerald-500 border-action dark:border-emerald-500'
                        : ' bg-gray-100 dark:bg-gray-700 border-contrast-border dark:border-contrast-border-dark'
                    }`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: quickAddUnit === unit }}
                    accessibilityLabel={`Quantity unit ${label}, ${qualityLabel}${
                      quickAddUnit === unit ? ', selected' : ''
                    }`}
                  >
                    <Text
                      className={`text-sm font-semibold${
                        quickAddUnit === unit ? ' text-white' : ' text-gray-700 dark:text-gray-200'
                      }`}
                      numberOfLines={1}
                    >
                      {label}
                    </Text>
                    <ServingQualityIndicator
                      label={qualityLabel}
                      selected={quickAddUnit === unit}
                    />
                  </TouchableOpacity>
                )
              )}
            </ScrollView>

            {quickAddCalories !== null && (
              <Text className="text-content-muted dark:text-content-muted-dark text-sm text-center mb-4">
                = {formatEnergy(quickAddCalories, units)} (
                {formatServingAmount({
                  servingQuantity: parseFloat(quickAddQuantity),
                  servingUnit: quickAddUnit,
                  quantityG: quickAddFood
                    ? servingQuantityToGrams({
                        foodName: quickAddFood.name,
                        quantity: parseFloat(quickAddQuantity),
                        unit: quickAddUnit,
                        servingSizeG: quickAddFood.servingSizeG,
                        servingUnit: quickAddFood.servingUnit,
                        servingWeightsG: quickAddFood.servingWeightsG,
                      })
                    : 0,
                })}
                )
              </Text>
            )}

            <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-2">Meal</Text>
            <View className="flex-row mb-6">
              {MEAL_TYPES.map((mt, idx) => (
                <TouchableOpacity
                  key={mt}
                  onPress={() => setQuickAddMealType(mt)}
                  accessibilityRole="button"
                  accessibilityLabel={MEAL_LABELS[mt]}
                  accessibilityState={{ checked: quickAddMealType === mt }}
                  className={`flex-1 py-2.5 rounded-xl items-center${idx > 0 ? ' ml-2' : ''}${quickAddMealType === mt ? ' bg-action dark:bg-emerald-500' : ' bg-gray-100 dark:bg-gray-700'}`}
                >
                  <Text
                    className={`text-xs font-semibold${quickAddMealType === mt ? ' text-white' : ' text-gray-600 dark:text-gray-300'}`}
                    numberOfLines={1}
                  >
                    {MEAL_LABELS[mt]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              onPress={handleQuickAdd}
              className="bg-action dark:bg-emerald-500 rounded-xl py-4 items-center mb-3"
              accessibilityRole="button"
              accessibilityLabel="Add to today's diary"
            >
              <Text className="text-white font-bold text-base">{"Add to today's diary"}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setQuickAddFood(null)} className="py-3 items-center">
              <Text className="text-gray-500 dark:text-content-muted dark:text-content-muted-dark">
                Cancel
              </Text>
            </TouchableOpacity>
          </View>
        </ModalKeyboardView>
      </Modal>
    </SafeAreaView>
  );
}
