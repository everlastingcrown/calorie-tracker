import { router } from 'expo-router';
import { HelpScreen } from '@/components/HelpScreen';

export default function HelpRoute() {
  return (
    <HelpScreen
      onBack={() => router.back()}
      onNavigate={(route) => router.push(route)}
      onReplayDiaryTutorial={() => router.push({ pathname: '/', params: { tutorial: '1' } })}
    />
  );
}
