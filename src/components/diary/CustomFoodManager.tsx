import { findFoodReferences } from '@/services/foodReferences';
import type { FoodReference, FoodReferenceWindow } from '@/db/repositories/FoodRepository';
import { parseMacroInput } from '@/utils/foodNutritionValidation';
import { useState } from 'react';
import { Alert, Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFoodStore } from '@/stores/foodStore';
import { useDiaryStore } from '@/stores/diaryStore';
import { refreshAndroidCalorieWidget } from '@/services/widget/CalorieWidget';
import { formatDatabaseErrorMessage } from '@/db/errors';
import {
  energyUnitLabel,
  preferredEnergyInputToKcal,
  usePreferencesStore,
} from '@/stores/preferencesStore';
import { servingDescription } from '@/foodServing';
import type { Food } from '@/types';

const PAGE_SIZE = 40;
const buttonClass = 'border border-gray-200 dark:border-gray-700 rounded-xl px-3 py-2';

export function CustomFoodManager({
  onBack,
  onCreate,
  onOpenReference,
}: {
  onBack: () => void;
  onCreate?: () => void;
  onOpenReference?: (reference: FoodReference) => void;
}) {
  const [blocking, setBlocking] = useState<{
    foodId: string;
    window: FoodReferenceWindow;
    limit: number;
  } | null>(null);
  function loadReferences(foodId: string, limit = 5) {
    try {
      const window = findFoodReferences(foodId, limit);
      setBlocking(window.total ? { foodId, window, limit } : null);
      if (window.total)
        setError('Could not delete this food. Remove the references below, then try again.');
    } catch (cause) {
      setError(
        formatDatabaseErrorMessage(
          cause,
          'Could not load blocking references. Please try deleting again.'
        )
      );
    }
  }
  const { findCustomFoods, updateFood, removeFood } = useFoodStore();
  const units = usePreferencesStore((state) => state.preferences.units);
  function readWindow(nextLimit: number): { foods: Food[]; error: string | null } {
    try {
      return { foods: findCustomFoods(nextLimit), error: null };
    } catch (cause) {
      return {
        foods: [],
        error: formatDatabaseErrorMessage(cause, 'Could not load custom foods. Please try again.'),
      };
    }
  }
  const [loaded, setLoaded] = useState(() => readWindow(PAGE_SIZE));
  const { foods, error } = loaded;
  const setError = (error: string | null) => setLoaded((current) => ({ ...current, error }));
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [editing, setEditing] = useState<Food | null>(null);
  const [form, setForm] = useState({
    name: '',
    grams: '',
    energy: '',
    protein: '',
    carbs: '',
    fat: '',
  });
  const [initialForm, setInitialForm] = useState(form);

  function reload(nextLimit = limit) {
    setLoaded(readWindow(nextLimit));
  }

  function edit(food: Food) {
    const grams = food.servingSizeG && food.servingSizeG > 0 ? food.servingSizeG : 100;
    const perServing = (value: number | null) =>
      String(Number((((value ?? 0) * grams) / 100).toFixed(4)));
    setEditing(food);
    setError(null);
    const nextForm = {
      name: food.name,
      grams: String(grams),
      energy: String(
        Number(
          (((food.caloriesPer100g * grams) / 100) * (units === 'metric' ? 4.184 : 1)).toFixed(4)
        )
      ),
      protein: perServing(food.proteinPer100g),
      carbs: perServing(food.carbsPer100g),
      fat: perServing(food.fatPer100g),
    };
    setForm(nextForm);
    setInitialForm(nextForm);
  }

  function save() {
    if (!editing) return;
    const grams = Number(form.grams);
    const values = [form.energy, form.protein, form.carbs, form.fat].map((value) =>
      parseMacroInput(value)
    );
    if (
      !form.name.trim() ||
      !form.energy.trim() ||
      !Number.isFinite(grams) ||
      grams <= 0 ||
      values.some((value) => value === undefined)
    ) {
      setError('Enter a name, positive serving weight, and non-negative nutrition values.');
      return;
    }
    const [energy, protein, carbs, fat] = values as number[];
    try {
      const sameServing = grams === editing.servingSizeG;
      updateFood({
        ...editing,
        name: form.name.trim(),
        servingSizeG: grams,
        servingQuantity: sameServing ? editing.servingQuantity : grams,
        servingUnit: sameServing ? editing.servingUnit : 'g',
        servingDescription: sameServing ? editing.servingDescription : `${grams} g`,
        servingWeightsG: sameServing ? editing.servingWeightsG : null,
        servingSizes: sameServing ? editing.servingSizes : null,
        caloriesPer100g:
          sameServing && form.energy === initialForm.energy
            ? editing.caloriesPer100g
            : (preferredEnergyInputToKcal(energy, units) * 100) / grams,
        proteinPer100g:
          sameServing && form.protein === initialForm.protein
            ? editing.proteinPer100g
            : (protein * 100) / grams,
        carbsPer100g:
          sameServing && form.carbs === initialForm.carbs
            ? editing.carbsPer100g
            : (carbs * 100) / grams,
        fatPer100g:
          sameServing && form.fat === initialForm.fat ? editing.fatPer100g : (fat * 100) / grams,
      });
      useDiaryStore.getState().refreshAfterExternalMutation();
      refreshAndroidCalorieWidget();
      setEditing(null);
      reload();
    } catch (cause) {
      setError(formatDatabaseErrorMessage(cause, 'Could not save custom food. Please try again.'));
    }
  }

  function deleteFood(food: Food) {
    setBlocking(null);
    const message = `Delete "${food.name}"? Foods used by diary entries or saved meals cannot be deleted. Remove those references first.`;
    const confirm = () => {
      try {
        removeFood(food.id);
        reload();
      } catch {
        setError(
          'Could not delete this food. If it is used by diary entries or saved meals, remove those references first and try again.'
        );
        loadReferences(food.id);
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm(message)) confirm();
    } else {
      Alert.alert('Delete custom food', message, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: confirm },
      ]);
    }
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }}>
      <TouchableOpacity
        onPress={
          editing
            ? () => {
                setEditing(null);
                setError(null);
              }
            : onBack
        }
        accessibilityRole="button"
        accessibilityLabel={editing ? 'Cancel custom food edit' : 'Back to food library'}
        className="py-3"
      >
        <Text className="text-emerald-600 dark:text-emerald-400 font-semibold">‹ Back</Text>
      </TouchableOpacity>
      <Text className="text-lg font-bold text-gray-900 dark:text-gray-50 mb-3">
        {editing ? 'Edit custom food' : 'Custom foods'}
      </Text>
      {error && (
        <Text accessibilityRole="alert" className="text-red-600 dark:text-red-400 mb-3">
          {error}
        </Text>
      )}
      {blocking && (
        <View className="mb-4">
          <Text className="text-gray-900 dark:text-gray-50 font-semibold mb-2">
            {blocking.window.total} blocking references
          </Text>
          {blocking.window.items.map((reference) => (
            <TouchableOpacity
              key={`${reference.kind}-${reference.id}`}
              onPress={() => onOpenReference?.(reference)}
              accessibilityRole="button"
              accessibilityLabel={`Open ${reference.kind === 'diary' ? 'diary entry' : 'saved meal'} ${reference.label}`}
              className="py-3"
            >
              <Text className="text-emerald-600 dark:text-emerald-400">
                {reference.kind === 'meal' ? 'Saved meal: ' : ''}
                {reference.label}
              </Text>
            </TouchableOpacity>
          ))}
          {blocking.window.items.length < blocking.window.total && (
            <TouchableOpacity
              onPress={() => loadReferences(blocking.foodId, blocking.limit + 20)}
              accessibilityRole="button"
              accessibilityLabel="Show more blocking references"
              className="py-3"
            >
              <Text className="text-emerald-600 dark:text-emerald-400">Show more references</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
      {editing ? (
        <>
          <Text className="text-gray-600 dark:text-gray-300 mb-3">
            Nutrition is per serving: {form.grams || '0'} g.
            {editing.servingSizeG === Number(form.grams) ? ` (${servingDescription(editing)})` : ''}
          </Text>
          <Text className="text-gray-600 dark:text-gray-300 mb-3">
            Changing the serving weight defines a new serving in grams.
          </Text>
          <Text className="text-gray-600 dark:text-gray-300 mb-3">
            Saving updates the name and nutrition of existing diary entries. Logged quantities stay
            unchanged.
          </Text>
          {(
            [
              ['name', 'Custom food name'],
              ['grams', 'Serving weight (g)'],
              ['energy', `Energy per serving (${energyUnitLabel(units)})`],
              ['protein', 'Protein per serving (g)'],
              ['carbs', 'Carbs per serving (g)'],
              ['fat', 'Fat per serving (g)'],
            ] as const
          ).map(([field, label]) => (
            <View key={field} className="mb-3">
              <Text className="text-gray-600 dark:text-gray-300 mb-1">{label}</Text>
              <TextInput
                value={form[field]}
                onChangeText={(value) => setForm((current) => ({ ...current, [field]: value }))}
                accessibilityLabel={label}
                keyboardType={field === 'name' ? 'default' : 'decimal-pad'}
                className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50"
              />
            </View>
          ))}
          <TouchableOpacity
            onPress={save}
            accessibilityRole="button"
            accessibilityLabel="Save custom food changes"
            className="bg-emerald-500 rounded-xl py-4 items-center"
          >
            <Text className="text-white font-bold">Save changes</Text>
          </TouchableOpacity>
        </>
      ) : (
        <>
          {foods.length === 0 && !error && (
            <View>
              <Text className="text-gray-500 dark:text-gray-400 mb-3">No custom foods yet.</Text>
              <TouchableOpacity
                onPress={onCreate}
                accessibilityRole="button"
                accessibilityLabel="Create custom food"
                className="bg-emerald-500 rounded-xl py-4 items-center"
              >
                <Text className="text-white font-bold">Create custom food</Text>
              </TouchableOpacity>
            </View>
          )}
          {foods.map((food) => (
            <View key={food.id} className="border-b border-gray-100 dark:border-gray-700 py-3">
              <Text className="text-gray-900 dark:text-gray-50 font-semibold">{food.name}</Text>
              <Text className="text-gray-500 dark:text-gray-400 mb-2">
                Serving: {servingDescription(food)}
              </Text>
              <View className="flex-row gap-2">
                <TouchableOpacity
                  onPress={() => edit(food)}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit custom food ${food.name}`}
                  className={buttonClass}
                >
                  <Text className="text-emerald-600 dark:text-emerald-400">Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => deleteFood(food)}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete custom food ${food.name}`}
                  className={buttonClass}
                >
                  <Text className="text-red-600 dark:text-red-400">Delete</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
          {foods.length >= limit && (
            <TouchableOpacity
              onPress={() => {
                const nextLimit = limit + PAGE_SIZE;
                setLimit(nextLimit);
                reload(nextLimit);
              }}
              accessibilityRole="button"
              accessibilityLabel="Show more custom foods"
              className="py-3"
            >
              <Text className="text-emerald-600 dark:text-emerald-400">Show more</Text>
            </TouchableOpacity>
          )}
          {error && (
            <TouchableOpacity
              onPress={() => reload()}
              accessibilityRole="button"
              accessibilityLabel="Retry custom foods"
              className="py-3"
            >
              <Text className="text-emerald-600 dark:text-emerald-400">Retry</Text>
            </TouchableOpacity>
          )}
        </>
      )}
    </ScrollView>
  );
}
