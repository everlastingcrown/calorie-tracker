import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDiaryStore } from '@/stores/diaryStore';
import { useFoodStore } from '@/stores/foodStore';
import { useTargetsStore } from '@/stores/targetsStore';
import type { DiaryEntry, Food } from '@/types';

const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
type MealType = (typeof MEAL_TYPES)[number];
const EAT_AGAIN_FILTER_TYPES = ['all', ...MEAL_TYPES] as const;
type EatAgainFilterType = (typeof EAT_AGAIN_FILTER_TYPES)[number];

const MEAL_LABELS: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snacks',
};

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function dateOffset(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatDateLabel(date: string, today: string): string {
  if (date === today) return 'Today';
  const yesterday = dateOffset(today, -1);
  if (date === yesterday) return 'Yesterday';
  const d = new Date(date + 'T00:00:00');
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

type EnrichedEntry = DiaryEntry & { food: Food; totalCalories: number };

interface RecentMealGroup {
  date: string;
  mealType: MealType;
  entries: EnrichedEntry[];
  totalCalories: number;
}

interface AddForm {
  name: string;
  calories: string;
  mealType: MealType;
  quantityG: string;
}

interface QuickAddForm {
  calories: string;
  label: string;
  mealType: MealType;
}

export default function DiaryScreen() {
  const {
    entries,
    selectedDate,
    weeklyEntries,
    loadEntriesForDate,
    addEntry,
    removeEntry,
    updateEntry,
    loadWeeklyData,
  } = useDiaryStore();
  const { foods, loadFoods, addFood } = useFoodStore();
  const { currentTarget, loadCurrentTarget } = useTargetsStore();

  const quickAddLabelRef = useRef<TextInput>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showQuickAddModal, setShowQuickAddModal] = useState(false);
  const [quickForm, setQuickForm] = useState<QuickAddForm>({
    calories: '',
    label: '',
    mealType: 'snack',
  });
  const [editingEntry, setEditingEntry] = useState<DiaryEntry | null>(null);
  const [editQuantity, setEditQuantity] = useState('');
  const [form, setForm] = useState<AddForm>({
    name: '',
    calories: '',
    mealType: 'breakfast',
    quantityG: '100',
  });

  const [showEatAgainModal, setShowEatAgainModal] = useState(false);
  const [eatAgainStep, setEatAgainStep] = useState<'pick' | 'confirm'>('pick');
  const [eatAgainFilterType, setEatAgainFilterType] = useState<EatAgainFilterType>('all');
  const [eatAgainItems, setEatAgainItems] = useState<
    { entry: EnrichedEntry; quantityStr: string }[]
  >([]);
  const [eatAgainTargetMealType, setEatAgainTargetMealType] = useState<MealType>('breakfast');

  const [today, setToday] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });

  // Auto-update today at midnight
  useEffect(() => {
    const now = new Date();
    const msUntilMidnight =
      new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
    const t = setTimeout(() => {
      const d = new Date();
      setToday(
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      );
    }, msUntilMidnight);
    return () => clearTimeout(t);
  }, [today]);

  // Initial load
  useEffect(() => {
    loadEntriesForDate(today);
    loadWeeklyData(today);
    loadCurrentTarget(today);
    loadFoods();
  }, [today, loadEntriesForDate, loadWeeklyData, loadCurrentTarget, loadFoods]);

  const navigateToDate = useCallback(
    (date: string) => {
      loadEntriesForDate(date);
      loadWeeklyData(date);
      loadCurrentTarget(date);
    },
    [loadEntriesForDate, loadWeeklyData, loadCurrentTarget]
  );

  const foodMap = useMemo(() => {
    const map = new Map<string, Food>();
    for (const f of foods) map.set(f.id, f);
    return map;
  }, [foods]);

  const enrichedEntries = useMemo<EnrichedEntry[]>(() => {
    return entries
      .map((entry) => {
        const food = foodMap.get(entry.foodId);
        if (!food) return null;
        const totalCalories = Math.round((food.caloriesPer100g * entry.quantityG) / 100);
        return { ...entry, food, totalCalories };
      })
      .filter((e): e is EnrichedEntry => e !== null)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [entries, foodMap]);

  const totalCalories = useMemo(
    () => enrichedEntries.reduce((sum, e) => sum + e.totalCalories, 0),
    [enrichedEntries]
  );

  const targetCalories = currentTarget?.calories ?? null;
  const remaining = targetCalories !== null ? targetCalories - totalCalories : null;
  const progress = targetCalories ? Math.min(totalCalories / targetCalories, 1) : 0;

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

  const maxWeeklyCal = useMemo(
    () => Math.max(...weeklyTotals.map((w) => w.calories), targetCalories ?? 0, 1),
    [weeklyTotals, targetCalories]
  );

  const recentMealGroups = useMemo<RecentMealGroup[]>(() => {
    const groupMap = new Map<string, RecentMealGroup>();
    for (const entry of weeklyEntries) {
      if (entry.date === selectedDate) continue;
      const food = foodMap.get(entry.foodId);
      if (!food) continue;
      const totalCalories = Math.round((food.caloriesPer100g * entry.quantityG) / 100);
      const enriched: EnrichedEntry = { ...entry, food, totalCalories };
      const key = `${entry.date}|${entry.mealType}`;
      if (!groupMap.has(key)) {
        groupMap.set(key, {
          date: entry.date,
          mealType: entry.mealType as MealType,
          entries: [],
          totalCalories: 0,
        });
      }
      const group = groupMap.get(key)!;
      group.entries.push(enriched);
      group.totalCalories += totalCalories;
    }
    return Array.from(groupMap.values()).sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        MEAL_TYPES.indexOf(a.mealType) - MEAL_TYPES.indexOf(b.mealType)
    );
  }, [weeklyEntries, foodMap, selectedDate]);

  const filteredGroups = useMemo(
    () =>
      eatAgainFilterType === 'all'
        ? recentMealGroups
        : recentMealGroups.filter((g) => g.mealType === eatAgainFilterType),
    [recentMealGroups, eatAgainFilterType]
  );

  function handleAddEntry() {
    const name = form.name.trim();
    const calories = parseFloat(form.calories);
    const quantityG = parseFloat(form.quantityG);

    if (!name || isNaN(calories) || calories <= 0 || isNaN(quantityG) || quantityG <= 0) {
      Alert.alert('Invalid input', 'Please fill in all fields with valid values.');
      return;
    }

    const caloriesPer100g = (calories / quantityG) * 100;
    const now = new Date().toISOString();
    const foodId = generateId();

    const food: Food = {
      id: foodId,
      name,
      caloriesPer100g,
      proteinPer100g: 0,
      carbsPer100g: 0,
      fatPer100g: 0,
      servingSizeG: null,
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
      createdAt: now,
    };

    addFood(food);
    addEntry(entry);
    loadWeeklyData(selectedDate);
    setShowAddModal(false);
    setForm({ name: '', calories: '', mealType: 'breakfast', quantityG: '100' });
  }

  function handleQuickAdd() {
    const calories = parseFloat(quickForm.calories);
    if (isNaN(calories) || calories <= 0) {
      Alert.alert('Invalid input', 'Please enter a valid calorie amount.');
      return;
    }

    const label = quickForm.label.trim() || 'Quick add';
    const now = new Date().toISOString();
    const foodId = generateId();

    const food: Food = {
      id: foodId,
      name: label,
      caloriesPer100g: calories,
      proteinPer100g: 0,
      carbsPer100g: 0,
      fatPer100g: 0,
      servingSizeG: null,
      barcode: null,
      source: 'quick_add',
      createdAt: now,
    };

    const entry: DiaryEntry = {
      id: generateId(),
      foodId,
      date: selectedDate,
      mealType: quickForm.mealType,
      quantityG: 100,
      createdAt: now,
    };

    addFood(food);
    addEntry(entry);
    loadWeeklyData(selectedDate);
    setShowQuickAddModal(false);
    setQuickForm({ calories: '', label: '', mealType: 'snack' });
  }

  function handleDeleteEntry(id: string) {
    const doDelete = () => {
      removeEntry(id);
      loadWeeklyData(selectedDate);
    };
    if (Platform.OS === 'web') {
      if (window.confirm('Remove this food from your diary?')) doDelete();
      return;
    }
    Alert.alert('Delete entry', 'Remove this food from your diary?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: doDelete },
    ]);
  }

  function openEditModal(entry: DiaryEntry) {
    setEditingEntry(entry);
    setEditQuantity(entry.quantityG.toString());
  }

  function handleSaveEdit() {
    if (!editingEntry) return;
    const quantityG = parseFloat(editQuantity);
    if (isNaN(quantityG) || quantityG <= 0) return;
    updateEntry(editingEntry.id, quantityG);
    loadWeeklyData(selectedDate);
    setEditingEntry(null);
  }

  const editFood = editingEntry ? foodMap.get(editingEntry.foodId) : undefined;
  const editPreviewCalories =
    editFood && editQuantity && !isNaN(parseFloat(editQuantity))
      ? Math.round((editFood.caloriesPer100g * parseFloat(editQuantity)) / 100)
      : null;

  function openEatAgainModal(filterType: EatAgainFilterType = 'all') {
    setEatAgainStep('pick');
    setEatAgainFilterType(filterType);
    setShowEatAgainModal(true);
  }

  function selectGroupToRepeat(group: RecentMealGroup) {
    setEatAgainItems(group.entries.map((e) => ({ entry: e, quantityStr: e.quantityG.toString() })));
    setEatAgainTargetMealType(group.mealType);
    setEatAgainStep('confirm');
    setShowEatAgainModal(true);
  }

  function handleConfirmEatAgain() {
    const validItems = eatAgainItems.filter(({ quantityStr }) => {
      const q = parseFloat(quantityStr);
      return !isNaN(q) && q > 0;
    });
    if (validItems.length === 0) return;
    const now = new Date().toISOString();
    for (const { entry, quantityStr } of validItems) {
      const newEntry: DiaryEntry = {
        id: generateId(),
        foodId: entry.foodId,
        date: selectedDate,
        mealType: eatAgainTargetMealType,
        quantityG: parseFloat(quantityStr),
        createdAt: now,
      };
      addEntry(newEntry);
    }
    loadWeeklyData(selectedDate);
    setShowEatAgainModal(false);
  }

  const canGoForward = selectedDate < today;

  return (
    <SafeAreaView className="flex-1 bg-gray-50">
      {/* Header: date nav + calorie summary + progress bar */}
      <View className="bg-white px-4 pt-3 pb-4 border-b border-gray-200">
        <View className="flex-row items-center justify-between mb-2">
          <TouchableOpacity
            onPress={() => navigateToDate(dateOffset(selectedDate, -1))}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            className="w-8 h-8 items-center justify-center"
          >
            <Text className="text-2xl text-gray-400">‹</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => selectedDate !== today && navigateToDate(today)}
            activeOpacity={selectedDate !== today ? 0.6 : 1}
          >
            <Text className="text-base font-semibold text-gray-800">
              {formatDateLabel(selectedDate, today)}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigateToDate(dateOffset(selectedDate, 1))}
            disabled={!canGoForward}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            className="w-8 h-8 items-center justify-center"
          >
            <Text className={`text-2xl ${canGoForward ? 'text-gray-400' : 'text-gray-200'}`}>
              ›
            </Text>
          </TouchableOpacity>
        </View>

        <View className="flex-row items-baseline">
          <Text className="text-4xl font-bold text-emerald-600">{totalCalories}</Text>
          <Text className="text-base text-gray-400 ml-1">kcal</Text>
          {remaining !== null && (
            <Text className={`text-sm ml-2 ${remaining >= 0 ? 'text-gray-400' : 'text-red-400'}`}>
              {remaining >= 0 ? `${remaining} remaining` : `${Math.abs(remaining)} over`}
            </Text>
          )}
        </View>

        {targetCalories !== null && (
          <View className="mt-2">
            <View className="h-2 bg-gray-100 rounded-full overflow-hidden">
              <View
                className={`h-full rounded-full ${progress >= 1 ? 'bg-red-400' : 'bg-emerald-500'}`}
                style={{ width: `${Math.min(progress * 100, 100)}%` }}
              />
            </View>
            <Text className="text-xs text-gray-400 mt-1 text-right">
              goal: {targetCalories} kcal
            </Text>
          </View>
        )}
      </View>

      {/* Weekly overview strip */}
      <View className="bg-white border-b border-gray-100 px-3 py-2">
        <View className="flex-row">
          {weeklyTotals.map(({ date, calories }) => {
            const isSelected = date === selectedDate;
            const isFuture = date > today;
            const barHeight = isFuture ? 0 : Math.round((calories / maxWeeklyCal) * 28);
            const dayLetter = new Date(date + 'T00:00:00').toLocaleDateString('en-US', {
              weekday: 'narrow',
            });
            return (
              <TouchableOpacity
                key={date}
                className="flex-1 items-center"
                onPress={() => !isFuture && navigateToDate(date)}
                activeOpacity={isFuture ? 1 : 0.6}
              >
                <Text
                  className={`text-xs font-medium ${isSelected ? 'text-emerald-600' : 'text-gray-400'}`}
                >
                  {dayLetter}
                </Text>
                <View
                  style={{ height: 28, width: 16 }}
                  className="bg-gray-100 rounded-sm my-1 justify-end overflow-hidden"
                >
                  {barHeight > 0 && (
                    <View
                      style={{ height: barHeight, width: '100%' }}
                      className={isSelected ? 'bg-emerald-500' : 'bg-emerald-200'}
                    />
                  )}
                </View>
                <Text
                  className={`text-xs ${isSelected ? 'text-emerald-600 font-semibold' : 'text-gray-300'}`}
                  numberOfLines={1}
                >
                  {isFuture ? '' : calories > 0 ? `${calories}` : '–'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Meal sections */}
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 12, paddingBottom: 100 }}
        keyboardShouldPersistTaps="handled"
      >
        {MEAL_TYPES.map((mealType) => {
          const mealEntries = enrichedEntries.filter((e) => e.mealType === mealType);
          const mealCalories = mealEntries.reduce((sum, e) => sum + e.totalCalories, 0);
          const recentGroupsForType = recentMealGroups.filter((g) => g.mealType === mealType);

          return (
            <View key={mealType} className="mb-4">
              <View className="flex-row items-center justify-between mb-1.5 px-1">
                <Text className="text-xs font-semibold text-gray-500 uppercase tracking-widest">
                  {MEAL_LABELS[mealType]}
                </Text>
                <View className="flex-row items-center">
                  {mealCalories > 0 && (
                    <Text className="text-xs text-gray-400 mr-3">{mealCalories} kcal</Text>
                  )}
                  {recentGroupsForType.length > 0 && (
                    <TouchableOpacity
                      onPress={() => openEatAgainModal(mealType)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Text className="text-xs text-emerald-500 font-medium">Eat again</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              <View className="bg-white rounded-2xl overflow-hidden border border-gray-100">
                {mealEntries.length === 0 ? (
                  <View className="px-4 py-3">
                    {recentGroupsForType.length === 0 ? (
                      <Text className="text-gray-300 text-sm text-center">No entries yet</Text>
                    ) : (
                      <>
                        <Text className="text-gray-300 text-sm text-center mb-3">
                          No entries yet
                        </Text>
                        {recentGroupsForType.slice(0, 2).map((group) => (
                          <TouchableOpacity
                            key={`${group.date}|${group.mealType}`}
                            onPress={() => selectGroupToRepeat(group)}
                            className="flex-row items-center bg-gray-50 rounded-xl px-3 py-2.5 mb-2 border border-gray-100"
                            activeOpacity={0.6}
                            accessibilityLabel="Repeat this meal"
                          >
                            <View className="flex-1 mr-2">
                              <Text className="text-xs text-gray-400 mb-0.5">
                                {formatDateLabel(group.date, today)}
                              </Text>
                              <Text className="text-sm text-gray-700" numberOfLines={1}>
                                {group.entries.map((e) => e.food.name).join(', ')}
                              </Text>
                            </View>
                            <Text className="text-xs text-gray-400 mr-2">
                              {group.totalCalories} kcal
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
                      className={`flex-row items-center px-4 py-3 ${idx > 0 ? 'border-t border-gray-100' : ''}`}
                    >
                      <TouchableOpacity
                        className="flex-1 flex-row items-center"
                        onPress={() => openEditModal(e)}
                        activeOpacity={0.6}
                      >
                        <View className="flex-1 mr-3">
                          <Text className="text-gray-900 font-medium" numberOfLines={1}>
                            {e.food.name}
                          </Text>
                          <Text className="text-gray-400 text-xs mt-0.5">{e.quantityG}g</Text>
                        </View>
                        <Text className="text-gray-700 font-semibold text-sm mr-3">
                          {e.totalCalories} kcal
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleDeleteEntry(e.id)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Text className="text-red-400 text-base">✕</Text>
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </View>
            </View>
          );
        })}
      </ScrollView>

      {/* Quick-add calorie button */}
      <TouchableOpacity
        onPress={() => setShowQuickAddModal(true)}
        accessibilityLabel="Quick add calories"
        accessibilityRole="button"
        className="absolute bottom-6 right-24 w-14 h-14 bg-white border-2 border-emerald-500 rounded-full items-center justify-center"
        style={{
          elevation: 6,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 3 },
          shadowOpacity: 0.15,
          shadowRadius: 4,
        }}
      >
        <Text className="text-emerald-500 text-xl font-bold">⚡</Text>
      </TouchableOpacity>

      {/* Floating add button */}
      <TouchableOpacity
        onPress={() => setShowAddModal(true)}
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
      </TouchableOpacity>

      {/* Quick Add Calories modal */}
      <Modal
        visible={showQuickAddModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowQuickAddModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <TouchableOpacity
            style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' }}
            activeOpacity={1}
            onPress={() => setShowQuickAddModal(false)}
          />
          <View className="bg-white rounded-t-3xl px-5 pt-4 pb-10">
            <View className="w-10 h-1 bg-gray-300 rounded-full self-center mb-5" />
            <Text className="text-xl font-bold text-gray-900 mb-1">Quick Add</Text>
            <Text className="text-sm text-gray-400 mb-5">Log calories without a food item</Text>

            <Text className="text-sm font-medium text-gray-600 mb-1">Calories (kcal)</Text>
            <TextInput
              className="bg-gray-100 rounded-xl px-4 py-3 text-gray-900 text-2xl font-semibold mb-4"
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

            <Text className="text-sm font-medium text-gray-600 mb-1">Label (optional)</Text>
            <TextInput
              ref={quickAddLabelRef}
              className="bg-gray-100 rounded-xl px-4 py-3 text-gray-900 mb-4"
              placeholder="e.g. afternoon snack"
              placeholderTextColor="#9ca3af"
              value={quickForm.label}
              onChangeText={(v) => setQuickForm((f) => ({ ...f, label: v }))}
              autoCapitalize="none"
              returnKeyType="done"
              accessibilityLabel="Label input"
            />

            <Text className="text-sm font-medium text-gray-600 mb-2">Meal type</Text>
            <View className="flex-row mb-6">
              {MEAL_TYPES.map((mt, idx) => (
                <TouchableOpacity
                  key={mt}
                  onPress={() => setQuickForm((f) => ({ ...f, mealType: mt }))}
                  accessibilityRole="button"
                  accessibilityLabel={MEAL_LABELS[mt]}
                  className={`flex-1 py-2.5 rounded-xl items-center${idx > 0 ? ' ml-2' : ''}${quickForm.mealType === mt ? ' bg-emerald-500' : ' bg-gray-100'}`}
                >
                  <Text
                    className={`text-xs font-semibold${quickForm.mealType === mt ? ' text-white' : ' text-gray-600'}`}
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
              <Text className="text-gray-500">Cancel</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Add Food modal */}
      <Modal
        visible={showAddModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowAddModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <TouchableOpacity
            style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' }}
            activeOpacity={1}
            onPress={() => setShowAddModal(false)}
          />
          <View className="bg-white rounded-t-3xl px-5 pt-4 pb-10">
            <View className="w-10 h-1 bg-gray-300 rounded-full self-center mb-5" />
            <Text className="text-xl font-bold text-gray-900 mb-5">Add Food</Text>

            <Text className="text-sm font-medium text-gray-600 mb-1">Food name</Text>
            <TextInput
              className="bg-gray-100 rounded-xl px-4 py-3 text-gray-900 mb-4"
              placeholder="e.g. Chicken breast"
              placeholderTextColor="#9ca3af"
              value={form.name}
              onChangeText={(v) => setForm((f) => ({ ...f, name: v }))}
              autoCapitalize="words"
              returnKeyType="next"
            />

            <View className="flex-row mb-4">
              <View className="flex-1 mr-2">
                <Text className="text-sm font-medium text-gray-600 mb-1">Calories (kcal)</Text>
                <TextInput
                  className="bg-gray-100 rounded-xl px-4 py-3 text-gray-900"
                  placeholder="e.g. 350"
                  placeholderTextColor="#9ca3af"
                  value={form.calories}
                  onChangeText={(v) => setForm((f) => ({ ...f, calories: v }))}
                  keyboardType="numeric"
                  returnKeyType="next"
                />
              </View>
              <View className="flex-1 ml-2">
                <Text className="text-sm font-medium text-gray-600 mb-1">Quantity (g)</Text>
                <TextInput
                  className="bg-gray-100 rounded-xl px-4 py-3 text-gray-900"
                  placeholder="100"
                  placeholderTextColor="#9ca3af"
                  value={form.quantityG}
                  onChangeText={(v) => setForm((f) => ({ ...f, quantityG: v }))}
                  keyboardType="numeric"
                  returnKeyType="done"
                />
              </View>
            </View>

            <Text className="text-sm font-medium text-gray-600 mb-2">Meal type</Text>
            <View className="flex-row mb-6">
              {MEAL_TYPES.map((mt, idx) => (
                <TouchableOpacity
                  key={mt}
                  onPress={() => setForm((f) => ({ ...f, mealType: mt }))}
                  className={`flex-1 py-2.5 rounded-xl items-center${idx > 0 ? ' ml-2' : ''}${form.mealType === mt ? ' bg-emerald-500' : ' bg-gray-100'}`}
                >
                  <Text
                    className={`text-xs font-semibold${form.mealType === mt ? ' text-white' : ' text-gray-600'}`}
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
            >
              <Text className="text-white font-bold text-base">Add to diary</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setShowAddModal(false)} className="py-3 items-center">
              <Text className="text-gray-500">Cancel</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Edit entry modal */}
      <Modal
        visible={!!editingEntry}
        animationType="slide"
        transparent
        onRequestClose={() => setEditingEntry(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <TouchableOpacity
            style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' }}
            activeOpacity={1}
            onPress={() => setEditingEntry(null)}
          />
          <View className="bg-white rounded-t-3xl px-5 pt-4 pb-10">
            <View className="w-10 h-1 bg-gray-300 rounded-full self-center mb-5" />
            <Text className="text-xl font-bold text-gray-900 mb-1" numberOfLines={1}>
              {editFood?.name ?? 'Edit entry'}
            </Text>
            {editFood && (
              <Text className="text-gray-400 text-sm mb-5">
                {editFood.caloriesPer100g.toFixed(0)} kcal per 100g
              </Text>
            )}

            <Text className="text-sm font-medium text-gray-600 mb-1">Quantity (g)</Text>
            <TextInput
              className="bg-gray-100 rounded-xl px-4 py-3 text-gray-900 mb-3"
              value={editQuantity}
              onChangeText={setEditQuantity}
              keyboardType="numeric"
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleSaveEdit}
            />

            {editPreviewCalories !== null && (
              <Text className="text-gray-400 text-sm text-center mb-5">
                = {editPreviewCalories} kcal
              </Text>
            )}

            <TouchableOpacity
              onPress={handleSaveEdit}
              className="bg-emerald-500 rounded-xl py-4 items-center mb-3"
            >
              <Text className="text-white font-bold text-base">Save</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setEditingEntry(null)} className="py-3 items-center">
              <Text className="text-gray-500">Cancel</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Eat Again modal — pick a past meal or confirm quantities */}
      <Modal
        visible={showEatAgainModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowEatAgainModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <TouchableOpacity
            style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' }}
            activeOpacity={1}
            onPress={() => setShowEatAgainModal(false)}
          />
          <View className="bg-white rounded-t-3xl px-5 pt-4 pb-10" style={{ maxHeight: '85%' }}>
            <View className="w-10 h-1 bg-gray-300 rounded-full self-center mb-4" />

            {eatAgainStep === 'pick' ? (
              <>
                <Text className="text-xl font-bold text-gray-900 mb-4">Eat again</Text>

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
                      className={`px-4 py-1.5 rounded-full${idx > 0 ? ' ml-2' : ''}${eatAgainFilterType === type ? ' bg-emerald-500' : ' bg-gray-100'}`}
                    >
                      <Text
                        className={`text-sm font-medium${eatAgainFilterType === type ? ' text-white' : ' text-gray-600'}`}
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
                        className="bg-gray-50 rounded-2xl px-4 py-3 mb-3 border border-gray-100"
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
                            {group.totalCalories} kcal
                          </Text>
                        </View>
                        <Text className="text-sm text-gray-700" numberOfLines={2}>
                          {group.entries.map((e) => `${e.food.name} (${e.quantityG}g)`).join(' · ')}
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
                  <Text className="text-xl font-bold text-gray-900">Confirm</Text>
                </View>

                <Text className="text-sm font-medium text-gray-600 mb-2">Add to meal</Text>
                <View className="flex-row mb-4">
                  {MEAL_TYPES.map((mt, idx) => (
                    <TouchableOpacity
                      key={mt}
                      onPress={() => setEatAgainTargetMealType(mt)}
                      className={`flex-1 py-2.5 rounded-xl items-center${idx > 0 ? ' ml-2' : ''}${eatAgainTargetMealType === mt ? ' bg-emerald-500' : ' bg-gray-100'}`}
                    >
                      <Text
                        className={`text-xs font-semibold${eatAgainTargetMealType === mt ? ' text-white' : ' text-gray-600'}`}
                        numberOfLines={1}
                      >
                        {MEAL_LABELS[mt]}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <ScrollView showsVerticalScrollIndicator={false}>
                  {eatAgainItems.map(({ entry, quantityStr }, idx) => (
                    <View
                      key={entry.id}
                      className={`flex-row items-center py-3${idx > 0 ? ' border-t border-gray-100' : ''}`}
                    >
                      <View className="flex-1 mr-3">
                        <Text className="text-gray-900 font-medium" numberOfLines={1}>
                          {entry.food.name}
                        </Text>
                        <Text className="text-xs text-gray-400 mt-0.5">
                          {entry.food.caloriesPer100g.toFixed(0)} kcal / 100g
                        </Text>
                      </View>
                      <View className="flex-row items-center">
                        <TextInput
                          className="bg-gray-100 rounded-xl px-3 py-2 text-gray-900 text-center"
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
                        />
                        <Text className="text-gray-400 text-xs ml-1">g</Text>
                      </View>
                    </View>
                  ))}
                </ScrollView>

                <View className="border-t border-gray-100 pt-3 mt-2 mb-4">
                  <Text className="text-center text-gray-500 text-sm">
                    Total:{' '}
                    {eatAgainItems.reduce((sum, { entry, quantityStr }) => {
                      const qty = parseFloat(quantityStr);
                      return (
                        sum +
                        (isNaN(qty) ? 0 : Math.round((entry.food.caloriesPer100g * qty) / 100))
                      );
                    }, 0)}{' '}
                    kcal
                  </Text>
                </View>

                <TouchableOpacity
                  onPress={handleConfirmEatAgain}
                  className="bg-emerald-500 rounded-xl py-4 items-center mb-3"
                >
                  <Text className="text-white font-bold text-base">Add to diary</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setShowEatAgainModal(false)}
                  className="py-3 items-center"
                >
                  <Text className="text-gray-500">Cancel</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}
