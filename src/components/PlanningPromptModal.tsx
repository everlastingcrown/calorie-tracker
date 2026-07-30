import { Modal, Pressable, Text, View } from 'react-native';
import { PLANNING_PROMPT_DETAIL_OPTIONS, type PlanningPromptDetail } from '@/utils/planningPrompt';

interface PlanningPromptModalProps {
  isDark: boolean;
  onClose: () => void;
  onCopy: (detail: PlanningPromptDetail) => void;
  visible: boolean;
}

export function PlanningPromptModal({
  isDark,
  onClose,
  onCopy,
  visible,
}: PlanningPromptModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        className="flex-1 justify-end bg-black/40"
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Dismiss AI prompt options"
      >
        <Pressable
          accessibilityViewIsModal
          className="rounded-t-2xl border border-gray-200 bg-white px-4 pb-8 pt-5 dark:border-gray-700 dark:bg-gray-800"
          onPress={(event) => event.stopPropagation()}
          testID="planning-prompt-modal"
        >
          <View className="mb-3 flex-row items-start justify-between">
            <View className="mr-4 flex-1">
              <Text className="text-xl font-bold text-gray-900 dark:text-gray-50">
                Copy AI prompt
              </Text>
              <Text className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                Choose how much recent history and answer detail to include.
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              className="rounded px-3 py-2"
              accessibilityRole="button"
              accessibilityLabel="Close AI prompt options"
            >
              <Text className="font-semibold text-gray-600 dark:text-gray-300">Close</Text>
            </Pressable>
          </View>

          {PLANNING_PROMPT_DETAIL_OPTIONS.map((option) => (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityLabel={`Copy ${option.label.toLowerCase()} AI prompt`}
              className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 dark:border-emerald-800 dark:bg-emerald-950"
              onPress={() => onCopy(option.value)}
            >
              <Text className="font-semibold text-emerald-800 dark:text-emerald-200">
                {option.label}
              </Text>
              <Text className="mt-1 text-sm text-emerald-700 dark:text-emerald-300">
                {option.description}
              </Text>
            </Pressable>
          ))}

          <View
            className="rounded-xl border px-4 py-3"
            style={{
              backgroundColor: isDark ? '#451a03' : '#fffbeb',
              borderColor: isDark ? '#92400e' : '#fde68a',
            }}
          >
            <Text className="text-sm font-semibold text-amber-900 dark:text-amber-100">
              Before you paste
            </Text>
            <Text className="mt-1 text-xs leading-5 text-amber-800 dark:text-amber-200">
              The app only copies this data—it does not send anything. Your chosen Chatbot is a
              third party, and any health advice it provides is the Chatbot&apos;s, not the
              app&apos;s.
            </Text>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
