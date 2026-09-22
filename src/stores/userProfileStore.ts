import { Platform } from 'react-native';
import { create } from 'zustand';
import { UserProfileRepository } from '@/db/repositories/UserProfileRepository';
import { getDatabase } from '@/db/database';
import { readWebStorageValue, writeWebStorageValue } from '@/stores/webStorage';
import type { UserProfile } from '@/types';

const WEB_PROFILE_KEY = 'user-profile';

function readProfile(): UserProfile | null {
  if (Platform.OS !== 'web') return new UserProfileRepository(getDatabase()).find();
  const raw = readWebStorageValue(WEB_PROFILE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UserProfile;
  } catch {
    return null;
  }
}

function writeProfile(profile: UserProfile): void {
  if (Platform.OS === 'web') {
    writeWebStorageValue(WEB_PROFILE_KEY, JSON.stringify(profile));
    return;
  }
  new UserProfileRepository(getDatabase()).save(profile);
}

interface UserProfileState {
  profile: UserProfile | null;
  loadProfile: () => void;
  saveProfile: (profile: UserProfile) => void;
  setBodyWeightKg: (
    bodyWeightKg: number | null,
    preferredUnits: UserProfile['preferredUnits']
  ) => void;
}

export const useUserProfileStore = create<UserProfileState>((set, get) => ({
  profile: null,
  loadProfile: () => set({ profile: readProfile() }),
  saveProfile: (profile) => {
    writeProfile(profile);
    set({ profile });
  },
  setBodyWeightKg: (bodyWeightKg, preferredUnits) => {
    const now = new Date().toISOString();
    const current = get().profile ?? readProfile();
    const profile: UserProfile = current
      ? { ...current, bodyWeightKg, preferredUnits, updatedAt: now }
      : {
          id: '00000000-0000-4000-8000-000000000001',
          preferredUnits,
          dietaryPreferences: [],
          bodyWeightKg,
          createdAt: now,
          updatedAt: now,
        };
    writeProfile(profile);
    set({ profile });
  },
}));
