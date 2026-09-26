import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StatusBar,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { type AddRadialAction } from '@/utils/addRadialMenu';

export type TutorialTarget = 'add' | 'summary' | 'tabs' | AddRadialAction;
export type DiaryTutorialStep = {
  id: string;
  title: string;
  description: string;
  target: TutorialTarget;
  summaryPage?: 'calories' | 'macros' | 'weekly';
  summaryMode?: 'target' | 'remaining';
  radialAction?: AddRadialAction;
};

export const DIARY_TUTORIAL_STEPS: readonly DiaryTutorialStep[] = [
  {
    id: 'add-food',
    title: 'Add a food',
    description:
      'Tap the green + button to search for food. Press and hold it to reveal quick add, saved meals, scanning, and exercise options.',
    target: 'add',
  },
  {
    id: 'daily-summary-target',
    title: 'Your calorie target',
    description:
      'The top card keeps the selected date, calories eaten, and today’s calorie target together.',
    target: 'summary',
    summaryPage: 'calories',
    summaryMode: 'target',
  },
  {
    id: 'daily-summary-remaining',
    title: 'See what remains',
    description:
      'Tap Target or Remaining to switch between your full daily allowance and what you have left.',
    target: 'summary',
    summaryPage: 'calories',
    summaryMode: 'remaining',
  },
  {
    id: 'daily-summary-weekly',
    title: 'Swipe through your week',
    description:
      'Swipe the summary card left or right to move between calories, macro progress, and your weekly average.',
    target: 'summary',
    summaryPage: 'weekly',
    summaryMode: 'target',
  },
  {
    id: 'daily-summary-macros',
    title: 'Review your macros',
    description:
      'The macro view shows how protein, carbs, and fat compare with your daily goals. Swipe again to keep exploring.',
    target: 'summary',
    summaryPage: 'macros',
    summaryMode: 'target',
  },
  {
    id: 'radial-quick-add',
    title: 'Quick add calories',
    description: 'Log a calorie amount in seconds when you do not need to choose a specific food.',
    target: 'quick_add',
    radialAction: 'quick_add',
  },
  {
    id: 'radial-quick-add-meal',
    title: 'Repeat a recent meal',
    description: 'Choose Quick add meal to copy foods from a meal you logged recently.',
    target: 'quick_add_meal',
    radialAction: 'quick_add_meal',
  },
  {
    id: 'radial-templates',
    title: 'Use a saved meal',
    description:
      'Templates let you log a saved group of foods or create and manage your meal templates.',
    target: 'templates',
    radialAction: 'templates',
  },
  {
    id: 'radial-scan',
    title: 'Scan a barcode',
    description: 'Open the barcode scanner to find a packaged food and add it to your diary.',
    target: 'scan',
    radialAction: 'scan',
  },
  {
    id: 'radial-exercise',
    title: 'Log exercise',
    description: 'Add calories burned from a workout or another activity.',
    target: 'exercise',
    radialAction: 'exercise',
  },
  {
    id: 'navigation',
    title: 'History and settings',
    description:
      'Use History to review trends and exports. Open Settings to change targets, diary preferences, integrations, and more.',
    target: 'tabs',
  },
];

interface DiaryTutorialOverlayProps {
  visible: boolean;
  onDismiss: () => void;
  onStepChange?: (step: DiaryTutorialStep) => void;
  getTargetView: (target: TutorialTarget) => View | null;
  targetLayoutVersion: number;
}
type SpotlightFrame = { left: number; top: number; width: number; height: number; radius: number };

export function getMeasuredSpotlightFrame(
  targetX: number,
  targetY: number,
  targetWidth: number,
  targetHeight: number,
  overlayX: number,
  overlayY: number,
  androidStatusBarHeight = 0
): SpotlightFrame {
  return {
    left: targetX - overlayX,
    top: targetY + androidStatusBarHeight - overlayY,
    width: targetWidth,
    height: targetHeight,
    radius: Math.min(targetWidth, targetHeight) / 2,
  };
}

function getSpotlightFrame(
  target: TutorialTarget,
  width: number,
  height: number
): SpotlightFrame | null {
  if (target === 'summary') return { left: 8, top: 4, width: width - 16, height: 224, radius: 24 };
  if (target === 'tabs')
    return { left: width / 3, top: height - 82, width: (width * 2) / 3, height: 82, radius: 24 };
  return null;
}

function Spotlight({ frame }: { frame: SpotlightFrame }) {
  const dimStyle = { position: 'absolute', backgroundColor: 'rgba(0, 0, 0, 0.62)' } as const;
  const right = frame.left + frame.width;
  const bottom = frame.top + frame.height;
  return (
    <View pointerEvents="none" className="absolute inset-0">
      <View style={[dimStyle, { left: 0, right: 0, top: 0, height: frame.top }]} />
      <View
        style={[dimStyle, { left: 0, top: frame.top, width: frame.left, height: frame.height }]}
      />
      <View style={[dimStyle, { left: right, right: 0, top: frame.top, height: frame.height }]} />
      <View style={[dimStyle, { left: 0, right: 0, top: bottom, bottom: 0 }]} />
      <View
        style={{
          position: 'absolute',
          left: frame.left,
          top: frame.top,
          width: frame.width,
          height: frame.height,
          borderRadius: frame.radius,
          borderWidth: 4,
          borderColor: '#34d399',
        }}
        testID="diary-tutorial-spotlight"
      />
    </View>
  );
}

export function DiaryTutorialOverlay({
  visible,
  onDismiss,
  onStepChange,
  getTargetView,
  targetLayoutVersion,
}: DiaryTutorialOverlayProps) {
  const { isDark } = useResolvedTheme();
  const { width, height } = useWindowDimensions();
  const overlayRef = useRef<View>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [measuredFrame, setMeasuredFrame] = useState<{
    target: TutorialTarget;
    frame: SpotlightFrame;
  } | null>(null);
  const step = DIARY_TUTORIAL_STEPS[stepIndex];
  const isLastStep = stepIndex === DIARY_TUTORIAL_STEPS.length - 1;
  const frame =
    step.target === 'add' || step.radialAction
      ? measuredFrame?.target === step.target
        ? measuredFrame.frame
        : null
      : getSpotlightFrame(step.target, width, height);
  const cardColor = isDark ? '#1f2937' : '#ffffff';
  const borderColor = isDark ? '#374151' : '#d1d5db';
  const titleColor = isDark ? '#f9fafb' : '#111827';
  const bodyColor = isDark ? '#d1d5db' : '#4b5563';
  const cardPosition: ViewStyle =
    step.target === 'summary'
      ? { bottom: 28 }
      : step.target === 'tabs'
        ? { top: 72 }
        : step.radialAction
          ? { top: 64 }
          : { top: 110 };

  useEffect(() => {
    if (visible) onStepChange?.(step);
  }, [onStepChange, step, visible]);

  useEffect(() => {
    if (!visible || (step.target !== 'add' && !step.radialAction)) return;
    // The radial target mounts when onStepChange opens the menu. Measure after that layout.
    const request = requestAnimationFrame(() => {
      const target = getTargetView(step.target);
      if (!target || !overlayRef.current) return;
      const updateFrame = (
        targetX: number,
        targetY: number,
        targetWidth: number,
        targetHeight: number,
        overlayX: number,
        overlayY: number
      ) => {
        if (targetWidth <= 0 || targetHeight <= 0) return;
        setMeasuredFrame({
          target: step.target,
          frame: getMeasuredSpotlightFrame(
            targetX,
            targetY,
            targetWidth,
            targetHeight,
            overlayX,
            overlayY,
            // Android reports the activity view below its status bar, while the
            // translucent modal measures from the screen's top edge.
            Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0
          ),
        });
      };
      if (Platform.OS === 'web') {
        const targetBounds = (target as unknown as HTMLElement).getBoundingClientRect();
        const overlayBounds = (
          overlayRef.current as unknown as HTMLElement
        ).getBoundingClientRect();
        updateFrame(
          targetBounds.x,
          targetBounds.y,
          targetBounds.width,
          targetBounds.height,
          overlayBounds.x,
          overlayBounds.y
        );
        return;
      }
      target.measureInWindow((targetX, targetY, targetWidth, targetHeight) => {
        overlayRef.current?.measureInWindow((overlayX, overlayY) => {
          updateFrame(targetX, targetY, targetWidth, targetHeight, overlayX, overlayY);
        });
      });
    });
    return () => cancelAnimationFrame(request);
  }, [getTargetView, height, step, targetLayoutVersion, visible, width]);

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
      <View ref={overlayRef} className="flex-1" testID="diary-tutorial-overlay">
        {frame && <Spotlight frame={frame} />}
        <View className="absolute left-5 right-5" style={cardPosition}>
          <View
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
            <View className="mt-4 flex-row items-center justify-between">
              <Text className="text-sm font-semibold" style={{ color: bodyColor }}>
                {stepIndex + 1} / {DIARY_TUTORIAL_STEPS.length}
              </Text>
              <View className="flex-row items-center">
                {stepIndex > 0 ? (
                  <Pressable
                    onPress={() => setStepIndex((index) => index - 1)}
                    accessibilityRole="button"
                    accessibilityLabel="Previous diary tutorial step"
                    className="mr-2 min-h-11 min-w-24 items-center justify-center rounded-xl border px-4"
                    style={{ borderColor }}
                  >
                    <Text className="font-bold" style={{ color: titleColor }}>
                      Previous
                    </Text>
                  </Pressable>
                ) : null}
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
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
