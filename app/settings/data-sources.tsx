import { router, useLocalSearchParams } from 'expo-router';
import { DataSourcesScreen } from '@/components/DataSourcesScreen';

export default function DataSourcesRoute() {
  const { updates } = useLocalSearchParams<{ updates?: string }>();
  const updateDatabaseIds = updates?.split(',').filter(Boolean) ?? [];
  return <DataSourcesScreen updateDatabaseIds={updateDatabaseIds} onBack={() => router.back()} />;
}
