import { router } from 'expo-router';
import { DiaryCsvExportScreen } from '@/components/DiaryCsvExportScreen';

export default function DiaryExportRoute() {
  return <DiaryCsvExportScreen onBack={() => router.back()} />;
}
