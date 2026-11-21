import { randomUUID } from 'expo-crypto';

import { localDateToday } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';

import { parseSettings } from '../settings/settings';

import type { EquipmentKey } from './store';

/**
 * The names the catalog uses, so what I own lines up with what an exercise needs
 * without a translation table later.
 */
const EQUIPMENT_NAMES: Record<EquipmentKey, string> = {
  pullUpBar: 'barra fixa',
  chair: 'cadeira',
  step: 'degrau',
  backpack: 'mochila ou garrafas',
  gripper: 'hand grip',
  mat: 'colchonete',
};

type Draft = {
  displayName: string;
  heightCm: string;
  weightKg: string;
  equipment: EquipmentKey[];
  reminderHour: number;
  reminderMinute: number;
  theme: 'light' | 'dark' | 'system';
  notificationsGranted: boolean;
};

function toNumber(value: string): number | null {
  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export async function completeOnboarding(userId: string, draft: Draft): Promise<void> {
  const settings = parseSettings({
    reminderHour: draft.reminderHour,
    reminderMinute: draft.reminderMinute,
    reminderEnabled: draft.notificationsGranted,
    theme: draft.theme,
  });

  const { error } = await supabase
    .from('profiles')
    .update({
      display_name: draft.displayName.trim() || null,
      height_cm: toNumber(draft.heightCm),
      equipment: draft.equipment.map((key) => EQUIPMENT_NAMES[key]),
      settings,
      onboarded_at: new Date().toISOString(),
    })
    .eq('id', userId);

  if (error) {
    throw error;
  }

  const weight = toNumber(draft.weightKg);

  if (weight !== null) {
    const { error: weightError } = await supabase.from('body_metrics').upsert(
      {
        id: randomUUID(),
        user_id: userId,
        local_date: localDateToday(),
        weight_kg: weight,
      },
      { onConflict: 'user_id,local_date' },
    );

    if (weightError) {
      throw weightError;
    }
  }
}
