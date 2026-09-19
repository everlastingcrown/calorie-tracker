import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';

export const DIARY_TUTORIAL_STEPS = [
  {
    id: 'add-food',
    title: 'Add a food',
    description: 'Tap the green + button to search for a food and add it to today’s diary.',
    points: [] as string[],
    target: 'add' as const,
  },
  {
    id: 'daily-summary',
    title: 'Your daily summary',
    description: 'The top card keeps the day and your progress together.',
    points: [
      'Tap the date to choose another day, or use the arrows beside it.',
      'Your calorie target shows how today’s intake compares with your goal.',
      'Tap Target or Remaining to switch which number is shown.',
      'Swipe the card for the weekly average and macro views.',
    ],
    target: 'summary' as const,
  },
  {
    id: 'radial-menu',
    title: 'More ways to add',
    description: 'Press and hold the green + to open the radial menu, then drag to an option.',
    points: [
      'Quick add calories — log an amount without choosing a food.',
      'Quick add meal — repeat a recent meal.',
      'Templates — log or manage a saved meal.',
      'Exercise — add calories burned.',
      'Scan — find a product by barcode.',
    ],
    target: 'add' as const,
  },
  {
    id: 'navigation',
    title: 'History and settings',
    description:
      'Use History below to review trends and exports. Open Settings to change targets, diary preferences, integrations, and more.',
    points: [] as string[],
    target: 'tabs' as const,
  },
] as const;

interface DiaryTutorialOverlayProps {
  visible: boolean;
  onDismiss: () => void;
}

function TutorialTarget({ target }: { target: (typeof DIARY_TUTORIAL_STEPS)[number]['target'] }) {
  if (target === 'summary') {
    return (
      <View
        pointerEvents="none"
        className="absolute top-12 left-3 right-3 h-52 rounded-3xl border-4 border-emerald-400"
        testID="diary-tutorial-summary-highlight"
      >
        <View className="self-center -mt-4 rounded-full bg-emerald-500 px-3 py-1">
          <Text className="text-xs font-bold text-white">DATE + DAILY SUMMARY</Text>
        </View>
      </View>
    );
  }

  if (target === 'tabs') {
    return (
      <View
        pointerEvents="none"
        className="absolute bottom-0 left-1/3 right-0 h-20 rounded-t-3xl border-4 border-emerald-400"
        testID="diary-tutorial-tabs-highlight"
      >
        <View className="self-center -mt-4 rounded-full bg-emerald-500 px-3 py-1">
          <Text className="text-xs font-bold text-white">HISTORY + SETTINGS</Text>
        </View>
      </View>
    );
  }

  return (
    <View
      pointerEvents="none"
      className="absolute bottom-16 right-3 h-20 w-20 items-center justify-center rounded-full border-4 border-emerald-400"
      testID="diary-tutorial-add-highlight"
    >
      <Ionicons name="arrow-down" size={26} color="#34d399" />
    </View>
  );
}

export function DiaryTutorialOverlay({ visible, onDismiss }: DiaryTutorialOverlayProps) {
  const { isDark } = useResolvedTheme();
  const [stepIndex, setStepIndex] = useState(0);
  const step = DIARY_TUTORIAL_STEPS[stepIndex];
  const isLastStep = stepIndex === DIARY_TUTORIAL_STEPS.length - 1;
  const cardColor = isDark ? '#1f2937' : '#ffffff';
  const borderColor = isDark ? '#374151' : '#d1d5db';
  const titleColor = isDark ? '#f9fafb' : '#111827';
  const bodyColor = isDark ? '#d1d5db' : '#4b5563';

  function dismiss() {
    setStepIndex(0);
    onDismiss();
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={dismiss}
      statusBarTranslucent
    >
      <Pressable
        className="flex-1 bg-black/60 px-5 justify-center"
        onPress={dismiss}
        accessibilityRole="button"
        accessibilityLabel="Dismiss diary tutorial backdrop"
        testID="diary-tutorial-overlay"
      >
        <TutorialTarget target={step.target} />
        <Pressable
          onPress={(event) => event.stopPropagation()}
          accessibilityRole="none"
          className="rounded-3xl border p-5"
          style={{ backgroundColor: cardColor, borderColor }}
        >
          <View className="flex-row items-start">
            <View className="flex-1 pr-3">
              <Text className="text-xs font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-300">
                Diary guide · {stepIndex + 1} of {DIARY_TUTORIAL_STEPS.length}
              </Text>
              <Text className="mt-2 text-2xl font-bold" style={{ color: titleColor }}>
                {step.title}
              </Text>
            </View>
            <Pressable
              onPress={dismiss}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Close diary tutorial"
              className="h-11 w-11 items-center justify-center rounded-full bg-gray-100 dark:bg-gray-700"
            >
              <Ionicons name="close" size={24} color={isDark ? '#f9fafb' : '#374151'} />
            </Pressable>
          </View>

          <Text className="mt-3 text-base leading-6" style={{ color: bodyColor }}>
            {step.description}
          </Text>
          {step.points.length > 0 ? (
            <View className="mt-3">
              {step.points.map((point) => (
                <View key={point} className="mb-2 flex-row">
                  <Text className="mr-2 text-base font-bold text-emerald-500">•</Text>
                  <Text className="flex-1 text-sm leading-5" style={{ color: bodyColor }}>
                    {point}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          <View className="mt-4 flex-row items-center justify-between">
            <View className="flex-row" accessibilityLabel="Diary tutorial progress">
              {DIARY_TUTORIAL_STEPS.map((tutorialStep, index) => (
                <View
                  key={tutorialStep.id}
                  className={`mr-1.5 h-2 rounded-full ${index === stepIndex ? 'w-6 bg-emerald-500' : 'w-2 bg-gray-300 dark:bg-gray-600'}`}
                />
              ))}
            </View>
            <Pressable
              onPress={() => (isLastStep ? dismiss() : setStepIndex((index) => index + 1))}
              accessibilityRole="button"
              accessibilityLabel={
                isLastStep ? 'Done with diary tutorial' : 'Next diary tutorial step'
              }
              className="min-h-11 min-w-24 items-center justify-center rounded-xl bg-emerald-500 px-5"
            >
              <Text className="font-bold text-white">{isLastStep ? 'Done' : 'Next'}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
