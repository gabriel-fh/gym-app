import { AndroidHaptics, performAndroidHapticsAsync } from 'expo-haptics';
import { Platform } from 'react-native';

/** The lighter effects came with Android 14; before it a plain click stands in for them. */
const FINE = Number(Platform.Version) >= 34;

// The phone's own touch feedback setting decides whether any of it is felt, and a phone
// without the effect must not fail the tap that asked for it.
function play(effect: AndroidHaptics): void {
  void performAndroidHapticsAsync(effect).catch(() => undefined);
}

/**
 * What the hand feels, one word per meaning. It answers a choice, a mark or something that
 * happened; opening a page, going back and scrolling stay silent, or it stops saying
 * anything.
 */
export const haptics = {
  /** Another tab, another segment, a ready question. */
  select: () => play(FINE ? AndroidHaptics.Segment_Tick : AndroidHaptics.Context_Click),
  /** A mark put in or taken out. */
  mark: (on: boolean) =>
    play(
      !FINE
        ? AndroidHaptics.Context_Click
        : on
          ? AndroidHaptics.Toggle_On
          : AndroidHaptics.Toggle_Off,
    ),
  /** Something was sent off. */
  send: () => play(AndroidHaptics.Context_Click),
  /** Something done and kept: a set, a workout started or finished, an answer arriving. */
  confirm: () => play(AndroidHaptics.Confirm),
  /** What was asked did not happen. */
  fail: () => play(AndroidHaptics.Reject),
};
