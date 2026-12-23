import { FadeIn, LinearTransition, ReduceMotion } from 'react-native-reanimated';

/** A line that stays slides to its new place; one that changed shape comes up in it. */
export const MOVE = LinearTransition.duration(200).reduceMotion(ReduceMotion.System);
export const APPEAR = FadeIn.duration(180).reduceMotion(ReduceMotion.System);
