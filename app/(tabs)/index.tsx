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
  KeyboardAvoidingView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDiaryStore } from '@/stores/diaryStore';
import { useFoodStore } from '@/stores/foodStore';
import type { DiaryEntry, Food } from '@/types';

const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
type MealType = (typeof MEAL_TYPES)[number];

const MEAL_LABELS: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snacks',
};

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

type EnrichedEntry = DiaryEntry & { food: Food; totalCalories: number };

interface AddForm {
  name: string;
  calories: string;
  mealType: MealType;
  quantityG: string;
}

export default function DiaryScreen() {
  const { entries, selectedDate, loadEntriesForDate, addEntry, removeEntry, updateEntry } =
    useDiaryStore();
  const { foods, loadFoods, addFood } = useFoodStore();

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingEntry, setEditingEntry] = useState<DiaryEntry | null>(null);
  const [editQuantity, setEditQuantity] = useState('');
  const [form, setForm] = useState<AddForm>({
    name: '',
    calories: '',
    mealType: 'breakfast',
    quantityG: '100',
  });

  const [today, setToday] = useState(() => new Date().toISOString().split('T')[0]);
  useEffect(() => {
    const now = new Date();
    const msUntilMidnight =
      new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
    const t = setTimeout(() => setToday(new Date().toISOString().split('T')[0]), msUntilMidnight);
    return () => clearTimeout(t);
  }, [today]);

  useEffect(() => {
    loadEntriesForDate(today);
    loadFoods();
  }, [today, loadEntriesForDate, loadFoods]);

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
      date: today,
      mealType: form.mealType,
      quantityG,
      createdAt: now,
    };

    addFood(food);
    addEntry(entry);
    setShowAddModal(false);
    setForm({ name: '', calories: '', mealType: 'breakfast', quantityG: '100' });
  }

  function handleDeleteEntry(id: string) {
    if (Platform.OS === 'web') {
      if (window.confirm('Remove this food from your diary?')) {
        removeEntry(id);
      }
      return;
    }
    Alert.alert('Delete entry', 'Remove this food from your diary?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => removeEntry(id) },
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
    setEditingEntry(null);
  }

  const editFood = editingEntry ? foodMap.get(editingEntry.foodId) : undefined;
  const editPreviewCalories =
    editFood && editQuantity && !isNaN(parseFloat(editQuantity))
      ? Math.round((editFood.caloriesPer100g * parseFloat(editQuantity)) / 100)
      : null;

  return (
    <SafeAreaView className="flex-1 bg-gray-50">
      {/* Calorie summary header */}
      <View className="bg-white px-4 py-3 border-b border-gray-200">
        <Text className="text-sm text-gray-500">
          {today === selectedDate ? 'Today' : selectedDate}
        </Text>
        <View className="flex-row items-baseline mt-0.5">
          <Text className="text-4xl font-bold text-emerald-600">{totalCalories}</Text>
          <Text className="text-base text-gray-400 ml-1">kcal</Text>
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

          return (
            <View key={mealType} className="mb-4">
              <View className="flex-row items-center justify-between mb-1.5 px-1">
                <Text className="text-xs font-semibold text-gray-500 uppercase tracking-widest">
                  {MEAL_LABELS[mealType]}
                </Text>
                {mealCalories > 0 && (
                  <Text className="text-xs text-gray-400">{mealCalories} kcal</Text>
                )}
              </View>

              <View className="bg-white rounded-2xl overflow-hidden border border-gray-100">
                {mealEntries.length === 0 ? (
                  <View className="px-4 py-3">
                    <Text className="text-gray-300 text-sm text-center">No entries yet</Text>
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
    </SafeAreaView>
  );
}
