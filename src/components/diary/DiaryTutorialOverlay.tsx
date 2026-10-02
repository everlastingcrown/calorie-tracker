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
  type GestureResponderEvent,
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
    description: 'Tap the Add Food (+) button to search and log a food in your diary.',
    target: 'add',
  },
  {
    id: 'daily-summary-target',
    title: 'Your calorie target',
    description:
      'Check the calorie summary card for your selected date, calories eaten, and daily target.',
    target: 'summary',
    summaryPage: 'calories',
    summaryMode: 'target',
  },
  {
    id: 'daily-summary-remaining',
    title: 'See what remains',
    description:
      'Tap Target or Remaining on the calorie summary to see your goal or calories left today.',
    target: 'summary',
    summaryPage: 'calories',
    summaryMode: 'remaining',
  },
  {
    id: 'daily-summary-macros',
    title: 'Review your macros',
    description:
      'Swipe the summary card left to compare protein, carbs, and fat with your daily goals.',
    target: 'summary',
    summaryPage: 'macros',
    summaryMode: 'target',
  },
  {
    id: 'daily-summary-weekly',
    title: 'See your weekly average',
    description: 'Swipe left again to see your average calories across the week and spot trends.',
    target: 'summary',
    summaryPage: 'weekly',
    summaryMode: 'target',
  },
  {
    id: 'radial-menu',
    title: 'Open the radial menu',
    description:
      'Long-press the Add Food button to open the radial menu. Choose Quick, Recent, Meals, Scan, or Exercise to log faster.',
    target: 'add',
  },
  {
    id: 'radial-quick-add',
    title: 'Quick: add calories',
    description: 'Tap Quick to log calories without searching for a food.',
    target: 'quick_add',
    radialAction: 'quick_add',
  },
  {
    id: 'radial-quick-add-meal',
    title: 'Recent: repeat a meal',
    description: 'Tap Recent to copy a recent meal instead of logging each food again.',
    target: 'quick_add_meal',
    radialAction: 'quick_add_meal',
  },
  {
    id: 'radial-templates',
    title: 'Meals: use a template',
    description: 'Tap Meals to log a saved meal or manage meals you reuse.',
    target: 'templates',
    radialAction: 'templates',
  },
  {
    id: 'radial-scan',
    title: 'Scan a barcode',
    description: 'Tap Scan to find a packaged food by barcode and add it to your diary.',
    target: 'scan',
    radialAction: 'scan',
  },
  {
    id: 'radial-exercise',
    title: 'Log exercise',
    description: 'Tap Exercise to log calories burned by a workout or other activity.',
    target: 'exercise',
    radialAction: 'exercise',
  },
  {
    id: 'navigation',
    title: 'History and settings',
    description:
      'Tap History to review trends or export data. Tap Settings to adjust your targets and diary preferences.',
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
  const backgroundTap = useRef<{
    x: number;
    y: number;
    startedAt: number;
    stepIndex: number;
    cancelled: boolean;
  } | null>(null);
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

  function advance() {
    if (isLastStep) dismiss();
    else setStepIndex((index) => index + 1);
  }

  function isOpenArea(event: GestureResponderEvent) {
    const { locationX: x, locationY: y } = event.nativeEvent;
    // Wait for the highlighted target to be measured before accepting background taps.
    return (
      frame !== null &&
      !(
        x >= frame.left &&
        x <= frame.left + frame.width &&
        y >= frame.top &&
        y <= frame.top + frame.height
      )
    );
  }

  function trackBackgroundGesture(event: GestureResponderEvent) {
    const tap = backgroundTap.current;
    if (!tap) return;
    const { pageX, pageY, touches } = event.nativeEvent;
    if (touches.length > 1 || Math.hypot(pageX - tap.x, pageY - tap.y) > 10) {
      tap.cancelled = true;
    }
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
        <View
          className="absolute inset-0"
          testID="diary-tutorial-background"
          accessible={false}
          onStartShouldSetResponder={isOpenArea}
          onResponderGrant={(event) => {
            const { pageX, pageY, touches } = event.nativeEvent;
            backgroundTap.current = {
              x: pageX,
              y: pageY,
              startedAt: Date.now(),
              stepIndex,
              cancelled: touches.length !== 1,
            };
          }}
          onResponderStart={trackBackgroundGesture}
          onResponderMove={trackBackgroundGesture}
          onResponderRelease={(event) => {
            trackBackgroundGesture(event);
            const tap = backgroundTap.current;
            backgroundTap.current = null;
            if (
              tap &&
              !tap.cancelled &&
              tap.stepIndex === stepIndex &&
              Date.now() - tap.startedAt < 500 &&
              isOpenArea(event)
            ) {
              advance();
            }
          }}
          onResponderTerminate={() => {
            backgroundTap.current = null;
          }}
        />
        {frame && <Spotlight frame={frame} />}
        <View
          className="absolute left-5 right-5"
          style={cardPosition}
          onStartShouldSetResponder={() => true}
        >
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
                  onPress={advance}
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
