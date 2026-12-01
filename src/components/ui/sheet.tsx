import { BottomSheetModal, type BottomSheetModalProps } from '@gorhom/bottom-sheet';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';

import { markClosed, markOpen, sheetId } from './sheet-back';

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
  // Gorhom's dismiss, called while the modal is still mounting, leaves it stuck closed
  // for good. A back in that window is held and carried out once the sheet is up.
  const shown = useRef(false);
  const closeWhenShown = useRef(false);

  if (id.current === 0) {
    id.current = sheetId();
  }

  const opening = useCallback(() => {
    markOpen(id.current, () => {
      if (shown.current) {
        inner.current?.dismiss();
      } else {
        closeWhenShown.current = true;
      }
    });
  }, []);

  // The sheet counts as open from the call to present: Gorhom mounts it a frame later,
  // and a back pressed in that frame would otherwise leave the screen under it. Every
  // other method goes straight to the modal.
  useImperativeHandle(
    ref,
    () =>
      new Proxy({} as BottomSheetModal, {
        get(_, key) {
          if (key === 'present') {
            return (...args: Parameters<BottomSheetModal['present']>) => {
              closeWhenShown.current = false;
              opening();
              inner.current?.present(...args);
            };
          }

          const target = inner.current as unknown as Record<PropertyKey, unknown> | null;
          const value = target?.[key];
          return typeof value === 'function' ? value.bind(target) : value;
        },
      }),
    [opening],
  );

  useEffect(() => {
    const current = id.current;
    return () => markClosed(current);
  }, []);

  return (
    <BottomSheetModal
      ref={inner}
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
          shown.current = true;
          opening();

          if (closeWhenShown.current) {
            closeWhenShown.current = false;
            inner.current?.dismiss();
          }
        }
        onChange?.(index, position, type);
      }}
      onDismiss={() => {
        shown.current = false;
        closeWhenShown.current = false;
        markClosed(id.current);
        onDismiss?.();
      }}
    />
  );
});
