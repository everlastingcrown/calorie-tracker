import { router } from 'expo-router';
import { useSettingsNavigation } from '@/hooks/useSettingsNavigation';
import { HelpScreen } from '@/components/HelpScreen';

export default function HelpRoute() {
  const openSettings = useSettingsNavigation();
  return (
    <HelpScreen
      onBack={() => router.back()}
      onNavigate={openSettings}
      onReplayDiaryTutorial={() => openSettings({ pathname: '/', params: { tutorial: '1' } })}
    />
  );
}
