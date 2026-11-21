import { create } from 'zustand';

import type { ThemePreference } from '@/features/settings/theme-preference';

export type EquipmentKey =
  | 'pullUpBar'
  | 'chair'
  | 'step'
  | 'backpack'
  | 'gripper'
  | 'mat';

type OnboardingDraft = {
  displayName: string;
  heightCm: string;
  weightKg: string;
  equipment: EquipmentKey[];
  reminderHour: number;
  reminderMinute: number;
  theme: ThemePreference;
  notificationsGranted: boolean;
  set: (patch: Partial<Omit<OnboardingDraft, 'set' | 'toggleEquipment' | 'reset'>>) => void;
  toggleEquipment: (key: EquipmentKey) => void;
  reset: () => void;
};

const initial = {
  displayName: '',
  heightCm: '',
  weightKg: '',
  equipment: [] as EquipmentKey[],
  reminderHour: 18,
  reminderMinute: 30,
  theme: 'system' as ThemePreference,
  notificationsGranted: false,
};

/** Lives only until the flow ends; nothing here is worth surviving a restart. */
export const useOnboardingDraft = create<OnboardingDraft>((set) => ({
  ...initial,
  set: (patch) => set(patch),
  toggleEquipment: (key) =>
    set((state) => ({
      equipment: state.equipment.includes(key)
        ? state.equipment.filter((item) => item !== key)
        : [...state.equipment, key],
    })),
  reset: () => set(initial),
}));
