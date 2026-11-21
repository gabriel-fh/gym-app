import { useRouter } from 'expo-router';

import { Button } from '@/components/ui/button';
import { Choice } from '@/components/ui/choice';
import { Screen } from '@/components/ui/screen';
import { Steps } from '@/components/ui/steps';
import { useOnboardingDraft, type EquipmentKey } from '@/features/onboarding/store';
import { strings } from '@/strings';

const OPTIONS = [
  { value: 'pullUpBar', label: strings.equipment.pullUpBar, icon: 'arrow-up-bold-box-outline' },
  { value: 'chair', label: strings.equipment.chair, icon: 'chair-rolling' },
  { value: 'step', label: strings.equipment.step, icon: 'stairs' },
  { value: 'backpack', label: strings.equipment.backpack, icon: 'bag-personal-outline' },
  { value: 'gripper', label: strings.equipment.gripper, icon: 'hand-back-right-outline' },
  { value: 'mat', label: strings.equipment.mat, icon: 'yoga' },
] as const satisfies readonly {
  value: EquipmentKey;
  label: string;
  icon: string;
}[];

export default function EquipmentScreen() {
  const router = useRouter();
  const { equipment, toggleEquipment } = useOnboardingDraft();

  return (
    <Screen
      title={strings.onboarding.equipmentTitle}
      subtitle={strings.onboarding.equipmentBody}
      headerRight={<Steps current={2} total={6} />}
      footer={<Button label={strings.common.continue} onPress={() => router.push('/reminder')} />}
    >
      <Choice
        label={strings.onboarding.equipmentTitle}
        options={OPTIONS}
        selected={equipment}
        onToggle={toggleEquipment}
        columns={1}
        multiple
      />
    </Screen>
  );
}
