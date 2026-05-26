import { create } from 'zustand';
import { Platform } from 'react-native';
import { TargetsRepository } from '@/db/repositories/TargetsRepository';
import { getDatabase } from '@/db/database';
import { refreshAndroidCalorieWidget } from '@/services/widget/CalorieWidget';
import { findCurrentWebTarget, saveWebTarget } from '@/stores/webTargets';
import type { Target } from '@/types';

interface TargetsState {
  currentTarget: Target | null;
  loadCurrentTarget: (date: string) => void;
  saveTarget: (target: Target) => void;
}

export const useTargetsStore = create<TargetsState>((set) => ({
  currentTarget: null,
  loadCurrentTarget: (date) => {
    if (Platform.OS === 'web') {
      set({ currentTarget: findCurrentWebTarget(date) });
      return;
    }
    const repo = new TargetsRepository(getDatabase());
    set({ currentTarget: repo.findCurrent(date) });
  },
  saveTarget: (target) => {
    if (Platform.OS !== 'web') {
      const repo = new TargetsRepository(getDatabase());
      repo.save(target);
      refreshAndroidCalorieWidget();
    } else {
      saveWebTarget(target);
    }
    set({ currentTarget: target });
  },
}));
