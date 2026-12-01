import { BottomSheetModal, type BottomSheetModalProps } from '@gorhom/bottom-sheet';
import { forwardRef, useCallback, useEffect, useRef, type ForwardedRef } from 'react';

import { markClosed, markOpen, sheetId } from './sheet-back';

function assign<T>(ref: ForwardedRef<T>, value: T | null) {
  if (typeof ref === 'function') {
    ref(value);
  } else if (ref) {
    ref.current = value;
  }
}

/**
 * The app's bottom sheet: Gorhom's modal, closed by Android's back. Closing goes through
 * `dismiss`, the same path as a swipe, so each sheet's own `onDismiss` still runs.
 */
export const Sheet = forwardRef<BottomSheetModal, BottomSheetModalProps>(function Sheet(
  { onAnimate, onChange, onDismiss, ...props },
  ref,
) {
  const inner = useRef<BottomSheetModal | null>(null);
  const id = useRef<number>(0);

  if (id.current === 0) {
    id.current = sheetId();
  }

  const setRef = useCallback(
    (value: BottomSheetModal | null) => {
      inner.current = value;
      assign(ref, value);
    },
    [ref],
  );

  const opening = useCallback(() => {
    markOpen(id.current, () => inner.current?.dismiss());
  }, []);

  useEffect(() => {
    const current = id.current;
    return () => markClosed(current);
  }, []);

  return (
    <BottomSheetModal
      ref={setRef}
      {...props}
      onAnimate={(fromIndex, toIndex, fromPosition, toPosition) => {
        // Taken at the start of the opening, so a back pressed mid-animation closes it.
        if (toIndex >= 0) {
          opening();
        }
        onAnimate?.(fromIndex, toIndex, fromPosition, toPosition);
      }}
      onChange={(index, position, type) => {
        if (index >= 0) {
          opening();
        }
        onChange?.(index, position, type);
      }}
      onDismiss={() => {
        markClosed(id.current);
        onDismiss?.();
      }}
    />
  );
});
