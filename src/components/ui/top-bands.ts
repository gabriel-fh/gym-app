import { useEffect } from 'react';
import { create } from 'zustand';

type Band = 'session' | 'update' | 'sync';

type State = {
  session: boolean;
  update: boolean;
  sync: boolean;
  show: (band: Band, visible: boolean) => void;
};

/**
 * Who is holding the top of the screen right now. Three bands can show up there and
 * only one of them pays for the status bar, the first one; the screen below them has to
 * know that the inset was already spent, or the title ends up a thumb below the clock.
 */
const useBands = create<State>((set) => ({
  session: false,
  update: false,
  sync: false,
  show: (band, visible) => set({ [band]: visible } as Pick<State, Band>),
}));

/** Keeps the register honest while a band is on screen. */
export function useBandSlot(band: Band, visible: boolean): void {
  const show = useBands((state) => state.show);

  useEffect(() => {
    show(band, visible);

    return () => show(band, false);
  }, [band, show, visible]);
}

/** True when this band is the one that has to pay for the status bar. */
export function useIsFirstBand(band: Band): boolean {
  return useBands((state) => {
    const order: Band[] = ['session', 'update', 'sync'];

    return order.slice(0, order.indexOf(band)).every((other) => !state[other]);
  });
}

/** True when anything is above the screen, so the screen owes the inset no more. */
export function useAnyBand(): boolean {
  return useBands((state) => state.session || state.update || state.sync);
}
