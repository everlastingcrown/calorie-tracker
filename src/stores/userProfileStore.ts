import { create } from "zustand";
import { UserProfileRepository } from "@/db/repositories/UserProfileRepository";
import { getDatabase } from "@/db/database";
import type { UserProfile } from "@/types";

interface UserProfileState {
  profile: UserProfile | null;
  loadProfile: () => void;
  saveProfile: (profile: UserProfile) => void;
}

export const useUserProfileStore = create<UserProfileState>((set) => ({
  profile: null,
  loadProfile: () => {
    const repo = new UserProfileRepository(getDatabase());
    set({ profile: repo.find() });
  },
  saveProfile: (profile) => {
    const repo = new UserProfileRepository(getDatabase());
    repo.save(profile);
    set({ profile });
  },
}));
