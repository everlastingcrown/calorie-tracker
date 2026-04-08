import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { initialiseSchema } from '@/db/schema';
import '../global.css';

export default function RootLayout() {
  useEffect(() => {
    initialiseSchema();
  }, []);

  return (
    <>
      <Stack screenOptions={{ headerShown: false }} />
      <StatusBar style="auto" />
    </>
  );
}
