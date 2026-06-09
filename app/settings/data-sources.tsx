import { router } from 'expo-router';
import { DataSourcesScreen } from '@/components/DataSourcesScreen';

export default function DataSourcesRoute() {
  return <DataSourcesScreen onBack={() => router.back()} />;
}
