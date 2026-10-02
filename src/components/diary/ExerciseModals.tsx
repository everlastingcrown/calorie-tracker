import type { Dispatch, SetStateAction } from 'react';
import { Modal, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';

import {
  ModalKeyboardView,
  modalKeyboardBackdropStyle,
  modalKeyboardSheetStyle,
} from '@/components/ModalKeyboardView';
import { FoodNameText } from '@/components/FoodNameText';
import { EXERCISE_PRESETS, type ExercisePreset } from '@/utils/exerciseBurn';
import { EXERCISE_DETAILS_SHEET_MAX_HEIGHT } from '@/utils/exerciseDetailsSheetLayout';
import { formatEnergy } from '@/stores/preferencesStore';
import type { BurnEntry } from '@/types';
import type { BurnDisplayDetails } from '@/utils/tdeeOffset';

import { formatBurnBreakdown } from './diaryScreenHelpers';
import type { ExerciseForm } from './diaryScreenTypes';

type SelectedBurnDetails = { entry: BurnEntry; details: BurnDisplayDetails } | null;

type ExerciseModalsProps = {
  applyExercisePreset: (preset: ExercisePreset) => void;
  closeExerciseModal: () => void;
  editingBurnEntry: BurnEntry | null;
  exerciseDetailsBreakdownMaxHeight: number;
  exerciseForm: ExerciseForm;
  handleAddExercise: () => void;
  selectedBurnDetails: SelectedBurnDetails;
  targetExclusionNote: string | null;
  setExerciseForm: Dispatch<SetStateAction<ExerciseForm>>;
  setSelectedBurnDetails: Dispatch<SetStateAction<SelectedBurnDetails>>;
  showExerciseModal: boolean;
  units: Parameters<typeof formatEnergy>[1];
  updateExerciseDuration: (durationMinutes: string) => void;
};

/** Exercise add/edit and burn-breakdown sheets. */
export function ExerciseModals({
  applyExercisePreset,
  closeExerciseModal,
  editingBurnEntry,
  exerciseDetailsBreakdownMaxHeight,
  exerciseForm,
  handleAddExercise,
  selectedBurnDetails,
  targetExclusionNote,
  setExerciseForm,
  setSelectedBurnDetails,
  showExerciseModal,
  units,
  updateExerciseDuration,
}: ExerciseModalsProps) {
  const syncedProviderLabel = selectedBurnDetails?.entry.sourceName?.includes('Apple Health')
    ? 'Apple Health'
    : 'Health Connect';
  return (
    <>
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
              onChangeText={(value) =>
                setExerciseForm((form) => ({ ...form, name: value, presetId: form.presetId }))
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
                  onChangeText={(value) =>
                    setExerciseForm((form) => ({ ...form, calories: value, presetId: null }))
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
            <FoodNameText
              name={selectedBurnDetails?.entry.name ?? 'Exercise details'}
              className="text-xl font-bold text-gray-900 dark:text-gray-50 mb-1"
              testID="exercise-details-name"
            />
            <Text className="text-sm text-gray-400 mb-5">
              {selectedBurnDetails?.entry.sourceType?.startsWith('synced_')
                ? `${syncedProviderLabel} · ${selectedBurnDetails.details.isSyncedTotal ? 'Target offset calculation' : 'Active calories'}`
                : 'Exercise entry'}
            </Text>
            {targetExclusionNote && (
              <Text className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                {targetExclusionNote}
              </Text>
            )}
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
    </>
  );
}
