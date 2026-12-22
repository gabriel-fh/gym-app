import {
  BottomSheetBackdrop,
  BottomSheetScrollView,
  type BottomSheetBackdropProps,
  type BottomSheetModal,
} from '@gorhom/bottom-sheet';
import { forwardRef, type ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Sheet } from '@/components/ui/sheet';
import { useThemeColors } from '@/theme';
import { radius } from '@/theme/tokens';

function backdrop(props: BottomSheetBackdropProps) {
  return (
    <BottomSheetBackdrop
      {...props}
      appearsOnIndex={0}
      disappearsOnIndex={-1}
      opacity={0.4}
      pressBehavior="close"
    />
  );
}

/** The sheet the menu opens its details in: as tall as what it holds, and it scrolls. */
export const DietSheet = forwardRef<BottomSheetModal, { children: ReactNode }>(function DietSheet(
  { children },
  ref,
) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();

  return (
    <Sheet
      ref={ref}
      enablePanDownToClose
      topInset={insets.top}
      backdropComponent={backdrop}
      backgroundStyle={{ backgroundColor: colors.surface, borderRadius: radius.lg }}
      handleIndicatorStyle={{ backgroundColor: colors.border }}
    >
      <BottomSheetScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        {children}
      </BottomSheetScrollView>
    </Sheet>
  );
});
