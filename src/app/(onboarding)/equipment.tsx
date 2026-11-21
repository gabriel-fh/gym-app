import { useRouter } from 'expo-router';

import { Button } from '@/components/ui/button';
import { Choice } from '@/components/ui/choice';
import { Screen } from '@/components/ui/screen';
import { useOnboardingDraft, type EquipmentKey } from '@/features/onboarding/store';
import { strings } from '@/strings';

const OPTIONS: readonly { value: EquipmentKey; label: string }[] = [
  { value: 'pullUpBar', label: strings.equipment.pullUpBar },
  { value: 'chair', label: strings.equipment.chair },
  { value: 'step', label: strings.equipment.step },
  { value: 'backpack', label: strings.equipment.backpack },
  { value: 'gripper', label: strings.equipment.gripper },
  { value: 'mat', label: strings.equipment.mat },
];

export default function EquipmentScreen() {
  const router = useRouter();
  const { equipment, toggleEquipment } = useOnboardingDraft();

  return (
    <Screen
      title={strings.onboarding.equipmentTitle}
      subtitle={strings.onboarding.equipmentBody}
      footer={<Button label={strings.common.continue} onPress={() => router.push('/reminder')} />}
    >
      <Choice
        label={strings.onboarding.equipmentTitle}
        options={OPTIONS}
        selected={equipment}
        onToggle={toggleEquipment}
        multiple
      />
    </Screen>
  );
}
