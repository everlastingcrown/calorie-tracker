import { useMemo, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';

import { calendarMonth, monthAnchor } from '@/utils/calendar';

interface DiaryDatePickerProps {
  selectedDate: string;
  today: string;
  onDismiss: () => void;
  onSelect: (date: string) => void;
}

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function DiaryDatePicker({
  selectedDate,
  today,
  onDismiss,
  onSelect,
}: DiaryDatePickerProps) {
  const [anchor, setAnchor] = useState(() => monthAnchor(selectedDate));

  const month = useMemo(() => calendarMonth(anchor), [anchor]);

  return (
    <Modal visible animationType="fade" transparent onRequestClose={onDismiss}>
      <View
        className="flex-1 justify-end bg-black/50"
        accessibilityViewIsModal
        testID="diary-date-picker"
      >
        <View className="w-full max-w-md self-center rounded-t-3xl bg-white p-5 dark:bg-gray-800">
          <Text className="mb-1 text-xl font-bold text-gray-900 dark:text-gray-50">
            Choose date
          </Text>
          <Text className="mb-4 text-sm text-gray-500 dark:text-gray-400">
            Log meals for any past or future day.
          </Text>

          <View className="mb-3 flex-row items-center justify-between">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              className="h-11 w-11 items-center justify-center rounded-xl bg-gray-100 dark:bg-gray-700"
              onPress={() => setAnchor((current) => monthAnchor(current, -1))}
            >
              <Text className="text-2xl text-gray-700 dark:text-gray-200">‹</Text>
            </Pressable>
            <Text
              className="text-lg font-semibold text-gray-900 dark:text-gray-50"
              accessibilityRole="header"
              testID="diary-calendar-month"
            >
              {month.label}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next month"
              className="h-11 w-11 items-center justify-center rounded-xl bg-gray-100 dark:bg-gray-700"
              onPress={() => setAnchor((current) => monthAnchor(current, 1))}
            >
              <Text className="text-2xl text-gray-700 dark:text-gray-200">›</Text>
            </Pressable>
          </View>

          <View className="mb-1 flex-row">
            {WEEKDAYS.map((day, index) => (
              <Text
                key={`${day}-${index}`}
                className="w-[14.285%] py-1 text-center text-xs font-medium text-gray-500 dark:text-gray-400"
              >
                {day}
              </Text>
            ))}
          </View>

          <View className="flex-row flex-wrap">
            {Array.from({ length: month.leadingBlankCount }, (_, index) => (
              <View key={`blank-${index}`} className="w-[14.285%] p-1" />
            ))}
            {month.dates.map((date) => {
              const selected = date === selectedDate;
              const isToday = date === today;
              const day = Number(date.slice(-2));

              return (
                <View key={date} className="w-[14.285%] p-1">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${new Date(`${date}T00:00:00`).toLocaleDateString(
                      undefined,
                      { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }
                    )}${selected ? ', selected' : ''}`}
                    accessibilityState={{ selected }}
                    testID={`diary-calendar-day-${date}`}
                    className={`aspect-square items-center justify-center rounded-full ${
                      selected
                        ? 'bg-emerald-500'
                        : isToday
                          ? 'border border-emerald-500'
                          : 'bg-transparent'
                    }`}
                    onPress={() => onSelect(date)}
                  >
                    <Text
                      className={`font-medium ${
                        selected
                          ? 'text-white'
                          : isToday
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-gray-800 dark:text-gray-100'
                      }`}
                    >
                      {day}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>

          <View className="mt-4 flex-row">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel date picker"
              className="mr-2 flex-1 items-center rounded-xl bg-gray-100 py-3 dark:bg-gray-700"
              onPress={onDismiss}
            >
              <Text className="font-semibold text-gray-700 dark:text-gray-200">Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Jump to today"
              className="ml-2 flex-1 items-center rounded-xl bg-emerald-500 py-3"
              onPress={() => onSelect(today)}
            >
              <Text className="font-bold text-white">Today</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
