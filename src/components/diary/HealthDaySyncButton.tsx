import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { HealthAutoSyncService } from '@/services/health/HealthAutoSyncService';
import type { BurnEntry } from '@/types';

const service = new HealthAutoSyncService();

export function HealthDaySyncButton({ entry }: { entry: BurnEntry }) {
  const { isDark } = useResolvedTheme();
  const [available, setAvailable] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const check = async () => {
        const allowed = await service.canSyncDay(entry).catch(() => false);
        if (active) setAvailable(allowed);
      };
      void check();
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') void check();
      });
      return () => {
        active = false;
        subscription.remove();
      };
    }, [entry])
  );

  if (!available && !error) return null;
  const source = entry.sourceName ?? 'Health Connect';
  const refresh = async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setError(null);
    try {
      await service.syncDay(entry);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Health sync failed. Try again.');
      setAvailable(await service.canSyncDay(entry).catch(() => false));
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };
  return (
    <View className="mr-2" style={{ maxWidth: error ? 160 : undefined }}>
      {available && (
        <TouchableOpacity
          onPress={() => void refresh()}
          disabled={loading}
          accessibilityRole="button"
          accessibilityLabel={`Sync this day from ${source}`}
          accessibilityState={{ disabled: loading, busy: loading }}
          className="p-2 rounded-lg"
          style={{
            opacity: loading ? 0.5 : 1,
            minWidth: 44,
            minHeight: 44,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {loading ? (
            <ActivityIndicator
              testID="health-day-sync-loading"
              size="small"
              color={isDark ? '#93c5fd' : '#2563eb'}
            />
          ) : (
            <Ionicons name="refresh" size={18} color={isDark ? '#93c5fd' : '#2563eb'} />
          )}
        </TouchableOpacity>
      )}
      {error && (
        <Text accessibilityLiveRegion="polite" className="text-xs text-red-600 dark:text-red-300">
          {error}
        </Text>
      )}
    </View>
  );
}
